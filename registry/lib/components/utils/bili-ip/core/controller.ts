import { initCommentsModule, installCommentHooks, setCommentHooksActive } from '../modules/comments'
import { initDynamicModule } from '../modules/dynamic'
import { initHoverCardModule } from '../modules/hoverCard'
import { initSpaceModule, SurfaceModule } from '../modules/space'
import { initVideoModule } from '../modules/video'
import { closeSettingsModal, openSettingsModal } from '../ui/settingsModal'
import { injectGlobalStyle, removeGlobalStyle } from '../ui/styles'
import { fetchArticlePublishIp, fetchHomeIp, fetchVideoPublishIp } from './api'
import { sharedCache } from './cache'
import { getBiliIpOptions, invalidateBiliIpOptionsCache, pageWindow } from './env'
import { createHydrationGate, HydrationGate, isDocumentHydrating } from './hydration'
import { installInterceptor, passiveStore, setInterceptorActive } from './interceptor'
import { extractBvid } from './location'

const HOVER_CARD_FAST_SELECTOR =
  'bili-user-profile, .bili-user-profile, .user-card-m-exp, .user-card-m, .avatar-panel-popover'

const NOISY_MUTATION_SELECTOR =
  '#bilibili-player, .bpx-player-container, .bpx-player-row-dm-wrap, .bili-danmaku-x-dm, [data-bili-ip-slot]'

const SHADOW_CLEANUP_SELECTORS = [
  'bili-comments',
  'bili-comment-thread-renderer',
  'bili-comment-replies-renderer',
  'bili-comment-renderer',
  'bili-comment-reply-renderer',
  'bili-comment-action-buttons-renderer',
  'bili-user-profile',
].join(', ')

let active = false
let domBootstrapped = false
let spaHooksInstalled = false
let hydrationGate: HydrationGate | null = null
let cancelGateWait: (() => void) | null = null
let spaceMod: SurfaceModule | null = null
let hoverCardMod: SurfaceModule | null = null
let commentsMod: SurfaceModule | null = null
let videoMod: SurfaceModule | null = null
let dynamicMod: SurfaceModule | null = null
let rootObserver: MutationObserver | null = null
let refreshScheduled = false
let pendingForceRefresh = false
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let postMountTimer: ReturnType<typeof setTimeout> | null = null
let routeSettleTimer: ReturnType<typeof setTimeout> | null = null

function prefetchCurrentPageIp() {
  if (typeof location === 'undefined') {
    return
  }
  try {
    const opts = getBiliIpOptions()
    const host = location.hostname
    const path = location.pathname

    if (host.startsWith('space.bilibili.com')) {
      if (opts.enableSpace && opts.accessKey) {
        const m = path.match(/^\/(\d+)/)
        if (m) {
          fetchHomeIp(m[1]).catch(() => undefined)
        }
      }
      return
    }

    if (host === 'www.bilibili.com') {
      if (opts.enableVideo && /^\/(video|list|bangumi\/play|cheese\/play|festival)\//.test(path)) {
        const bvid = extractBvid(path) || extractBvid(location.href)
        if (bvid) {
          fetchVideoPublishIp({ bvid }).catch(() => undefined)
        }
        return
      }
      if (opts.enableDynamic) {
        const cvMatch = path.match(/^\/read\/cv(\d+)/i)
        if (cvMatch) {
          fetchArticlePublishIp(cvMatch[1]).catch(() => undefined)
        }
      }
    }
  } catch {
    // never block page startup
  }
}

function getActiveModules(): SurfaceModule[] {
  const host = typeof location !== 'undefined' ? location.hostname : ''
  const path = typeof location !== 'undefined' ? location.pathname : ''
  const list: SurfaceModule[] = []

  if (host.startsWith('space.bilibili.com')) {
    if (spaceMod) {
      list.push(spaceMod)
    }
    if (dynamicMod) {
      list.push(dynamicMod)
    }
    if (commentsMod) {
      list.push(commentsMod)
    }
    return list
  }

  if (host === 't.bilibili.com') {
    if (dynamicMod) {
      list.push(dynamicMod)
    }
    if (commentsMod) {
      list.push(commentsMod)
    }
    return list
  }

  if (host === 'search.bilibili.com' || host === 'message.bilibili.com') {
    return list
  }

  if (host === 'www.bilibili.com') {
    if (videoMod && /^\/(video|list|bangumi\/play|cheese\/play|festival)\//.test(path)) {
      list.push(videoMod)
    }
    if (
      dynamicMod &&
      (path.startsWith('/opus/') || /^\/read\/cv\d+/i.test(path) || path.startsWith('/v/topic/'))
    ) {
      list.push(dynamicMod)
    }
  }

  if (commentsMod) {
    list.push(commentsMod)
  }
  return list
}

function mutationsTouchHoverCard(records: MutationRecord[]): boolean {
  if (!hoverCardMod || !Array.isArray(records)) {
    return false
  }
  for (const rec of records) {
    try {
      const { target } = rec
      if (target && target instanceof Element && target.closest?.(HOVER_CARD_FAST_SELECTOR)) {
        return true
      }
      for (const node of rec.addedNodes || []) {
        if (
          node &&
          node instanceof Element &&
          (node.matches?.(HOVER_CARD_FAST_SELECTOR) ||
            node.querySelector?.(HOVER_CARD_FAST_SELECTOR))
        ) {
          return true
        }
      }
    } catch {
      // ignore detached node selector errors
    }
  }
  return false
}

function areAllMutationsNoisy(records: MutationRecord[]): boolean {
  if (!Array.isArray(records) || records.length === 0) {
    return true
  }
  for (const rec of records) {
    try {
      const { target } = rec
      if (!target || !(target instanceof Element)) {
        return false
      }
      if (!target.closest?.(NOISY_MUTATION_SELECTOR)) {
        return false
      }
    } catch {
      return false
    }
  }
  return true
}

export function refreshAll({ force = true }: { force?: boolean } = {}) {
  if (!active || !domBootstrapped || isDocumentHydrating(pageWindow, document)) {
    return
  }
  const activeModules = getActiveModules()
  if (force && hoverCardMod) {
    activeModules.push(hoverCardMod)
  }
  for (const mod of activeModules) {
    try {
      mod.refresh({ force })
    } catch {
      // keep other modules resilient
    }
  }
}

function scheduleRefresh(delay = 150, { force = false }: { force?: boolean } = {}) {
  if (!active || !domBootstrapped) {
    return
  }
  if (force) {
    pendingForceRefresh = true
  }
  if (refreshScheduled) {
    return
  }
  refreshScheduled = true
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    refreshScheduled = false
    const useForce = pendingForceRefresh
    pendingForceRefresh = false
    refreshAll({ force: useForce })
  }, delay)
}

export function openSettings() {
  injectGlobalStyle()
  openSettingsModal({
    onChanged: () => {
      invalidateBiliIpOptionsCache()
      refreshAll({ force: true })
    },
  })
}

function installSpaRouteHooks() {
  if (spaHooksInstalled || !pageWindow) {
    return
  }
  spaHooksInstalled = true
  let lastHrefKey = `${location.pathname}${location.search}`

  const onRouteMaybeChanged = () => {
    try {
      const nextKey = `${location.pathname}${location.search}`
      if (nextKey === lastHrefKey) {
        return
      }
      lastHrefKey = nextKey
      passiveStore.clearReplies()
      if (!active) {
        return
      }
      prefetchCurrentPageIp()
      if (!domBootstrapped) {
        return
      }
      hydrationGate?.resetSettle()
      scheduleRefresh(250, { force: true })
      if (routeSettleTimer !== null) {
        clearTimeout(routeSettleTimer)
      }
      routeSettleTimer = setTimeout(() => {
        routeSettleTimer = null
        hydrationGate?.canInject()
        scheduleRefresh(150, { force: true })
      }, 800)
    } catch {
      // never let script errors propagate into host router
    }
  }

  const wrapHistory = (method: 'pushState' | 'replaceState') => {
    const orig = pageWindow.history && pageWindow.history[method]
    if (typeof orig !== 'function') {
      return
    }
    pageWindow.history[method] = function patchedHistory(...args: any[]) {
      const res = orig.apply(this, args)
      onRouteMaybeChanged()
      return res
    }
  }
  wrapHistory('pushState')
  wrapHistory('replaceState')
  pageWindow.addEventListener('popstate', onRouteMaybeChanged)
  if (typeof window !== 'undefined' && 'onurlchange' in window) {
    window.addEventListener('urlchange', onRouteMaybeChanged)
  }
}

function bootstrapDom() {
  if (!active || domBootstrapped) {
    return
  }
  domBootstrapped = true

  injectGlobalStyle()

  const ctx = { openSettings }
  spaceMod = initSpaceModule(ctx)
  hoverCardMod = initHoverCardModule(ctx)
  commentsMod = initCommentsModule()
  videoMod = initVideoModule()
  dynamicMod = initDynamicModule()

  installSpaRouteHooks()

  const rootTarget = document.body || document.documentElement
  if (rootTarget) {
    rootObserver = new MutationObserver(records => {
      if (!active || areAllMutationsNoisy(records)) {
        return
      }
      if (mutationsTouchHoverCard(records) && !isDocumentHydrating(pageWindow, document)) {
        try {
          hoverCardMod?.refresh()
        } catch {
          // keep observer resilient
        }
      }
      scheduleRefresh()
    })
    rootObserver.observe(rootTarget, { childList: true, subtree: true })
  }

  refreshAll({ force: true })
  postMountTimer = setTimeout(() => {
    postMountTimer = null
    scheduleRefresh(150, { force: true })
  }, 800)
}

function removeInjectedDomInTree(root: Document | ShadowRoot | Element) {
  const badges = root.querySelectorAll('[data-bili-ip-slot]')
  for (const el of badges) {
    el.remove()
  }
  const marked = root.querySelectorAll(
    '[data-bili-ip-key], [data-bili-ip-sig], [data-bili-ip-pub-key]',
  )
  for (const node of marked) {
    const el = node as HTMLElement
    delete el.dataset.biliIpKey
    delete el.dataset.biliIpSig
    delete el.dataset.biliIpPubKey
  }
  const hosts = root.querySelectorAll(SHADOW_CLEANUP_SELECTORS)
  for (const h of hosts) {
    if (h.shadowRoot) {
      removeInjectedDomInTree(h.shadowRoot)
    }
  }
}

export function startBiliIp() {
  invalidateBiliIpOptionsCache()
  if (active) {
    refreshAll({ force: true })
    return
  }
  active = true
  installInterceptor()
  setInterceptorActive(true)
  installCommentHooks()
  setCommentHooksActive(true)
  prefetchCurrentPageIp()

  if (!hydrationGate) {
    hydrationGate = createHydrationGate({ win: pageWindow, doc: document })
  } else {
    hydrationGate.resetSettle()
  }

  cancelGateWait = hydrationGate.whenReady(bootstrapDom)
}

export function stopBiliIp() {
  active = false
  domBootstrapped = false
  setInterceptorActive(false)
  setCommentHooksActive(false)
  invalidateBiliIpOptionsCache()
  sharedCache.flushNow()
  hydrationGate?.resetSettle()

  cancelGateWait?.()
  cancelGateWait = null

  if (refreshTimer !== null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
  refreshScheduled = false
  pendingForceRefresh = false

  if (postMountTimer !== null) {
    clearTimeout(postMountTimer)
    postMountTimer = null
  }

  if (routeSettleTimer !== null) {
    clearTimeout(routeSettleTimer)
    routeSettleTimer = null
  }

  rootObserver?.disconnect()
  rootObserver = null

  const allMods = [spaceMod, hoverCardMod, commentsMod, videoMod, dynamicMod]
  for (const mod of allMods) {
    if (!mod) {
      continue
    }
    try {
      mod.destroy()
    } catch {
      // ignore teardown errors
    }
  }
  spaceMod = null
  hoverCardMod = null
  commentsMod = null
  videoMod = null
  dynamicMod = null

  closeSettingsModal()
  if (typeof document !== 'undefined') {
    removeInjectedDomInTree(document)
  }
  removeGlobalStyle()
}
