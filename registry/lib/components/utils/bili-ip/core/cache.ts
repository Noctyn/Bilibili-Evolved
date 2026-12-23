import { gmGetCache, gmSetCache } from './env'

export const TTL_HOME_IP = 6 * 60 * 60 * 1000
export const TTL_VIDEO_IP = 7 * 24 * 60 * 60 * 1000
export const TTL_DYN_IP = 7 * 24 * 60 * 60 * 1000

const CACHE_STORAGE_KEY = 'bili_ip_cache_v1'
const MAX_PERSISTED_ENTRIES = 600
const DEFAULT_FLUSH_DELAY_MS = 1500

interface CacheEntry {
  val: unknown
  exp: number
}

export class TtlCache {
  private maxMemory: number
  private persist: boolean
  private flushDelayMs: number
  private mem: Map<string, CacheEntry>
  private loaded: boolean
  private dirty: boolean
  private flushTimer: ReturnType<typeof setTimeout> | null
  private unloadHooked: boolean

  constructor(opts: { maxMemory?: number; persist?: boolean; flushDelayMs?: number } = {}) {
    this.maxMemory = opts.maxMemory || 1200
    this.persist = opts.persist !== false
    this.flushDelayMs = opts.flushDelayMs !== undefined ? opts.flushDelayMs : DEFAULT_FLUSH_DELAY_MS
    this.mem = new Map()
    this.loaded = false
    this.dirty = false
    this.flushTimer = null
    this.unloadHooked = false
  }

  private bindUnloadFlush() {
    if (!this.persist || this.unloadHooked) {
      return
    }
    this.unloadHooked = true
    const onFlush = () => {
      if (this.dirty) {
        this.flushNow()
      }
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pagehide', onFlush)
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          onFlush()
        }
      })
    }
  }

  private ensureLoaded() {
    if (this.loaded) {
      return
    }
    this.loaded = true
    if (!this.persist) {
      return
    }
    this.bindUnloadFlush()
    const raw = gmGetCache<Record<string, CacheEntry> | null>(CACHE_STORAGE_KEY, null)
    if (raw && typeof raw === 'object') {
      const now = Date.now()
      for (const [k, entry] of Object.entries(raw)) {
        if (entry && typeof entry === 'object' && entry.exp > now) {
          this.mem.set(k, entry)
        }
      }
    }
  }

  private flush() {
    if (!this.persist) {
      return
    }
    this.dirty = false
    const now = Date.now()
    const obj: Record<string, CacheEntry> = {}
    const entries = [...this.mem.entries()].filter(([, e]) => e.exp > now)
    const slice = entries.slice(-MAX_PERSISTED_ENTRIES)
    for (const [k, e] of slice) {
      obj[k] = e
    }
    gmSetCache(CACHE_STORAGE_KEY, obj)
  }

  private scheduleFlush() {
    if (!this.persist) {
      return
    }
    this.bindUnloadFlush()
    this.dirty = true
    if (this.flushDelayMs <= 0) {
      this.flush()
      return
    }
    if (this.flushTimer !== null) {
      return
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null
      if (this.dirty) {
        this.flush()
      }
    }, this.flushDelayMs)
  }

  flushNow() {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    if (this.dirty) {
      this.flush()
    }
  }

  get<T = unknown>(key: string): T | undefined {
    this.ensureLoaded()
    const entry = this.mem.get(key)
    if (!entry) {
      return undefined
    }
    if (entry.exp <= Date.now()) {
      this.mem.delete(key)
      return undefined
    }
    this.mem.delete(key)
    this.mem.set(key, entry)
    return entry.val as T
  }

  set(key: string, val: unknown, ttlMs: number) {
    this.ensureLoaded()
    if (this.mem.has(key)) {
      this.mem.delete(key)
    }
    this.mem.set(key, { val, exp: Date.now() + ttlMs })
    while (this.mem.size > this.maxMemory) {
      const firstKey = this.mem.keys().next().value
      if (firstKey !== undefined) {
        this.mem.delete(firstKey)
      }
    }
    this.scheduleFlush()
  }

  clear() {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    this.dirty = false
    this.mem.clear()
    this.loaded = true
    if (this.persist) {
      gmSetCache(CACHE_STORAGE_KEY, {})
    }
  }
}

interface QueueItem<T> {
  fn: () => Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

export class RequestQueue {
  private concurrency: number
  private intervalMs: number
  private active: number
  private queue: Array<QueueItem<any>>
  private inFlight: Map<string, Promise<any>>
  private lastRunAt: number
  private backoffUntil: number

  constructor(opts: { concurrency?: number; intervalMs?: number } = {}) {
    this.concurrency = opts.concurrency || 3
    this.intervalMs = opts.intervalMs || 140
    this.active = 0
    this.queue = []
    this.inFlight = new Map()
    this.lastRunAt = 0
    this.backoffUntil = 0
  }

  run<T>(dedupeKey: string, fn: () => Promise<T>): Promise<T> {
    if (this.inFlight.has(dedupeKey)) {
      return this.inFlight.get(dedupeKey) as Promise<T>
    }
    const p = new Promise<T>((resolve, reject) => {
      this.queue.push({ fn, resolve, reject })
      this.drain()
    }).finally(() => {
      this.inFlight.delete(dedupeKey)
    })
    this.inFlight.set(dedupeKey, p)
    return p
  }

  triggerBackoff(ms: number) {
    this.backoffUntil = Math.max(this.backoffUntil, Date.now() + ms)
  }

  private drain() {
    if (this.active >= this.concurrency || this.queue.length === 0) {
      return
    }
    const now = Date.now()
    const waitMs = Math.max(0, this.backoffUntil - now, this.lastRunAt + this.intervalMs - now)
    if (waitMs > 0) {
      setTimeout(() => this.drain(), waitMs)
      return
    }
    const item = this.queue.shift()
    if (!item) {
      return
    }
    this.active++
    this.lastRunAt = Date.now()
    Promise.resolve()
      .then(() => item.fn())
      .then(
        res => item.resolve(res),
        err => item.reject(err),
      )
      .finally(() => {
        this.active--
        this.drain()
      })
  }
}

export const sharedCache = new TtlCache()
export const apiQueue = new RequestQueue({ concurrency: 3, intervalMs: 140 })
