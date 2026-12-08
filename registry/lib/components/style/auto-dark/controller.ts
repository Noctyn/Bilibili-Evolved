import { mutationObserve } from '@/core/observer'
import { ComponentSettings, settings } from '@/core/settings'
import { DEFAULT_OPTIONS, ManualHold, Options } from './options'

export type Theme = 'dark' | 'light'

export interface AutoDarkSnapshot {
  enabled: boolean
  theme: Theme
  systemTheme: Theme
  isManualOverride: boolean
}

interface OverrideState {
  theme: Theme
  until: number
  baseSystem: Theme | null
}

interface PersistedState {
  theme: Theme
  reason: string
  override: OverrideState | null
  updatedAt: number
}

const COMPONENT_NAME = 'biliAutoDark'
const TAG = '[BiliAutoDark]'
const COOKIE_THEME = 'theme_style'
const COOKIE_THEME_RE = /(?:^|;\s*)theme_style=([^;]*)/
const KEY_STATE = 'bili_auto_dark_be_state'
const KEY_RELOAD = 'bili_auto_dark_last_reload'
const CLASS_LEGACY = 'bili_dark'
const CLASS_NEW = 'dark'
const THEME_ATTRS = ['data-theme', 'data-dark-theme'] as const
const CLASS_READY = 'bili-auto-dark-ready'
const EARLY_MARK = 'data-bili-auto-dark-early'
const FOLLOW_MARK = 'data-bili-auto-dark-follow'
const REASON_SYSTEM = '跟随系统'
const REASON_MANUAL = '手动接管'
const FALLBACK_HOLD = 12 * 3600000
const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|SVG|TEMPLATE|CANVAS|VIDEO|AUDIO)$/

const bootAt = Date.now()
let started = false
let earlyBooted = false
let ready = false
let afterReadyDone = false
let ignoreUntil = 0
let lastUserAction = 0
let lastTickAt = 0

let htmlEl: HTMLElement | null = null
let htmlWaiterStarted = false
let htmlObserver: MutationObserver | null = null
let cssMapWatcher: MutationObserver | null = null
let cssMapTarget: Theme = 'light'
let menuRow: HTMLElement | null = null
let menuObserver: MutationObserver | null = null
const pendingMenuRoots = new Set<Element>()

let cookieTimer: number | null = null
let tickTimer: number | null = null
let readyPollTimer: number | null = null
let readyTimeoutTimer: number | null = null
let menuInjectTimer: number | null = null

let mediaQuery: MediaQueryList | null = null
let mediaChangeHandler: ((e: MediaQueryListEvent) => void) | null = null
let storageHandler: ((e: StorageEvent) => void) | null = null
let visibilityHandler: (() => void) | null = null
let focusHandler: (() => void) | null = null
let userActionHandler: ((e: Event) => void) | null = null
let cleanupHandler: (() => void) | null = null

const snapshotListeners = new Set<(snapshot: AutoDarkSnapshot) => void>()

const getComponentSettingsEntry = (): ComponentSettings<Options> | undefined =>
  (settings.userComponents[COMPONENT_NAME]?.settings as ComponentSettings<Options> | undefined) ??
  (settings.components[COMPONENT_NAME] as ComponentSettings<Options> | undefined)

const getOptions = (): Options => {
  const raw = getComponentSettingsEntry()?.options
  if (!raw) {
    return { ...DEFAULT_OPTIONS }
  }
  return {
    enabled: raw.enabled !== false,
    manualHold: Object.values(ManualHold).includes(raw.manualHold)
      ? raw.manualHold
      : DEFAULT_OPTIONS.manualHold,
    antiFlicker: raw.antiFlicker !== false,
    reloadOnSwitch: raw.reloadOnSwitch === true,
    syncIntegratedDarkMode: raw.syncIntegratedDarkMode !== false,
    debug: raw.debug === true,
  }
}

const log = (...args: unknown[]) => {
  if (!getOptions().debug) {
    return
  }
  console.log(TAG, ...args)
}

const readCookie = (name: string): string | null => {
  try {
    const re =
      name === COOKIE_THEME
        ? COOKIE_THEME_RE
        : new RegExp(`(?:^|;\\s*)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`)
    const match = re.exec(document.cookie || '')
    return match ? decodeURIComponent(match[1]) : null
  } catch (error) {
    log('readCookie failed', error)
    return null
  }
}

const writeThemeCookie = (theme: Theme) => {
  try {
    document.cookie = `${COOKIE_THEME}=${theme}; path=/; domain=.bilibili.com; max-age=31536000`
  } catch (error) {
    log('write domain cookie failed', error)
  }
  if (readCookie(COOKIE_THEME) !== theme) {
    try {
      document.cookie = `${COOKIE_THEME}=${theme}; path=/; max-age=31536000`
    } catch (error) {
      log('write host cookie failed', error)
    }
  }
  if (getOptions().syncIntegratedDarkMode && typeof cookieStore !== 'undefined') {
    cookieStore
      .set({
        name: COOKIE_THEME,
        value: theme,
        path: '/',
        domain: 'bilibili.com',
        expires: Date.now() + 365 * 86400000,
      })
      .catch(error => {
        log('cookieStore.set failed', error)
      })
  }
}

const loadState = (): PersistedState => {
  const cookieTheme = readCookie(COOKIE_THEME)
  const fallbackTheme: Theme = cookieTheme === 'dark' ? 'dark' : 'light'
  try {
    const raw = localStorage.getItem(KEY_STATE)
    if (!raw) {
      return { theme: fallbackTheme, reason: '', override: null, updatedAt: 0 }
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    let override: OverrideState | null = null
    if (
      parsed.override &&
      (parsed.override.theme === 'dark' || parsed.override.theme === 'light')
    ) {
      override = {
        theme: parsed.override.theme,
        until: Number(parsed.override.until) || 0,
        baseSystem:
          parsed.override.baseSystem === 'dark' || parsed.override.baseSystem === 'light'
            ? parsed.override.baseSystem
            : null,
      }
    }
    return {
      theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : fallbackTheme,
      reason: typeof parsed.reason === 'string' ? parsed.reason : '',
      override,
      updatedAt: Number(parsed.updatedAt) || 0,
    }
  } catch (error) {
    log('loadState failed', error)
    return { theme: fallbackTheme, reason: '', override: null, updatedAt: 0 }
  }
}

let state: PersistedState = loadState()

const saveState = () => {
  try {
    localStorage.setItem(KEY_STATE, JSON.stringify(state))
  } catch (error) {
    log('saveState failed', error)
  }
}

const systemDark = (): boolean => {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
}

const computeDesiredTheme = (): Theme => (systemDark() ? 'dark' : 'light')

const overrideValid = (): boolean => {
  const { override } = state
  if (!override) {
    return false
  }
  const { manualHold } = getOptions()
  if (
    manualHold === ManualHold.Next &&
    override.baseSystem &&
    computeDesiredTheme() !== override.baseSystem
  ) {
    return false
  }
  if (!override.until) {
    return true
  }
  return Date.now() < override.until
}

const activeTheme = (): Theme => {
  const { override } = state
  if (override && overrideValid()) {
    return override.theme
  }
  return state.theme
}

export const getSnapshot = (): AutoDarkSnapshot => ({
  enabled: getOptions().enabled,
  theme: activeTheme(),
  systemTheme: computeDesiredTheme(),
  isManualOverride: overrideValid(),
})

const emitSnapshot = () => {
  const snap = getSnapshot()
  snapshotListeners.forEach(listener => {
    listener(snap)
  })
}

export const subscribeSnapshot = (listener: (snapshot: AutoDarkSnapshot) => void): (() => void) => {
  snapshotListeners.add(listener)
  listener(getSnapshot())
  return () => {
    snapshotListeners.delete(listener)
  }
}

const clearEarlyOverlay = () => {
  if (htmlEl) {
    htmlEl.removeAttribute(EARLY_MARK)
  } else if (document.documentElement) {
    document.documentElement.removeAttribute(EARLY_MARK)
  }
}

const applyDomTheme = (h: HTMLElement, theme: Theme) => {
  const dark = theme === 'dark'
  h.classList.toggle(CLASS_LEGACY, dark)
  h.classList.toggle(CLASS_NEW, dark)
  THEME_ATTRS.forEach(attr => {
    if (dark) {
      h.setAttribute(attr, 'dark')
    } else {
      h.removeAttribute(attr)
    }
  })
  const opts = getOptions()
  if (!ready && opts.enabled && opts.antiFlicker) {
    h.setAttribute(EARLY_MARK, '1')
  } else {
    clearEarlyOverlay()
  }
}

const detectDomTheme = (): Theme | null => {
  if (!htmlEl) {
    return null
  }
  const { classList } = htmlEl
  if (classList.contains(CLASS_LEGACY) || classList.contains(CLASS_NEW)) {
    return 'dark'
  }
  if (THEME_ATTRS.some(attr => htmlEl?.getAttribute(attr) === 'dark')) {
    return 'dark'
  }
  return 'light'
}

const stopCssMapWatcher = () => {
  if (cssMapWatcher) {
    cssMapWatcher.disconnect()
    cssMapWatcher = null
  }
}

const finishReady = () => {
  if (ready) {
    return
  }
  ready = true
  if (readyTimeoutTimer !== null) {
    clearTimeout(readyTimeoutTimer)
    readyTimeoutTimer = null
  }
  if (readyPollTimer !== null) {
    clearInterval(readyPollTimer)
    readyPollTimer = null
  }
  stopCssMapWatcher()
  clearEarlyOverlay()
  if (getOptions().enabled && htmlEl) {
    htmlEl.classList.add(CLASS_READY)
  }
  log('theme ready')
}

const scheduleReady = (ms = 1800) => {
  if (ready) {
    return
  }
  if (readyTimeoutTimer !== null) {
    clearTimeout(readyTimeoutTimer)
  }
  readyTimeoutTimer = window.setTimeout(finishReady, ms)
}

const syncCssMapFilter = (theme: Theme) => {
  const filterEl = document.getElementById('__css-map-filter__')
  if (!filterEl) {
    return
  }
  const txt = (filterEl.textContent || '').trim()
  if (!txt) {
    return
  }
  if (theme === 'light') {
    if (!txt.startsWith('/*')) {
      filterEl.textContent = `/*${txt}*/`
    }
  } else {
    filterEl.textContent = txt.replace(/^[/*]+|[*/]+$/g, '')
  }
}

const watchCssMapLoad = (link: HTMLLinkElement) => {
  if (ready) {
    return
  }
  const onDone = () => {
    requestAnimationFrame(finishReady)
  }
  link.addEventListener('load', onDone, { once: true })
  link.addEventListener('error', onDone, { once: true })
  scheduleReady(3500)
}

const isOfficialThemeApplied = (): boolean => {
  const link = document.getElementById('__css-map__') as HTMLLinkElement | null
  if (link) {
    const href = link.getAttribute('href') || ''
    const target = activeTheme()
    const matched = href.includes(`/${target}.css`) || href.includes(`/${target}_all.css`)
    if (matched && link.sheet) {
      return true
    }
  }
  if (htmlEl) {
    const ga0 = getComputedStyle(htmlEl).getPropertyValue('--Ga0').trim()
    if (ga0) {
      return true
    }
  }
  return false
}

let swapCssMapImpl: (theme: Theme) => void = () => {
  log('swapCssMap not initialized')
}

const ensureCssMapWatcher = () => {
  if (cssMapWatcher || ready) {
    return
  }
  ;[cssMapWatcher] = mutationObserve([document], { childList: true, subtree: true }, () => {
    const link = document.getElementById('__css-map__')
    if (!link) {
      return
    }
    stopCssMapWatcher()
    swapCssMapImpl(cssMapTarget)
  })
}

const swapCssMap = (theme: Theme) => {
  cssMapTarget = theme
  syncCssMapFilter(theme)
  const link = document.getElementById('__css-map__') as HTMLLinkElement | null
  if (!link) {
    ensureCssMapWatcher()
    return
  }
  const href = link.getAttribute('href') || ''
  const next = href.replace(/(light|dark)(?=(?:_all)?\.css(?:[?#]|$))/, theme)
  if (!/\.css/.test(href)) {
    return
  }
  if (next === href) {
    if (!ready) {
      if (link.sheet) {
        requestAnimationFrame(finishReady)
      } else {
        watchCssMapLoad(link)
      }
    }
    return
  }
  const pre = document.createElement('link')
  pre.setAttribute('rel', 'preload')
  pre.setAttribute('as', 'style')
  pre.setAttribute('href', next)
  const removePre = () => {
    pre.remove()
  }
  pre.addEventListener('load', removePre, { once: true })
  pre.addEventListener('error', removePre, { once: true })
  ;(document.head || document.documentElement)?.appendChild(pre)
  if (!ready) {
    watchCssMapLoad(link)
  }
  link.setAttribute('href', next)
}

swapCssMapImpl = swapCssMap

const notifyBiliTheme = (theme: Theme) => {
  document.dispatchEvent(
    new CustomEvent('biliThemeChange', {
      detail: { theme },
      bubbles: true,
      cancelable: true,
    }),
  )
}

const syncMenu = () => {
  const on = getOptions().enabled
  const title = on
    ? '已启用：B 站主题跟随系统/浏览器深浅色自动切换'
    : '已停用：B 站主题由官方开关手动控制'
  if (menuRow && menuRow.isConnected) {
    menuRow.classList.toggle('is-on', on)
    menuRow.setAttribute('aria-checked', on ? 'true' : 'false')
    menuRow.title = title
    return
  }
  const rows = document.querySelectorAll<HTMLElement>(`[${FOLLOW_MARK}]`)
  rows.forEach(row => {
    row.classList.toggle('is-on', on)
    row.setAttribute('aria-checked', on ? 'true' : 'false')
    row.title = title
  })
}

const maybeReload = (theme: Theme) => {
  try {
    const raw = sessionStorage.getItem(KEY_RELOAD) || ''
    const parts = raw.split(':')
    if (parts[0] === theme && Date.now() - Number(parts[1]) < 60000) {
      return
    }
    sessionStorage.setItem(KEY_RELOAD, `${theme}:${Date.now()}`)
    log('reload to apply server-side theme css')
    window.setTimeout(() => {
      window.location.reload()
    }, 60)
  } catch (error) {
    log('maybeReload failed', error)
  }
}

let startHtmlObserver: () => void = () => {
  log('startHtmlObserver not initialized')
}

const htmlWaiters: Array<(el: HTMLElement) => void> = []

const whenHtml = (fn: (el: HTMLElement) => void) => {
  if (!htmlEl && document.documentElement) {
    htmlEl = document.documentElement
    startHtmlObserver()
  }
  if (htmlEl) {
    fn(htmlEl)
    return
  }
  htmlWaiters.push(fn)
  if (htmlWaiterStarted) {
    return
  }
  htmlWaiterStarted = true
  const [mo] = mutationObserve([document], { childList: true, subtree: true }, () => {
    if (!htmlEl) {
      htmlEl = document.documentElement
    }
    if (!htmlEl) {
      return
    }
    mo.disconnect()
    while (htmlWaiters.length) {
      htmlWaiters.shift()?.(htmlEl)
    }
    startHtmlObserver()
  })
}

const applyTheme = (
  theme: Theme,
  opt: { reason?: string; persist?: boolean; allowReload?: boolean } = {},
) => {
  const opts = getOptions()
  if (!opts.enabled) {
    return
  }
  const reason = opt.reason || ''
  const prevCookie = readCookie(COOKIE_THEME)
  const changed = state.theme !== theme
  ignoreUntil = Math.max(ignoreUntil, Date.now() + 1200)
  log('apply', theme, reason, 'prevCookie=', prevCookie)

  writeThemeCookie(theme)
  try {
    localStorage.setItem(COOKIE_THEME, theme)
  } catch (error) {
    log('localStorage write failed', error)
  }
  whenHtml(h => applyDomTheme(h, theme))
  swapCssMap(theme)
  notifyBiliTheme(theme)

  state.theme = theme
  state.reason = reason
  state.updatedAt = Date.now()
  if (opt.persist !== false) {
    saveState()
  }
  emitSnapshot()

  if (
    opt.allowReload !== false &&
    opts.reloadOnSwitch &&
    changed &&
    prevCookie &&
    prevCookie !== theme
  ) {
    maybeReload(theme)
  }
}

const restoreDom = (theme: Theme) => {
  ignoreUntil = Math.max(ignoreUntil, Date.now() + 400)
  whenHtml(h => applyDomTheme(h, theme))
}

const computeHoldUntil = (hold: ManualHold): number => {
  if (hold === ManualHold.Forever) {
    return 0
  }
  if (hold === ManualHold.Next) {
    return Date.now() + FALLBACK_HOLD
  }
  if (hold === ManualHold.Min30) {
    return Date.now() + 30 * 60000
  }
  return Date.now() + 120 * 60000
}

const markManualOverride = (theme: Theme): boolean => {
  const opts = getOptions()
  if (!opts.enabled) {
    return false
  }
  const until = computeHoldUntil(opts.manualHold)
  state.override = {
    theme,
    until,
    baseSystem: computeDesiredTheme(),
  }
  log('manual override', theme, 'until', until ? new Date(until).toLocaleString() : 'forever')
  applyTheme(theme, { reason: REASON_MANUAL })
  return true
}

let tickImpl: (force?: boolean) => void = () => {
  log('tick not initialized')
}

const clearOverride = (doTick = true) => {
  if (!state.override) {
    if (doTick) {
      tickImpl(true)
    }
    return
  }
  state.override = null
  saveState()
  emitSnapshot()
  if (doTick) {
    tickImpl(true)
  }
}

const tick = (force = false) => {
  const now = Date.now()
  if (!force && now - lastTickAt < 100) {
    return
  }
  lastTickAt = now
  if (!getOptions().enabled) {
    syncMenu()
    emitSnapshot()
    return
  }
  if (state.override) {
    if (!overrideValid()) {
      clearOverride(false)
    } else {
      emitSnapshot()
      return
    }
  }
  const expected = computeDesiredTheme()
  if (
    force ||
    state.theme !== expected ||
    readCookie(COOKIE_THEME) !== expected ||
    detectDomTheme() !== expected
  ) {
    applyTheme(expected, { reason: REASON_SYSTEM, allowReload: !force })
  } else {
    emitSnapshot()
  }
}

tickImpl = tick

startHtmlObserver = () => {
  if (!htmlEl || htmlObserver) {
    return
  }
  ;[htmlObserver] = mutationObserve(
    [htmlEl],
    { attributes: true, attributeFilter: ['class', ...THEME_ATTRS] },
    () => {
      if (!getOptions().enabled || Date.now() < ignoreUntil) {
        return
      }
      const expected = activeTheme()
      const actual = detectDomTheme()
      if (actual === null || actual === expected) {
        return
      }
      const userJustActed = Date.now() - lastUserAction < 6000
      if (userJustActed && Date.now() - bootAt > 2500) {
        markManualOverride(actual)
      } else {
        restoreDom(expected)
      }
    },
  )

  if (!userActionHandler) {
    userActionHandler = (e: Event) => {
      const target = e.target as Element | null
      if (
        target?.closest(
          `[${FOLLOW_MARK}], .be-settings-panel, .be-dock, .be-widgets-container, .be-notifications`,
        )
      ) {
        return
      }
      lastUserAction = Date.now()
    }
    document.addEventListener('pointerdown', userActionHandler, true)
    document.addEventListener('keydown', userActionHandler, true)
  }
}

const setEnabled = (on: boolean) => {
  const next = Boolean(on)
  const entry = getComponentSettingsEntry()
  if (entry) {
    if (entry.options.enabled === next) {
      return
    }
    entry.options.enabled = next
  }
  if (!next) {
    clearEarlyOverlay()
  }
  syncMenu()
  emitSnapshot()
  if (next) {
    tick(true)
  }
  log('enabled =', next)
}

const locateThemeMenu = (root?: Element | null): { box: Element; template: Element } | null => {
  const scope = root || document.body
  if (!scope || !document.createTreeWalker) {
    return null
  }
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT + NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element
        if (el.id === 'bili-auto-dark-root' || SKIP_TAGS.test(el.tagName)) {
          return NodeFilter.FILTER_REJECT
        }
        return NodeFilter.FILTER_SKIP
      }
      return NodeFilter.FILTER_ACCEPT
    },
  })
  let current = walker.nextNode()
  while (current) {
    const text = (current.textContent || '').trim()
    if (/^浅色/.test(text) && text.length <= 8) {
      const item = current.parentElement
      if (item && !item.closest('.be-settings-panel')) {
        let template: Element = item
        if (/^(SPAN|EM|I|B|SMALL)$/.test(template.tagName) && template.parentElement) {
          template = template.parentElement
        }
        let box = template.parentElement
        for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
          if (box.closest('.be-settings-panel')) {
            break
          }
          const boxText = box.textContent || ''
          if (boxText.length > 120 || box.children.length > 8) {
            break
          }
          if (/深色/.test(boxText)) {
            while (template.parentElement && template.parentElement !== box) {
              template = template.parentElement
            }
            return { box, template }
          }
        }
      }
    }
    current = walker.nextNode()
  }
  return null
}

const buildMenuRow = (template: Element): { row: HTMLElement; templateColor: string | null } => {
  const row = document.createElement('div')
  row.setAttribute(FOLLOW_MARK, '1')
  row.setAttribute('role', 'switch')
  row.tabIndex = 0
  const cls = String(template.className || '')
    .split(/\s+/)
    .filter(c => c && !/(active|selected|current|checked|^is-|^on$)/i.test(c))
    .join(' ')
  row.className = cls

  const cs = getComputedStyle(template)
  const templateColor = cs.color || null
  row.style.padding = cs.padding
  row.style.fontSize = cs.fontSize
  row.style.lineHeight = cs.lineHeight
  row.style.borderRadius = cs.borderRadius
  row.style.minHeight = cs.minHeight

  const label = document.createElement('span')
  label.className = 'bad-follow-label'
  label.textContent = '跟随系统'
  const sw = document.createElement('span')
  sw.className = 'bad-follow-switch'
  row.appendChild(label)
  row.appendChild(sw)

  const toggle = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
    setEnabled(!getOptions().enabled)
  }
  row.addEventListener('click', toggle)
  row.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      toggle(e)
    }
  })

  return { row, templateColor }
}

const tryInjectThemeMenu = (root?: Element | null): boolean => {
  if (menuRow && menuRow.isConnected) {
    syncMenu()
    return true
  }
  const found = locateThemeMenu(root)
  if (!found) {
    return false
  }
  const existing = found.box.querySelector<HTMLElement>(`[${FOLLOW_MARK}]`)
  if (existing) {
    menuRow = existing
    syncMenu()
    return true
  }
  const { row, templateColor } = buildMenuRow(found.template)
  menuRow = row
  found.box.appendChild(menuRow)
  if (templateColor && getComputedStyle(menuRow).color !== templateColor) {
    menuRow.style.color = templateColor
  }
  syncMenu()
  log('theme menu item injected')
  return true
}

const startMenuIntegration = () => {
  if (menuObserver) {
    return
  }
  const target = document.body || document.documentElement
  if (!target) {
    return
  }
  ;[menuObserver] = mutationObserve([target], { childList: true, subtree: true }, records => {
    if (document.hidden || (menuRow && menuRow.isConnected)) {
      return
    }
    let added = false
    records.forEach(rec => {
      if (!rec.addedNodes || !rec.addedNodes.length) {
        return
      }
      rec.addedNodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent || ''
          if (!text.includes('浅色') && !text.includes('深色')) {
            return
          }
          const parent = rec.target instanceof Element ? rec.target : null
          if (!parent || parent.closest('.be-settings-panel')) {
            return
          }
          const candidate =
            parent.parentElement &&
            parent.parentElement !== document.body &&
            parent.parentElement !== document.documentElement
              ? parent.parentElement
              : parent
          pendingMenuRoots.add(candidate)
          added = true
          return
        }
        if (node.nodeType !== Node.ELEMENT_NODE) {
          return
        }
        const el = node as Element
        if (el.closest('.be-settings-panel')) {
          return
        }
        const text = el.textContent || ''
        if (!text.includes('浅色') && !text.includes('深色')) {
          return
        }
        const candidate =
          rec.target instanceof Element &&
          rec.target !== document.body &&
          rec.target !== document.documentElement
            ? rec.target
            : el
        pendingMenuRoots.add(candidate)
        added = true
      })
    })
    if (!added) {
      return
    }
    if (menuInjectTimer !== null) {
      clearTimeout(menuInjectTimer)
    }
    menuInjectTimer = window.setTimeout(() => {
      const roots = Array.from(pendingMenuRoots)
      pendingMenuRoots.clear()
      if (menuRow && menuRow.isConnected) {
        syncMenu()
        return
      }
      for (const candidate of roots) {
        if (candidate.isConnected && tryInjectThemeMenu(candidate)) {
          return
        }
      }
    }, 80)
  })
  tryInjectThemeMenu()
}

export const stopAutoDark = () => {
  started = false
  if (cookieTimer !== null) {
    clearInterval(cookieTimer)
    cookieTimer = null
  }
  if (tickTimer !== null) {
    clearInterval(tickTimer)
    tickTimer = null
  }
  if (readyPollTimer !== null) {
    clearInterval(readyPollTimer)
    readyPollTimer = null
  }
  if (readyTimeoutTimer !== null) {
    clearTimeout(readyTimeoutTimer)
    readyTimeoutTimer = null
  }
  if (menuInjectTimer !== null) {
    clearTimeout(menuInjectTimer)
    menuInjectTimer = null
  }
  if (htmlObserver) {
    htmlObserver.disconnect()
    htmlObserver = null
  }
  if (menuObserver) {
    menuObserver.disconnect()
    menuObserver = null
  }
  stopCssMapWatcher()
  pendingMenuRoots.clear()

  if (mediaQuery && mediaChangeHandler) {
    mediaQuery.removeEventListener('change', mediaChangeHandler)
    mediaChangeHandler = null
  }
  if (storageHandler) {
    window.removeEventListener('storage', storageHandler)
    storageHandler = null
  }
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
  }
  if (focusHandler) {
    window.removeEventListener('pageshow', focusHandler)
    window.removeEventListener('focus', focusHandler)
    focusHandler = null
  }
  if (userActionHandler) {
    document.removeEventListener('pointerdown', userActionHandler, true)
    document.removeEventListener('keydown', userActionHandler, true)
    userActionHandler = null
  }
  if (cleanupHandler) {
    window.removeEventListener('pagehide', cleanupHandler)
    window.removeEventListener('beforeunload', cleanupHandler)
    cleanupHandler = null
  }

  document.querySelectorAll(`[${FOLLOW_MARK}]`).forEach(el => el.remove())
  menuRow = null
  clearEarlyOverlay()
  emitSnapshot()
}

const bindGlobals = () => {
  if (!mediaQuery && window.matchMedia) {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  }
  if (mediaQuery && !mediaChangeHandler) {
    mediaChangeHandler = (e: MediaQueryListEvent) => {
      const opts = getOptions()
      if (!opts.enabled) {
        return
      }
      if (state.override && opts.manualHold === ManualHold.Next) {
        clearOverride(false)
      }
      if (state.override) {
        return
      }
      applyTheme(e.matches ? 'dark' : 'light', { reason: REASON_SYSTEM })
    }
    mediaQuery.addEventListener('change', mediaChangeHandler)
  }

  if (!storageHandler) {
    storageHandler = (e: StorageEvent) => {
      if (!getOptions().enabled) {
        return
      }
      if (e.key === KEY_STATE && e.newValue) {
        const remote = loadState()
        if (remote.updatedAt <= state.updatedAt) {
          return
        }
        state = remote
        const nextTheme = activeTheme()
        ignoreUntil = Date.now() + 1200
        writeThemeCookie(nextTheme)
        try {
          localStorage.setItem(COOKIE_THEME, nextTheme)
        } catch (error) {
          log('localStorage write failed', error)
        }
        restoreDom(nextTheme)
        swapCssMap(nextTheme)
        notifyBiliTheme(nextTheme)
        emitSnapshot()
        return
      }
      if (e.key === COOKIE_THEME && e.newValue && !state.override) {
        const nextTheme: Theme = e.newValue === 'dark' ? 'dark' : 'light'
        ignoreUntil = Date.now() + 1000
        state.theme = nextTheme
        restoreDom(nextTheme)
        swapCssMap(nextTheme)
        emitSnapshot()
      }
    }
    window.addEventListener('storage', storageHandler)
  }

  if (cookieTimer === null) {
    cookieTimer = window.setInterval(() => {
      if (document.hidden || !getOptions().enabled || Date.now() < ignoreUntil || !ready) {
        return
      }
      const cookieVal = readCookie(COOKIE_THEME)
      const expected = activeTheme()
      if (!cookieVal || cookieVal === expected) {
        return
      }
      if (Date.now() - lastUserAction < 8000 && Date.now() - bootAt > 2500) {
        markManualOverride(cookieVal === 'dark' ? 'dark' : 'light')
      } else {
        writeThemeCookie(expected)
      }
    }, 2000)
  }

  if (!visibilityHandler) {
    visibilityHandler = () => {
      if (document.hidden) {
        return
      }
      tick()
      if (!(menuRow && menuRow.isConnected)) {
        tryInjectThemeMenu()
      }
    }
    document.addEventListener('visibilitychange', visibilityHandler)
  }

  if (!focusHandler) {
    focusHandler = () => {
      tick()
    }
    window.addEventListener('pageshow', focusHandler)
    window.addEventListener('focus', focusHandler)
  }

  const afterReady = () => {
    if (afterReadyDone || !started) {
      return
    }
    afterReadyDone = true
    startMenuIntegration()
    tick()
    if (!ready) {
      if (isOfficialThemeApplied()) {
        requestAnimationFrame(finishReady)
      } else {
        readyPollTimer = window.setInterval(() => {
          if (ready) {
            if (readyPollTimer !== null) {
              clearInterval(readyPollTimer)
              readyPollTimer = null
            }
            return
          }
          if (!isOfficialThemeApplied()) {
            return
          }
          if (readyPollTimer !== null) {
            clearInterval(readyPollTimer)
            readyPollTimer = null
          }
          requestAnimationFrame(finishReady)
        }, 120)
        const hasCssMap = Boolean(document.getElementById('__css-map__'))
        scheduleReady(hasCssMap ? 3500 : 1800)
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', afterReady, { once: true })
  } else {
    window.setTimeout(afterReady, 0)
  }

  if (tickTimer === null) {
    tickTimer = window.setInterval(() => {
      if (!document.hidden) {
        tick()
      }
    }, 30000)
  }

  if (!cleanupHandler) {
    cleanupHandler = () => {
      stopAutoDark()
    }
    window.addEventListener('pagehide', cleanupHandler)
    window.addEventListener('beforeunload', cleanupHandler)
  }
}

export const earlyBoot = () => {
  if (earlyBooted) {
    return
  }
  earlyBooted = true
  const systemTheme = computeDesiredTheme()
  if (state.override && !overrideValid()) {
    state.override = null
  }
  const activeOverride = overrideValid() ? state.override : null
  const initial = activeOverride ? activeOverride.theme : systemTheme
  if (getOptions().enabled) {
    applyTheme(initial, {
      reason: activeOverride ? REASON_MANUAL : REASON_SYSTEM,
      allowReload: false,
    })
  }
  log('earlyBoot', { theme: initial, systemTheme, enabled: getOptions().enabled })
}

export const startAutoDark = () => {
  if (started) {
    tick(true)
    return
  }
  started = true
  afterReadyDone = false
  if (!earlyBooted) {
    earlyBoot()
  }
  bindGlobals()
  tick()
}

export const onOptionChanged = (key: keyof Options) => {
  const opts = getOptions()
  if (key === 'enabled') {
    if (!opts.enabled) {
      clearEarlyOverlay()
    }
    syncMenu()
    emitSnapshot()
    if (opts.enabled) {
      tick(true)
    }
    return
  }
  if (key === 'manualHold' && state.override) {
    state.override.until = computeHoldUntil(opts.manualHold)
    saveState()
    emitSnapshot()
    return
  }
  if (key === 'antiFlicker' && !opts.antiFlicker) {
    clearEarlyOverlay()
    return
  }
  if (key === 'syncIntegratedDarkMode' && opts.enabled) {
    writeThemeCookie(activeTheme())
  }
}

export const toggleOrResume = () => {
  const opts = getOptions()
  if (!opts.enabled) {
    setEnabled(true)
    return
  }
  if (overrideValid()) {
    clearOverride(true)
    return
  }
  const next: Theme = activeTheme() === 'dark' ? 'light' : 'dark'
  markManualOverride(next)
}
