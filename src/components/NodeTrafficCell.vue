<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import { computed } from 'vue'
import TrafficProgress from '@/components/TrafficProgress.vue'
import { useNodeTraffic } from '@/composables/useNodeTraffic'
import { useAppStore } from '@/stores/app'
import { formatBytesWithConfig } from '@/utils/helper'
import { tl } from '@/utils/i18n'

const props = defineProps<{ node: NodeData }>()
const app = useAppStore()
const { up, down, used, percentage, remaining, label, available: observed, basis } = useNodeTraffic(() => props.node)
const available = computed(() => observed.value && basis.value !== 'billing-cycle-partial')
const bytes = (value: number | null | undefined) => value === null ? '—' : formatBytesWithConfig(value ?? 0, app.byteDecimals)
</script>

<template>
  <div class="group min-w-0" :title="`${label}${basis === 'machine-cumulative' ? tl('（累计参考，非周期配额）', ' (cumulative reference, not a cycle quota)') : ''} · ↑ ${bytes(up)} / ↓ ${bytes(down)}${remaining === null ? '' : ` · ${tl('剩余', 'Left')} ${bytes(remaining)}`}`" data-machine-traffic :data-traffic-basis="basis" :data-traffic-used="used" :data-traffic-percentage="percentage" :data-traffic-remaining="remaining">
    <div class="w-full space-y-1">
      <div class="truncate text-[11px] font-medium text-foreground/75">
        <span class="inline group-hover:hidden">{{ basis === 'machine-cumulative' ? tl('累计 ', 'Cum. ') : '' }}{{ percentage !== null ? `${percentage.toFixed(1)}%` : available && node.traffic_limit <= 0 ? '∞' : label }}</span>
        <span class="hidden group-hover:inline">{{ used === null ? label : bytes(used) }} / {{ node.traffic_limit > 0 ? bytes(node.traffic_limit) : '∞' }}</span>
      </div>
      <TrafficProgress v-if="node.traffic_limit > 0" :upload="available ? up ?? 0 : 0" :download="available ? down ?? 0 : 0" :traffic-limit="node.traffic_limit" :traffic-limit-type="node.traffic_limit_type || 'sum'" height="4px" :class="!available && 'opacity-30'" :aria-hidden="!available || undefined" />
    </div>
  </div>
</template>
