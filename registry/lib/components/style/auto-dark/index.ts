import { defineComponentMetadata } from '@/components/define'
import { addComponentListener, removeComponentListener } from '@/core/settings'
import { earlyBoot, onOptionChanged, startAutoDark, stopAutoDark } from './controller'
import { Options, options } from './options'

const name = 'biliAutoDark'
const urlExclude = [/^https:\/\/api\.bilibili\.com\//, /^https:\/\/passport\.bilibili\.com\//]

const watchedOptionKeys: Array<keyof Options> = [
  'enabled',
  'manualHold',
  'antiFlicker',
  'reloadOnSwitch',
  'syncIntegratedDarkMode',
  'debug',
]

const optionListeners = new Map<string, () => void>()

const entry = () => {
  watchedOptionKeys.forEach(key => {
    const path = `${name}.${key}`
    if (!optionListeners.has(path)) {
      const listener = () => onOptionChanged(key)
      optionListeners.set(path, listener)
      addComponentListener(path, listener, false)
    }
  })
  startAutoDark()
}

const unload = () => {
  optionListeners.forEach((listener, path) => {
    removeComponentListener(path, listener)
  })
  optionListeners.clear()
  stopAutoDark()
}

export const component = defineComponentMetadata({
  name,
  displayName: '官方深色模式 · 跟随系统',
  author: {
    name: 'Noctyn',
    link: 'https://github.com/Noctyn',
  },
  tags: [componentsTags.style, componentsTags.general],
  urlExclude,
  instantStyles: [
    {
      name: 'bili-auto-dark',
      style: () => import('./auto-dark.scss'),
    },
  ],
  options,
  widget: {
    component: () => import('./components/Widget.vue').then(m => m.default),
  },
  entry,
  reload: entry,
  unload,
  plugin: {
    displayName: '官方深色模式 · 跟随系统 - 提前注入',
    description: {
      'zh-CN':
        '在首屏渲染前提前对齐系统深浅色与防白屏覆盖层，减少首页、动态页与个人空间的 CSR 白屏闪烁。',
    },
    async setup() {
      if (urlExclude.some(pattern => pattern.test(document.URL))) {
        return
      }
      const { isComponentEnabled, settings } = await import('@/core/settings')
      const enabled =
        settings.userComponents[name]?.settings?.enabled ??
        settings.components[name]?.enabled ??
        isComponentEnabled(name)
      if (enabled) {
        earlyBoot()
      }
    },
  },
})
