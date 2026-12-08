import {
  fetchDynamicDetailGrpc,
  fetchDynamicSpacePublishIps,
  fetchOpusDetail,
  fetchVideoPublishIp,
} from '../core/api'
import { getBiliIpOptions } from '../core/env'
import { isHostHydrating } from '../core/hydration'
import { passiveStore } from '../core/interceptor'
import { extractBvid, extractMidFromUrl } from '../core/location'
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge'
import type { SurfaceModule } from './space'

const DYN_PUB_SLOT = 'dyn-pub-ip'
const OPUS_PUB_SLOT = 'opus-pub-ip'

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

  let meta = dynId ? passiveStore.dynamics.get(dynId) || null : null
  if (!meta) {
    const nameText = itemEl.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''
    const timeText = itemEl.querySelector('.bili-dyn-time')?.textContent?.trim() || ''
    for (const candidate of passiveStore.dynamics.values()) {
      if (candidate.name && candidate.name === nameText) {
        if (!timeText || (candidate.pubTime && timeText.includes(candidate.pubTime))) {
          meta = candidate
          break
        }
      }
    }
  }

  const avatarLink = [...itemEl.querySelectorAll('a[href*="space.bilibili.com/"]')].find(
    a => !a.closest('.bili-dyn-card-orig'),
  )
  const spacePathMid = location.hostname.startsWith('space.bilibili.com')
    ? (location.pathname.match(/^\/(\d+)/) || [])[1] || ''
    : ''
  const mid = meta?.mid || extractMidFromUrl(avatarLink?.getAttribute('href') || '') || spacePathMid

  const isForward =
    meta?.type === 'DYNAMIC_TYPE_FORWARD' || Boolean(itemEl.querySelector('.bili-dyn-card-orig'))
  const bvid = isForward ? meta?.bvid || null : meta?.bvid || domBvid || null

  return {
    dynId: meta?.id || dynId,
    mid,
    bvid,
    pubLocationText: meta?.pubLocationText || '',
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
      return
    }

    let pubLoc = pubLocationText
    if (bvid) {
      pubLoc = passiveStore.getVideoLocation(bvid) || (await fetchVideoPublishIp({ bvid }))
    } else if (!pubLoc && settings.accessKey && dynId) {
      if (mid) {
        const map = await fetchDynamicSpacePublishIps(mid)
        pubLoc = map[dynId] || ''
      }
      if (!pubLoc) {
        pubLoc = await fetchDynamicDetailGrpc(dynId)
      }
    }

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

    const pubTextEl = authEl.querySelector('.opus-module-author__pub__text')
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
    const curPubText = curAuth?.querySelector('.opus-module-author__pub__text')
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
      const sig = `${el.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''}|${
        el.querySelector('.bili-dyn-time')?.textContent?.trim() || ''
      }|${getBiliIpOptions().accessKey ? 1 : 0}`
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

  function refresh() {
    if (destroyed) {
      return
    }
    scanDynamicItems()
    hydrateOpusPage()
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
