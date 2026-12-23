/* eslint-disable no-underscore-dangle */
import { pageWindow } from './env'

const settledDocuments = new WeakSet<object>()

function readVueMarker(obj: any): boolean {
  if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) {
    return false
  }
  return Boolean(obj.__vue__ || obj.__vue_app__ || obj.__vueParentComponent)
}

export function hasVueInstance(node: any): boolean {
  if (!node) {
    return false
  }
  if (readVueMarker(node)) {
    return true
  }
  if (node.wrappedJSObject && readVueMarker(node.wrappedJSObject)) {
    return true
  }
  return false
}

export function isHostHydrating(
  host: any,
  win: any = pageWindow,
  doc: any = typeof document !== 'undefined' ? document : null,
): boolean {
  if (!doc) {
    return false
  }
  if (settledDocuments.has(doc)) {
    return false
  }

  let node = host
  while (node) {
    if (
      typeof node.getAttribute === 'function' &&
      node.getAttribute('data-server-rendered') !== null
    ) {
      return true
    }
    node = node.parentNode || node.host || null
  }

  const app = typeof doc.getElementById === 'function' ? doc.getElementById('app') : null
  if (
    app &&
    typeof app.getAttribute === 'function' &&
    app.getAttribute('data-server-rendered') !== null
  ) {
    return true
  }

  const state = win?.__INITIAL_STATE__
  const isDeferredSsr = Boolean(
    state && Array.isArray(state.insertScripts) && state.insertScripts.length > 0,
  )
  if (isDeferredSsr && app) {
    if (hasVueInstance(app) || hasVueInstance(app.firstElementChild)) {
      return false
    }
    node = host
    while (node) {
      if (hasVueInstance(node)) {
        return false
      }
      node = node.parentNode || node.host || null
    }
    return true
  }

  return false
}

export function isDocumentHydrating(
  win: any = pageWindow,
  doc: any = typeof document !== 'undefined' ? document : null,
): boolean {
  if (!doc) {
    return false
  }
  if (settledDocuments.has(doc)) {
    return false
  }
  const app = typeof doc.getElementById === 'function' ? doc.getElementById('app') : null
  if (app) {
    return isHostHydrating(app, win, doc)
  }
  if (typeof doc.querySelector === 'function' && doc.querySelector('[data-server-rendered]')) {
    return true
  }
  return false
}

export interface HydrationGate {
  markLoaded: (ts?: number) => void
  markDomReady: (ts?: number) => void
  resetSettle: () => void
  canInject: (host?: any) => boolean
  whenReady: (callback: () => void, pollMs?: number) => () => void
}

export function createHydrationGate({
  win = pageWindow,
  doc = typeof document !== 'undefined' ? document : null,
  postLoadWaitMs = 400,
  settleMs = 600,
  loadFallbackMs = 8000,
  now = () => Date.now(),
}: {
  win?: any
  doc?: any
  postLoadWaitMs?: number
  settleMs?: number
  loadFallbackMs?: number
  now?: () => number
} = {}): HydrationGate {
  let pageLoadStamp = doc && doc.readyState === 'complete' ? 0 : -1
  let domReadyStamp = doc && doc.readyState && doc.readyState !== 'loading' ? now() : 0
  let hydratedAt = 0

  const onLoad = () => {
    if (pageLoadStamp < 0) {
      pageLoadStamp = now()
    }
  }
  const onDomReady = () => {
    if (domReadyStamp === 0) {
      domReadyStamp = now()
    }
  }

  if (pageLoadStamp < 0 && win && typeof win.addEventListener === 'function') {
    win.addEventListener('load', onLoad, { once: true })
  }
  if (domReadyStamp === 0 && doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('DOMContentLoaded', onDomReady, { once: true })
  }

  function markLoaded(ts = now()) {
    pageLoadStamp = ts
  }

  function markDomReady(ts = now()) {
    domReadyStamp = ts
  }

  function resetSettle() {
    hydratedAt = 0
    if (doc) {
      settledDocuments.delete(doc)
    }
  }

  function canInject(host: any = null): boolean {
    if (doc && settledDocuments.has(doc)) {
      return true
    }
    if (isDocumentHydrating(win, doc) || (host && isHostHydrating(host, win, doc))) {
      hydratedAt = 0
      return false
    }

    const t = now()
    const loadReady =
      pageLoadStamp === 0 ||
      (pageLoadStamp > 0 && t - pageLoadStamp >= postLoadWaitMs) ||
      (domReadyStamp > 0 && t - domReadyStamp >= loadFallbackMs)

    if (!loadReady) {
      hydratedAt = 0
      return false
    }

    if (hydratedAt === 0) {
      hydratedAt = t
      return false
    }

    const ready = t - hydratedAt >= settleMs
    if (ready && doc && !host) {
      settledDocuments.add(doc)
    }
    return ready
  }

  function whenReady(callback: () => void, pollMs = 200): () => void {
    let done = false
    if (canInject()) {
      done = true
      callback()
      return () => {
        done = true
      }
    }

    let timer: ReturnType<typeof setInterval> | null = null

    const check = () => {
      if (done) {
        return
      }
      if (canInject()) {
        done = true
        if (timer !== null) {
          clearInterval(timer)
          timer = null
        }
        if (win && typeof win.removeEventListener === 'function') {
          win.removeEventListener('load', check)
        }
        callback()
      }
    }

    timer = setInterval(check, pollMs)
    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('load', check, { once: true })
    }

    return () => {
      done = true
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('load', check)
      }
    }
  }

  return {
    markLoaded,
    markDomReady,
    resetSettle,
    canInject,
    whenReady,
  }
}
