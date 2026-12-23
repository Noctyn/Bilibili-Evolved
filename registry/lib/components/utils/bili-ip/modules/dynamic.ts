/* eslint-disable no-underscore-dangle */
import {
  fetchArticlePublishIp,
  fetchDynamicDetailGrpc,
  fetchDynamicSpacePublishIps,
  fetchOpusDetail,
  fetchVideoPublishIp,
} from '../core/api'
import { getBiliIpOptions, pageWindow } from '../core/env'
import { isHostHydrating } from '../core/hydration'
import { passiveStore } from '../core/interceptor'
import { extractBvid, extractMidFromUrl, normalizeLocation } from '../core/location'
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge'
import type { SurfaceModule } from './space'

const DYN_PUB_SLOT = 'dyn-pub-ip'
const OPUS_PUB_SLOT = 'opus-pub-ip'
const ARTICLE_PUB_SLOT = 'article-pub-ip'

function extractPageDetailDynId(): string {
  if (location.hostname === 't.bilibili.com') {
    const m = location.pathname.match(/^\/(\d+)/)
    return m ? m[1] : ''
  }
  const opusMatch = location.pathname.match(/^\/opus\/(\d+)/)
  return opusMatch ? opusMatch[1] : ''
}

function readVueDataCandidate(el: any): any {
  try {
    const nodes = [el, el?.wrappedJSObject]
    for (const node of nodes) {
      if (!node || typeof node !== 'object') {
        continue
      }
      const v = node.__vue__
      if (v) {
        const data = v.data || v.item || v.$props?.data || v.$props?.item
        if (data && typeof data === 'object') {
          return data
        }
      }
      const pc = node.__vueParentComponent
      if (pc) {
        const data = pc.props?.data || pc.props?.item || pc.ctx?.data
        if (data && typeof data === 'object') {
          return data
        }
      }
    }
  } catch {
    // ignore cross-realm Vue access failures
  }
  return null
}

function extractVueDynMeta(itemEl: Element) {
  const data = readVueDataCandidate(itemEl)
  if (!data) {
    return null
  }
  const auth = data.modules?.module_author
  const major = data.modules?.module_dynamic?.major
  let id = ''
  if (data.id_str) {
    id = String(data.id_str)
  } else if (data.id) {
    id = String(data.id)
  }
  return {
    id,
    type: data.type || '',
    mid: auth?.mid ? String(auth.mid) : '',
    pubLocationText: normalizeLocation(auth?.pub_location_text),
    bvid:
      major?.archive?.bvid ||
      extractBvid(major?.archive?.jump_url) ||
      extractBvid(major?.opus?.jump_url) ||
      null,
  }
}

function findDynMetadata(itemEl: Element) {
  const ownVideoLink = [...itemEl.querySelectorAll('a[href*="/video/BV"]')].find(
    a => !a.closest('.bili-dyn-card-orig'),
  )
  const domBvid = extractBvid(ownVideoLink?.getAttribute('href') || '')

  const dynIdAttr = itemEl.getAttribute('dyn-id') || itemEl.getAttribute('data-id') || ''
  const opusLink = [
    ...itemEl.querySelectorAll('a[href*="/opus/"], a[href*="t.bilibili.com/"]'),
  ].find(a => !a.closest('.bili-dyn-card-orig'))
  let dynId = dynIdAttr
  if (!dynId && opusLink) {
    const m = (opusLink.getAttribute('href') || '').match(/(?:opus|t\.bilibili\.com)\/(\d+)/)
    if (m) {
      dynId = m[1]
    }
  }
  const vueMeta = extractVueDynMeta(itemEl)
  if (!dynId && vueMeta?.id) {
    dynId = vueMeta.id
  }
  if (!dynId && !itemEl.closest('.bili-dyn-card-orig')) {
    const isDetailContext =
      location.hostname === 't.bilibili.com' ||
      document.querySelectorAll('.bili-dyn-item').length === 1
    if (isDetailContext) {
      dynId = extractPageDetailDynId()
    }
  }

  let meta = dynId ? passiveStore.dynamics.get(dynId) || null : null
  if (!meta) {
    const nameText = itemEl.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''
    const timeText = itemEl.querySelector('.bili-dyn-time')?.textContent?.trim() || ''
    meta = passiveStore.findDynamicByNameAndTime(nameText, timeText)
  }

  const avatarLink = [...itemEl.querySelectorAll('a[href*="space.bilibili.com/"]')].find(
    a => !a.closest('.bili-dyn-card-orig'),
  )
  const spacePathMid = location.hostname.startsWith('space.bilibili.com')
    ? (location.pathname.match(/^\/(\d+)/) || [])[1] || ''
    : ''
  const mid =
    meta?.mid ||
    vueMeta?.mid ||
    extractMidFromUrl(avatarLink?.getAttribute('href') || '') ||
    spacePathMid

  const isForward =
    (meta?.type || vueMeta?.type) === 'DYNAMIC_TYPE_FORWARD' ||
    Boolean(itemEl.querySelector('.bili-dyn-card-orig'))
  const bvid = isForward
    ? meta?.bvid || vueMeta?.bvid || null
    : meta?.bvid || vueMeta?.bvid || domBvid || null

  return {
    dynId: meta?.id || dynId,
    mid,
    bvid,
    pubLocationText: normalizeLocation(meta?.pubLocationText || vueMeta?.pubLocationText || ''),
  }
}

export function initDynamicModule(): SurfaceModule {
  let destroyed = false

  async function hydrateDynamicItem(itemEl: HTMLElement) {
    if (destroyed) {
      return
    }
    const settings = getBiliIpOptions()
    if (!settings.enableDynamic) {
      removeBadge(itemEl, DYN_PUB_SLOT)
      return
    }
    if (!itemEl.isConnected || isHostHydrating(itemEl)) {
      return
    }
    const { dynId, mid, bvid, pubLocationText } = findDynMetadata(itemEl)

    const timeEl = itemEl.querySelector('.bili-dyn-time')
    if (!timeEl) {
      delete itemEl.dataset.biliIpSig
      return
    }
    if (!dynId && !bvid && !pubLocationText) {
      delete itemEl.dataset.biliIpSig
      return
    }

    let pubLoc = normalizeLocation(pubLocationText)
    let resolvedMid = mid
    let resolvedBvid = bvid

    if (!pubLoc && !resolvedBvid && dynId && !resolvedMid) {
      const detail = await fetchOpusDetail(dynId)
      if (detail) {
        pubLoc = normalizeLocation(detail.pubLocationText)
        resolvedMid = detail.mid || ''
        resolvedBvid = detail.bvid || null
      }
    }

    if (!pubLoc && resolvedBvid) {
      pubLoc =
        passiveStore.getVideoLocation(resolvedBvid) ||
        (await fetchVideoPublishIp({ bvid: resolvedBvid }))
    } else if (!pubLoc && settings.accessKey && dynId) {
      if (resolvedMid) {
        const map = await fetchDynamicSpacePublishIps(resolvedMid)
        pubLoc = normalizeLocation(map[dynId] || '')
      }
      if (!pubLoc) {
        pubLoc = normalizeLocation(await fetchDynamicDetailGrpc(dynId))
      }
    }

    pubLoc = normalizeLocation(pubLoc)
    if (destroyed || !pubLoc || !timeEl.isConnected || isHostHydrating(timeEl)) {
      return
    }
    if (!getBiliIpOptions().enableDynamic) {
      removeBadge(itemEl, DYN_PUB_SLOT)
      return
    }
    upsertBadge(
      timeEl,
      DYN_PUB_SLOT,
      createIpBadge({
        kind: 'publish',
        location: pubLoc,
        surface: 'inline',
        tooltip: `IP属地：${pubLoc}`,
      }),
      { mode: 'after' },
    )
  }

  const itemObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          entries => {
            if (destroyed) {
              return
            }
            for (const entry of entries) {
              if (!entry.isIntersecting) {
                continue
              }
              const el = entry.target as HTMLElement
              itemObserver?.unobserve(el)
              hydrateDynamicItem(el)
            }
          },
          { rootMargin: '160px' },
        )
      : null

  async function hydrateArticlePage() {
    if (destroyed) {
      return
    }
    const m = location.pathname.match(/^\/read\/cv(\d+)/i)
    if (!m) {
      return
    }
    const cvId = m[1]
    const settings = getBiliIpOptions()

    const detailEl = document.querySelector(
      '.article-detail, .article-read-info',
    ) as HTMLElement | null
    if (!detailEl || isHostHydrating(detailEl)) {
      return
    }
    if (!settings.enableDynamic) {
      removeBadge(detailEl, ARTICLE_PUB_SLOT)
      delete detailEl.dataset.biliIpPubKey
      return
    }

    const publishText = detailEl.querySelector('.publish-text')
    if (!publishText || isHostHydrating(publishText)) {
      return
    }

    if (
      detailEl.dataset.biliIpPubKey === cvId &&
      detailEl.querySelector(`[data-bili-ip-slot="${ARTICLE_PUB_SLOT}"]`)
    ) {
      return
    }
    detailEl.dataset.biliIpPubKey = cvId

    const loc = await fetchArticlePublishIp(cvId)
    if (destroyed || !loc) {
      return
    }

    const curDetail = document.querySelector(
      '.article-detail, .article-read-info',
    ) as HTMLElement | null
    const curPublishText = curDetail?.querySelector('.publish-text')
    if (!curDetail || !curPublishText || isHostHydrating(curPublishText)) {
      delete detailEl.dataset.biliIpPubKey
      return
    }
    if (!getBiliIpOptions().enableDynamic) {
      removeBadge(curDetail, ARTICLE_PUB_SLOT)
      return
    }

    const ok = upsertBadge(
      curPublishText,
      ARTICLE_PUB_SLOT,
      createIpBadge({
        kind: 'publish',
        location: loc,
        surface: 'inline',
        tooltip: `IP属地：${loc}`,
      }),
      { mode: 'after' },
    )
    if (!ok) {
      delete detailEl.dataset.biliIpPubKey
    }
  }

  async function hydrateOpusPage() {
    if (destroyed) {
      return
    }
    const m = location.pathname.match(/^\/opus\/(\d+)/)
    if (!m) {
      return
    }
    const opusId = m[1]
    const settings = getBiliIpOptions()

    const authEl = document.querySelector('.opus-module-author') as HTMLElement | null
    if (!authEl || isHostHydrating(authEl)) {
      return
    }

    if (!settings.enableDynamic) {
      removeBadge(authEl, OPUS_PUB_SLOT)
      delete authEl.dataset.biliIpPubKey
      return
    }

    const pubTextEl =
      authEl.querySelector('.opus-module-author__pub__text') ||
      authEl.querySelector('.opus-module-author__pub')
    if (!pubTextEl || isHostHydrating(pubTextEl)) {
      return
    }

    const reqKey = `${opusId}|${settings.accessKey ? 1 : 0}`
    if (
      authEl.dataset.biliIpPubKey === reqKey &&
      authEl.querySelector(`[data-bili-ip-slot="${OPUS_PUB_SLOT}"]`)
    ) {
      return
    }
    authEl.dataset.biliIpPubKey = reqKey

    let meta = passiveStore.dynamics.get(opusId) || null
    if (!meta) {
      const detail = await fetchOpusDetail(opusId)
      if (detail) {
        meta = {
          id: opusId,
          type: '',
          mid: detail.mid,
          name: '',
          pubTime: '',
          pubAction: '',
          pubLocationText: detail.pubLocationText,
          bvid: detail.bvid,
        }
      }
    }

    let pubLoc = meta?.pubLocationText || ''
    if (!pubLoc) {
      const basic = pageWindow?.__INITIAL_STATE__?.detail?.basic
      if (basic?.rid_str && basic.article_type === 0) {
        pubLoc = await fetchArticlePublishIp(basic.rid_str)
      }
    }
    if (!pubLoc && meta?.bvid) {
      pubLoc =
        passiveStore.getVideoLocation(meta.bvid) || (await fetchVideoPublishIp({ bvid: meta.bvid }))
    }
    if (!pubLoc && settings.accessKey) {
      pubLoc = await fetchDynamicDetailGrpc(opusId)
    }
    if (destroyed || !pubLoc) {
      return
    }

    const curAuth = document.querySelector('.opus-module-author') as HTMLElement | null
    const curPubText =
      curAuth?.querySelector('.opus-module-author__pub__text') ||
      curAuth?.querySelector('.opus-module-author__pub')
    if (!curAuth || !curPubText || isHostHydrating(curPubText)) {
      delete authEl.dataset.biliIpPubKey
      return
    }
    if (!getBiliIpOptions().enableDynamic) {
      removeBadge(curAuth, OPUS_PUB_SLOT)
      return
    }

    const ok = upsertBadge(
      curPubText,
      OPUS_PUB_SLOT,
      createIpBadge({
        kind: 'publish',
        location: pubLoc,
        surface: 'inline',
        tooltip: `IP属地：${pubLoc}`,
      }),
      { mode: 'after' },
    )
    if (!ok) {
      delete authEl.dataset.biliIpPubKey
    }
  }

  function scanDynamicItems() {
    if (destroyed) {
      return
    }
    const enabled = getBiliIpOptions().enableDynamic
    const items = document.querySelectorAll('.bili-dyn-item')
    for (const item of items) {
      const el = item as HTMLElement
      if (!el.isConnected || isHostHydrating(el)) {
        continue
      }
      if (!enabled) {
        removeBadge(el, DYN_PUB_SLOT)
        delete el.dataset.biliIpSig
        continue
      }
      const meta = findDynMetadata(el)
      const sig = `${meta.dynId || ''}|${meta.bvid || ''}|${
        el.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''
      }|${el.querySelector('.bili-dyn-time')?.textContent?.trim() || ''}|${
        getBiliIpOptions().accessKey ? 1 : 0
      }`
      if (
        el.dataset.biliIpSig === sig &&
        el.querySelector(`[data-bili-ip-slot="${DYN_PUB_SLOT}"]`)
      ) {
        continue
      }
      el.dataset.biliIpSig = sig
      if (itemObserver) {
        itemObserver.observe(el)
      } else {
        hydrateDynamicItem(el)
      }
    }
  }

  const unsub = passiveStore.onUpdate(kind => {
    if (!destroyed && (kind === 'dynamic' || kind === 'video')) {
      scanDynamicItems()
      hydrateOpusPage()
    }
  })

  function isDynamicEligiblePage(): boolean {
    const host = location.hostname
    if (host === 't.bilibili.com' || host.startsWith('space.bilibili.com')) {
      return true
    }
    const p = location.pathname
    return p.startsWith('/opus/') || /^\/read\/cv\d+/i.test(p) || p.startsWith('/v/topic/')
  }

  function refresh() {
    if (destroyed || !isDynamicEligiblePage()) {
      return
    }
    scanDynamicItems()
    hydrateOpusPage()
    hydrateArticlePage()
  }

  return {
    refresh,
    destroy: () => {
      destroyed = true
      itemObserver?.disconnect()
      unsub()
    },
  }
}
