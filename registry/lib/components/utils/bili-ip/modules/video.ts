/* eslint-disable no-underscore-dangle */
import { fetchVideoPublishIp } from '../core/api'
import { getBiliIpOptions, pageWindow } from '../core/env'
import { isHostHydrating } from '../core/hydration'
import { passiveStore } from '../core/interceptor'
import { extractBvid } from '../core/location'
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge'
import type { SurfaceModule } from './space'

const VID_PUB_SLOT = 'video-pub-ip'

function getCurrentVideoId(): { bvid?: string; aid?: string | number } | null {
  const bvid = extractBvid(location.pathname) || extractBvid(location.href)
  if (bvid) {
    return { bvid }
  }
  const state = pageWindow?.__INITIAL_STATE__
  if (state?.bvid) {
    return { bvid: state.bvid }
  }
  if (state?.aid) {
    return { aid: state.aid }
  }
  return null
}

export function initVideoModule(): SurfaceModule {
  let lastVidKey = ''
  let destroyed = false

  async function refreshVideoPublishIp() {
    if (destroyed) {
      return
    }
    const metaList = document.querySelector('.video-info-detail-list')
    if (!metaList || isHostHydrating(metaList)) {
      return
    }
    const settings = getBiliIpOptions()
    if (!settings.enableVideo) {
      removeBadge(metaList, VID_PUB_SLOT)
      lastVidKey = ''
      return
    }

    const vid = getCurrentVideoId()
    if (!vid) {
      return
    }
    const vidKey = vid.bvid || String(vid.aid)

    if (lastVidKey === vidKey && metaList.querySelector(`[data-bili-ip-slot="${VID_PUB_SLOT}"]`)) {
      return
    }
    lastVidKey = vidKey

    let loc = vid.bvid ? passiveStore.getVideoLocation(vid.bvid) : ''
    if (!loc) {
      loc = await fetchVideoPublishIp(vid)
    }
    if (destroyed || !loc) {
      return
    }
    const curVid = getCurrentVideoId()
    if (!curVid || (curVid.bvid || String(curVid.aid)) !== vidKey) {
      return
    }
    if (!getBiliIpOptions().enableVideo) {
      return
    }

    const curMeta = document.querySelector('.video-info-detail-list')
    if (!curMeta || isHostHydrating(curMeta)) {
      lastVidKey = ''
      return
    }
    const pubdateEl = curMeta.querySelector('.pubdate-ip, .pubdate')
    const badge = createIpBadge({
      kind: 'publish',
      location: loc,
      surface: 'video-meta',
      tooltip: `IP属地：${loc}`,
    })
    const inserted = pubdateEl
      ? upsertBadge(pubdateEl, VID_PUB_SLOT, badge)
      : upsertBadge(curMeta, VID_PUB_SLOT, badge)
    if (!inserted) {
      lastVidKey = ''
    }
  }

  const unsub = passiveStore.onUpdate(kind => {
    if (!destroyed && kind === 'video') {
      refreshVideoPublishIp()
    }
  })

  function refresh() {
    if (
      destroyed ||
      !/^\/(video|list|bangumi\/play|cheese\/play|festival)\//.test(location.pathname)
    ) {
      return
    }
    refreshVideoPublishIp()
  }

  return {
    refresh,
    destroy: () => {
      destroyed = true
      lastVidKey = ''
      unsub()
    },
  }
}
