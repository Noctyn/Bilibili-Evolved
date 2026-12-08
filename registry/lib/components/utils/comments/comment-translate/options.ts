import { defineOptionsMetadata, OptionsOfMetadata } from '@/components/define'

export enum DisplayMode {
  Replace = '替换原文（APP 同款）',
  Bilingual = '双语对照',
}

export enum TargetLocale {
  ZhCn = '简体中文',
  ZhTw = '繁體中文',
  EnUs = 'English',
  JaJp = '日本語',
  KoKr = '한국어',
}

export const targetLocaleToCode = (locale: TargetLocale): string => {
  switch (locale) {
    case TargetLocale.ZhTw:
      return 'zh-TW'
    case TargetLocale.EnUs:
      return 'en-US'
    case TargetLocale.JaJp:
      return 'ja-JP'
    case TargetLocale.KoKr:
      return 'ko-KR'
    case TargetLocale.ZhCn:
    default:
      return 'zh-CN'
  }
}

export const options = defineOptionsMetadata({
  onlyTranslatable: {
    defaultValue: true,
    displayName: '仅在可翻译评论显示按钮（APP 原生模式）',
  },
  autoTranslate: {
    defaultValue: false,
    displayName: '自动翻译外语评论',
  },
  displayMode: {
    defaultValue: DisplayMode.Replace,
    displayName: '显示模式',
    dropdownEnum: DisplayMode,
  },
  targetLocale: {
    defaultValue: TargetLocale.ZhCn,
    displayName: '目标语言',
    dropdownEnum: TargetLocale,
  },
})

export type Options = OptionsOfMetadata<typeof options>
