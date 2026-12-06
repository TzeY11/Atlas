<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import type {
  CurrencyCode,
  ExchangeRates,
  ExchangeRateSource,
  MeteredEstimateSettings,
  MeteredTrafficMode,
} from '@/utils/financeHelper'
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { AppDialog } from '@/components/ui/app-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FINANCE_TAB_ICONS } from '@/constants/financeIcons'
import * as financeHelper from '@/utils/financeHelper'
import { currentLocale, getIntlLocale, tl } from '@/utils/i18n'
import { formatPriceWithCycle, getDaysUntilExpired, getExpireStatus, isFreeNode, isFreePrice } from '@/utils/tagHelper'

type FinanceTab = 'fixed' | 'metered' | 'rates'
interface UsageSnapshot {
  up: number | null
  down: number | null
  uptime: number | null
  online: boolean
  statusUpdatedAt: string
}

const props = defineProps<{
  open: boolean
  nodes: NodeData[]
  rates: ExchangeRates
  source: ExchangeRateSource | 'loading'
  rateProvider: string
  ratesUpdatedAt: number | null
  currency: CurrencyCode
  summaryRemaining: string
  summaryMonthly: string
  excludeFree: boolean
  now: Date
}>()

const emit = defineEmits<{
  'update:open': [open: boolean]
  'update:currency': [currency: CurrencyCode]
  'update:excludeFree': [exclude: boolean]
  'update:rate': [currency: CurrencyCode, value: number]
  'resetRates': []
}>()

const activeTab = ref<FinanceTab>('fixed')
const visibleNodes = computed(() => props.nodes.filter(node => !props.excludeFree || !isFreeNode(node)))
const snapshotTakenAt = ref(Date.now())
const usageSnapshots = ref<Map<string, UsageSnapshot>>(new Map())
const selectedNodeUuid = ref(visibleNodes.value[0]?.uuid ?? '')
const meteredSettings = ref<MeteredEstimateSettings>(financeHelper.getStoredMeteredEstimateSettings(selectedNodeUuid.value))

const selectedNode = computed(() => visibleNodes.value.find(node => node.uuid === selectedNodeUuid.value) ?? null)
const selectedSnapshot = computed(() => selectedNode.value ? usageSnapshots.value.get(selectedNode.value.uuid) ?? null : null)
const snapshotUptimeAvailable = computed(() => typeof selectedSnapshot.value?.uptime === 'number')
const usageAvailable = computed(() => Boolean(
  selectedSnapshot.value?.online
  && selectedSnapshot.value.up !== null
  && selectedSnapshot.value.down !== null,
))

const sourceLabels = computed<Record<ExchangeRateSource | 'loading', string>>(() => ({
  'loading': tl('载入中', 'Loading'),
  'network': tl('今日网络汇率', 'Live rates'),
  'cache': tl('今日缓存汇率', 'Cached rates (today)'),
  'stale-cache': tl('历史缓存汇率', 'Cached rates (stale)'),
  'default': tl('旧参考汇率', 'Fallback rates'),
  'unavailable': tl('汇率不可用', 'Rates unavailable'),
}))

const trafficModeLabels = computed<Record<MeteredTrafficMode, string>>(() => ({
  sum: tl('上行 + 下行', 'Upload + Download'),
  max: tl('取较大值', 'Max (Up / Down)'),
  up: tl('仅上行', 'Upload only'),
  down: tl('仅下行', 'Download only'),
}))

function formatRemainingValue(node: NodeData, amount: number): string {
  return isFreePrice(node.price) ? tl('无', 'N/A') : financeHelper.formatNativeAmount(amount, node.currency)
}

function formatPricingAmount(amount: number): string {
  const formatted = financeHelper.formatFinanceAmount(amount, meteredSettings.value.currency)
  return `${formatted.symbol}${formatted.value}`
}

const fixedRows = computed(() => visibleNodes.value.map((node) => {
  const remainingNative = financeHelper.calculateRemainingValueNative(node, props.now)
  const monthlyNative = financeHelper.calculateMonthlyCostNative(node)
  const expireStatus = getExpireStatus(node.expired_at)
  const days = getDaysUntilExpired(node.expired_at)
  const expiryLabel = expireStatus === 'unknown'
    ? tl('未设置', 'Not set')
    : expireStatus === 'expired'
      ? tl('已过期', 'Expired')
      : expireStatus === 'long_term'
        ? tl('长期', 'Long-term')
        : days === 0
          ? tl('今天', 'Today')
          : tl(`${days} 天`, days === 1 ? '1 day' : `${days} days`)

  return { node, remainingNative, monthlyNative, expiryLabel }
}))

const selectedEstimate = computed(() => {
  const node = selectedNode.value
  const snapshot = selectedSnapshot.value
  if (!node || !snapshot || !usageAvailable.value)
    return null

  return financeHelper.calculateMeteredEstimate({
    ...node,
    net_total_up: snapshot.up ?? 0,
    net_total_down: snapshot.down ?? 0,
  }, meteredSettings.value)
})

watch(visibleNodes, (nodes) => {
  if (nodes.some(node => node.uuid === selectedNodeUuid.value))
    return
  selectedNodeUuid.value = nodes[0]?.uuid ?? ''
  meteredSettings.value = financeHelper.getStoredMeteredEstimateSettings(selectedNodeUuid.value)
})

watch(() => props.open, (open) => {
  if (!open)
    return

  snapshotTakenAt.value = Date.now()
  usageSnapshots.value = new Map(props.nodes.map(node => [node.uuid, {
    up: typeof node.net_total_up === 'number' && Number.isFinite(node.net_total_up) && node.net_total_up >= 0 ? node.net_total_up : null,
    down: typeof node.net_total_down === 'number' && Number.isFinite(node.net_total_down) && node.net_total_down >= 0 ? node.net_total_down : null,
    uptime: typeof node.uptime === 'number' && Number.isFinite(node.uptime) && node.uptime >= 0 ? node.uptime : null,
    online: node.online,
    statusUpdatedAt: node.status_updated_at || node.time || '',
  }]))
}, { immediate: true })

function handleCurrencyChange(event: Event) {
  emit('update:currency', (event.target as HTMLSelectElement).value as CurrencyCode)
}

function handleRateChange(currency: CurrencyCode, rawValue: string | number) {
  const value = Number(rawValue)
  if (currency !== 'CNY' && Number.isFinite(value) && value > 0)
    emit('update:rate', currency, value)
}

function handleMeteredCurrencyChange(event: Event) {
  meteredSettings.value.currency = (event.target as HTMLSelectElement).value as CurrencyCode
  persistMeteredSettings()
}

function handleTrafficModeChange(event: Event) {
  meteredSettings.value.trafficMode = (event.target as HTMLSelectElement).value as MeteredTrafficMode
  persistMeteredSettings()
}

function handleMeteredNumberUpdate(key: 'trafficRate' | 'timeRate' | 'manualHours' | 'oneTimeFee', rawValue: string | number) {
  const value = String(rawValue).trim() === '' ? 0 : Number(rawValue)
  if (!Number.isFinite(value) || value < 0 || value > financeHelper.MAX_ESTIMATE_INPUT) {
    const maxFormatted = financeHelper.MAX_ESTIMATE_INPUT.toLocaleString(getIntlLocale())
    window.$message?.warning(tl(`请输入 0 到 ${maxFormatted} 之间的数字。`, `Please enter a number between 0 and ${maxFormatted}.`))
    return
  }
  meteredSettings.value[key] = value
  persistMeteredSettings()
}

function handleSelectedNodeChange(event: Event) {
  selectedNodeUuid.value = (event.target as HTMLSelectElement).value
  meteredSettings.value = financeHelper.getStoredMeteredEstimateSettings(selectedNodeUuid.value)
}

function useSnapshotUptime() {
  const uptime = selectedSnapshot.value?.uptime
  if (typeof uptime !== 'number' || !Number.isFinite(uptime) || uptime < 0)
    return
  meteredSettings.value.manualHours = uptime / 3600
  persistMeteredSettings()
}

function clearMeteredSettings() {
  financeHelper.clearStoredMeteredEstimateSettings(selectedNodeUuid.value)
  meteredSettings.value = financeHelper.getStoredMeteredEstimateSettings(selectedNodeUuid.value)
  window.$message?.success(tl('已清除当前节点的本地估算参数。', 'Cleared local estimate settings for this node.'))
}

function persistMeteredSettings() {
  financeHelper.setStoredMeteredEstimateSettings(selectedNodeUuid.value, meteredSettings.value)
}

function formatSnapshotTime(): string {
  return new Date(snapshotTakenAt.value).toLocaleString(getIntlLocale(), { hour12: false })
}

function formatRateUpdatedAt(): string {
  if (!props.ratesUpdatedAt)
    return tl('无更新时间', 'No update time')
  return new Date(props.ratesUpdatedAt).toLocaleString(getIntlLocale(), { hour12: false })
}

function formatHours(hours: number): string {
  if (hours < 24)
    return `${hours.toFixed(1)} h`
  return `${(hours / 24).toFixed(1)} d`
}

function formatTraffic(tib: number): string {
  if (tib < 0.001)
    return `${(tib * 1024).toFixed(2)} GiB`
  return `${tib.toFixed(3)} TiB`
}
</script>

<template>
  <AppDialog
    :open="open"
    :title="tl('价值与费用明细', 'Value & Cost Details')"
    :description="tl('固定账单、纯前端按量估算与汇率设置', 'Fixed billing, client-side metered estimates, and exchange rates')"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4">
      <div data-finance-summary class="grid grid-cols-3 divide-x divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-muted/15 py-3 text-center">
        <div class="min-w-0 px-2">
          <div class="text-xs text-muted-foreground">
            {{ tl('剩余价值', 'Remaining Value') }}
          </div>
          <div class="mt-1 truncate text-lg font-semibold tabular-nums">
            {{ summaryRemaining }}
          </div>
        </div>
        <div class="min-w-0 px-2">
          <div class="text-xs text-muted-foreground">
            {{ tl('固定月均支出', 'Monthly Fixed Cost') }}
          </div>
          <div class="mt-1 truncate text-lg font-semibold tabular-nums">
            {{ summaryMonthly }}
          </div>
        </div>
        <div class="min-w-0 px-2">
          <div class="text-xs text-muted-foreground">
            {{ tl('当前节点估算', 'Current Node Estimate') }}
          </div>
          <div class="mt-1 truncate text-lg font-semibold tabular-nums">
            {{ selectedEstimate ? formatPricingAmount(selectedEstimate.totalCost) : tl('不可用', 'N/A') }}
          </div>
        </div>
      </div>

      <Tabs v-model="activeTab" class="min-w-0 flex-col gap-3">
        <div data-finance-toolbar class="flex flex-wrap items-center justify-between gap-2">
          <TabsList class="grid h-9 w-full min-w-0 shrink-0 grid-cols-3 items-stretch sm:w-auto">
            <TabsTrigger value="fixed" class="h-full gap-1.5 text-xs">
              <Icon :icon="FINANCE_TAB_ICONS.fixed" data-finance-tab-icon width="14" height="14" aria-hidden="true" /><span>{{ tl('固定账单', 'Fixed Billing') }}</span>
            </TabsTrigger>
            <TabsTrigger value="metered" class="h-full gap-1.5 text-xs">
              <Icon :icon="FINANCE_TAB_ICONS.metered" data-finance-tab-icon width="14" height="14" aria-hidden="true" /><span>{{ tl('按量估算', 'Metered Estimate') }}</span>
            </TabsTrigger>
            <TabsTrigger value="rates" class="h-full gap-1.5 text-xs">
              <Icon :icon="FINANCE_TAB_ICONS.rates" data-finance-tab-icon width="14" height="14" aria-hidden="true" /><span>{{ tl('汇率设置', 'Exchange Rates') }}</span>
            </TabsTrigger>
          </TabsList>
          <label class="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              class="size-4 accent-primary"
              :checked="excludeFree"
              @change="emit('update:excludeFree', ($event.target as HTMLInputElement).checked)"
            >
            {{ tl('排除免费节点', 'Exclude free nodes') }}
          </label>
        </div>

        <TabsContent value="fixed" class="space-y-2">
          <div class="flex items-end justify-between gap-3">
            <div>
              <h3 class="text-sm font-semibold">
                {{ tl('固定账单明细', 'Fixed Billing Breakdown') }}
              </h3>
              <p class="text-xs text-muted-foreground">
                {{ tl('沿用 Komari 原生价格、周期和到期时间。', 'Uses native Komari price, billing cycle, and expiry date.') }}
              </p>
            </div>
            <select
              :value="currency"
              :aria-label="tl('显示币种', 'Display currency')"
              class="h-8 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring"
              @change="handleCurrencyChange"
            >
              <option v-for="item in financeHelper.SUPPORTED_CURRENCIES" :key="item" :value="item">
                {{ item }}
              </option>
            </select>
          </div>

          <div class="overflow-x-auto rounded-md border border-border/60">
            <table class="w-full min-w-[620px] text-left text-xs">
              <thead class="bg-muted/45 text-muted-foreground">
                <tr>
                  <th class="px-3 py-2 font-medium">
                    {{ tl('节点', 'Node') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ tl('固定费用', 'Price') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ tl('到期', 'Expiry') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ tl('剩余价值', 'Remaining Value') }}
                  </th>
                  <th class="px-3 py-2 text-right font-medium">
                    {{ tl('月均支出', 'Monthly Cost') }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border/50">
                <tr v-for="row in fixedRows" :key="row.node.uuid" class="hover:bg-muted/25">
                  <td class="max-w-48 px-3 py-2.5">
                    <div class="truncate font-medium">
                      {{ row.node.name }}
                    </div>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5">
                    {{ formatPriceWithCycle(row.node.price, row.node.billing_cycle, row.node.currency, currentLocale) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5">
                    {{ row.expiryLabel }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5">
                    {{ formatRemainingValue(row.node, row.remainingNative) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">
                    {{ financeHelper.formatNativeAmount(row.monthlyNative, row.node.currency) }}
                  </td>
                </tr>
                <tr v-if="fixedRows.length === 0">
                  <td colspan="5" class="px-3 py-8 text-center text-muted-foreground">
                    {{ tl('暂无账单节点', 'No billable nodes') }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="metered" class="space-y-3">
          <div class="rounded-md border border-sky-500/20 bg-sky-500/7 px-3 py-2 text-xs text-muted-foreground">
            {{ tl('按量费用仅供估算，不代表服务商账单。', 'Metered cost is an estimate only and does not represent provider billing.') }}
          </div>

          <div class="flex flex-wrap items-end gap-3">
            <label class="min-w-44 flex-1 space-y-1 text-xs">
              <span class="font-medium">{{ tl('估算节点', 'Node') }}</span>
              <select
                :value="selectedNodeUuid"
                :aria-label="tl('估算节点', 'Node to estimate')"
                class="h-9 w-full rounded-md border border-input bg-background px-2 outline-none focus:ring-2 focus:ring-ring"
                @change="handleSelectedNodeChange"
              >
                <option v-for="node in visibleNodes" :key="node.uuid" :value="node.uuid">{{ node.name }}</option>
              </select>
            </label>
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('流量口径', 'Traffic Basis') }}</span>
              <select
                :value="meteredSettings.trafficMode"
                class="h-9 w-full rounded-md border border-input bg-background px-2 outline-none focus:ring-2 focus:ring-ring"
                @change="handleTrafficModeChange"
              >
                <option v-for="(label, key) in trafficModeLabels" :key="key" :value="key">{{ label }}</option>
              </select>
            </label>
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('计价币种', 'Pricing Currency') }}</span>
              <select
                :value="meteredSettings.currency"
                class="h-9 w-full rounded-md border border-input bg-background px-2 outline-none focus:ring-2 focus:ring-ring"
                @change="handleMeteredCurrencyChange"
              >
                <option v-for="item in financeHelper.SUPPORTED_CURRENCIES" :key="item" :value="item">{{ item }}</option>
              </select>
            </label>
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('显示币种', 'Display Currency') }}</span>
              <select
                :value="currency"
                :aria-label="tl('估算显示币种', 'Estimate display currency')"
                class="h-9 w-full rounded-md border border-input bg-background px-2 outline-none focus:ring-2 focus:ring-ring"
                @change="handleCurrencyChange"
              >
                <option v-for="item in financeHelper.SUPPORTED_CURRENCIES" :key="item" :value="item">{{ item }}</option>
              </select>
            </label>
          </div>

          <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('流量单价 / TiB', 'Traffic Rate / TiB') }}</span>
              <Input type="number" min="0" :max="financeHelper.MAX_ESTIMATE_INPUT" step="any" :model-value="meteredSettings.trafficRate" class="h-9" @update:model-value="handleMeteredNumberUpdate('trafficRate', $event)" />
            </label>
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('小时单价 / h', 'Hourly Rate / h') }}</span>
              <Input type="number" min="0" :max="financeHelper.MAX_ESTIMATE_INPUT" step="any" :model-value="meteredSettings.timeRate" class="h-9" @update:model-value="handleMeteredNumberUpdate('timeRate', $event)" />
            </label>
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('手工计费小时', 'Manual Billable Hours') }}</span>
              <Input type="number" min="0" :max="financeHelper.MAX_ESTIMATE_INPUT" step="any" :model-value="meteredSettings.manualHours" class="h-9" @update:model-value="handleMeteredNumberUpdate('manualHours', $event)" />
            </label>
            <label class="space-y-1 text-xs">
              <span class="font-medium">{{ tl('本次附加费用', 'One-time Fee') }}</span>
              <Input type="number" min="0" :max="financeHelper.MAX_ESTIMATE_INPUT" step="any" :model-value="meteredSettings.oneTimeFee" class="h-9" @update:model-value="handleMeteredNumberUpdate('oneTimeFee', $event)" />
            </label>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{{ tl('快照：', 'Snapshot: ') }}{{ formatSnapshotTime() }}</span>
            <span v-if="selectedSnapshot?.statusUpdatedAt">· {{ tl('探针上报：', 'Agent report: ') }}{{ selectedSnapshot.statusUpdatedAt }}</span>
            <Button type="button" size="sm" variant="outline" class="ml-auto h-8 gap-1.5" :disabled="!snapshotUptimeAvailable" @click="useSnapshotUptime">
              <Icon icon="tabler:clock-down" width="14" height="14" />{{ tl('带入当前 uptime', 'Use current uptime') }}
            </Button>
            <Button type="button" size="sm" variant="ghost" class="h-8 gap-1.5" @click="clearMeteredSettings">
              <Icon icon="tabler:trash" width="14" height="14" />{{ tl('清除本地配置', 'Clear local config') }}
            </Button>
          </div>

          <div v-if="!usageAvailable" class="rounded-md border border-amber-500/25 bg-amber-500/8 px-3 py-5 text-center text-sm text-amber-700 dark:text-amber-300">
            {{ tl('当前节点离线或没有可用的流量数据，无法估算。', 'Node is offline or has no traffic data available for estimation.') }}
          </div>
          <div v-else-if="selectedEstimate" class="grid grid-cols-2 divide-x divide-y divide-border/60 overflow-hidden rounded-md border border-border/60 md:grid-cols-4 md:divide-y-0">
            <div class="p-3">
              <div class="text-xs text-muted-foreground">
                {{ tl('计费流量', 'Billable Traffic') }}
              </div>
              <div class="mt-1 font-semibold tabular-nums">
                {{ formatTraffic(selectedEstimate.trafficTiB) }}
              </div>
              <div class="mt-1 text-[11px] text-muted-foreground">
                {{ trafficModeLabels[meteredSettings.trafficMode] }}
              </div>
            </div>
            <div class="p-3">
              <div class="text-xs text-muted-foreground">
                {{ tl('流量费用', 'Traffic Cost') }}
              </div>
              <div class="mt-1 font-semibold tabular-nums">
                {{ formatPricingAmount(selectedEstimate.trafficCost) }}
              </div>
            </div>
            <div class="p-3">
              <div class="text-xs text-muted-foreground">
                {{ tl('时间 / 附加', 'Time / One-time') }}
              </div>
              <div class="mt-1 font-semibold tabular-nums">
                {{ formatPricingAmount(selectedEstimate.timeCost) }} / {{ formatPricingAmount(selectedEstimate.oneTimeCost) }}
              </div>
              <div class="mt-1 text-[11px] text-muted-foreground">
                {{ tl('手工', 'Manual') }} {{ formatHours(selectedEstimate.runtimeHours) }}
              </div>
            </div>
            <div class="p-3">
              <div class="text-xs text-muted-foreground">
                {{ tl('显示金额', 'Estimated Total') }}
              </div>
              <div class="mt-1 text-lg font-semibold tabular-nums">
                {{ selectedEstimate ? formatPricingAmount(selectedEstimate.totalCost) : tl('不可用', 'N/A') }}
              </div>
              <div class="mt-1 text-[11px] text-muted-foreground">
                {{ tl('源币种小计', 'Source subtotal') }} {{ formatPricingAmount(selectedEstimate.totalCost) }}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="rates" class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <div class="mr-auto">
              <h3 class="text-sm font-semibold">
                {{ tl('汇率', 'Exchange Rates') }}
              </h3>
              <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" class="text-xs text-muted-foreground">
                {{ sourceLabels[source] }} · {{ rateProvider }} · {{ formatRateUpdatedAt() }} · {{ tl('1 CNY 对应数值', 'Value per 1 CNY') }} · Rates By Exchange Rate API
              </a>
            </div>
            <select
              :value="currency"
              :aria-label="tl('显示币种', 'Display currency')"
              class="h-8 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring"
              @change="handleCurrencyChange"
            >
              <option v-for="item in financeHelper.SUPPORTED_CURRENCIES" :key="item" :value="item">
                {{ item }}
              </option>
            </select>
            <Button type="button" size="sm" variant="outline" class="h-8 gap-1.5" @click="emit('resetRates')">
              <Icon icon="tabler:refresh" width="14" height="14" />{{ tl('恢复今日汇率', "Reset to today's rates") }}
            </Button>
          </div>

          <div class="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
            <label v-for="item in financeHelper.SUPPORTED_CURRENCIES" :key="item" class="grid grid-cols-[2.5rem_1fr] items-center gap-2 text-xs">
              <span class="font-medium">{{ item }}</span>
              <Input
                type="number"
                min="0"
                step="any"
                :disabled="item === 'CNY'"
                :model-value="Number.isFinite(rates[item]) ? rates[item] : ''"
                class="h-8 px-2 text-xs tabular-nums"
                @update:model-value="handleRateChange(item, $event)"
              />
            </label>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  </AppDialog>
</template>
