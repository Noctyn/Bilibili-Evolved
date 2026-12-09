import { defineOptionsMetadata, OptionsOfMetadata } from '@/components/define'

export const options = defineOptionsMetadata({
  accessKey: {
    defaultValue: '',
    displayName: '授权凭证 (access_key)',
  },
  enableSpace: {
    defaultValue: true,
    displayName: '个人主页头部显示',
  },
  enableHoverCard: {
    defaultValue: true,
    displayName: '用户悬浮名片与顶栏头像卡片显示',
  },
  enableComments: {
    defaultValue: true,
    displayName: '评论区与楼中楼显示',
  },
  enableVideo: {
    defaultValue: true,
    displayName: '视频详情页显示',
  },
  enableDynamic: {
    defaultValue: true,
    displayName: '动态与专栏显示',
  },
  showUidInCard: {
    defaultValue: true,
    displayName: '在用户悬浮名片中显示 UID（点击复制）',
  },
  showDynamicViews: {
    defaultValue: true,
    displayName: '显示动态/专栏浏览量',
  },
})

export type Options = OptionsOfMetadata<typeof options>
