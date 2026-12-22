import { defineComponentMetadata } from '@/components/define'
import { addComponentListener, removeComponentListener } from '@/core/settings'
import { removeStyle } from '@/core/style'
import { allVideoUrls, columnUrls, feedsUrls, matchCurrentPage } from '@/core/utils/urls'
import { options } from './options'
import { pageEntryManager } from './core/page-entry'
import { closeExportPanel } from './core/panel-controller'

const localePathGroup = '(?:zh-Hans|zh-Hant|en|ja|th|ar|pt|es|id|ms|ru|tr|vi)'

const extraCommentUrls = [
  /^https:\/\/www\.bilibili\.com\/opus\//,
  /^https:\/\/www\.bilibili\.com\/read\//,
  /^https:\/\/www\.bilibili\.com\/audio\//,
  /^https:\/\/www\.bilibili\.com\/v\/topic\//,
  /^https:\/\/www\.bilibili\.com\/blackboard\//,
  /^https:\/\/www\.bilibili\.com\/blackroom\//,
  /^https:\/\/h\.bilibili\.com\//,
  new RegExp(`^https://manga\\.bilibili\\.com/(?:${localePathGroup}/)?detail/`),
  new RegExp(
    `^https://www\\.bilibili\\.com/${localePathGroup}/(?:video|list|medialist/play|bangumi/play|cheese|festival|v/topic|opus|read|audio|blackboard|blackroom)/`,
  ),
]

let showEntryListener: ((enabled: boolean) => void) | null = null

const entry = () => {
  if (!showEntryListener) {
    showEntryListener = (enabled: boolean) => {
      if (enabled !== false) {
        pageEntryManager.start()
      } else {
        pageEntryManager.stop()
      }
    }
  }
  addComponentListener('exportComment.showPageEntry', showEntryListener, true)
}

const unload = () => {
  if (showEntryListener) {
    removeComponentListener('exportComment.showPageEntry', showEntryListener)
  }
  pageEntryManager.stop()
  closeExportPanel()
  removeStyle('export-comment-panel')
}

export const component = defineComponentMetadata({
  name: 'exportComment',
  displayName: '导出评论区',
  author: {
    name: 'Noctyn',
    link: 'https://github.com/Noctyn',
  },
  entry,
  reload: entry,
  unload,
  widget: {
    component: () => import('./components/Widget.vue').then(m => m.default),
    condition: () => matchCurrentPage(allVideoUrls, feedsUrls, columnUrls, extraCommentUrls),
  },
  tags: [componentsTags.video, componentsTags.feeds, componentsTags.utils],
  urlInclude: [...allVideoUrls, ...feedsUrls, ...columnUrls, ...extraCommentUrls],
  options,
})
