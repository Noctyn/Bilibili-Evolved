/* eslint-disable no-underscore-dangle */
import { getBiliIpOptions, pageWindow } from '../core/env'
import { passiveStore } from '../core/interceptor'
import { extractMidFromUrl, normalizeLocation } from '../core/location'
import { createIpBadge, isBadgeCurrent, removeBadge, upsertBadge } from '../ui/badge'
import { ensureShadowStyle } from '../ui/styles'
import type { SurfaceModule } from './space'

const PUB_SLOT = 'comment-pub-ip'

const patchedLitPrototypes = new WeakSet<object>()
const patchedBbConstructors = new WeakSet<object>()

let commentHooksInstalled = false
let commentHooksActive = false
let litPrototypePatched = false
let hasPendingLitFallback = false

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function injectBbCommentLocationHtml(html: string, rawLocation: unknown): string {
  if (typeof html !== 'string' || !html) {
    return html
  }
  if (html.includes(`data-bili-ip-slot="${PUB_SLOT}"`)) {
    return html
  }
  const loc = normalizeLocation(rawLocation)
  if (!loc) {
    return html
  }

  const safeLoc = escapeHtml(loc)
  const badgeHtml = `<span class="bili-ip-badge bili-ip-badge--publish" data-bili-ip-kind="publish" data-bili-ip-slot="${PUB_SLOT}" title="IP属地：${safeLoc}">IP属地：${safeLoc}</span>`

  if (/<span class="reply-time">[\s\S]*?<\/span>/.test(html)) {
    return html.replace(/(<span class="reply-time">[\s\S]*?<\/span>)/, `$1${badgeHtml}`)
  }
  if (/<span class="time">[\s\S]*?<\/span>/.test(html)) {
    return html.replace(/(<span class="time">[\s\S]*?<\/span>)/, `$1${badgeHtml}`)
  }
  return html
}

function getLitDataLocation(el: any): string {
  const candidates = [el?.data, el?.__data, el?._data]
  for (const d of candidates) {
    const loc = normalizeLocation(d?.reply_control?.location)
    if (loc) {
      return loc
    }
  }
  return ''
}

function getLitDataMeta(rendererEl: any) {
  const d = rendererEl?.data || rendererEl?.__data || rendererEl?._data
  if (!d) {
    return { rpid: '', mid: '', text: '', timeText: '' }
  }
  return {
    rpid: d.rpid_str || (d.rpid ? String(d.rpid) : ''),
    mid: d.mid ? String(d.mid) : '',
    text: d.content?.message || '',
    timeText: d.reply_control?.time_desc || '',
  }
}

function getVueReplyLocation(itemEl: any): string {
  try {
    const nodes = [itemEl, itemEl?.wrappedJSObject]
    for (const node of nodes) {
      if (!node || typeof node !== 'object') {
        continue
      }
      let vueEntries: any[] = []
      if (Array.isArray(node.__vue__)) {
        vueEntries = node.__vue__
      } else if (node.__vue__) {
        vueEntries = [node.__vue__]
      }
      for (const v of vueEntries) {
        const props = v?.vnode?.props || v?.$props || v?.props
        const loc = normalizeLocation(
          props?.subReply?.reply_control?.location || props?.reply?.reply_control?.location,
        )
        if (loc) {
          return loc
        }
      }
      const pc = node.__vueParentComponent
      if (pc?.props) {
        const loc = normalizeLocation(
          pc.props.subReply?.reply_control?.location || pc.props.reply?.reply_control?.location,
        )
        if (loc) {
          return loc
        }
      }
    }
  } catch {
    // ignore cross-realm Vue access errors
  }
  return ''
}

function updateLitActionButtons(actionsEl: any) {
  const sr: ShadowRoot | null = actionsEl?.shadowRoot || null
  if (!sr) {
    return
  }
  const pubdate = sr.querySelector('#pubdate')
  if (!pubdate) {
    return
  }
  if (!commentHooksActive || !getBiliIpOptions().enableComments) {
    removeBadge(sr, PUB_SLOT)
    return
  }
  let loc = getLitDataLocation(actionsEl)
  if (!loc) {
    const litMeta = getLitDataMeta(actionsEl)
    if (litMeta.rpid || litMeta.mid) {
      loc = passiveStore.lookupReplyLocation(litMeta)
    }
  }
  if (!loc) {
    hasPendingLitFallback = true
    return
  }
  const label = `IP属地：${loc}`
  if (isBadgeCurrent(pubdate, PUB_SLOT, 'publish', label, { mode: 'after' })) {
    return
  }
  ensureShadowStyle(sr, 'comment')
  const badge = createIpBadge({
    kind: 'publish',
    location: loc,
    surface: 'inline',
    tooltip: label,
  })
  const ok = upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after', shadowVariant: 'comment' })
  if (!ok) {
    hasPendingLitFallback = true
  }
}

function patchLitActionButtonsClass(ctor: any) {
  const proto = ctor?.prototype
  if (!proto || typeof proto.update !== 'function' || patchedLitPrototypes.has(proto)) {
    return ctor
  }
  patchedLitPrototypes.add(proto)
  litPrototypePatched = true
  const origUpdate = proto.update
  proto.update = function patchedUpdate(...args: any[]) {
    const res = origUpdate.apply(this, args)
    try {
      updateLitActionButtons(this)
    } catch {
      // keep host comment component resilient
    }
    return res
  }
  return ctor
}

function wrapBbReplyMethod(proto: any, method: string) {
  const orig = proto[method]
  if (typeof orig !== 'function') {
    return
  }
  proto[method] = function patchedCreateReply(item: any, ...rest: any[]) {
    const html = orig.call(this, item, ...rest)
    if (!commentHooksActive || !getBiliIpOptions().enableComments) {
      return html
    }
    try {
      return injectBbCommentLocationHtml(html, item?.reply_control?.location)
    } catch {
      return html
    }
  }
}

function patchBbCommentClass(bbCommentCtor: any) {
  const proto = bbCommentCtor?.prototype
  if (!proto || patchedBbConstructors.has(bbCommentCtor)) {
    return
  }
  patchedBbConstructors.add(bbCommentCtor)
  wrapBbReplyMethod(proto, '_createListCon')
  wrapBbReplyMethod(proto, '_createSubReplyItem')
}

export function setCommentHooksActive(flag: boolean) {
  commentHooksActive = Boolean(flag)
}

export function installCommentHooks() {
  if (commentHooksInstalled || !pageWindow) {
    return
  }
  commentHooksInstalled = true

  try {
    const ce = pageWindow.customElements
    if (ce && typeof ce.define === 'function') {
      const existing =
        typeof ce.get === 'function' ? ce.get('bili-comment-action-buttons-renderer') : null
      if (existing) {
        patchLitActionButtonsClass(existing)
      } else {
        const origDefine = ce.define.bind(ce)
        ce.define = function patchedDefine(name: string, ctor: any, options?: any) {
          if (name === 'bili-comment-action-buttons-renderer' && typeof ctor === 'function') {
            try {
              patchLitActionButtonsClass(ctor)
            } catch {
              // fallback to unpatched ctor
            }
          }
          return origDefine(name, ctor, options)
        }
      }
    }
  } catch {
    // ignore environments with non-configurable customElements
  }

  try {
    if (pageWindow.bbComment) {
      patchBbCommentClass(pageWindow.bbComment)
    } else {
      let currentBbComment: any
      Object.defineProperty(pageWindow, 'bbComment', {
        configurable: true,
        get() {
          return currentBbComment
        },
        set(val: any) {
          currentBbComment = val
          if (val) {
            try {
              patchBbCommentClass(val)
            } catch {
              // ignore patch error
            }
          }
        },
      })
    }
  } catch {
    // ignore non-configurable window.bbComment
  }
}

function extractRendererDomMeta(rendererEl: Element) {
  const sr = rendererEl.shadowRoot
  if (!sr) {
    return { mid: '', text: '', timeText: '' }
  }
  const userInfo = sr.querySelector('bili-comment-user-info')
  const userNameEl = userInfo?.shadowRoot?.querySelector('#user-name')
  const mid =
    userNameEl?.getAttribute('data-user-profile-id') ||
    extractMidFromUrl(userNameEl?.querySelector('a')?.getAttribute('href') || '') ||
    ''

  let text = ''
  const richText = sr.querySelector('bili-rich-text')
  if (richText?.shadowRoot) {
    text = richText.shadowRoot.textContent || ''
  } else if (richText) {
    text = richText.textContent || ''
  }

  const actions = sr.querySelector('bili-comment-action-buttons-renderer')
  const pubdateEl = actions?.shadowRoot?.querySelector('#pubdate')
  const timeText = pubdateEl ? pubdateEl.textContent?.trim() || '' : ''

  return { mid, text, timeText }
}

export function initCommentsModule(): SurfaceModule {
  let scheduled = false
  let pendingForceScan = false
  let scanTimer: ReturnType<typeof setTimeout> | null = null
  let destroyed = false
  let observedRoots = new WeakSet<Node>()
  const observers = new Set<MutationObserver>()

  let refreshRef: ((opts?: { force?: boolean }) => void) | null = null

  function scheduleScan(force = false) {
    if (destroyed) {
      return
    }
    if (force) {
      pendingForceScan = true
    }
    if (scheduled) {
      return
    }
    scheduled = true
    scanTimer = setTimeout(() => {
      scanTimer = null
      scheduled = false
      const useForce = pendingForceScan
      pendingForceScan = false
      if (!destroyed && refreshRef) {
        refreshRef({ force: useForce })
      }
    }, 120)
  }

  function observeRoot(root: Node | null | undefined) {
    if (destroyed || !root || observedRoots.has(root)) {
      return
    }
    observedRoots.add(root)
    const mo = new MutationObserver(() => {
      scheduleScan(false)
    })
    mo.observe(root, { childList: true, subtree: true })
    observers.add(mo)
  }

  function processCommentRenderer(rendererEl: Element, enabled: boolean) {
    const sr = rendererEl.shadowRoot
    if (!sr) {
      return
    }
    if (!litPrototypePatched) {
      observeRoot(sr)
    }

    const actions = sr.querySelector('bili-comment-action-buttons-renderer')
    if (actions && actions.shadowRoot) {
      if (!litPrototypePatched) {
        observeRoot(actions.shadowRoot)
      }
      const pubdate = actions.shadowRoot.querySelector('#pubdate')
      if (!pubdate) {
        return
      }
      if (!enabled) {
        removeBadge(actions.shadowRoot, PUB_SLOT)
        return
      }
      let loc = getLitDataLocation(actions) || getLitDataLocation(rendererEl)
      if (!loc) {
        const actionsMeta = getLitDataMeta(actions)
        const litMeta = actionsMeta.rpid ? actionsMeta : getLitDataMeta(rendererEl)
        const domMeta = extractRendererDomMeta(rendererEl)
        loc = passiveStore.lookupReplyLocation({
          rpid: litMeta.rpid || rendererEl.getAttribute('data-id') || '',
          mid: litMeta.mid || domMeta.mid,
          text: litMeta.text || domMeta.text,
          timeText: litMeta.timeText || domMeta.timeText,
        })
      }
      if (loc) {
        const label = `IP属地：${loc}`
        if (isBadgeCurrent(pubdate, PUB_SLOT, 'publish', label, { mode: 'after' })) {
          return
        }
        ensureShadowStyle(actions.shadowRoot, 'comment')
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: label,
        })
        upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after', shadowVariant: 'comment' })
      }
    }
  }

  function scanLegacyItems(root: Document | ShadowRoot | Element, enabled: boolean) {
    const legacyItems = root.querySelectorAll('.reply-item, .sub-reply-item, .list-item')
    for (const item of legacyItems) {
      const timeEl = item.querySelector(
        '.reply-time, .sub-reply-time, .info > .time, .reply-info > .time, .sub-reply-info > .time',
      )
      if (!timeEl) {
        continue
      }
      if (!enabled) {
        removeBadge(item, PUB_SLOT)
        continue
      }
      let loc = getVueReplyLocation(item)
      if (!loc) {
        const rpid = item.getAttribute('data-id') || ''
        const userLink = item.querySelector('.user-name, .sub-user-name, .user .name')
        const mid =
          userLink?.getAttribute('data-user-id') ||
          userLink?.getAttribute('data-usercard-mid') ||
          extractMidFromUrl(userLink?.getAttribute('href') || '') ||
          ''
        const msgEl = item.querySelector('.reply-content, .sub-reply-content, .text, .text-con')
        loc = passiveStore.lookupReplyLocation({
          rpid,
          mid,
          text: msgEl?.textContent || '',
          timeText: timeEl.textContent || '',
        })
      }
      if (loc) {
        const label = `IP属地：${loc}`
        if (isBadgeCurrent(timeEl, PUB_SLOT, 'publish', label, { mode: 'after' })) {
          continue
        }
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: label,
        })
        upsertBadge(timeEl, PUB_SLOT, badge, { mode: 'after' })
      }
    }
  }

  function scanShadowTree(root: Document | ShadowRoot | Element, enabled: boolean) {
    if (destroyed || !root) {
      return
    }
    if (!litPrototypePatched) {
      observeRoot(root)
    }

    const hosts = root.querySelectorAll('bili-comments')
    for (const h of hosts) {
      if (h.shadowRoot) {
        scanShadowTree(h.shadowRoot, enabled)
      }
    }

    const threads = root.querySelectorAll('bili-comment-thread-renderer')
    for (const t of threads) {
      if (t.shadowRoot) {
        scanShadowTree(t.shadowRoot, enabled)
      }
    }

    const repliesBoxes = root.querySelectorAll('bili-comment-replies-renderer')
    for (const rb of repliesBoxes) {
      if (rb.shadowRoot) {
        scanShadowTree(rb.shadowRoot, enabled)
      }
    }

    const renderers = root.querySelectorAll('bili-comment-renderer, bili-comment-reply-renderer')
    for (const r of renderers) {
      processCommentRenderer(r, enabled)
    }

    scanLegacyItems(root, enabled)
  }

  function refresh({ force = false }: { force?: boolean } = {}) {
    if (destroyed) {
      return
    }
    const enabled = getBiliIpOptions().enableComments
    if (force || !litPrototypePatched || hasPendingLitFallback) {
      hasPendingLitFallback = false
      scanShadowTree(document, enabled)
      return
    }
    scanLegacyItems(document, enabled)
  }

  refreshRef = refresh

  const unsub = passiveStore.onUpdate(kind => {
    if (!destroyed && kind === 'reply') {
      if (
        !litPrototypePatched ||
        hasPendingLitFallback ||
        document.querySelector('.reply-item, .sub-reply-item, .list-item')
      ) {
        scheduleScan(hasPendingLitFallback)
      }
    }
  })

  return {
    refresh,
    destroy: () => {
      destroyed = true
      if (scanTimer !== null) {
        clearTimeout(scanTimer)
        scanTimer = null
      }
      scheduled = false
      pendingForceScan = false
      for (const mo of observers) {
        mo.disconnect()
      }
      observers.clear()
      observedRoots = new WeakSet<Node>()
      unsub()
    },
  }
}
