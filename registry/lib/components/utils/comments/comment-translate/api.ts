import {
  bytesToBase64,
  decodeTranslateReplyResp,
  encodeTranslateReplyReq,
  grpcFrame,
  pbBytes,
  pbConcat,
  pbInt,
  pbStr,
  unwrapGrpcPayload,
} from './protobuf'

export interface TranslationResult {
  status: 'ok' | 'empty' | 'error'
  translatedText: string
  originalText: string
  translationSwitch: number
  message?: string
}

interface CacheEntry {
  val: TranslationResult
  exp: number
}

const APP_UA =
  'Mozilla/5.0 BiliDroid/9.22.0 (bbcallen@gmail.com) os/android model/Pixel 7 mobi_app/android build/9220300 channel/bili innerVer/9220310 osVer/14 network/2'

const GRPC_ENDPOINTS = [
  'https://app.bilibili.com/bilibili.main.community.reply.v1.Reply/TranslateReply',
  'https://grpc.biliapi.net/bilibili.main.community.reply.v1.Reply/TranslateReply',
]

const BUVID = 'XY1234567890ABCDEF1234567890ABCDEF123'
const CACHE_STORAGE_KEY = 'be_comment_translate_cache_v1'
const TTL_TRANSLATION_MS = 7 * 24 * 60 * 60 * 1000
const MAX_PERSISTED_ENTRIES = 800

const memoryCache = new Map<string, CacheEntry>()
let cacheLoaded = false
const emptySessionCache = new Set<string>()

const ensureCacheLoaded = () => {
  if (cacheLoaded) {
    return
  }
  cacheLoaded = true
  try {
    if (typeof GM_getValue !== 'function') {
      return
    }
    const raw = GM_getValue<Record<string, CacheEntry> | null>(CACHE_STORAGE_KEY, null)
    if (raw && typeof raw === 'object') {
      const now = Date.now()
      for (const [k, entry] of Object.entries(raw)) {
        if (entry && typeof entry === 'object' && entry.exp > now) {
          memoryCache.set(k, entry)
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

const flushCache = () => {
  try {
    if (typeof GM_setValue !== 'function') {
      return
    }
    const now = Date.now()
    const entries = [...memoryCache.entries()].filter(([, e]) => e.exp > now)
    const obj: Record<string, CacheEntry> = {}
    for (const [k, e] of entries.slice(-MAX_PERSISTED_ENTRIES)) {
      obj[k] = e
    }
    GM_setValue(CACHE_STORAGE_KEY, obj)
  } catch {
    // ignore storage errors
  }
}

const getCached = (key: string): TranslationResult | undefined => {
  ensureCacheLoaded()
  const entry = memoryCache.get(key)
  if (!entry) {
    return undefined
  }
  if (entry.exp <= Date.now()) {
    memoryCache.delete(key)
    return undefined
  }
  memoryCache.delete(key)
  memoryCache.set(key, entry)
  return entry.val
}

const setCached = (key: string, val: TranslationResult, ttlMs: number) => {
  ensureCacheLoaded()
  if (memoryCache.has(key)) {
    memoryCache.delete(key)
  }
  memoryCache.set(key, { val, exp: Date.now() + ttlMs })
  while (memoryCache.size > 1600) {
    const firstKey = memoryCache.keys().next().value
    if (firstKey === undefined) {
      break
    }
    memoryCache.delete(firstKey)
  }
  flushCache()
}

interface QueueItem<T> {
  fn: () => Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

const inFlight = new Map<string, Promise<any>>()
const pendingQueue: Array<QueueItem<any>> = []
const CONCURRENCY = 3
const INTERVAL_MS = 120
let activeCount = 0
let lastRunAt = 0
let backoffUntil = 0

const drainQueue = () => {
  if (activeCount >= CONCURRENCY || pendingQueue.length === 0) {
    return
  }
  const now = Date.now()
  const waitMs = Math.max(0, backoffUntil - now, lastRunAt + INTERVAL_MS - now)
  if (waitMs > 0) {
    setTimeout(drainQueue, waitMs)
    return
  }
  const item = pendingQueue.shift()
  if (!item) {
    return
  }
  activeCount++
  lastRunAt = Date.now()
  Promise.resolve()
    .then(() => item.fn())
    .then(
      res => item.resolve(res),
      err => item.reject(err),
    )
    .finally(() => {
      activeCount--
      drainQueue()
    })
}

const runQueued = <T>(dedupeKey: string, fn: () => Promise<T>): Promise<T> => {
  const existing = inFlight.get(dedupeKey)
  if (existing) {
    return existing as Promise<T>
  }
  const p = new Promise<T>((resolve, reject) => {
    pendingQueue.push({ fn, resolve, reject })
    drainQueue()
  }).finally(() => {
    inFlight.delete(dedupeKey)
  })
  inFlight.set(dedupeKey, p)
  return p
}

const parseLocale = (localeStr: string): { language: string; region: string } => {
  const raw = String(localeStr || 'zh-CN').trim()
  const m = raw.match(/^([a-zA-Z]{2,3})(?:[-_]([a-zA-Z]{2,4}))?$/)
  if (!m) {
    return { language: 'zh', region: 'CN' }
  }
  const language = m[1].toLowerCase()
  const defaultRegions: Record<string, string> = { zh: 'CN', ja: 'JP', ko: 'KR' }
  const defaultRegion = defaultRegions[language] || 'US'
  const region = (m[2] || defaultRegion).toUpperCase()
  return { language, region }
}

const buildGrpcHeaders = (targetLocale: string): Record<string, string> => {
  const { language, region } = parseLocale(targetLocale)
  const metadataBin = pbConcat(
    pbStr(2, 'android'),
    pbInt(4, 9220300),
    pbStr(5, 'bili'),
    pbStr(6, BUVID),
    pbStr(7, 'android'),
  )
  const deviceBin = pbConcat(
    pbInt(1, 1),
    pbInt(2, 9220300),
    pbStr(3, BUVID),
    pbStr(4, 'android'),
    pbStr(5, 'android'),
    pbStr(7, 'bili'),
    pbStr(8, 'Google'),
    pbStr(9, 'Pixel 7'),
    pbStr(10, '14'),
    pbStr(13, '9.22.0'),
  )
  const fawkesBin = pbConcat(pbStr(1, 'android'), pbStr(2, 'prod'))
  const networkBin = pbInt(1, 2)
  const localeItem = pbConcat(pbStr(1, language), pbStr(3, region))
  const localeBin = pbConcat(pbBytes(1, localeItem), pbBytes(2, localeItem))

  return {
    'Content-Type': 'application/grpc',
    'Accept-Encoding': 'identity',
    'User-Agent': APP_UA,
    'x-bili-metadata-bin': bytesToBase64(metadataBin),
    'x-bili-device-bin': bytesToBase64(deviceBin),
    'x-bili-fawkes-req-bin': bytesToBase64(fawkesBin),
    'x-bili-network-bin': bytesToBase64(networkBin),
    'x-bili-locale-bin': bytesToBase64(localeBin),
    buvid: BUVID,
    'bili-http-engine': 'cronet',
  }
}

const gmPostGrpc = (
  url: string,
  headers: Record<string, string>,
  body: Uint8Array,
): Promise<{ status: number; response: ArrayBuffer | null; headers: string }> => {
  if (typeof GM_xmlhttpRequest !== 'function') {
    return Promise.reject(new Error('GM_xmlhttpRequest unavailable'))
  }
  return new Promise((resolve, reject) => {
    const payload =
      typeof Blob !== 'undefined'
        ? new Blob([body.slice().buffer], { type: 'application/grpc' })
        : body.buffer
    const details: MonkeyXhrDetails = {
      method: 'POST',
      url,
      headers,
      data: payload as unknown as string,
      responseType: 'arraybuffer',
      timeout: 15000,
      anonymous: true,
      onload: res => {
        resolve({
          status: res.status || 0,
          response: (res.response as ArrayBuffer) || null,
          headers: res.responseHeaders || '',
        })
      },
      onerror: err => reject(new Error(`Network error (${err?.status || 0})`)),
      ontimeout: () => reject(new Error('Request timeout')),
    }
    GM_xmlhttpRequest(details)
  })
}

const parseGrpcStatus = (headersStr: string): number | null => {
  if (!headersStr) {
    return null
  }
  const m = headersStr.match(/^grpc-status:\s*(\d+)/im)
  return m ? Number(m[1]) : null
}

export const translateReply = async (params: {
  type: string | number
  oid: string | number
  rpid: string | number
  targetLocale?: string
}): Promise<TranslationResult> => {
  const rpidStr = String(params.rpid || '').trim()
  const typeStr = String(params.type || '').trim()
  const oidStr = String(params.oid || '').trim()
  const targetLocale = params.targetLocale || 'zh-CN'

  if (!rpidStr || !/^\d+$/.test(rpidStr) || !typeStr || !oidStr) {
    return { status: 'error', translatedText: '', originalText: '', translationSwitch: 0 }
  }

  const cacheKey = `tr:${targetLocale}:${rpidStr}`
  const cached = getCached(cacheKey)
  if (cached && cached.status === 'ok' && cached.translatedText) {
    return cached
  }
  if (emptySessionCache.has(cacheKey)) {
    return { status: 'empty', translatedText: '', originalText: '', translationSwitch: 2 }
  }

  const dedupeKey = `grpc:tr:${targetLocale}:${typeStr}:${oidStr}:${rpidStr}`
  return runQueued(dedupeKey, async () => {
    const reqPb = encodeTranslateReplyReq({ type: typeStr, oid: oidStr, rpids: [rpidStr] })
    const body = grpcFrame(reqPb)
    const headers = buildGrpcHeaders(targetLocale)

    let lastErr: Error | null = null
    for (const endpoint of GRPC_ENDPOINTS) {
      try {
        const res = await gmPostGrpc(endpoint, headers, body)
        if (res.status === 412 || res.status === 429) {
          backoffUntil = Math.max(backoffUntil, Date.now() + 10000)
          lastErr = new Error(`HTTP ${res.status}`)
          continue
        }
        if (res.status < 200 || res.status >= 300) {
          lastErr = new Error(`HTTP ${res.status}`)
          continue
        }
        const grpcStatus = parseGrpcStatus(res.headers)
        if (grpcStatus !== null && grpcStatus !== 0) {
          lastErr = new Error(`gRPC status ${grpcStatus}`)
          continue
        }
        const msgBytes = await unwrapGrpcPayload(res.response)
        if (!msgBytes) {
          lastErr = new Error('Empty gRPC payload')
          continue
        }
        const decoded = decodeTranslateReplyResp(msgBytes)
        const entry = decoded.get(rpidStr)
        if (entry && entry.translatedText) {
          const val: TranslationResult = {
            status: 'ok',
            translatedText: entry.translatedText,
            originalText: entry.originalText,
            translationSwitch: entry.translationSwitch,
          }
          setCached(cacheKey, val, TTL_TRANSLATION_MS)
          return val
        }
        emptySessionCache.add(cacheKey)
        return {
          status: 'empty',
          translatedText: '',
          originalText: entry?.originalText || '',
          translationSwitch: entry?.translationSwitch || 2,
        }
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error('TranslateReply failed')
      }
    }

    return {
      status: 'error',
      translatedText: '',
      originalText: '',
      translationSwitch: 0,
      message: lastErr?.message || 'TranslateReply failed',
    }
  })
}
