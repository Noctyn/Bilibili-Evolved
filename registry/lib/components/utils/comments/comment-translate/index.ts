import { defineComponentMetadata } from '@/components/define'
import { addComponentListener, removeComponentListener } from '@/core/settings'
import { allVideoUrls, columnUrls, feedsUrls } from '@/core/utils/urls'
import { CommentTranslateController } from './controller'
import { options } from './options'

const extraCommentUrls = [
  /^https:\/\/www\.bilibili\.com\/opus\//,
  /^https:\/\/www\.bilibili\.com\/read\//,
  /^https:\/\/www\.bilibili\.com\/audio\//,
  /^https:\/\/www\.bilibili\.com\/v\/topic\//,
  /^https:\/\/www\.bilibili\.com\/blackboard\//,
  /^https:\/\/h\.bilibili\.com\//,
]

const controller = new CommentTranslateController()
const watchedOptions = [
  'commentTranslate.onlyTranslatable',
  'commentTranslate.autoTranslate',
  'commentTranslate.displayMode',
  'commentTranslate.targetLocale',
]

let optionListener: (() => void) | null = null

const entry = () => {
  controller.start()
  if (!optionListener) {
    optionListener = () => {
      controller.refresh()
    }
  }
  const listener = optionListener
  watchedOptions.forEach(path => {
    addComponentListener(path, listener, false)
  })
}

const unload = () => {
  const listener = optionListener
  if (listener) {
    watchedOptions.forEach(path => {
      removeComponentListener(path, listener)
    })
  }
  controller.stop()
}

export const component = defineComponentMetadata({
  name: 'commentTranslate',
  displayName: '评论区翻译',
  author: {
    name: 'Noctyn',
    link: 'https://github.com/Noctyn',
  },
  tags: [componentsTags.utils],
  urlInclude: [...allVideoUrls, ...feedsUrls, ...columnUrls, ...extraCommentUrls],
  instantStyles: [
    {
      name: 'comment-translate',
      style: () => import('./comment-translate.scss'),
      shadowDom: true,
    },
  ],
  options,
  entry,
  reload: entry,
  unload,
})
