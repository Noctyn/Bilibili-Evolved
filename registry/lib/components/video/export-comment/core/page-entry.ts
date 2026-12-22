/* eslint-disable no-underscore-dangle */
import { urlChange } from '@/core/observer'
import { addStyle, removeStyle } from '@/core/style'
import { getExportingState, openExportPanel, subscribeExporting } from './panel-controller'
import { safeAvidToBvid } from '../utils/crypto'
import {
  formatTargetDisplay,
  getPageContext,
  getTargetTitle,
  isSamePageTarget,
  readBiliCommentsTarget,
  readLegacyCommentTarget,
  stripLocalePrefix,
} from '../utils/target'

const ENTRY_STYLE_ID = 'export-comment-page-entry'
const ENTRY_BTN_ID = 'bili-cmt-entry'
const ENTRY_STABLE_MS = 800
const ENTRY_MAX_WAIT_MS = 4000
const ENTRY_WATCHDOG_FAST_MS = 400
const ENTRY_WATCHDOG_SLOW_MS = 2000
const ENTRY_WATCHDOG_FAST_MAX = 30000

const BCE_FONT =
  '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'

const ENTRY_ICON_SVG =
  '<svg viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M7.75 4.5H20.25A4.75 4.75 0 0 1 25 9.25V14.25A4.75 4.75 0 0 1 20.25 19H10.4L5.35 23.55C4.72 24.12 3.75 23.67 3.75 22.82V9.25A4.75 4.75 0 0 1 7.75 4.5ZM13.1 8.5h1.8v4.4l2.5-2.5 1.3 1.3-4.7 4.7-4.7-4.7 1.3-1.3 2.5 2.5V8.5Z"></path></svg>'

const SIDE_ENTRY_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M7.25 4.25H16.75A4 4 0 0 1 20.75 8.25V13.25A4 4 0 0 1 16.75 17.25H9.6L5.15 20.4C4.35 20.95 3.25 20.38 3.25 19.4V8.25A4 4 0 0 1 7.25 4.25Z"></path><line x1="12" y1="7.75" x2="12" y2="13.25"></line><polyline points="9.5 11.1 12 13.6 14.5 11.1"></polyline></svg>'

const LIGHT_ENTRY_CSS = `
.bili-cmt-entry {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  color: #61666d;
  height: 100%;
  padding: 0 8px;
  border-radius: 6px;
  user-select: none;
  -webkit-user-select: none;
  white-space: nowrap;
  transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
  font-family: ${BCE_FONT};
}
.bili-cmt-entry:hover { color: var(--theme-color, #00a0d8); }
.bili-cmt-entry:active { color: var(--theme-color, #00a0d8); transform: scale(0.96); opacity: 0.85; }
.bili-cmt-entry:focus-visible { outline: 2px solid var(--theme-color, #00a0d8); outline-offset: 2px; }
.bili-cmt-entry svg { display: block; width: 24px; height: 24px; flex-shrink: 0; }
.bili-cmt-entry.bili-cmt-dark { color: #a2a7ae; }
.bili-cmt-entry.bili-cmt-dark:hover { color: var(--theme-color, #00a0d8); }
.bili-cmt-entry.is-exporting { color: var(--theme-color, #00a0d8); background: var(--theme-color-10, rgba(0, 160, 216, 0.1)); }
.bili-cmt-entry.bili-cmt-dark.is-exporting { color: var(--theme-color, #00a0d8); background: var(--theme-color-20, rgba(0, 160, 216, 0.2)); }
.bili-cmt-entry.is-exporting::after,
.bili-cmt-entry-bangumi.is-exporting::after {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--theme-color, #00a0d8);
  margin-left: 2px;
  animation: bceEntryPulse 1.4s ease-in-out infinite;
}

.bili-cmt-entry-bangumi {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: content-box;
  height: 28px;
  padding: 0 8px 12px 0;
  margin: 0;
  vertical-align: baseline;
  border-radius: 6px;
  color: #61666d;
  font-size: 14px;
  font-weight: 500;
  line-height: 28px;
  font-family: ${BCE_FONT};
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  white-space: nowrap;
  transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}
.bili-cmt-entry-bangumi:hover { color: var(--theme-color, #00a0d8); }
.bili-cmt-entry-bangumi:active { color: var(--theme-color, #00a0d8); transform: scale(0.96); opacity: 0.85; }
.bili-cmt-entry-bangumi:focus-visible { outline: 2px solid var(--theme-color, #00a0d8); outline-offset: 2px; }
.bili-cmt-entry-bangumi svg { display: block; width: 24px; height: 24px; flex-shrink: 0; }
.bili-cmt-entry-bangumi.bili-cmt-dark { color: #a2a7ae; }
.bili-cmt-entry-bangumi.bili-cmt-dark:hover { color: var(--theme-color, #00a0d8); }
.bili-cmt-entry-bangumi.is-exporting { color: var(--theme-color, #00a0d8); background: var(--theme-color-10, rgba(0, 160, 216, 0.1)); }
.bili-cmt-entry-bangumi.bili-cmt-dark.is-exporting { color: var(--theme-color, #00a0d8); background: var(--theme-color-20, rgba(0, 160, 216, 0.2)); }

.bili-cmt-entry-side {
  width: 46px;
  min-height: 42px;
  padding: 0;
  margin: 16px 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0;
  color: #9499a0;
  font-family: ${BCE_FONT};
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}
.bili-cmt-entry-side svg {
  display: block;
  width: 24px;
  height: 24px;
  color: #61666d;
  flex-shrink: 0;
  transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1);
}
.bili-cmt-entry-side .side-toolbar__action__text {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 14px;
  color: inherit;
}
.bili-cmt-entry-side:hover,
.bili-cmt-entry-side:hover svg { color: var(--theme-color, #00a0d8); }
.bili-cmt-entry-side:active { transform: scale(0.95); }
.bili-cmt-entry-side:focus-visible { outline: 2px solid var(--theme-color, #00a0d8); outline-offset: 2px; border-radius: 6px; }
.bili-cmt-entry-side.bili-cmt-dark { color: #868c95; }
.bili-cmt-entry-side.bili-cmt-dark svg { color: #a2a7ae; }
.bili-cmt-entry-side.bili-cmt-dark:hover,
.bili-cmt-entry-side.bili-cmt-dark:hover svg { color: var(--theme-color, #00a0d8); }
.bili-cmt-entry-side.is-exporting,
.bili-cmt-entry-side.is-exporting svg { color: var(--theme-color, #00a0d8); }

.bili-cmt-comment-entry {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  background: #f1f2f3;
  color: #61666d;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  font-family: ${BCE_FONT};
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  white-space: nowrap;
  transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}
.bili-cmt-comment-entry:hover { color: var(--theme-color, #00a0d8); background: var(--theme-color-10, rgba(0, 160, 216, 0.1)); }
.bili-cmt-comment-entry:active { transform: scale(0.96); }
.bili-cmt-comment-entry:focus-visible { outline: 2px solid var(--theme-color, #00a0d8); outline-offset: 2px; }
.bili-cmt-comment-entry svg { width: 15px; height: 15px; display: block; flex-shrink: 0; }
.bili-cmt-comment-entry.is-exporting { color: var(--theme-color, #00a0d8); background: var(--theme-color-10, rgba(0, 160, 216, 0.12)); }
.bili-cmt-comment-entry.bili-cmt-dark { background: #2a2c31; color: #a2a7ae; }
.bili-cmt-comment-entry.bili-cmt-dark:hover { color: var(--theme-color, #00a0d8); background: var(--theme-color-20, rgba(0, 160, 216, 0.2)); }
.bili-cmt-comment-entry.bili-cmt-dark.is-exporting { color: var(--theme-color, #00a0d8); background: var(--theme-color-20, rgba(0, 160, 216, 0.2)); }
.bili-cmt-comment-entry.bili-cmt-comment-entry-legacy { float: right; margin-left: 12px; margin-top: 4px; }

@keyframes bceEntryPulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.85); }
}
`

const BCE_SHADOW_CSS = `
.bce-comment-entry {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text2, #61666d);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  font-family: ${BCE_FONT};
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 160ms cubic-bezier(0.23, 1, 0.32, 1), background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}
.bce-comment-entry:hover {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-10, rgba(0, 160, 216, 0.1));
}
.bce-comment-entry:active { transform: scale(0.96); }
.bce-comment-entry:focus-visible { outline: 2px solid var(--theme-color, #00a0d8); outline-offset: 2px; }
.bce-comment-entry svg { width: 15px; height: 15px; display: block; flex-shrink: 0; }

.bce-comment-entry.bce-variant-ghost {
  height: 26px;
  padding: 0 8px;
  background: transparent;
  color: var(--text3, #9499a0);
  font-size: 13px;
  gap: 5px;
}
.bce-comment-entry.bce-variant-ghost:hover {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-10, rgba(0, 160, 216, 0.1));
}

.bce-comment-entry.bce-variant-compact {
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(148, 153, 160, 0.12);
  color: var(--text2, #61666d);
  font-size: 12px;
  gap: 4px;
}
.bce-comment-entry.bce-variant-compact svg { width: 13px; height: 13px; }
.bce-comment-entry.bce-variant-compact:hover {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-10, rgba(0, 160, 216, 0.1));
}

.bce-comment-entry.bce-variant-soft {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--bg2, #f1f2f3);
  color: var(--text2, #61666d);
  font-size: 13px;
  gap: 5px;
}
.bce-comment-entry.bce-variant-soft:hover {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-10, rgba(0, 160, 216, 0.1));
}

.bce-comment-entry.is-exporting {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-10, rgba(0, 160, 216, 0.12));
}

.bce-comment-entry.bce-dark { color: #a2a7ae; }
.bce-comment-entry.bce-dark.bce-variant-ghost { color: #868c95; background: transparent; }
.bce-comment-entry.bce-dark.bce-variant-compact { background: rgba(255, 255, 255, 0.08); color: #a2a7ae; }
.bce-comment-entry.bce-dark.bce-variant-soft { background: #2a2c31; color: #a2a7ae; }
.bce-comment-entry.bce-dark:hover {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-20, rgba(0, 160, 216, 0.2));
}
.bce-comment-entry.bce-dark.is-exporting {
  color: var(--theme-color, #00a0d8);
  background: var(--theme-color-20, rgba(0, 160, 216, 0.2));
}
`

const VIDEO_ENTRY_HOSTS = [
  '.video-toolbar-container-main .video-toolbar-left-main',
  '.video-toolbar-container .video-toolbar-left-main',
  '.video-toolbar-left-main',
  '.video-toolbar-left',
  '.video-toolbar',
]

const BANGUMI_ENTRY_HOSTS = ['.toolbar .toolbar-left', '.toolbar-left']
const SIDE_TOOLBAR_ENTRY_HOSTS = ['.side-toolbar__box']

const hostGlobal = (): Window & typeof globalThis => globalThis as Window & typeof globalThis

function isColorDark(bgColor: string): boolean | null {
  if (!bgColor || bgColor === 'transparent') {
    return null
  }
  const match = bgColor.match(
    /rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?/i,
  )
  if (!match) {
    return null
  }
  const alpha = match[4] !== undefined ? Number(match[4]) : 1
  if (Number.isFinite(alpha) && alpha === 0) {
    return null
  }
  const lum = (Number(match[1]) * 299 + Number(match[2]) * 587 + Number(match[3]) * 114) / 1000
  return lum < 128
}

function isPageDark(): boolean {
  if (typeof document === 'undefined') {
    return false
  }
  const html = document.documentElement
  const { body } = document
  if (
    html &&
    (html.classList.contains('dark') ||
      html.classList.contains('bili_dark') ||
      html.classList.contains('bili-dark') ||
      html.getAttribute('data-dark') === 'true')
  ) {
    return true
  }
  if (
    body &&
    (body.classList.contains('dark') ||
      body.classList.contains('integrated-dark') ||
      body.classList.contains('bili_dark') ||
      body.classList.contains('bili-dark'))
  ) {
    return true
  }
  const win = hostGlobal()
  for (const el of [body, html]) {
    if (!el) {
      continue
    }
    const bgDark = isColorDark(win.getComputedStyle(el).backgroundColor)
    if (bgDark !== null) {
      return bgDark
    }
  }
  return false
}

function isDynamicDetailRoute(): boolean {
  const pathname = stripLocalePrefix(window.location.pathname || '')
  const hostname = window.location.hostname || ''
  return (
    /^\/opus\//.test(pathname) ||
    (/^t\.bilibili\.com$/.test(hostname) && /^\/(?:h5\/dynamic\/detail\/)?\d+/.test(pathname))
  )
}

function isHostHydrating(host: Element | null): boolean {
  if (!host) {
    return true
  }
  let node: Node | null = host
  while (node) {
    if (node instanceof Element && node.getAttribute('data-server-rendered') !== null) {
      return true
    }
    node = node.parentNode
  }
  const app = document.getElementById('app') as any
  if (
    app &&
    typeof app.getAttribute === 'function' &&
    app.getAttribute('data-server-rendered') !== null
  ) {
    return true
  }
  const hostWin = (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window) as any
  const state = hostWin.__INITIAL_STATE__
  const isDeferredSsr = Boolean(
    state && Array.isArray(state.insertScripts) && state.insertScripts.length > 0,
  )
  if (isDeferredSsr && app) {
    if (app.__vue__ || app.__vue_app__) {
      return false
    }
    let cursor: Node | null = host
    while (cursor) {
      const cAny = cursor as any
      if (cAny.__vue__ || cAny.__vue_app__ || cAny.__vueParentComponent) {
        return false
      }
      cursor = cursor.parentNode
    }
    return true
  }
  return false
}

function hasChildAttr(parent: Element, attr: string, val: string): boolean {
  return Array.from(parent.children).some(child => child.getAttribute(attr) === val)
}

function getAllCommentEntryButtons(): Element[] {
  const list: Element[] = []
  document.querySelectorAll('[data-bce-comment-entry="1"]').forEach(el => list.push(el))
  document.querySelectorAll('bili-comments').forEach(bc => {
    const hdr = bc.shadowRoot?.querySelector('bili-comments-header-renderer')
    const navbar = hdr?.shadowRoot?.querySelector('#navbar')
    if (!navbar) {
      return
    }
    Array.from(navbar.children).forEach(child => {
      if (child.getAttribute('data-bce-comment-entry') === '1') {
        list.push(child)
      }
    })
  })
  return list
}

function getCommentEntryVariant(bc: Element): 'compact' | 'ghost' | 'soft' {
  if (bc.closest('.bili-dyn-item')) {
    return 'compact'
  }
  const pathname = stripLocalePrefix(window.location.pathname || '')
  if (
    /^\/(?:video|list|medialist\/play)\//.test(pathname) ||
    /^\/bangumi\/play\//.test(pathname) ||
    isDynamicDetailRoute() ||
    document.getElementById(ENTRY_BTN_ID)
  ) {
    return 'ghost'
  }
  return 'soft'
}

class PageEntryManager {
  private active = false
  private hooksInstalled = false
  private pageLoadStamp = document.readyState === 'complete' ? 0 : -1
  private hostSeenAt = 0
  private hostQuietAt = 0
  private observedHost: Element | null = null
  private hostObserver: MutationObserver | null = null
  private themeObserver: MutationObserver | null = null
  private injectTimer: number | null = null
  private watchdogTimer: number | null = null
  private watchdogFast = true
  private watchdogDeadline = 0
  private commentScanTimer: number | null = null
  private commentClickTimer: number | null = null
  private unsubscribeExporting: (() => void) | null = null
  private lastRouteHref = ''

  private onLoad = () => {
    if (this.pageLoadStamp < 0) {
      this.pageLoadStamp = Date.now()
    }
  }

  private onDocumentClick = (e: Event) => {
    if (!this.active) {
      return
    }
    const target = e.target as Element | null
    if (!target?.closest) {
      return
    }
    if (
      target.closest(
        '.bili-dyn-action, [data-type="comment"], .comment-btn, .reply-btn, .comment-tab, .nav-tab__item, .n-dynamic',
      )
    ) {
      const win = hostGlobal()
      if (this.commentClickTimer) {
        win.clearTimeout(this.commentClickTimer)
      }
      this.commentClickTimer = win.setTimeout(() => {
        this.commentClickTimer = null
        if (this.active) {
          this.scanCommentSectionEntries()
        }
      }, 450)
    }
  }

  constructor() {
    if (this.pageLoadStamp < 0 && typeof window !== 'undefined') {
      const win = hostGlobal()
      win.addEventListener('load', this.onLoad, { once: true })
      // 部分页面（如 manga.bilibili.com）因慢速子资源长期停留在 interactive，
      // 3 秒后兜底放行，仍受 isHostHydrating() 硬门禁保护。
      win.setTimeout(this.onLoad, 3000)
    }
  }

  start() {
    if (this.active) {
      return
    }
    this.active = true
    addStyle(LIGHT_ENTRY_CSS, ENTRY_STYLE_ID)
    this.installOneTimeHooks()
    this.unsubscribeExporting = subscribeExporting(exporting => {
      this.syncExportingState(exporting)
    })
    this.watchThemeChanges()
    this.lastRouteHref = window.location.href
    this.scheduleInject(300)
    this.startEntryWatchdog()
    this.startCommentScanner()
    this.scanCommentSectionEntries()
  }

  stop() {
    if (!this.active) {
      return
    }
    this.active = false
    this.stopEntryWatchdog()
    this.stopCommentScanner()
    if (this.injectTimer) {
      hostGlobal().clearTimeout(this.injectTimer)
      this.injectTimer = null
    }
    this.resetEntryState()
    if (this.themeObserver) {
      this.themeObserver.disconnect()
      this.themeObserver = null
    }
    if (this.unsubscribeExporting) {
      this.unsubscribeExporting()
      this.unsubscribeExporting = null
    }
    document.removeEventListener('click', this.onDocumentClick, true)
    this.removeEntry()
    this.removeCommentEntries()
    removeStyle(ENTRY_STYLE_ID)
  }

  private installOneTimeHooks() {
    document.addEventListener('click', this.onDocumentClick, true)
    if (this.hooksInstalled) {
      return
    }
    this.hooksInstalled = true

    urlChange(() => {
      if (!this.active) {
        return
      }
      if (window.location.href === this.lastRouteHref) {
        return
      }
      this.lastRouteHref = window.location.href
      this.removeEntry()
      this.resetEntryState()
      this.scheduleInject(500)
      this.startEntryWatchdog()
      this.scanCommentSectionEntries()
    })
  }

  private syncDarkTheme() {
    const dark = isPageDark()
    const toolbarBtn = document.getElementById(ENTRY_BTN_ID)
    if (toolbarBtn) {
      toolbarBtn.classList.toggle('bili-cmt-dark', dark)
    }
    for (const cbtn of getAllCommentEntryButtons()) {
      const isShadow = cbtn.classList.contains('bce-comment-entry')
      cbtn.classList.toggle(isShadow ? 'bce-dark' : 'bili-cmt-dark', dark)
    }
  }

  private syncExportingState(active: boolean) {
    const btn = document.getElementById(ENTRY_BTN_ID)
    if (btn) {
      btn.classList.toggle('is-exporting', active)
      const activeLabel = btn.getAttribute('data-bce-active-label') || '导出中…'
      const idleLabel = btn.getAttribute('data-bce-label') || '导出评论'
      const label = btn.querySelector('span')
      if (label) {
        label.textContent = active ? activeLabel : idleLabel
      }
    }
    const text = active ? '导出中…' : '导出评论'
    for (const cbtn of getAllCommentEntryButtons()) {
      cbtn.classList.toggle('is-exporting', active)
      const span = cbtn.querySelector('span')
      if (span) {
        span.textContent = text
      }
    }
  }

  private watchThemeChanges() {
    if (this.themeObserver) {
      this.themeObserver.disconnect()
    }
    this.themeObserver = new MutationObserver(() => {
      try {
        this.syncDarkTheme()
      } catch {
        // 忽略主题同步异常
      }
    })
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-dark'],
    })
    if (document.body) {
      this.themeObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
      })
    }
  }

  private buildVideoEntry() {
    const wrap = document.createElement('div')
    wrap.className = 'toolbar-left-item-wrap'
    wrap.setAttribute('data-bce', 'wrap')
    const btn = document.createElement('div')
    btn.id = ENTRY_BTN_ID
    btn.className = 'bili-cmt-entry'
    btn.setAttribute('role', 'button')
    btn.setAttribute('tabindex', '0')
    btn.setAttribute('data-bce-label', '导出评论')
    btn.setAttribute('data-bce-active-label', '导出中…')
    btn.setAttribute('aria-label', '导出当前视频评论区')
    btn.title = '导出当前视频评论区'
    const isExp = getExportingState()
    if (isExp) {
      btn.classList.add('is-exporting')
    }
    btn.innerHTML = `${ENTRY_ICON_SVG}<span>${isExp ? '导出中…' : '导出评论'}</span>`
    const open = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
      openExportPanel(getPageContext(), btn)
    }
    btn.addEventListener('click', open)
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        open(e)
      }
    })
    wrap.appendChild(btn)
    return wrap
  }

  private buildBangumiEntry() {
    const btn = document.createElement('span')
    btn.id = ENTRY_BTN_ID
    btn.className = 'bili-cmt-entry-bangumi'
    btn.setAttribute('role', 'button')
    btn.setAttribute('tabindex', '0')
    btn.setAttribute('data-bce-label', '导出评论')
    btn.setAttribute('data-bce-active-label', '导出中…')
    btn.setAttribute('aria-label', '导出当前番剧评论区')
    btn.title = '导出当前番剧评论区'
    const isExp = getExportingState()
    if (isExp) {
      btn.classList.add('is-exporting')
    }
    btn.innerHTML = `${ENTRY_ICON_SVG}<span>${isExp ? '导出中…' : '导出评论'}</span>`
    const open = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
      openExportPanel(getPageContext(), btn)
    }
    btn.addEventListener('click', open)
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        open(e)
      }
    })
    return btn
  }

  private buildSideToolbarEntry() {
    const btn = document.createElement('div')
    btn.id = ENTRY_BTN_ID
    btn.className = 'side-toolbar__action bili-cmt-entry-side'
    btn.setAttribute('role', 'button')
    btn.setAttribute('tabindex', '0')
    btn.setAttribute('data-bce-label', '导出')
    btn.setAttribute('data-bce-active-label', '导出中')
    btn.setAttribute('aria-label', '导出当前页面评论区')
    btn.title = '导出当前页面评论区'
    const isExp = getExportingState()
    if (isExp) {
      btn.classList.add('is-exporting')
    }
    btn.innerHTML = `${SIDE_ENTRY_ICON_SVG}<div class="side-toolbar__action__text"><span>${
      isExp ? '导出中' : '导出'
    }</span></div>`
    const open = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
      openExportPanel(getPageContext(), btn)
    }
    btn.addEventListener('click', open)
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        open(e)
      }
    })
    return btn
  }

  private findEntryHost(): { host: Element; build: () => Element } | null {
    const pathname = stripLocalePrefix(window.location.pathname || '')
    if (/^\/(?:video|list|medialist\/play)\//.test(pathname)) {
      for (const sel of VIDEO_ENTRY_HOSTS) {
        const host = document.querySelector(sel)
        if (host) {
          return { host, build: () => this.buildVideoEntry() }
        }
      }
    }
    if (/^\/bangumi\/play\//.test(pathname)) {
      for (const sel of BANGUMI_ENTRY_HOSTS) {
        const host = document.querySelector(sel)
        if (host) {
          return { host, build: () => this.buildBangumiEntry() }
        }
      }
    }
    if (isDynamicDetailRoute()) {
      for (const sel of SIDE_TOOLBAR_ENTRY_HOSTS) {
        const host = document.querySelector(sel)
        if (host) {
          return { host, build: () => this.buildSideToolbarEntry() }
        }
      }
    }
    return null
  }

  private observeEntryHost(host: Element) {
    if (this.hostObserver) {
      this.hostObserver.disconnect()
    }
    this.observedHost = host
    this.hostSeenAt = Date.now()
    this.hostQuietAt = Date.now()
    this.hostObserver = new MutationObserver(() => {
      this.hostQuietAt = Date.now()
      if (this.active && !document.getElementById(ENTRY_BTN_ID)) {
        this.scheduleInject()
        this.startEntryWatchdog()
      }
    })
    this.hostObserver.observe(host, { childList: true })
  }

  private resetEntryState() {
    if (this.hostObserver) {
      this.hostObserver.disconnect()
      this.hostObserver = null
    }
    this.observedHost = null
    this.hostSeenAt = 0
    this.hostQuietAt = 0
  }

  private removeEntry() {
    const btn = document.getElementById(ENTRY_BTN_ID)
    if (!btn) {
      return
    }
    const wrap = btn.closest('[data-bce="wrap"]')
    const target = wrap || btn
    target.remove()
  }

  private removeCommentEntries() {
    document.querySelectorAll('[data-bce-comment-entry="1"]').forEach(el => el.remove())
    document.querySelectorAll('bili-comments').forEach(bc => {
      const hdr = bc.shadowRoot?.querySelector('bili-comments-header-renderer')
      const hdrRoot = hdr?.shadowRoot
      if (!hdrRoot) {
        return
      }
      hdrRoot.querySelectorAll('[data-bce-comment-entry="1"]').forEach(el => el.remove())
      hdrRoot.querySelectorAll('[data-bce-shadow-style="1"]').forEach(el => el.remove())
    })
  }

  private entryInjectAllowed(): boolean {
    if (this.pageLoadStamp < 0) {
      return false
    }
    const loadedAgo = this.pageLoadStamp === 0 ? Infinity : Date.now() - this.pageLoadStamp
    if (loadedAgo < 1200) {
      return false
    }
    if (!this.observedHost?.isConnected) {
      return false
    }
    if (isHostHydrating(this.observedHost) || this.observedHost.childElementCount === 0) {
      return false
    }
    if (!this.hostSeenAt) {
      return false
    }
    if (Date.now() - this.hostSeenAt > ENTRY_MAX_WAIT_MS) {
      return true
    }
    return Date.now() - this.hostQuietAt >= ENTRY_STABLE_MS
  }

  private tryInjectEntry(): boolean {
    if (!this.active) {
      return false
    }
    if (document.getElementById(ENTRY_BTN_ID)) {
      return true
    }
    const found = this.findEntryHost()
    if (!found || !found.host.isConnected) {
      this.resetEntryState()
      return false
    }
    if (this.pageLoadStamp < 0 || isHostHydrating(found.host)) {
      this.resetEntryState()
      return false
    }
    if (this.observedHost !== found.host) {
      this.observeEntryHost(found.host)
    }
    if (!this.entryInjectAllowed()) {
      return false
    }
    try {
      found.host.appendChild(found.build())
      this.syncDarkTheme()
      return true
    } catch {
      return false
    }
  }

  private scheduleInject(delay = 400) {
    if (!this.active || this.injectTimer) {
      return
    }
    this.injectTimer = hostGlobal().setTimeout(() => {
      this.injectTimer = null
      let injected = false
      try {
        injected = this.tryInjectEntry()
      } catch {
        // 不污染宿主页面
      }
      if (this.active && !injected && this.watchdogDeadline > Date.now()) {
        this.startEntryWatchdog()
      }
    }, delay)
  }

  private startEntryWatchdog() {
    this.watchdogDeadline = Date.now() + ENTRY_WATCHDOG_FAST_MAX
    if (this.watchdogTimer) {
      return
    }
    const win = hostGlobal()
    const tick = () => {
      if (!this.active) {
        this.stopEntryWatchdog()
        return
      }
      let injected = false
      try {
        injected = this.tryInjectEntry()
      } catch {
        // 忽略
      }
      if (injected) {
        this.stopEntryWatchdog()
        return
      }
      const fast = Date.now() <= this.watchdogDeadline
      if (fast !== this.watchdogFast) {
        this.watchdogFast = fast
        if (this.watchdogTimer) {
          win.clearInterval(this.watchdogTimer)
        }
        this.watchdogTimer = win.setInterval(
          tick,
          fast ? ENTRY_WATCHDOG_FAST_MS : ENTRY_WATCHDOG_SLOW_MS,
        )
      }
    }
    this.watchdogFast = true
    this.watchdogTimer = win.setInterval(tick, ENTRY_WATCHDOG_FAST_MS)
  }

  private stopEntryWatchdog() {
    if (this.watchdogTimer) {
      hostGlobal().clearInterval(this.watchdogTimer)
      this.watchdogTimer = null
    }
    this.watchdogDeadline = 0
  }

  private injectBiliCommentsEntry(bc: Element): boolean {
    if (!this.active || this.pageLoadStamp < 0 || isHostHydrating(bc)) {
      return false
    }
    const hdr = bc.shadowRoot?.querySelector('bili-comments-header-renderer')
    const hdrRoot = hdr?.shadowRoot
    const navbar = hdrRoot?.querySelector('#navbar')
    if (!hdrRoot || !navbar) {
      return false
    }
    if (hasChildAttr(navbar, 'data-bce-comment-entry', '1')) {
      return false
    }
    if (!hasChildAttr(hdrRoot as unknown as Element, 'data-bce-shadow-style', '1')) {
      const styleEl = document.createElement('style')
      styleEl.setAttribute('data-bce-shadow-style', '1')
      styleEl.textContent = BCE_SHADOW_CSS
      hdrRoot.appendChild(styleEl)
    }

    const variant = getCommentEntryVariant(bc)
    const isExp = getExportingState()
    const btn = document.createElement('button')
    btn.type = 'button'
    const darkClass = isPageDark() ? ' bce-dark' : ''
    const exportingClass = isExp ? ' is-exporting' : ''
    btn.className = `bce-comment-entry bce-variant-${variant}${darkClass}${exportingClass}`
    btn.setAttribute('data-bce-comment-entry', '1')
    btn.setAttribute('aria-label', '导出该评论区')
    btn.title = '导出该评论区'
    btn.innerHTML = `${ENTRY_ICON_SVG}<span>${isExp ? '导出中…' : '导出评论'}</span>`
    btn.addEventListener('click', e => {
      e.preventDefault()
      e.stopPropagation()
      const target = readBiliCommentsTarget(bc)
      const ctx = getPageContext()
      if (target) {
        const bvid = target.type === 1 ? safeAvidToBvid(target.oid) : ''
        const display = formatTargetDisplay(target.type, target.oid, { bvid })
        const title = getTargetTitle(
          {
            type: target.type,
            oid: target.oid,
            title: ctx.title && ctx.oid === target.oid ? ctx.title : '',
          },
          bc,
        )
        openExportPanel(
          { type: target.type, oid: target.oid, bvid, display, title, sourceEl: bc },
          btn,
        )
      } else {
        openExportPanel(
          {
            type: ctx.type,
            oid: ctx.oid,
            bvid: ctx.bvid,
            display: ctx.display || ctx.bvid || '',
            title: ctx.title || '',
            sourceEl: bc,
          },
          btn,
        )
      }
    })
    navbar.appendChild(btn)
    return true
  }

  private injectLegacyCommentEntries(): number {
    if (!this.active || this.pageLoadStamp < 0) {
      return 0
    }
    const hostSpecs = [
      { selector: '.reply-navigation .nav-bar', isBbHeader: false },
      { selector: '.bb-comment .comment-header', isBbHeader: true },
    ]
    let injectedCount = 0
    for (const spec of hostSpecs) {
      const hosts = Array.from(document.querySelectorAll(spec.selector))
      for (const host of hosts) {
        if (!host.isConnected || host.childElementCount === 0 || isHostHydrating(host)) {
          continue
        }
        if (hasChildAttr(host, 'data-bce-comment-entry', '1')) {
          continue
        }
        const initialTarget = readLegacyCommentTarget(host)
        const isExp = getExportingState()
        const btn = document.createElement('button')
        btn.type = 'button'
        const legacyClass = spec.isBbHeader ? ' bili-cmt-comment-entry-legacy' : ''
        const darkClass = isPageDark() ? ' bili-cmt-dark' : ''
        const exportingClass = isExp ? ' is-exporting' : ''
        btn.className = `bili-cmt-comment-entry${legacyClass}${darkClass}${exportingClass}`
        btn.setAttribute('data-bce-comment-entry', '1')
        btn.setAttribute('aria-label', '导出该评论区')
        btn.title = '导出该评论区'
        btn.innerHTML = `${ENTRY_ICON_SVG}<span>${isExp ? '导出中…' : '导出评论'}</span>`
        btn.addEventListener('click', e => {
          e.preventDefault()
          e.stopPropagation()
          const target =
            readLegacyCommentTarget(host, { allowPerfFallback: false }) ||
            initialTarget ||
            readLegacyCommentTarget(host, { allowPerfFallback: true })
          const ctx = getPageContext()
          if (target) {
            const bvid = target.type === 1 ? safeAvidToBvid(target.oid) : ''
            const display = formatTargetDisplay(target.type, target.oid, { bvid })
            const title = getTargetTitle(
              {
                type: target.type,
                oid: target.oid,
                title: ctx.title && isSamePageTarget(target, ctx) ? ctx.title : '',
              },
              host,
            )
            openExportPanel(
              { type: target.type, oid: target.oid, bvid, display, title, sourceEl: host },
              btn,
            )
          } else {
            openExportPanel(
              {
                type: ctx.type,
                oid: ctx.oid,
                bvid: ctx.bvid,
                display: ctx.display || ctx.bvid || '',
                title: ctx.title || '',
                sourceEl: host,
              },
              btn,
            )
          }
        })
        host.appendChild(btn)
        injectedCount++
      }
    }
    return injectedCount
  }

  private scanCommentSectionEntries(): number {
    if (!this.active) {
      return 0
    }
    let injectedCount = 0
    const bcs = document.querySelectorAll('bili-comments')
    if (bcs.length > 0) {
      bcs.forEach(bc => {
        try {
          if (this.injectBiliCommentsEntry(bc)) {
            injectedCount++
          }
        } catch {
          // 不污染宿主组件
        }
      })
    }
    try {
      injectedCount += this.injectLegacyCommentEntries()
    } catch {
      // 忽略
    }
    return injectedCount
  }

  private startCommentScanner() {
    if (this.commentScanTimer) {
      return
    }
    this.commentScanTimer = hostGlobal().setInterval(() => {
      if (!this.active || document.hidden) {
        return
      }
      try {
        this.scanCommentSectionEntries()
      } catch {
        // 忽略
      }
    }, 1200)
  }

  private stopCommentScanner() {
    const win = hostGlobal()
    if (this.commentScanTimer) {
      win.clearInterval(this.commentScanTimer)
      this.commentScanTimer = null
    }
    if (this.commentClickTimer) {
      win.clearTimeout(this.commentClickTimer)
      this.commentClickTimer = null
    }
  }
}

export const pageEntryManager = new PageEntryManager()
