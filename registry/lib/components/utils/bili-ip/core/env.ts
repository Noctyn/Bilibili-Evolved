import { getComponentSettings } from '@/core/settings'
import type { Options } from '../options'

export const DEFAULT_OPTIONS: Options = {
  accessKey: '',
  enableSpace: true,
  enableHoverCard: true,
  enableComments: true,
  enableVideo: true,
  enableDynamic: true,
  showUidInCard: true,
}

function resolvePageWindow(): any {
  if (typeof unsafeWindow !== 'undefined') {
    return unsafeWindow
  }
  if (typeof window !== 'undefined') {
    return window
  }
  return globalThis
}

export const pageWindow: any = resolvePageWindow()

const MEMORY_CACHE = new Map<string, unknown>()
let cachedOptions: Options | null = null

export function invalidateBiliIpOptionsCache(): void {
  cachedOptions = null
}

export function getBiliIpOptions(): Options {
  if (cachedOptions) {
    return cachedOptions
  }
  try {
    const compSettings = getComponentSettings<Options>('biliIp')
    if (compSettings && compSettings.options) {
      cachedOptions = {
        ...DEFAULT_OPTIONS,
        ...compSettings.options,
      }
      return cachedOptions
    }
  } catch {
    // fallback if called before registry setup
  }
  return { ...DEFAULT_OPTIONS }
}

export function saveBiliIpOptions(partial: Partial<Options>): void {
  cachedOptions = null
  try {
    const compSettings = getComponentSettings<Options>('biliIp')
    if (compSettings && compSettings.options) {
      for (const [k, v] of Object.entries(partial)) {
        if (v !== undefined) {
          ;(compSettings.options as Record<string, unknown>)[k] = v
        }
      }
      cachedOptions = {
        ...DEFAULT_OPTIONS,
        ...compSettings.options,
      }
    }
  } catch {
    // ignore outside settings context
  }
}

export function gmGetCache<T>(key: string, defaultValue: T): T {
  try {
    if (typeof GM_getValue === 'function') {
      const val = GM_getValue<T>(key, defaultValue)
      return val === undefined ? defaultValue : val
    }
  } catch {
    // fallback to memory map
  }
  return MEMORY_CACHE.has(key) ? (MEMORY_CACHE.get(key) as T) : defaultValue
}

export function gmSetCache(key: string, value: unknown): void {
  MEMORY_CACHE.set(key, value)
  try {
    if (typeof GM_setValue === 'function') {
      GM_setValue(key, value)
    }
  } catch {
    // ignore storage errors
  }
}

export interface GmRequestOptions {
  method?: string
  url: string
  headers?: Record<string, string>
  data?: string | Uint8Array
  responseType?: 'text' | 'json' | 'arraybuffer'
  timeout?: number
  anonymous?: boolean
}

export interface GmResponseData {
  status: number
  responseText: string
  response: any
}

export function gmRequest(opts: GmRequestOptions): Promise<GmResponseData> {
  if (typeof GM_xmlhttpRequest !== 'function') {
    return Promise.reject(new Error('GM_xmlhttpRequest unavailable'))
  }
  return new Promise((resolve, reject) => {
    const details: MonkeyXhrDetails = {
      method: (opts.method || 'GET') as 'GET' | 'POST',
      url: opts.url,
      headers: opts.headers || {},
      timeout: opts.timeout || 15000,
      anonymous: opts.anonymous !== false,
      onload: res =>
        resolve({
          status: res.status || 0,
          responseText: res.responseText || '',
          response: res.response,
        }),
      onerror: err => reject(new Error(`Network error (${err?.status || 0})`)),
      ontimeout: () => reject(new Error('Request timeout')),
    }
    if (opts.data !== undefined) {
      details.data = opts.data as unknown as string
    }
    if (opts.responseType) {
      details.responseType = opts.responseType
    }
    GM_xmlhttpRequest(details)
  })
}
