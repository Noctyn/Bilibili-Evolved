import { defineOptionsMetadata, OptionsOfMetadata } from '@/components/define'

export const options = defineOptionsMetadata({
  defaultOrder: {
    defaultValue: '3',
    displayName: '默认排序方式',
    dropdownEnum: {
      热度优先: '3',
      时间优先: '2',
    },
  },
  includeSubcomments: {
    defaultValue: true,
    displayName: '默认包含子评论',
  },
  defaultDelay: {
    defaultValue: 500,
    displayName: '默认请求延迟 (毫秒)',
  },
  showPageEntry: {
    defaultValue: true,
    displayName: '在页面与评论区显示快捷入口',
  },
})
export type Options = OptionsOfMetadata<typeof options>
