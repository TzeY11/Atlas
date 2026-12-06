<script setup lang="ts">
import type { ReturnCarrier } from '@/utils/returnRouteClassification'
import type { ReturnRouteDisplay } from '@/utils/returnRoutes'
import { computed } from 'vue'
import { useNodeReturnRoutes } from '@/composables/useNodeReturnRoutes'
import { useAppStore } from '@/stores/app'
import { isEnglish, tl } from '@/utils/i18n'
import { compactReturnRoute, summaryReturnRoutes } from '@/utils/returnRouteDisplay'

const props = defineProps<{ uuid: string, carrier: ReturnCarrier }>()
const app = useAppStore()
const { entries, visible } = useNodeReturnRoutes(() => props.uuid)
const entry = computed(() => summaryReturnRoutes(entries.value, app.privateFeaturesAllowed).find(value => value.carrier === props.carrier))

const COMPACT_ROUTE_EN: Record<string, string> = {
  未测: 'N/A',
  过期: 'Exp',
  超时: 'T/O',
  失败: 'Fail',
  协议分歧: 'Diff',
  待复核: 'Check',
  未知: 'Unk',
}

function formatCompactRoute(value: ReturnRouteDisplay): string {
  const compact = compactReturnRoute(value)
  return isEnglish.value ? (COMPACT_ROUTE_EN[compact] ?? compact) : compact
}
</script>

<template>
  <span v-if="visible && entry" :data-ping-route-carrier="carrier" class="inline-flex min-w-0 items-center gap-0.5 text-[9px] font-normal leading-none text-muted-foreground/80" :title="`${entry.label} · ${entry.source === 'manual' ? tl('管理员手动标注', 'Manually labeled by admin') : tl('当前观测', 'Current observation')}${tl('，非商业认证', ' (not commercially certified)')}`">
    <span aria-hidden="true" class="shrink-0 text-muted-foreground/40">·</span>
    <span class="max-w-9 truncate">{{ formatCompactRoute(entry) }}</span>
  </span>
</template>
