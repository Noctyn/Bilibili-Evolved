import { sharedCache, TTL_VIDEO_IP } from './cache'
import { getBiliIpOptions, pageWindow } from './env'
import { extractBvid, normalizeLocation } from './location'

const MAX_REPLY_ENTRIES = 2500
const MAX_VIDEO_ENTRIES = 1000
const MAX_DYNAMIC_ENTRIES = 1000

function boundedSet<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number) {
  if (map.has(key)) {
    map.delete(key)
  }
  map.set(key, value)
  while (map.size > maxSize) {
    const oldest = map.keys().next().value
    if (oldest !== undefined) {
      map.delete(oldest)
    }
  }
}

export interface DynamicMeta {
  id: string
  type: string
  mid: string
  name: string
  pubTime: string
  pubAction: string
  pubLocationText: string
  bvid: string | null
}

function normCommentText(txt: unknown): string {
  if (typeof txt !== 'string') {
    return ''
  }
  return txt.replace(/\s+/g, '').slice(0, 24)
}

export type StoreUpdateKind = 'reply' | 'video' | 'dynamic' | 'hover'

class PassiveStore {
  replyById = new Map<string, string>()
  replyByMidText = new Map<string, string>()
  replyByMidTime = new Map<string, string>()
  videoLocations = new Map<string, string>()
  dynamics = new Map<string, DynamicMeta>()
  private dynamicsByName = new Map<string, Set<string>>()
  lastHoverCardMid: string | null = null
  private listeners = new Set<(kind: StoreUpdateKind) => void>()

  clearReplies() {
    this.replyById.clear()
    this.replyByMidText.clear()
    this.replyByMidTime.clear()
  }

  private recordDynamic(record: DynamicMeta) {
    const prev = this.dynamics.get(record.id)
    if (prev && prev.name && prev.name !== record.name) {
      const oldBucket = this.dynamicsByName.get(prev.name)
      if (oldBucket) {
        oldBucket.delete(record.id)
        if (oldBucket.size === 0) {
          this.dynamicsByName.delete(prev.name)
        }
      }
    }
    if (this.dynamics.has(record.id)) {
      this.dynamics.delete(record.id)
    }
    this.dynamics.set(record.id, record)
    if (record.name) {
      let bucket = this.dynamicsByName.get(record.name)
      if (!bucket) {
        bucket = new Set<string>()
        this.dynamicsByName.set(record.name, bucket)
      }
      bucket.add(record.id)
    }
    while (this.dynamics.size > MAX_DYNAMIC_ENTRIES) {
      const oldestKey = this.dynamics.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      const oldestVal = this.dynamics.get(oldestKey)
      this.dynamics.delete(oldestKey)
      if (oldestVal?.name) {
        const b = this.dynamicsByName.get(oldestVal.name)
        if (b) {
          b.delete(oldestKey)
          if (b.size === 0) {
            this.dynamicsByName.delete(oldestVal.name)
          }
        }
      }
    }
  }

  findDynamicByNameAndTime(nameText: string, timeText: string): DynamicMeta | null {
    if (!nameText) {
      return null
    }
    const bucket = this.dynamicsByName.get(nameText)
    if (!bucket || bucket.size === 0) {
      return null
    }
    for (const id of bucket) {
      const candidate = this.dynamics.get(id)
      if (!candidate) {
        continue
      }
      if (
        !timeText ||
        !candidate.pubTime ||
        timeText.includes(candidate.pubTime) ||
        candidate.pubTime.includes(timeText)
      ) {
        return candidate
      }
    }
    return null
  }

  onUpdate(fn: (kind: StoreUpdateKind) => void): () => void {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit(kind: StoreUpdateKind) {
    for (const fn of this.listeners) {
      try {
        fn(kind)
      } catch {
        // isolate listener errors
      }
    }
  }

  ingestRepliesPayload(json: any): boolean {
    const data = json?.data
    if (!data || typeof data !== 'object') {
      return false
    }
    let count = 0

    const visit = (item: any) => {
      if (!item || typeof item !== 'object') {
        return
      }
      const loc = normalizeLocation(item.reply_control?.location)
      const rpid = item.rpid_str || (item.rpid ? String(item.rpid) : '')
      const mid = item.mid ? String(item.mid) : ''
      const msg = normCommentText(item.content?.message)
      const timeDesc = (item.reply_control?.time_desc || '').trim()

      if (loc) {
        if (rpid) {
          boundedSet(this.replyById, rpid, loc, MAX_REPLY_ENTRIES)
        }
        if (mid && msg) {
          boundedSet(this.replyByMidText, `${mid}|${msg}`, loc, MAX_REPLY_ENTRIES)
        }
        if (mid && timeDesc) {
          boundedSet(this.replyByMidTime, `${mid}|${timeDesc}`, loc, MAX_REPLY_ENTRIES)
        }
        count++
      }
      if (Array.isArray(item.replies)) {
        for (const sub of item.replies) {
          visit(sub)
        }
      }
    }

    const lists = [data.replies, data.top_replies, data.hots]
    if (data.top?.upper) {
      lists.push([data.top.upper])
    }
    if (data.root) {
      lists.push([data.root])
    }
    for (const list of lists) {
      if (Array.isArray(list)) {
        for (const item of list) {
          visit(item)
        }
      }
    }

    if (count > 0) {
      this.emit('reply')
    }
    return count > 0
  }

  lookupReplyLocation({
    rpid,
    mid,
    text,
    timeText,
  }: {
    rpid?: string
    mid?: string
    text?: string
    timeText?: string
  }): string {
    if (rpid && this.replyById.has(String(rpid))) {
      return this.replyById.get(String(rpid)) || ''
    }
    const midStr = mid ? String(mid) : ''
    const normTxt = normCommentText(text)
    if (midStr && normTxt) {
      const k = `${midStr}|${normTxt}`
      if (this.replyByMidText.has(k)) {
        return this.replyByMidText.get(k) || ''
      }
    }
    const tStr = (timeText || '').trim()
    if (midStr && tStr) {
      const k2 = `${midStr}|${tStr}`
      if (this.replyByMidTime.has(k2)) {
        return this.replyByMidTime.get(k2) || ''
      }
    }
    return ''
  }

  recordVideoLocation(bvid: string, rawLocation: unknown) {
    const loc = normalizeLocation(rawLocation)
    if (!bvid || !loc) {
      return
    }
    boundedSet(this.videoLocations, bvid, loc, MAX_VIDEO_ENTRIES)
    sharedCache.set(`vid:${bvid}`, loc, TTL_VIDEO_IP)
  }

  getVideoLocation(bvid: string): string {
    if (!bvid) {
      return ''
    }
    if (this.videoLocations.has(bvid)) {
      return this.videoLocations.get(bvid) || ''
    }
    const c = sharedCache.get<string>(`vid:${bvid}`)
    return typeof c === 'string' ? c : ''
  }

  ingestVideoPayload(url: string, json: any): boolean {
    const data = json?.data
    if (!data) {
      return false
    }
    let updated = false
    const ingestItem = (v: any) => {
      if (!v || typeof v !== 'object') {
        return
      }
      if (v.bvid && v.pub_location) {
        this.recordVideoLocation(v.bvid, v.pub_location)
        updated = true
      }
    }
    if (url.includes('/view/detail')) {
      ingestItem(data.View)
      if (Array.isArray(data.Related)) {
        for (const r of data.Related) {
          ingestItem(r)
        }
      }
    } else if (url.includes('/ranking') || url.includes('/popular')) {
      const list = data.list || []
      if (Array.isArray(list)) {
        for (const r of list) {
          ingestItem(r)
        }
      }
    } else {
      ingestItem(data)
    }
    if (updated) {
      this.emit('video')
    }
    return updated
  }

  ingestDynamicPayload(json: any): boolean {
    const data = json?.data
    if (!data) {
      return false
    }
    let updated = false

    const visitDyn = (item: any) => {
      if (!item || typeof item !== 'object') {
        return
      }
      const id = item.id_str ? String(item.id_str) : ''
      const auth = item.modules?.module_author
      const major = item.modules?.module_dynamic?.major
      const bvid =
        major?.archive?.bvid ||
        extractBvid(major?.archive?.jump_url) ||
        extractBvid(major?.opus?.jump_url) ||
        null
      const pubLoc = normalizeLocation(auth?.pub_location_text)

      if (id) {
        this.recordDynamic({
          id,
          type: item.type || '',
          mid: auth?.mid ? String(auth.mid) : '',
          name: auth?.name || '',
          pubTime: (auth?.pub_time || '').trim(),
          pubAction: (auth?.pub_action || '').trim(),
          pubLocationText: pubLoc,
          bvid,
        })
        updated = true
      }
      if (item.orig) {
        visitDyn(item.orig)
      }
    }

    if (Array.isArray(data.items)) {
      for (const it of data.items) {
        visitDyn(it)
      }
    }
    if (data.item) {
      visitDyn(data.item)
    }

    if (updated) {
      this.emit('dynamic')
    }
    return updated
  }

  ingestUrlAndJson(url: string, json: any) {
    if (!url || !json || typeof json !== 'object') {
      return
    }
    if (url.includes('/x/v2/reply/')) {
      this.ingestRepliesPayload(json)
    } else if (
      url.includes('/x/web-interface/view') ||
      url.includes('/x/web-interface/ranking') ||
      url.includes('/x/web-interface/popular')
    ) {
      this.ingestVideoPayload(url, json)
    } else if (url.includes('/x/polymer/web-dynamic/')) {
      this.ingestDynamicPayload(json)
    }
  }

  trackRequestUrl(url: string) {
    if (typeof url !== 'string') {
      return
    }
    if (url.includes('/x/web-interface/card')) {
      const m = url.match(/[?&]mid=(\d+)/)
      if (m) {
        this.lastHoverCardMid = m[1]
        this.emit('hover')
      }
    }
  }
}

export const passiveStore = new PassiveStore()

let interceptorInstalled = false
let interceptorActive = false

export function setInterceptorActive(active: boolean) {
  interceptorActive = Boolean(active)
}

function shouldInspectUrl(url: string): boolean {
  if (!interceptorActive || typeof url !== 'string') {
    return false
  }
  const opts = getBiliIpOptions()
  if (url.includes('/x/v2/reply/')) {
    return Boolean(opts.enableComments)
  }
  if (
    url.includes('/x/web-interface/view') ||
    url.includes('/x/web-interface/ranking') ||
    url.includes('/x/web-interface/popular')
  ) {
    return Boolean(opts.enableVideo || opts.enableDynamic)
  }
  if (url.includes('/x/polymer/web-dynamic/')) {
    return Boolean(opts.enableDynamic)
  }
  if (url.includes('/x/web-interface/card')) {
    return Boolean(opts.enableHoverCard)
  }
  return false
}

export function installInterceptor() {
  interceptorActive = true
  if (interceptorInstalled || !pageWindow) {
    return
  }
  interceptorInstalled = true

  const origFetch = pageWindow.fetch
  if (typeof origFetch === 'function') {
    pageWindow.fetch = function patchedFetch(input: RequestInfo | URL, init?: RequestInit) {
      const url = typeof input === 'string' ? input : (input as Request)?.url || ''
      if (shouldInspectUrl(url)) {
        passiveStore.trackRequestUrl(url)
      }
      const p: Promise<Response> = origFetch.call(this, input, init)
      if (shouldInspectUrl(url)) {
        p.then(resp => {
          if (!interceptorActive || !resp || typeof resp.clone !== 'function') {
            return
          }
          resp
            .clone()
            .json()
            .then(json => {
              if (interceptorActive) {
                passiveStore.ingestUrlAndJson(url, json)
              }
            })
            .catch(() => undefined)
        }).catch(() => undefined)
      }
      return p
    }
  }

  const XHR = pageWindow.XMLHttpRequest
  if (XHR && XHR.prototype) {
    const xhrUrlMap = new WeakMap<XMLHttpRequest, string>()
    const origOpen = XHR.prototype.open
    const origSend = XHR.prototype.send
    XHR.prototype.open = function patchedOpen(...args: any[]) {
      const url = args[1]
      xhrUrlMap.set(this, typeof url === 'string' ? url : String(url || ''))
      return origOpen.apply(this, args)
    }
    XHR.prototype.send = function patchedSend(...args: any[]) {
      const url: string = xhrUrlMap.get(this) || ''
      if (shouldInspectUrl(url)) {
        passiveStore.trackRequestUrl(url)
        this.addEventListener('load', () => {
          if (!interceptorActive) {
            return
          }
          try {
            if (this.responseType === '' || this.responseType === 'text') {
              const json = JSON.parse(this.responseText)
              passiveStore.ingestUrlAndJson(url, json)
            } else if (this.responseType === 'json' && this.response) {
              passiveStore.ingestUrlAndJson(url, this.response)
            }
          } catch {
            // ignore non-JSON responses
          }
        })
      }
      return origSend.apply(this, args)
    }
  }
}
