/* eslint-disable no-underscore-dangle */
import { getBiliIpOptions } from '../core/env'
import { passiveStore } from '../core/interceptor'
import { extractMidFromUrl, normalizeLocation } from '../core/location'
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge'
import { ensureShadowStyle } from '../ui/styles'
import type { SurfaceModule } from './space'

const PUB_SLOT = 'comment-pub-ip'

function getLitDataLocation(rendererEl: any): string {
  const candidates = [rendererEl?.data, rendererEl?.__data, rendererEl?._data]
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
  let scanTimer: ReturnType<typeof setTimeout> | null = null
  let destroyed = false
  let observedRoots = new WeakSet<Node>()
  const observers = new Set<MutationObserver>()

  let scanRef: ((root: Document | ShadowRoot | Element, enabled: boolean) => void) | null = null

  function scheduleScan() {
    if (destroyed || scheduled) {
      return
    }
    scheduled = true
    scanTimer = setTimeout(() => {
      scanTimer = null
      scheduled = false
      if (!destroyed && scanRef) {
        scanRef(document, getBiliIpOptions().enableComments)
      }
    }, 120)
  }

  function observeRoot(root: Node | null | undefined) {
    if (destroyed || !root || observedRoots.has(root)) {
      return
    }
    observedRoots.add(root)
    if (root instanceof ShadowRoot) {
      ensureShadowStyle(root)
    }
    const mo = new MutationObserver(() => {
      scheduleScan()
    })
    mo.observe(root, { childList: true, subtree: true })
    observers.add(mo)
  }

  function processCommentRenderer(rendererEl: Element, enabled: boolean) {
    const sr = rendererEl.shadowRoot
    if (!sr) {
      return
    }
    observeRoot(sr)

    const actions = sr.querySelector('bili-comment-action-buttons-renderer')
    if (actions && actions.shadowRoot) {
      observeRoot(actions.shadowRoot)
      const pubdate = actions.shadowRoot.querySelector('#pubdate')
      if (!pubdate) {
        return
      }
      if (!enabled) {
        removeBadge(actions.shadowRoot, PUB_SLOT)
        return
      }
      let loc = getLitDataLocation(rendererEl)
      if (!loc) {
        const litMeta = getLitDataMeta(rendererEl)
        const domMeta = extractRendererDomMeta(rendererEl)
        loc = passiveStore.lookupReplyLocation({
          rpid: litMeta.rpid || rendererEl.getAttribute('data-id') || '',
          mid: litMeta.mid || domMeta.mid,
          text: litMeta.text || domMeta.text,
          timeText: litMeta.timeText || domMeta.timeText,
        })
      }
      if (loc) {
        ensureShadowStyle(actions.shadowRoot)
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: `IP属地：${loc}`,
        })
        upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after' })
      }
    }
  }

  function scanShadowTree(root: Document | ShadowRoot | Element, enabled: boolean) {
    if (destroyed || !root) {
      return
    }
    observeRoot(root)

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

    const legacyItems = root.querySelectorAll('.reply-item, .sub-reply-item')
    for (const item of legacyItems) {
      const timeEl = item.querySelector('.reply-time, .sub-reply-time')
      if (!timeEl) {
        continue
      }
      if (!enabled) {
        removeBadge(item, PUB_SLOT)
        continue
      }
      const rpid = item.getAttribute('data-id') || ''
      const userLink = item.querySelector('.user-name, .sub-user-name')
      const mid =
        userLink?.getAttribute('data-user-id') ||
        extractMidFromUrl(userLink?.getAttribute('href') || '') ||
        ''
      const msgEl = item.querySelector('.reply-content, .sub-reply-content')
      const loc = passiveStore.lookupReplyLocation({
        rpid,
        mid,
        text: msgEl?.textContent || '',
        timeText: timeEl.textContent || '',
      })
      if (loc) {
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: `IP属地：${loc}`,
        })
        upsertBadge(timeEl, PUB_SLOT, badge, { mode: 'after' })
      }
    }
  }

  scanRef = scanShadowTree

  const unsub = passiveStore.onUpdate(kind => {
    if (!destroyed && kind === 'reply') {
      scheduleScan()
    }
  })

  function refresh() {
    if (destroyed) {
      return
    }
    scanShadowTree(document, getBiliIpOptions().enableComments)
  }

  return {
    refresh,
    destroy: () => {
      destroyed = true
      if (scanTimer !== null) {
        clearTimeout(scanTimer)
        scanTimer = null
      }
      scheduled = false
      for (const mo of observers) {
        mo.disconnect()
      }
      observers.clear()
      observedRoots = new WeakSet<Node>()
      unsub()
    },
  }
}
