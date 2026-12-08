<template>
  <DefaultWidget :name="widgetName" :icon="widgetIcon" @click="toggle()" />
</template>

<script lang="ts">
import { DefaultWidget } from '@/ui'
import { AutoDarkSnapshot, getSnapshot, subscribeSnapshot, toggleOrResume } from '../controller'

export default Vue.extend({
  components: {
    DefaultWidget,
  },
  data() {
    return {
      snapshot: getSnapshot() as AutoDarkSnapshot,
      unsubscribe: null as (() => void) | null,
    }
  },
  computed: {
    widgetName(): string {
      if (!this.snapshot.enabled) {
        return '跟随系统 · 已停用'
      }
      const themeLabel = this.snapshot.theme === 'dark' ? '深色' : '浅色'
      return this.snapshot.isManualOverride
        ? `${themeLabel} · 手动接管`
        : `${themeLabel} · 跟随系统`
    },
    widgetIcon(): string {
      if (!this.snapshot.enabled) {
        return 'mdi-circle-off-outline'
      }
      if (this.snapshot.isManualOverride) {
        return this.snapshot.theme === 'dark' ? 'mdi-weather-night' : 'mdi-white-balance-sunny'
      }
      return 'mdi-theme-light-dark'
    },
  },
  mounted() {
    this.unsubscribe = subscribeSnapshot(next => {
      this.snapshot = next
    })
  },
  beforeDestroy() {
    if (this.unsubscribe) {
      this.unsubscribe()
      this.unsubscribe = null
    }
  },
  methods: {
    toggle() {
      toggleOrResume()
    },
  },
})
</script>
