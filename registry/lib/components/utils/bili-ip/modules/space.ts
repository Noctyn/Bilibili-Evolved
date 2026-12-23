import { fetchHomeIp } from '../core/api'
import { getBiliIpOptions } from '../core/env'
import { isHostHydrating } from '../core/hydration'
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge'

const SLOT_KEY = 'space-home-ip'

export interface SurfaceModule {
  refresh: (opts?: { force?: boolean }) => void
  destroy: () => void
}

function getSpaceMid(): string | null {
  const m = location.pathname.match(/^\/(\d+)/)
  return m ? m[1] : null
}

function findHeaderAnchor(): {
  container: Element
  mode: 'append'
  extraClass: string
} | null {
  const top = document.querySelector('.upinfo-detail__top')
  if (top) {
    return { container: top, mode: 'append', extraClass: 'bili-ip-space-header-slot' }
  }
  const legacy = document.querySelector('.h-basic > div:first-child, .h-basic')
  if (legacy) {
    return { container: legacy, mode: 'append', extraClass: 'bili-ip-space-header-slot' }
  }
  return null
}

export function initSpaceModule({ openSettings }: { openSettings: () => void }): SurfaceModule {
  let lastKey = ''
  let destroyed = false

  async function refresh() {
    if (destroyed || !location.hostname.startsWith('space.bilibili.com')) {
      return
    }
    const settings = getBiliIpOptions()
    const anchor = findHeaderAnchor()
    if (!anchor || isHostHydrating(anchor.container)) {
      return
    }

    if (!settings.enableSpace) {
      removeBadge(anchor.container, SLOT_KEY)
      lastKey = ''
      return
    }

    const mid = getSpaceMid()
    if (!mid) {
      return
    }

    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`
    if (lastKey === reqKey && anchor.container.querySelector(`[data-bili-ip-slot="${SLOT_KEY}"]`)) {
      return
    }
    lastKey = reqKey

    const res = await fetchHomeIp(mid)
    if (destroyed || getSpaceMid() !== mid) {
      return
    }
    const curAnchor = findHeaderAnchor()
    if (!curAnchor || isHostHydrating(curAnchor.container)) {
      lastKey = ''
      return
    }

    if (!getBiliIpOptions().enableSpace) {
      removeBadge(curAnchor.container, SLOT_KEY)
      lastKey = ''
      return
    }

    if (res.status === 'ok' && res.location) {
      const badge = createIpBadge({
        kind: 'home',
        location: res.location,
        surface: 'banner',
        tooltip: `IP属地：${res.location}`,
      })
      upsertBadge(curAnchor.container, SLOT_KEY, badge, {
        mode: curAnchor.mode,
        extraClass: curAnchor.extraClass,
      })
    } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
      const badge = createIpBadge({
        kind: 'auth',
        surface: 'banner',
        tooltip:
          res.status === 'auth_invalid'
            ? 'access_key 已失效或权限不足，点击重新扫码授权'
            : '查看个人主页 IP 属地需要扫码授权 access_key，点击配置',
        onClick: openSettings,
      })
      upsertBadge(curAnchor.container, SLOT_KEY, badge, {
        mode: curAnchor.mode,
        extraClass: curAnchor.extraClass,
      })
    }
  }

  return {
    refresh,
    destroy: () => {
      destroyed = true
      lastKey = ''
    },
  }
}
