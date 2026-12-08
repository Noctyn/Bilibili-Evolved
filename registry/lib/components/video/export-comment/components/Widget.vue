<template>
  <DefaultWidget
    ref="button"
    name="导出评论区"
    icon="mdi-comment-text-multiple-outline"
    @click="togglePanel()"
  />
</template>

<script lang="ts">
import { DefaultWidget } from '@/ui'
import { toggleExportPanel } from '../core/panel-controller'

export default Vue.extend({
  components: {
    DefaultWidget,
  },
  methods: {
    togglePanel() {
      return toggleExportPanel(this.$refs.button as HTMLElement)
    },
  },
})
</script>
