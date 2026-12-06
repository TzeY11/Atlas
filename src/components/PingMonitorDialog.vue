<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { AppDialog } from '@/components/ui/app-dialog'
import { tl } from '@/utils/i18n'

defineProps<{
  open: boolean
  uuid: string
  nodeName: string
}>()

const emit = defineEmits<{
  'update:open': [open: boolean]
}>()

const PingChart = defineAsyncComponent(() => import('@/components/PingChart.vue'))
</script>

<template>
  <AppDialog
    :open="open"
    :title="tl(`${nodeName} 延迟 / 丢包`, `${nodeName} Latency / Loss`)"
    :description="tl('探测任务延迟、丢包率与波动统计', 'Probe task latency, packet loss, and jitter statistics')"
    content-class="max-w-6xl"
    @update:open="emit('update:open', $event)"
  >
    <PingChart v-if="open && uuid" :uuid="uuid" />
  </AppDialog>
</template>
