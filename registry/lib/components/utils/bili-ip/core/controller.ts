import { initCommentsModule, installCommentHooks, setCommentHooksActive } from '../modules/comments'
import { initDynamicModule } from '../modules/dynamic'
import { initHoverCardModule } from '../modules/hoverCard'
import { initSpaceModule, SurfaceModule } from '../modules/space'
import { initVideoModule } from '../modules/video'
import { closeSettingsModal, openSettingsModal } from '../ui/settingsModal'
import { injectGlobalStyle, removeGlobalStyle } from '../ui/styles'
import { pageWindow } from './env'
import { createHydrationGate, HydrationGate, isDocumentHydrating } from './hydration'
import { installInterceptor, setInterceptorActive } from './interceptor'

const HOVER_CARD_FAST_SELECTOR =
  'bili-user-profile, .bili-user-profile, .user-card-m-exp, .user-card-m, .avatar-panel-popover'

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
let modules: SurfaceModule[] = []
let hoverCardMod: SurfaceModule | null = null
let rootObserver: MutationObserver | null = null
let refreshScheduled = false
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let postMountTimer: ReturnType<typeof setTimeout> | null = null
let routeSettleTimer: ReturnType<typeof setTimeout> | null = null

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

export function refreshAll() {
  if (!active || !domBootstrapped || isDocumentHydrating(pageWindow, document)) {
    return
  }
  for (const mod of modules) {
    try {
      mod.refresh()
    } catch {
      // keep other modules resilient
    }
  }
}

function scheduleRefresh(delay = 150) {
  if (!active || !domBootstrapped || refreshScheduled) {
    return
  }
  refreshScheduled = true
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    refreshScheduled = false
    refreshAll()
  }, delay)
}

export function openSettings() {
  injectGlobalStyle()
  openSettingsModal({
    onChanged: () => {
      refreshAll()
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
      if (!active || !domBootstrapped) {
        return
      }
      hydrationGate?.resetSettle()
      scheduleRefresh(250)
      if (routeSettleTimer !== null) {
        clearTimeout(routeSettleTimer)
      }
      routeSettleTimer = setTimeout(() => {
        routeSettleTimer = null
        scheduleRefresh(150)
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
  hoverCardMod = initHoverCardModule(ctx)
  modules = [
    initSpaceModule(ctx),
    hoverCardMod,
    initCommentsModule(),
    initVideoModule(),
    initDynamicModule(),
  ]

  installSpaRouteHooks()

  const rootTarget = document.body || document.documentElement
  if (rootTarget) {
    rootObserver = new MutationObserver(records => {
      if (!active) {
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

  refreshAll()
  postMountTimer = setTimeout(() => {
    postMountTimer = null
    scheduleRefresh(150)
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
  if (active) {
    refreshAll()
    return
  }
  active = true
  installInterceptor()
  setInterceptorActive(true)
  installCommentHooks()
  setCommentHooksActive(true)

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

  cancelGateWait?.()
  cancelGateWait = null

  if (refreshTimer !== null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
  refreshScheduled = false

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

  for (const mod of modules) {
    try {
      mod.destroy()
    } catch {
      // ignore teardown errors
    }
  }
  modules = []
  hoverCardMod = null

  closeSettingsModal()
  if (typeof document !== 'undefined') {
    removeInjectedDomInTree(document)
  }
  removeGlobalStyle()
}
