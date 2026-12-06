<script setup lang="ts">
import { computed } from 'vue'
import ProtocolRouteEvidence from '@/components/ProtocolRouteEvidence.vue'
import ReturnRouteSummary from '@/components/ReturnRouteSummary.vue'
import { useNodeReturnRoutes } from '@/composables/useNodeReturnRoutes'
import { useAppStore } from '@/stores/app'
import { formatCarrierLabel, tl } from '@/utils/i18n'
import { RETURN_CARRIER_NAMES } from '@/utils/returnRouteClassification'
import { returnRouteTime, summaryReturnRoutes } from '@/utils/returnRouteDisplay'

const props = defineProps<{ uuid: string }>()
const app = useAppStore()
const { entries, visible, companionStatus, rawEvidence, protocolEvidence } = useNodeReturnRoutes(() => props.uuid)
const canInspect = computed(() => app.privateFeaturesAllowed)
const current = computed(() => summaryReturnRoutes(entries.value, canInspect.value))
const sourceNames = computed(() => ({
  manual: tl('手动', 'Manual'),
  auto: tl('自动', 'Auto'),
  fixture: tl('模拟', 'Fixture'),
  replay: tl('历史实测回放', 'Replay'),
}))

function formatRouteTime(at: string | null): string {
  const formatted = returnRouteTime(at)
  return formatted === '时间未提供' ? tl('时间未提供', 'Time unavailable') : formatted
}
</script>

<template>
  <section v-if="visible && current.length" data-return-routes :data-route-node="uuid" :aria-label="tl('线路信息', 'Return routes')" class="@container/route min-w-0" @click.stop @keydown.stop>
    <details v-if="canInspect" class="group/routes min-w-0">
      <summary :aria-label="tl('查看线路详情', 'View return route details')" class="block cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <ReturnRouteSummary :entries="current" />
      </summary>
      <div class="mt-2 space-y-2 rounded-md border border-border/50 bg-slate-500/5 p-2 text-[10px] text-muted-foreground" data-route-details>
        <p>{{ tl('线路观测 · 节点 → 国内三网；手动标注与观测均不是商业线路认证。未知、失败、过期与模拟仅在此处或管理后台显示。', 'Route observations · Node → China carriers; manual labels and probes are not commercial route certifications. Unknown, failed, expired, and fixture results appear only here or in admin.') }}</p>
        <p v-if="companionStatus" data-companion-status>
          {{ companionStatus }}
        </p>
        <div v-for="entry in entries" :key="entry.carrier" class="space-y-1 break-words">
          <p>{{ formatCarrierLabel(RETURN_CARRIER_NAMES[entry.carrier]) }} · {{ entry.label }} · {{ entry.source ? sourceNames[entry.source] : tl('无来源', 'No source') }} · <time :datetime="entry.at ?? undefined">{{ formatRouteTime(entry.at) }}</time></p>
          <p>{{ entry.detail }}</p>
          <pre v-if="rawEvidence?.[entry.carrier] && !protocolEvidence?.[entry.carrier]" class="max-h-40 overflow-auto whitespace-pre-wrap break-all">{{ JSON.stringify(rawEvidence[entry.carrier], null, 2) }}</pre>
        </div>
        <ProtocolRouteEvidence :uuid="uuid" :routes="protocolEvidence" />
      </div>
    </details>
    <ReturnRouteSummary v-else :entries="current" />
  </section>
</template>
