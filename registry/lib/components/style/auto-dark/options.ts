import { defineOptionsMetadata, OptionsOfMetadata } from '@/components/define'

export enum ManualHold {
  Next = '系统主题下次变化',
  Min30 = '30 分钟',
  Min120 = '2 小时',
  Forever = '直到手动恢复',
}

export const options = defineOptionsMetadata({
  enabled: {
    defaultValue: true,
    displayName: '启用跟随系统',
  },
  manualHold: {
    defaultValue: ManualHold.Next,
    displayName: '手动接管时长',
    dropdownEnum: ManualHold,
  },
  antiFlicker: {
    defaultValue: true,
    displayName: '零闪烁补偿（首屏与 CSR 加载前压住白底）',
  },
  reloadOnSwitch: {
    defaultValue: false,
    displayName: '切换时刷新页面（主题最完整）',
  },
  syncIntegratedDarkMode: {
    defaultValue: true,
    displayName: '同步 Bilibili-Evolved 界面深色状态',
  },
  debug: {
    defaultValue: false,
    displayName: '控制台输出调试日志',
  },
})

export type Options = OptionsOfMetadata<typeof options>

export const DEFAULT_OPTIONS: Options = {
  enabled: true,
  manualHold: ManualHold.Next,
  antiFlicker: true,
  reloadOnSwitch: false,
  syncIntegratedDarkMode: true,
  debug: false,
}
