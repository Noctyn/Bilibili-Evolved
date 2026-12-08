/** 导出评论区组件 - 网络请求 / 全局限速 / Wbi 缓存与 Bilibili API */
import { signWbiUrl } from './crypto'

const getGlobal = (): typeof globalThis => globalThis

// ==========================================
// 网络请求 / 错误分类 / 全局限速 / 并发控制
// ==========================================
const API_BASE = 'https://api.bilibili.com'
const FETCH_TIMEOUT_MS = 15000
const MAX_RETRIES = 3

export type LogLevel = 'info' | 'success' | 'warn' | 'error'
export type LogCallback = (msg: string, level?: LogLevel) => void

export class ApiError extends Error {
  code: number | null
  status: number | null
  retryable: boolean

  constructor(
    message: string,
    options: { code?: number | null; status?: number | null; retryable?: boolean } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = options.code ?? null
    this.status = options.status ?? null
    this.retryable = Boolean(options.retryable)
  }
}

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false
  }
  const { name, code } = err as { name?: string; code?: string }
  return name === 'AbortError' || code === 'ABORT_ERR'
}

export function abortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('已取消', 'AbortError')
  }
  const err = new Error('已取消')
  err.name = 'AbortError'
  return err
}

export function describeApiError(code: number, message?: string): string {
  switch (code) {
    case 12002:
      return '该评论区已关闭'
    case 12009:
      return '评论区 type 参数不合法'
    case -101:
      return '账号未登录'
    case -352:
      return '触发 B 站风控 (-352)，请稍后再试或增大请求间隔'
    case -403:
      return 'Wbi 签名校验失败 (-403)'
    case -404:
      return '目标不存在或已被删除 (-404)'
    case -412:
      return '请求被拦截 (-412)，触发风控，请稍后再试'
    default:
      return message && message !== '0' ? message : `code ${code}`
  }
}

export function delay(ms: number) {
  return new Promise<void>(resolve => getGlobal().setTimeout(resolve, ms))
}

export function sleep(ms: number, signal: AbortSignal | null = null): Promise<void> {
  if (signal?.aborted) {
    return Promise.resolve()
  }
  return new Promise(resolve => {
    let onAbort: (() => void) | null = null
    const timer = getGlobal().setTimeout(() => {
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort)
      }
      resolve()
    }, ms)
    if (signal) {
      onAbort = () => {
        getGlobal().clearTimeout(timer)
        resolve()
      }
      signal.addEventListener('abort', onAbort, { once: true })
    }
  })
}

export function randomDelay(baseMs: number) {
  const jitter = baseMs * 0.3
  return Math.max(0, Math.round(baseMs + (Math.random() * 2 - 1) * jitter))
}

export function backoffDelay(attempt: number) {
  const base = Math.min(1000 * 2 ** (attempt - 1), 8000)
  return base + Math.floor(Math.random() * 300)
}

export const rateLimiter = (() => {
  let minInterval = 0
  let jitterEnabled = false
  let nextAt = 0

  return {
    setInterval(ms: number, useRandomDelay = false) {
      minInterval = Math.max(0, ms || 0)
      jitterEnabled = Boolean(useRandomDelay)
      nextAt = 0
    },
    async acquire(signal: AbortSignal | null = null) {
      if (minInterval <= 0) {
        return
      }
      const now = Date.now()
      const wait = Math.max(0, nextAt - now)
      const step = jitterEnabled ? randomDelay(minInterval) : minInterval
      nextAt = Math.max(now, nextAt) + step
      if (wait > 0) {
        await sleep(wait, signal)
      }
    },
  }
})()

export async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
  signal: AbortSignal | null = null,
) {
  if (items.length === 0) {
    return
  }
  const size = Math.max(1, Math.min(limit, items.length))
  let cursor = 0
  const runWorker = async () => {
    while (!signal?.aborted) {
      const index = cursor++
      if (index >= items.length) {
        return
      }
      await worker(items[index], index)
    }
  }
  const runners = Array.from({ length: size }, () => runWorker())
  const outcomes = await Promise.allSettled(runners)
  const failed = outcomes.find((o): o is PromiseRejectedResult => o.status === 'rejected')
  if (failed) {
    throw failed.reason
  }
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = FETCH_TIMEOUT_MS,
  externalSignal: AbortSignal | null = null,
) {
  if (externalSignal?.aborted) {
    throw abortError()
  }
  const controller = new AbortController()
  const timer = getGlobal().setTimeout(() => controller.abort(), timeoutMs)
  let onExternalAbort: (() => void) | null = null

  if (externalSignal) {
    onExternalAbort = () => controller.abort()
    externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }
  const cleanup = () => {
    getGlobal().clearTimeout(timer)
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener('abort', onExternalAbort)
    }
  }

  try {
    const res = await getGlobal().fetch(url, { ...options, signal: controller.signal })
    cleanup()
    return res
  } catch (err) {
    cleanup()
    if (externalSignal?.aborted) {
      throw abortError()
    }
    if (isAbortError(err)) {
      throw new ApiError(`请求超时 (${timeoutMs / 1000}s)`, { retryable: true })
    }
    const msg = err instanceof Error ? err.message : '网络请求失败'
    throw new ApiError(msg || '网络请求失败', { retryable: true })
  }
}

export async function withRetry<T>(
  fetchFn: (attempt: number) => Promise<T>,
  options: { retries?: number; signal?: AbortSignal | null } = {},
) {
  const { retries = MAX_RETRIES, signal = null } = options
  let lastError: unknown
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fetchFn(attempt)
    } catch (err) {
      lastError = err
      if (isAbortError(err) || signal?.aborted) {
        throw err
      }
      const retryable = err instanceof ApiError ? err.retryable : false
      if (!retryable || attempt >= retries) {
        throw err
      }
      await sleep(backoffDelay(attempt), signal)
    }
  }
  throw lastError
}

export const retryFetch = <T>(fetchFn: () => Promise<T>, retries = MAX_RETRIES) =>
  withRetry(() => fetchFn(), { retries })

// ==========================================
// Wbi Key 缓存与 Bilibili API
// ==========================================
interface WbiKeys {
  imgKey: string
  subKey: string
}

let cachedWbiKeys: WbiKeys | null = null
let wbiKeysCachedAt = 0
const WBI_CACHE_TTL_MS = 5 * 60 * 1000
const WBI_STORE_TTL_MS = 6 * 60 * 60 * 1000
const WBI_STORE_KEY = 'biliCmtExporter.wbiKeys'

function readStoredWbiKeys(): WbiKeys | null {
  try {
    const storage = getGlobal().localStorage
    if (!storage) {
      return null
    }
    const raw = storage.getItem(WBI_STORE_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as { imgKey?: string; subKey?: string; at?: number }
    if (!parsed?.imgKey || !parsed?.subKey || !parsed?.at) {
      return null
    }
    const expired = Date.now() - parsed.at > WBI_STORE_TTL_MS
    const staleDay = new Date(parsed.at).toDateString() !== new Date().toDateString()
    if (expired || staleDay) {
      storage.removeItem(WBI_STORE_KEY)
      return null
    }
    return { imgKey: parsed.imgKey, subKey: parsed.subKey }
  } catch {
    return null
  }
}

function storeWbiKeys(keys: WbiKeys) {
  try {
    const storage = getGlobal().localStorage
    if (!storage) {
      return
    }
    storage.setItem(
      WBI_STORE_KEY,
      JSON.stringify({ imgKey: keys.imgKey, subKey: keys.subKey, at: Date.now() }),
    )
  } catch {
    // localStorage 不可用时静默降级
  }
}

export function invalidateWbiKeys() {
  cachedWbiKeys = null
  wbiKeysCachedAt = 0
  try {
    getGlobal().localStorage?.removeItem(WBI_STORE_KEY)
  } catch {
    // 忽略
  }
}

export async function getWbiKeys(
  signal: AbortSignal | null = null,
  onLog?: LogCallback,
): Promise<WbiKeys> {
  return withRetry(
    async () => {
      const res = await fetchWithTimeout(
        `${API_BASE}/x/web-interface/nav`,
        { credentials: 'include' },
        FETCH_TIMEOUT_MS,
        signal,
      )
      if (!res.ok) {
        throw new ApiError(`获取 Wbi Key 失败: HTTP ${res.status}`, {
          status: res.status,
          retryable: res.status >= 500,
        })
      }
      const json = await res.json()
      if (json.code !== 0 && json.code !== -101) {
        throw new ApiError(`获取 Wbi Key 失败: ${json.message}`, { code: json.code })
      }
      const wbiImg = json.data?.wbi_img
      if (!wbiImg?.img_url || !wbiImg?.sub_url) {
        throw new ApiError('获取 Wbi Key 失败: 响应缺少 wbi_img 字段')
      }
      const isLogin = Boolean(json.data?.isLogin)
      if (!isLogin) {
        onLog?.('当前未登录 B 站：IP 属地等需要登录的字段将缺失。', 'warn')
      }
      const imgKey = wbiImg.img_url.split('/').pop()?.split('.')[0] ?? ''
      const subKey = wbiImg.sub_url.split('/').pop()?.split('.')[0] ?? ''
      if (!imgKey || !subKey) {
        throw new ApiError('获取 Wbi Key 失败: 无法从 img_url/sub_url 解析密钥')
      }
      return { imgKey, subKey }
    },
    { signal },
  )
}

export async function getCachedWbiKeys(
  force = false,
  signal: AbortSignal | null = null,
  onLog?: LogCallback,
): Promise<WbiKeys> {
  const now = Date.now()
  if (!force && cachedWbiKeys && now - wbiKeysCachedAt < WBI_CACHE_TTL_MS) {
    return cachedWbiKeys
  }
  if (!force) {
    const stored = readStoredWbiKeys()
    if (stored) {
      cachedWbiKeys = stored
      wbiKeysCachedAt = now
      onLog?.('使用本地缓存的 Wbi 签名密钥。', 'info')
      return stored
    }
  }
  const keys = await getWbiKeys(signal, onLog)
  cachedWbiKeys = keys
  wbiKeysCachedAt = now
  storeWbiKeys(keys)
  return keys
}

export async function apiGet<T = any>(
  path: string,
  params: Record<string, string | number> = {},
  options: {
    wbi?: boolean
    signal?: AbortSignal | null
    retries?: number
    onLog?: LogCallback
  } = {},
): Promise<T> {
  const { wbi = false, signal = null, retries = MAX_RETRIES, onLog } = options
  let wbiRefreshed = false

  return withRetry(
    async () => {
      let url: string
      if (wbi) {
        let keys: WbiKeys
        try {
          keys = await getCachedWbiKeys(false, signal, onLog)
        } catch (err) {
          if (isAbortError(err)) {
            throw err
          }
          const msg = err instanceof Error ? err.message : String(err)
          throw new ApiError(`获取 Wbi 签名密钥失败：${msg}，请刷新页面或先登录后重试`, {
            retryable: false,
          })
        }
        url = signWbiUrl(`${API_BASE}${path}`, params, keys.imgKey, keys.subKey)
      } else {
        const search = new URLSearchParams(
          Object.entries(params).map(([k, v]) => [k, String(v)]),
        ).toString()
        url = search ? `${API_BASE}${path}?${search}` : `${API_BASE}${path}`
      }

      await rateLimiter.acquire(signal)
      const res = await fetchWithTimeout(url, { credentials: 'include' }, FETCH_TIMEOUT_MS, signal)

      if (res.status === 412) {
        throw new ApiError('触发风控校验 (HTTP 412)，请增大请求间隔或稍后再试', { status: 412 })
      }
      if (res.status === 429) {
        throw new ApiError('请求过于频繁 (HTTP 429)，正在退避重试', {
          status: 429,
          retryable: true,
        })
      }
      if (!res.ok) {
        throw new ApiError(`HTTP ${res.status}`, {
          status: res.status,
          retryable: res.status >= 500,
        })
      }

      let json: any
      try {
        json = await res.json()
      } catch {
        throw new ApiError('响应不是合法 JSON（可能被风控页面拦截）', { retryable: true })
      }

      if (json.code === 0) {
        if (json.data?.v_voucher) {
          throw new ApiError('接口返回验证码挑战 (v_voucher)，请稍后重试或更换网络环境', {
            code: -352,
          })
        }
        if (json.data !== undefined && json.data !== null) {
          return json.data as T
        }
        if (json.result !== undefined && json.result !== null) {
          return json.result as T
        }
        return {} as T
      }

      if (json.code === -403 && !wbiRefreshed) {
        wbiRefreshed = true
        invalidateWbiKeys()
        throw new ApiError('Wbi 签名被拒 (-403)，已刷新密钥，正在重试', {
          code: -403,
          retryable: true,
        })
      }

      throw new ApiError(describeApiError(json.code, json.message), { code: json.code })
    },
    { retries, signal },
  )
}

export async function fetchCommentsPage(
  oid: string,
  mode: number,
  paginationStr: string,
  signal: AbortSignal | null = null,
  type = 1,
  onLog?: LogCallback,
) {
  const data = await apiGet<any>(
    '/x/v2/reply/wbi/main',
    {
      oid: String(oid),
      type: Number(type) || 1,
      mode,
      pagination_str: JSON.stringify({ offset: paginationStr || '' }),
      plat: 1,
      seek_rpid: '',
      web_location: '1315875',
    },
    { wbi: true, signal, onLog },
  )
  if (!data?.cursor) {
    throw new ApiError('响应缺少 cursor 字段（可能触发风控），已停止抓取')
  }
  return data
}

export async function fetchSubCommentsPage(
  oid: string,
  rootRpid: number | string,
  pageNum: number,
  signal: AbortSignal | null = null,
  type = 1,
  onLog?: LogCallback,
) {
  return apiGet<any>(
    '/x/v2/reply/reply',
    {
      oid: String(oid),
      type: Number(type) || 1,
      root: String(rootRpid),
      ps: 20,
      pn: pageNum,
      web_location: '333.788',
    },
    { signal, onLog },
  )
}

export async function fetchUpVideosPage(
  mid: string,
  pageNum: number,
  order: string,
  signal: AbortSignal | null = null,
  onLog?: LogCallback,
) {
  return apiGet<any>(
    '/x/space/wbi/arc/search',
    {
      mid,
      order,
      platform: 'web',
      pn: pageNum,
      ps: 30,
      tid: 0,
    },
    { wbi: true, signal, onLog },
  )
}
