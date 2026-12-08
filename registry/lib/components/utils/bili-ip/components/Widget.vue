<template>
  <DefaultWidget name="IP 属地设置" icon="mdi-map-marker-radius-outline" @click="openSettings()" />
</template>

<script lang="ts">
import { DefaultWidget } from '@/ui'
import { openSettings } from '../core/controller'

export default Vue.extend({
  components: {
    DefaultWidget,
  },
  methods: {
    openSettings() {
      openSettings()
    },
  },
})
</script>
