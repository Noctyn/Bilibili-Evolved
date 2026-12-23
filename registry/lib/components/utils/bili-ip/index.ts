import { defineComponentMetadata } from '@/components/define'
import { addComponentListener, removeComponentListener } from '@/core/settings'
import { refreshAll, startBiliIp, stopBiliIp } from './core/controller'
import { invalidateBiliIpOptionsCache } from './core/env'
import { options } from './options'

const OPTION_KEYS = [
  'accessKey',
  'enableSpace',
  'enableHoverCard',
  'enableComments',
  'enableVideo',
  'enableDynamic',
  'showUidInCard',
] as const

const optionListeners = new Map<string, () => void>()

const entry = () => {
  for (const key of OPTION_KEYS) {
    const path = `biliIp.${key}`
    if (!optionListeners.has(path)) {
      const listener = () => {
        invalidateBiliIpOptionsCache()
        refreshAll({ force: true })
      }
      optionListeners.set(path, listener)
      addComponentListener(path, listener)
    }
  }
  startBiliIp()
}

const unload = () => {
  for (const [path, listener] of optionListeners.entries()) {
    removeComponentListener(path, listener)
  }
  optionListeners.clear()
  stopBiliIp()
}

export const component = defineComponentMetadata({
  name: 'biliIp',
  displayName: '全站 IP 属地显示',
  author: {
    name: 'Noctyn',
    link: 'https://github.com/Noctyn',
  },
  entry,
  reload: entry,
  unload,
  widget: {
    component: () => import('./components/Widget.vue').then(m => m.default),
  },
  tags: [componentsTags.utils, componentsTags.video, componentsTags.feeds],
  urlInclude: [
    /^https:\/\/www\.bilibili\.com\//,
    /^https:\/\/space\.bilibili\.com\//,
    /^https:\/\/t\.bilibili\.com\//,
    /^https:\/\/search\.bilibili\.com\//,
    /^https:\/\/live\.bilibili\.com\//,
    /^https:\/\/message\.bilibili\.com\//,
    /^https:\/\/manga\.bilibili\.com\//,
  ],
  options,
})
