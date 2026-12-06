<script setup lang="ts">
import { computed } from 'vue'
import { useNodeReturnRoutes } from '@/composables/useNodeReturnRoutes'
import { useAppStore } from '@/stores/app'
import { formatCarrierLabel, isEnglish, tl } from '@/utils/i18n'
import { RETURN_CARRIER_NAMES } from '@/utils/returnRouteClassification'
import { returnRouteTime } from '@/utils/returnRouteDisplay'
import { QUALITY_PROVINCES, QUALITY_VARIANT_NAMES, QUALITY_VARIANTS, qualityAge, qualityGrade, qualityRoute } from '@/utils/tcpQuality'

const props = defineProps<{ uuid: string }>()
const app = useAppStore()
const { entries, visible, quality } = useNodeReturnRoutes(() => props.uuid)
const ordered = computed(() => app.carrierOrder.map((carrier) => {
  const legacy = entries.value.find(e => e.carrier === carrier)!
  return quality.value && legacy.source !== 'manual' ? qualityRoute(quality.value, carrier, 'ipv4', app.returnRouteTtlHours, app.returnRouteNow) : legacy
}))
const colors = { telecom: 'bg-blue-500 ring-blue-400/25', unicom: 'bg-rose-500 ring-rose-400/25', mobile: 'bg-emerald-500 ring-emerald-400/25' }
const pillClasses = {
  premium: 'border-emerald-500/35 bg-emerald-500/10 text-foreground/95',
  optimized: 'border-sky-500/35 bg-sky-500/10 text-foreground/95',
  ordinary: 'border-amber-500/35 bg-amber-500/10 text-foreground/95',
  unknown: 'border-slate-400/25 dark:border-white/15 bg-background/25 text-muted-foreground',
}
const gradeTextClasses = {
  premium: 'text-emerald-600 dark:text-emerald-400',
  optimized: 'text-sky-600 dark:text-sky-400',
  ordinary: 'text-amber-600 dark:text-amber-400',
  unknown: 'text-muted-foreground/80',
}
const QUALITY_PROVINCES_EN = [
  'Hebei',
  'Shanxi',
  'Liaoning',
  'Jilin',
  'Heilongjiang',
  'Jiangsu',
  'Zhejiang',
  'Anhui',
  'Fujian',
  'Jiangxi',
  'Shandong',
  'Henan',
  'Hubei',
  'Hunan',
  'Guangdong',
  'Hainan',
  'Sichuan',
  'Guizhou',
  'Yunnan',
  'Shaanxi',
  'Gansu',
  'Qinghai',
  'Inner Mongolia',
  'Guangxi',
  'Tibet',
  'Ningxia',
  'Xinjiang',
  'Beijing',
  'Tianjin',
  'Shanghai',
  'Chongqing',
]
const GRADE_LABEL_EN: Record<string, string> = {
  过期: 'Expired',
  混合: 'Mixed',
  待核: 'Check',
  未测: 'N/A',
  精品: 'Premium',
  优化: 'Optimized',
  普通: 'Standard',
  观测: 'Observed',
}
const ROUTE_LABEL_EN: Record<string, string> = {
  未测: 'Untested',
  不可用: 'Unavailable',
  已过期: 'Expired',
  时间异常: 'Clock skew',
  未识别线路: 'Unidentified',
  未知: 'Unknown',
}
const variantNames = computed(() => ({
  ...QUALITY_VARIANT_NAMES,
  large4: tl('IPv4 大包', 'IPv4 Large'),
}))
const at = computed(() => quality.value?.collectedAt ?? ordered.value.find(e => e.at)?.at ?? null)

function formatRouteTime(value: string | null): string {
  const formatted = returnRouteTime(value)
  return formatted === '时间未提供' ? tl('时间未提供', 'Time unavailable') : formatted
}

function formatQualityAge(value: string | null, now: number): string {
  if (!isEnglish.value)
    return qualityAge(value, now)
  if (!value)
    return 'Untested'
  const seconds = Math.max(0, Math.floor((now - Date.parse(value)) / 1000))
  if (!Number.isFinite(seconds))
    return 'Untested'
  if (seconds < 60)
    return 'Just now'
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400)
    return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

function formatGradeLabel(label: string): string {
  return isEnglish.value ? (GRADE_LABEL_EN[label] ?? label) : label
}

function formatRouteLabel(label: string): string {
  return isEnglish.value ? (ROUTE_LABEL_EN[label] ?? label) : label
}

function formatProvinceList(provinces: number[]): string {
  const names = isEnglish.value ? QUALITY_PROVINCES_EN : QUALITY_PROVINCES
  return provinces.map(p => names[p] ?? QUALITY_PROVINCES[p] ?? String(p)).join(tl('、', ', '))
}
</script>

<template>
  <section v-if="visible" data-node-route-tile class="@container/route-tile flex min-w-0 flex-col rounded-xl border border-slate-400/20 dark:border-white/10 bg-slate-500/5 text-[11px] text-muted-foreground shadow-inner backdrop-blur-sm" :aria-label="tl('三网回程观测', 'Three-carrier return route observations')" @click.stop @keydown.stop>
    <details class="group flex min-w-0 flex-1 flex-col">
      <summary class="flex flex-1 group-open:flex-none cursor-pointer list-none flex-col [&::-webkit-details-marker]:hidden" :aria-label="tl('查看三网回程摘要详情', 'View three-carrier return route details')">
        <span class="flex items-center justify-between gap-1.5 border-b border-slate-400/20 dark:border-white/10 px-2.5 @max-[180px]/route-tile:px-2 py-1.5">
          <span class="font-medium text-foreground/90">{{ tl('三网回程', 'Return Routes') }}</span>
          <time v-if="at" :datetime="at" class="shrink-0 text-[10px] opacity-70" :title="formatRouteTime(at)">{{ formatQualityAge(at, app.returnRouteNow) }}</time>
          <span v-else class="shrink-0 text-[10px] opacity-70">{{ tl('未测', 'Untested') }}</span>
        </span>
        <span class="grid min-h-[6.75rem] flex-1 content-evenly gap-3 px-2.5 @max-[180px]/route-tile:px-2 py-3">
          <span v-for="entry in ordered" :key="entry.carrier" :data-route-tile-carrier="entry.carrier" :data-route-status="entry.status" class="flex min-w-0 items-center gap-1.5 @max-[180px]/route-tile:gap-1" :title="`${formatRouteLabel(entry.label)} · ${formatRouteTime(entry.at)} · ${entry.detail}`">
            <span class="flex shrink-0 items-center gap-1 text-foreground/85"><span class="mr-0.5 size-1.5 rounded-full ring-[3px]" :class="colors[entry.carrier]" aria-hidden="true" />{{ formatCarrierLabel(RETURN_CARRIER_NAMES[entry.carrier]) }}</span>
            <svg class="h-3 w-3.5 shrink-0 opacity-60 @max-[180px]/route-tile:hidden" :class="entry.carrier === 'telecom' ? 'text-blue-400' : entry.carrier === 'unicom' ? 'text-rose-400' : 'text-emerald-400'" viewBox="0 0 20 12" fill="none" aria-hidden="true"><circle cx="3" cy="6" r="2" stroke="currentColor" /><path d="M6 6h10m-3-3 3 3-3 3" stroke="currentColor" /></svg>
            <span
              class="flex min-w-0 flex-1 items-center gap-1 rounded-full border px-2 @max-[180px]/route-tile:px-1.5 py-0.5 leading-tight"
              :class="pillClasses[qualityGrade(entry).tone]"
            >
              <span
                class="min-w-0 flex-1 truncate font-medium"
                :class="entry.status === 'not-detected' ? 'text-center' : 'text-left'"
              >{{ formatRouteLabel(entry.label) }}</span>
              <span
                v-if="entry.status !== 'not-detected'"
                class="shrink-0 text-[10px] font-medium"
                :class="gradeTextClasses[qualityGrade(entry).tone]"
              >{{ formatGradeLabel(qualityGrade(entry).label) }}</span>
            </span>
          </span>
        </span>
      </summary>
      <div class="space-y-2 break-words border-t border-slate-400/20 dark:border-white/10 px-2.5 py-2" data-route-tile-details>
        <p>{{ quality ? tl('TcpQuality · 各协议／地址族独立观测；线路等级为采集器分类，非运营商认证。', 'TcpQuality · Independent per-protocol/address-family observations; tiers are collector classifications, not carrier certifications.') : tl('旧采集结果或手动配置；未取得新采样时不推断线路。', 'Legacy probe result or manual config; routes are not inferred without fresh samples.') }}</p>
        <time v-if="at" :datetime="at">{{ formatRouteTime(at) }}</time>
        <template v-if="quality">
          <div v-for="variant in QUALITY_VARIANTS" :key="variant" :data-quality-variant="variant" class="space-y-1 rounded-md border border-border/40 p-1.5">
            <p class="font-medium text-foreground/90">
              {{ variantNames[variant] }} <span class="font-normal text-muted-foreground">{{ quality.variants[variant].status === 'unavailable' ? tl('不可用', 'Unavailable') : quality.variants[variant].status === 'failed' ? tl('未取得结果', 'No result') : '' }}</span>
            </p>
            <template v-if="quality.variants[variant].status === 'measured'">
              <div v-for="carrier in app.carrierOrder" :key="carrier">
                <p>{{ formatCarrierLabel(RETURN_CARRIER_NAMES[carrier]) }}{{ tl('：', ': ') }}{{ qualityRoute(quality, carrier, variant, app.returnRouteTtlHours, app.returnRouteNow).detail }}</p>
                <p v-for="group in quality.variants[variant].carriers[carrier]?.groups ?? []" :key="group.label" class="text-[10px] opacity-75">
                  {{ group.label }}{{ tl('：', ': ') }}{{ formatProvinceList(group.provinces) }}
                </p>
              </div>
            </template>
          </div>
        </template>
        <template v-else>
          <p v-for="entry in ordered" :key="entry.carrier">
            {{ formatCarrierLabel(RETURN_CARRIER_NAMES[entry.carrier]) }}{{ tl('：', ': ') }}{{ formatRouteLabel(entry.label) }} · {{ entry.detail }}
          </p>
        </template>
      </div>
    </details>
  </section>
</template>
