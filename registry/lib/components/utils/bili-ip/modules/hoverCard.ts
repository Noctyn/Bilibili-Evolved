import { fetchHomeIp, getCachedHomeIp, HomeIpResult } from '../core/api'
import { getBiliIpOptions } from '../core/env'
import { isHostHydrating } from '../core/hydration'
import { passiveStore } from '../core/interceptor'
import { extractMidFromUrl } from '../core/location'
import { BadgeSurface, createIpBadge, removeBadge, upsertBadge } from '../ui/badge'
import { ensureShadowStyle } from '../ui/styles'
import type { SurfaceModule } from './space'

const HOVER_SLOT = 'hover-home-ip'
const LIGHT_HOVER_TRIGGER_SELECTOR =
  'a[href*="space.bilibili.com/"], [data-user-profile-id], .header-avatar-wrap'

function extractHoverTargetFromComposedPath(
  path: EventTarget[],
): { mid: string; el: Element } | null {
  for (const node of path || []) {
    if (!(node instanceof Element)) {
      continue
    }
    const pid = node.getAttribute('data-user-profile-id')
    if (pid && /^\d+$/.test(pid)) {
      return { mid: pid, el: node }
    }
    const href = node.getAttribute('href')
    if (href && href.includes('space.bilibili.com/')) {
      const mid = extractMidFromUrl(href)
      if (mid) {
        return { mid, el: node }
      }
    }
    if (node.classList?.contains('header-avatar-wrap')) {
      const popLink = node.querySelector('.avatar-panel-popover a[href*="space.bilibili.com/"]')
      const mid = extractMidFromUrl(popLink?.getAttribute('href') || '')
      if (mid) {
        return { mid, el: node }
      }
    }
  }
  return null
}

function extractHoverTargetFromEvent(e: PointerEvent): { mid: string; el: Element } | null {
  const { target } = e
  if (!(target instanceof Element)) {
    return null
  }
  if (target.shadowRoot && typeof e.composedPath === 'function') {
    return extractHoverTargetFromComposedPath(e.composedPath())
  }
  const match = target.closest(LIGHT_HOVER_TRIGGER_SELECTOR)
  if (!match) {
    return null
  }
  const pid = match.getAttribute('data-user-profile-id')
  if (pid && /^\d+$/.test(pid)) {
    return { mid: pid, el: match }
  }
  const href = match.getAttribute('href')
  if (href && href.includes('space.bilibili.com/')) {
    const mid = extractMidFromUrl(href)
    if (mid) {
      return { mid, el: match }
    }
  }
  if (match.classList?.contains('header-avatar-wrap')) {
    const popLink = match.querySelector('.avatar-panel-popover a[href*="space.bilibili.com/"]')
    const mid = extractMidFromUrl(popLink?.getAttribute('href') || '')
    if (mid) {
      return { mid, el: match }
    }
  }
  return null
}

export function initHoverCardModule({ openSettings }: { openSettings: () => void }): SurfaceModule {
  const inFlightKeys = new WeakMap<Element, string>()
  let observedShadows = new WeakSet<ShadowRoot>()
  const shadowObservers = new Set<MutationObserver>()
  let destroyed = false

  function buildCardBadge(
    res: HomeIpResult | { status: 'loading' },
    surface: BadgeSurface = 'card-row',
    mid = '',
  ): HTMLElement {
    if (res.status === 'loading') {
      return createIpBadge({ kind: 'loading', surface, mid })
    }
    if (res.status === 'ok' && res.location) {
      return createIpBadge({
        kind: 'home',
        location: res.location,
        mid,
        surface,
        tooltip: `IP属地：${res.location}`,
      })
    }
    if (res.status === 'no_auth' || res.status === 'auth_invalid') {
      return createIpBadge({
        kind: 'auth',
        mid,
        surface,
        tooltip: '查看个人 IP 属地需要扫码授权 access_key，点击配置',
        onClick: openSettings,
      })
    }
    return createIpBadge({
      kind: 'empty',
      mid,
      surface,
      tooltip: 'IP属地：未知',
    })
  }

  function isAlreadySettledOrActive(el: HTMLElement, root: ParentNode, reqKey: string): boolean {
    const existing = root.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)
    if (el.dataset.biliIpKey !== reqKey || !existing) {
      return false
    }
    const kind =
      existing.getAttribute('data-bili-ip-kind') ||
      existing.querySelector('[data-bili-ip-kind]')?.getAttribute('data-bili-ip-kind') ||
      ''
    return kind !== 'loading' || inFlightKeys.get(el) === reqKey
  }

  async function updateShadowProfileCard(el: HTMLElement) {
    if (destroyed || isHostHydrating(el)) {
      return
    }
    const sr = el.shadowRoot
    if (!sr) {
      return
    }
    if (!observedShadows.has(sr)) {
      observedShadows.add(sr)
      ensureShadowStyle(sr, 'card')
      const mo = new MutationObserver(() => {
        if (!destroyed) {
          updateShadowProfileCard(el)
        }
      })
      mo.observe(sr, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href'],
      })
      shadowObservers.add(mo)
    }

    const settings = getBiliIpOptions()
    const contentEl = sr.querySelector('#content')
    if (!contentEl) {
      return
    }

    if (!settings.enableHoverCard) {
      removeBadge(sr, HOVER_SLOT)
      delete el.dataset.biliIpKey
      return
    }

    const link = sr.querySelector(
      'a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
    )
    const mid = extractMidFromUrl(link?.getAttribute('href') || '') || passiveStore.lastHoverCardMid
    if (!mid) {
      return
    }

    const uidDisplay = settings.showUidInCard ? mid : ''
    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}|${settings.showUidInCard ? '1' : '0'}`
    if (isAlreadySettledOrActive(el, sr, reqKey)) {
      return
    }
    el.dataset.biliIpKey = reqKey

    const cached = getCachedHomeIp(mid)
    if (cached) {
      upsertBadge(contentEl, HOVER_SLOT, buildCardBadge(cached, 'card-row', uidDisplay), {
        shadowVariant: 'card',
      })
      return
    }

    inFlightKeys.set(el, reqKey)
    upsertBadge(
      contentEl,
      HOVER_SLOT,
      buildCardBadge({ status: 'loading' }, 'card-row', uidDisplay),
      { shadowVariant: 'card' },
    )

    let res: HomeIpResult
    try {
      res = await fetchHomeIp(mid)
    } finally {
      if (inFlightKeys.get(el) === reqKey) {
        inFlightKeys.delete(el)
      }
    }

    if (destroyed || !el.isConnected || isHostHydrating(el)) {
      delete el.dataset.biliIpKey
      return
    }
    const curLink = sr.querySelector(
      'a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
    )
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid
    if (curMid !== mid) {
      return
    }

    const curContent = sr.querySelector('#content')
    if (!curContent) {
      return
    }
    const curSettings = getBiliIpOptions()
    if (!curSettings.enableHoverCard) {
      removeBadge(sr, HOVER_SLOT)
      return
    }
    upsertBadge(
      curContent,
      HOVER_SLOT,
      buildCardBadge(res, 'card-row', curSettings.showUidInCard ? mid : ''),
      { shadowVariant: 'card' },
    )
  }

  function insertLightBadge(
    cardEl: HTMLElement,
    infoEl: Element,
    footerSelector: string,
    badge: HTMLElement,
  ) {
    const footerEl = infoEl.querySelector(footerSelector)
    const ok = footerEl
      ? upsertBadge(footerEl, HOVER_SLOT, badge, { mode: 'before' })
      : upsertBadge(infoEl, HOVER_SLOT, badge)
    if (!ok) {
      delete cardEl.dataset.biliIpKey
    }
  }

  async function updateLightDomProfileCard(
    cardEl: HTMLElement,
    {
      infoSelector,
      linkSelector,
      footerSelector,
    }: { infoSelector: string; linkSelector: string; footerSelector: string },
  ) {
    if (destroyed) {
      return
    }
    const infoEl = cardEl.querySelector(infoSelector)
    if (!infoEl || isHostHydrating(infoEl)) {
      return
    }

    const settings = getBiliIpOptions()
    if (!settings.enableHoverCard) {
      removeBadge(cardEl, HOVER_SLOT)
      delete cardEl.dataset.biliIpKey
      return
    }

    const link = cardEl.querySelector(linkSelector)
    const mid = extractMidFromUrl(link?.getAttribute('href') || '')
    if (!mid) {
      return
    }

    const uidDisplay = settings.showUidInCard ? mid : ''
    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}|${settings.showUidInCard ? '1' : '0'}`
    if (isAlreadySettledOrActive(cardEl, cardEl, reqKey)) {
      return
    }
    cardEl.dataset.biliIpKey = reqKey

    const cached = getCachedHomeIp(mid)
    if (cached) {
      insertLightBadge(
        cardEl,
        infoEl,
        footerSelector,
        buildCardBadge(cached, 'card-row', uidDisplay),
      )
      return
    }

    inFlightKeys.set(cardEl, reqKey)
    insertLightBadge(
      cardEl,
      infoEl,
      footerSelector,
      buildCardBadge({ status: 'loading' }, 'card-row', uidDisplay),
    )

    let res: HomeIpResult
    try {
      res = await fetchHomeIp(mid)
    } finally {
      if (inFlightKeys.get(cardEl) === reqKey) {
        inFlightKeys.delete(cardEl)
      }
    }

    if (destroyed || !cardEl.isConnected) {
      delete cardEl.dataset.biliIpKey
      return
    }
    const curLink =
      cardEl.querySelector(linkSelector) || cardEl.querySelector('a[href*="space.bilibili.com/"]')
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid
    if (curMid !== mid) {
      return
    }

    const curInfo = cardEl.querySelector(infoSelector)
    if (!curInfo || isHostHydrating(curInfo)) {
      delete cardEl.dataset.biliIpKey
      return
    }
    const curSettings = getBiliIpOptions()
    if (!curSettings.enableHoverCard) {
      removeBadge(cardEl, HOVER_SLOT)
      return
    }
    insertLightBadge(
      cardEl,
      curInfo,
      footerSelector,
      buildCardBadge(res, 'card-row', curSettings.showUidInCard ? mid : ''),
    )
  }

  function insertPopoverBadge(pop: HTMLElement, badge: HTMLElement) {
    const coinsEl = pop.querySelector('.coins-item')
    const countsEl = pop.querySelector('.counts-item')
    let ok = false
    if (coinsEl) {
      const links = coinsEl.querySelectorAll('a')
      const lastLink = links.length ? links[links.length - 1] : null
      ok = lastLink
        ? upsertBadge(lastLink, HOVER_SLOT, badge, { mode: 'after' })
        : upsertBadge(coinsEl, HOVER_SLOT, badge)
    } else if (countsEl) {
      ok = upsertBadge(countsEl, HOVER_SLOT, badge, { mode: 'before' })
    } else {
      ok = upsertBadge(pop, HOVER_SLOT, badge)
    }
    if (!ok) {
      delete pop.dataset.biliIpKey
    }
  }

  async function updateAvatarPanelPopover(pop: HTMLElement) {
    if (destroyed || !pop || !pop.isConnected || isHostHydrating(pop)) {
      return
    }

    const settings = getBiliIpOptions()
    if (!settings.enableHoverCard) {
      removeBadge(pop, HOVER_SLOT)
      delete pop.dataset.biliIpKey
      return
    }

    const link = pop.querySelector(
      'a.nickname-item[href*="space.bilibili.com/"], .counts-item a[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
    )
    const mid = extractMidFromUrl(link?.getAttribute('href') || '')
    if (!mid) {
      return
    }

    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`
    if (isAlreadySettledOrActive(pop, pop, reqKey)) {
      return
    }
    pop.dataset.biliIpKey = reqKey

    const cached = getCachedHomeIp(mid)
    if (cached) {
      insertPopoverBadge(pop, buildCardBadge(cached, 'popover-row'))
      return
    }

    inFlightKeys.set(pop, reqKey)
    insertPopoverBadge(pop, buildCardBadge({ status: 'loading' }, 'popover-row'))

    let res: HomeIpResult
    try {
      res = await fetchHomeIp(mid)
    } finally {
      if (inFlightKeys.get(pop) === reqKey) {
        inFlightKeys.delete(pop)
      }
    }

    if (destroyed || !pop.isConnected || isHostHydrating(pop)) {
      delete pop.dataset.biliIpKey
      return
    }
    if (!getBiliIpOptions().enableHoverCard) {
      removeBadge(pop, HOVER_SLOT)
      return
    }
    insertPopoverBadge(pop, buildCardBadge(res, 'popover-row'))
  }

  function scan() {
    if (destroyed) {
      return
    }

    const wcCards = document.querySelectorAll('bili-user-profile')
    for (const el of wcCards) {
      if ((el as HTMLElement).shadowRoot) {
        updateShadowProfileCard(el as HTMLElement)
      }
    }

    const classicCards = document.querySelectorAll('.bili-user-profile')
    for (const el of classicCards) {
      updateLightDomProfileCard(el as HTMLElement, {
        infoSelector: '.bili-user-profile-view__info',
        linkSelector:
          '.bili-user-profile-view__info__uname[href*="space.bilibili.com/"], .bili-user-profile-view__avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
        footerSelector: '.bili-user-profile-view__info__footer',
      })
    }

    const videoUpCards = document.querySelectorAll('.user-card-m-exp, .user-card-m')
    for (const el of videoUpCards) {
      updateLightDomProfileCard(el as HTMLElement, {
        infoSelector: '.user-info-wrapper .info, .info',
        linkSelector:
          '.user a.name[href*="space.bilibili.com/"], a.face[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
        footerSelector: '.btn-box',
      })
    }

    const avatarPopovers = document.querySelectorAll('.avatar-panel-popover')
    for (const el of avatarPopovers) {
      updateAvatarPanelPopover(el as HTMLElement)
    }
  }

  let dwellTimer: ReturnType<typeof setTimeout> | null = null
  let dwellMid = ''
  let dwellEl: Element | null = null

  const cancelDwell = () => {
    if (dwellTimer !== null) {
      clearTimeout(dwellTimer)
      dwellTimer = null
    }
    dwellMid = ''
    dwellEl = null
  }

  const onPointerOver = (e: PointerEvent) => {
    if (destroyed) {
      return
    }
    const s = getBiliIpOptions()
    if (!s.enableHoverCard || !s.accessKey) {
      return
    }
    const found = extractHoverTargetFromEvent(e)
    if (!found) {
      return
    }
    if (found.mid === dwellMid) {
      return
    }
    cancelDwell()
    if (getCachedHomeIp(found.mid)) {
      return
    }
    dwellMid = found.mid
    dwellEl = found.el
    dwellTimer = setTimeout(() => {
      dwellTimer = null
      const m = dwellMid
      dwellMid = ''
      dwellEl = null
      if (!destroyed && m && !getCachedHomeIp(m)) {
        fetchHomeIp(m).catch(() => undefined)
      }
    }, 120)
  }

  const onPointerOut = (e: PointerEvent) => {
    if (!dwellEl) {
      return
    }
    if (
      e.relatedTarget &&
      typeof dwellEl.contains === 'function' &&
      dwellEl.contains(e.relatedTarget as Node)
    ) {
      return
    }
    cancelDwell()
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerover', onPointerOver, { passive: true, capture: true })
    document.addEventListener('pointerout', onPointerOut, { passive: true, capture: true })
  }

  const unsub = passiveStore.onUpdate(kind => {
    if (destroyed || kind !== 'hover') {
      return
    }
    const s = getBiliIpOptions()
    const mid = passiveStore.lastHoverCardMid
    if (s.enableHoverCard && s.accessKey && mid && !getCachedHomeIp(mid)) {
      fetchHomeIp(mid).catch(() => undefined)
    }
    scan()
  })

  return {
    refresh: scan,
    destroy: () => {
      destroyed = true
      cancelDwell()
      if (typeof document !== 'undefined') {
        document.removeEventListener('pointerover', onPointerOver, true)
        document.removeEventListener('pointerout', onPointerOut, true)
      }
      for (const mo of shadowObservers) {
        mo.disconnect()
      }
      shadowObservers.clear()
      observedShadows = new WeakSet<ShadowRoot>()
      unsub()
    },
  }
}
