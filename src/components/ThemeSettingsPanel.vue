<script setup lang="ts">
import type { SettingsGroup, ThemeField } from '@/utils/themeSettings'
import { computed, onMounted, ref, watch } from 'vue'
import CarrierOrderEditor from '@/components/CarrierOrderEditor.vue'
import ManualRouteManager from '@/components/ManualRouteManager.vue'
import TrafficCycleManager from '@/components/TrafficCycleManager.vue'
import { Button } from '@/components/ui/button'
import { loadManagedSettings, saveManagedSettings } from '@/services/themeSettings.service'
import { useAppStore } from '@/stores/app'
import { stableValue } from '@/utils/atlasManagement'
import { isEnglish, tl } from '@/utils/i18n'
import { settingGroup, settingText, THEME_FIELDS } from '@/utils/themeSettings'

const props = defineProps<{ group: SettingsGroup }>()

const EN_FIELD_TEXT: Record<string, { name: string, help?: string }> = {
  alertEnabled: { name: 'Enable Announcement', help: 'Display a custom announcement banner on the home page.' },
  alertTitle: { name: 'Announcement Title', help: 'Heading displayed in the announcement banner.' },
  alertContent: { name: 'Announcement Content', help: 'Body of the announcement (supports basic Markdown).' },
  stopEarth: { name: 'Stop Globe Rotation', help: 'Disable automatic globe rotation; users can still drag manually.' },
  earthRenderer: { name: 'Globe Style', help: 'realistic = textured globe, cobe = dot matrix, tiled = flat tile map.' },
  earthArcMode: { name: 'Globe Arc Mode', help: 'auto = animated arcs from valid geolocation; persistent = solid arcs using the same topology; upstream = link via upstream:NodeName tags; off = nodes only.' },
  hideEarth: { name: 'Hide Globe', help: 'Hide the globe and display only summary cards.' },
  hideGeneralCard: { name: 'Hide Header Overview', help: 'Hide both the globe and summary cards.' },
  visitorInfoEnabled: { name: 'Show Visitor Info', help: 'Display the bottom visitor IP bar and lower-left visitor details card.' },
  generalCardPreset: { name: 'Header Card Preset', help: 'Complete shows all available cards; Custom uses the keys below in order.' },
  generalCardKeys: { name: 'Custom Header Card Keys', help: 'Separate with commas, spaces, or newlines. Keys: currentTime, memory, disk, remainingValue, totalTraffic, uploadSpeed, downloadSpeed, onlineNodes, offlineNodes, avgCpu, avgGpu, avgLoad, swap, processes, connections, cpuCores, gpuNodes, gpuPeakNode, trafficQuota, trafficPeak, uploadPeakNode, downloadPeakNode, highLoadNodes, expiringNodes, trafficWarnings, connectionPeakNode, regionDistribution, systemDistribution, virtualizationDistribution, monthlyCost, yearlyCost.' },
  defaultViewMode: { name: 'Default View Mode', help: 'Default layout for the node list.' },
  nodeCardSize: { name: 'Node Card Size', help: 'From dense mini to spacious large; defaults to compact.' },
  customTagsVisible: { name: 'Show Custom Node Tags', help: 'Show normal user tags on cards, list, and detail views; excludes internal metadata (upstream/route) and never modifies node tags. List view also respects its own tag toggle.' },
  homeQuickControlsEnabled: { name: 'Show Home Quick Controls', help: 'Show quick filter/sort buttons (favorites, total traffic, peak, offline, high load, expiring) next to node groups.' },
  homeQuickControlPreset: { name: 'Quick Controls Preset', help: 'Custom uses the keys configured below.' },
  homeQuickControlKeys: { name: 'Custom Quick Control Keys', help: 'Separate with commas, spaces, or newlines. Keys: favorite, totalTraffic, upload, download, peak, offline, highLoad, expiring.' },
  nodeListMetadataEnabled: { name: 'List Metadata Column', help: 'Show node metadata in list view; turn off to hide provider, region, ASN, and tag columns.' },
  nodeListMetadataFields: { name: 'List Metadata Field Keys', help: 'Separate with commas, spaces, or newlines. Keys: provider, region, city, asn, tags, group.' },
  nodeListCustomTagsVisible: { name: 'Show Custom Tags in List', help: 'Whether to display custom node tags when list metadata includes tags; nodes without tags will not show empty badges.' },
  offlineNodesLast: { name: 'Place Offline Nodes Last', help: 'Always sort online nodes ahead of offline nodes.' },
  homeHighLoadThreshold: { name: 'High Load Threshold (%)', help: 'Classify a node as high-load when CPU, memory, or disk usage reaches this percentage (1–100).' },
  homeTrafficWarningThreshold: { name: 'Traffic Warning Threshold (%)', help: 'Trigger a traffic warning when quota usage reaches this percentage (1–100).' },
  homeExpiringDays: { name: 'Expiring Soon Threshold (Days)', help: 'Classify a node as expiring soon when remaining days are at or below this value (1–3650).' },
  diskPredictionEnabled: { name: 'Enable Disk Exhaustion Prediction', help: 'Estimate days until disk full from historical disk usage trends; hidden with fewer than 2 days of samples or no growth.' },
  diskPredictionThresholdDays: { name: 'Disk Prediction Warning (Days)', help: 'Show warnings on node cards and detail charts when estimated days until full are at or below this value (1–3650).' },
  nodeDetailSectionTabsEnabled: { name: 'Detail Page Section Tabs', help: 'Off by default to keep a continuous vertical layout; enable to split into Overview, Load, and Latency tabs.' },
  detailMetricCardPreset: { name: 'Detail Overview Card Preset', help: '4 per row on wide screens, 3 on medium, 2 on mobile. Finance/Status/Network/GPU = 8 cards; Resources = 12; All-in-One = 16; Custom uses the keys below.' },
  detailMetricCardKeys: { name: 'Custom Detail Card Keys', help: 'Separate with commas, spaces, or newlines. Keys: nodePrice, monthlyCost, remainingTime, remainingValue, cpuUsage, gpuUsage, memoryUsage, swapUsage, diskUsage, load, temperature, processes, connections, uptime, uploadSpeed, downloadSpeed, totalTraffic, trafficQuota.' },
  gpuChartEnabled: { name: 'Show GPU Metrics Chart', help: 'Controls GPU utilization, device, VRAM, and GPU temperature series; auto-hidden when no GPU data exists.' },
  chartDashboardPreset: { name: 'Detail Load Chart Preset', help: 'Resources, Network, GPU, Latency, and Ops group related charts; Complete covers all 25 official metrics. Custom uses the keys below.' },
  chartDashboardTemplate: { name: 'Custom Detail Chart Keys', help: 'Separate with commas, spaces, or newlines. Keys: cpu, memory, disk, network, traffic, gpu, gpuMemory, temperature, connections, process, ping, pingLoss. Legacy JSON remains supported.' },
  returnRoutesVisible: { name: 'Show Return Routes', help: 'Manual routes require only this theme—no Plugin, Helper, or remote execution. Displays a 3-carrier route summary on cards and details; hidden when empty, never inferred from ping latency, never modifies node tags.' },
  returnRouteHomeTileEnabled: { name: 'Home 2-Column Return Route Tile', help: 'Occupies two columns beside TCP/UDP on the home card\'s second row; displays Untested when empty and expands on click.' },
  returnRouteAutoEnabled: { name: 'Consume Collected Auto Results', help: 'Optional enhancement, off by default. Consumes existing evidence only—never enables remote control or starts traceroute from the browser; production real-time auto-probing is not yet certified.' },
  returnRouteCompanionEnabled: { name: 'Connect Enhanced Return-Route Plugin (Admin)', help: 'Needed only for the optional auto-probe pipeline: Plugin is installed once on the Komari server, and Helper is locally authorized on participating nodes. Manual routes do not depend on these; private results are admin-only.' },
  returnRouteTtlHours: { name: 'Auto Result TTL (Hours)', help: '1–168 hours. Expired auto results are hidden from summaries and kept in admin details only; stale data is never shown as current. Manual overrides ignore TTL.' },
  returnRouteConfig: { name: 'Per-Node Return Route JSON (by UUID)', help: 'Recommended: use Manual Routes above instead of editing raw JSON; no Plugin required. Shares the same managed field as the visual editor. Public data—never enter tokens, passwords, or private hop IPs.' },
  carrierOrder: { name: 'Carrier Display Order', help: 'Comma-separated unicom, telecom, mobile (each once). Drag to reorder in Atlas Settings.' },
  pingDisplayStyle: { name: 'Latency & Loss Display Style', help: 'Switches visualization over the same samples; missing data is never interpolated or zero-filled.' },
  showTcpConnections: { name: 'Show TCP Connections', help: 'Controls TCP count in summaries, details, and charts without altering agent collection.' },
  showUdpConnections: { name: 'Show UDP Connections', help: 'When both TCP and UDP are off, connection counts are hidden while raw data is preserved.' },
  transitCarrierPingEnabled: { name: 'Enable Transit Carrier Ping Estimation', help: 'When enabled, nodes matching a transit rule use estimated 3-carrier latency; other nodes continue using their own ping data.' },
  transitCarrierPingRules: { name: 'Transit Rules', help: 'One per line: RelayNode|TargetNode|LinkTaskName (e.g., RelayNode|TargetNode|Relay-Target). Exact unique node names required; blank lines, # comments, and invalid lines are ignored; last valid rule per target wins. Self-relay is not supported.' },
  themeMode: { name: 'Default Theme Mode', help: 'beijing = auto by Beijing time; light = light mode; dark = dark mode.' },
  glassColorPreset: { name: 'Frosted Glass Palette', help: 'Select "Custom" to use the JSON color values below.' },
  colorVisionMode: { name: 'Color Vision Accessibility', help: 'Colorblind-friendly palette uses blue, teal, orange, vermilion, and magenta with distinct line styles, patterns, text, or icons.' },
  glassCustomColors: { name: 'Custom Glass Colors JSON', help: 'lightCard/darkCard = cards; lightControl/darkControl = controls; lightText/darkText = primary text; lightMutedText/darkMutedText = muted text; lightBorder/darkBorder = borders. Supports #RRGGBB and #RRGGBBAA.' },
  disablePageAnimation: { name: 'Reduce Page Animations', help: 'Minimize page transition animations for faster responsiveness.' },
  backgroundEnabled: { name: 'Enable Custom Background', help: 'Use a custom image or video as the page background.' },
  backgroundType: { name: 'Background Type', help: 'image = static image; video = looping video.' },
  lightBackgroundUrl: { name: 'Light Mode Background URL', help: 'Supports http(s) URLs, site / paths, or persistent local files in data/theme/user-assets/ via local:filename.' },
  darkBackgroundUrl: { name: 'Dark Mode Background URL', help: 'Supports http(s) URLs, site / paths, or persistent local files in data/theme/user-assets/ via local:filename.' },
  backgroundBlur: { name: 'Background Blur Radius (px)', help: 'Gaussian blur radius in pixels (0 disables blur).' },
  backgroundOverlay: { name: 'Background Overlay Strength', help: 'Range -100 to 100; 0 disables, positive darkens, negative lightens.' },
  dataUpdateInterval: { name: 'Data Update Interval (s)', help: 'Live data refresh interval in seconds (recommended: 1–10s).' },
  rpcTransportMode: { name: 'RPC Transport Mode', help: 'HTTP offers broader compatibility; switch to WebSocket if your reverse proxy supports it.' },
  homeToolsEnabled: { name: 'Show Advanced Tools When Signed In', help: 'Show Topology, Value, Health, Export, and Audit Log tools.' },
  hideAdminEntryWhenLoggedOut: { name: 'Hide Admin Entry When Signed Out', help: 'Hide the top-bar Admin Panel button for signed-out visitors.' },
  hidePriceWhenLoggedOut: { name: 'Hide Pricing When Signed Out', help: 'Hide price, remaining value, and cost cards when signed out; online days remain visible.' },
  providerAliases: { name: 'Custom Provider Aliases', help: 'Format: Provider:alias1,alias2;Provider2:alias.' },
  exportSecondaryPassword: { name: 'Export Secondary Password', help: 'Optional. When set, snapshot exports require both admin login and this password; leave blank to require login only.' },
}

const EN_OPTION_LABELS: Record<string, string> = {
  realistic: 'Realistic',
  cobe: 'Cobe (Dot Matrix)',
  tiled: 'Tiled Map',
  auto: 'Auto',
  persistent: 'Persistent',
  upstream: 'Upstream Tags',
  off: 'Off',
  card: 'Card',
  list: 'List',
  mini: 'Mini',
  compact: 'Compact',
  comfortable: 'Comfortable',
  large: 'Large',
  beijing: 'Auto (Beijing Time)',
  light: 'Light',
  dark: 'Dark',
  image: 'Image',
  video: 'Video',
  http: 'HTTP',
  websocket: 'WebSocket',
  官方: 'Official',
  基础: 'Basic',
  运维: 'Ops',
  资源: 'Resources',
  财务: 'Finance',
  流量: 'Traffic',
  资产: 'Assets',
  完整: 'Complete',
  自定义: 'Custom',
  状态: 'Status',
  网络: 'Network',
  综合: 'All-in-One',
  默认: 'Default',
  精简: 'Compact',
  延迟: 'Latency',
  方块: 'Blocks',
  波浪线: 'Sparkline',
  翡翠: 'Emerald',
  柔和: 'Soft',
  高对比: 'High Contrast',
  午夜: 'Midnight',
  标准: 'Standard',
  色觉友好: 'Colorblind-Friendly',
}

function fieldName(field: ThemeField): string {
  return isEnglish.value ? (EN_FIELD_TEXT[field.key]?.name ?? settingText(field.name)) : settingText(field.name)
}

function fieldHelp(field: ThemeField): string {
  return isEnglish.value ? (EN_FIELD_TEXT[field.key]?.help ?? settingText(field.help)) : settingText(field.help)
}

function optionLabel(option: string): string {
  return isEnglish.value ? (EN_OPTION_LABELS[option] ?? option) : option
}

const app = useAppStore()
const expected = ref<Record<string, unknown>>({})
const draft = ref<Record<string, unknown>>({})
const loaded = ref(false)
const busy = ref(false)
const errorState = ref<{ kind: 'load-failed' | 'save-failed' | 'custom', message?: string } | null>(null)
const error = computed(() => {
  if (!errorState.value)
    return ''
  if (errorState.value.kind === 'load-failed')
    return tl('无法读取托管设置', 'Failed to load managed settings')
  if (errorState.value.kind === 'save-failed')
    return tl('保存失败', 'Failed to save settings')
  return errorState.value.message ?? ''
})
const savedNotice = ref(false)
const notice = computed(() => savedNotice.value
  ? tl('已保存并读回；其他分类、节点周期及未识别的旧字段保留。', 'Saved and verified; other sections, node cycles, and unrecognized legacy fields are preserved.')
  : '')
const fields = computed(() => THEME_FIELDS.filter(field => field.key !== 'trafficCycleConfig' && settingGroup(field.key) === props.group))
const advancedKeys = new Set(['returnRouteConfig', 'returnRouteCompanionEnabled'])
const basicFields = computed(() => fields.value.filter(f => !advancedKeys.has(f.key)))
const advancedFields = computed(() => fields.value.filter(f => advancedKeys.has(f.key)))
const changes = computed(() => Object.fromEntries(fields.value.filter(f => stableValue(draft.value[f.key]) !== stableValue(expected.value[f.key] ?? f.default)).map(f => [f.key, draft.value[f.key]])))
async function reload() {
  busy.value = true
  errorState.value = null
  try {
    const data = await loadManagedSettings()
    app.publicSettings = data
    expected.value = structuredClone(data.theme_settings)
    draft.value = Object.fromEntries(THEME_FIELDS.map(field => [field.key, data.theme_settings[field.key] ?? field.default]))
    loaded.value = true
  }
  catch (cause) {
    errorState.value = cause instanceof Error ? { kind: 'custom', message: cause.message } : { kind: 'load-failed' }
  }
  finally {
    busy.value = false
  }
}
async function save() {
  if (busy.value || !Object.keys(changes.value).length)
    return
  busy.value = true
  errorState.value = null
  savedNotice.value = false
  try {
    const data = await saveManagedSettings(expected.value, changes.value)
    app.publicSettings = data
    expected.value = structuredClone(data.theme_settings)
    savedNotice.value = true
  }
  catch (cause) {
    errorState.value = cause instanceof Error ? { kind: 'custom', message: cause.message } : { kind: 'save-failed' }
  }
  finally {
    busy.value = false
  }
}
function setField(key: string, type: string, event: Event) {
  const input = event.target as HTMLInputElement
  draft.value[key] = type === 'switch' ? input.checked : type === 'number' ? input.value === '' ? Number.NaN : Number(input.value) : input.value
}
onMounted(() => void reload())
watch(() => app.publicSettings?.theme_settings, (settings) => {
  if (!loaded.value || !settings)
    return
  for (const field of THEME_FIELDS) {
    if (stableValue(draft.value[field.key]) === stableValue(expected.value[field.key] ?? field.default)) {
      draft.value[field.key] = settings[field.key] ?? field.default
      expected.value[field.key] = settings[field.key]
    }
  }
})
</script>

<template>
  <div class="space-y-4" data-theme-settings-panel>
    <p v-if="error" role="alert" class="text-sm text-destructive">
      {{ error }}
    </p>
    <p v-if="notice" role="status" class="text-sm text-success">
      {{ notice }}
    </p>
    <TrafficCycleManager v-if="loaded && group === 'nodes'" />
    <ManualRouteManager v-if="loaded && group === 'routes'" />
    <form v-if="loaded" class="space-y-3" @submit.prevent="save">
      <div class="grid gap-3 sm:grid-cols-2">
        <label v-for="field in basicFields" :key="field.key" class="min-w-0 space-y-1 rounded-md border border-border/50 p-3 text-sm" :class="field.type === 'richtext' && 'sm:col-span-2'">
          <span class="block font-medium">{{ fieldName(field) }}</span>
          <CarrierOrderEditor v-if="field.key === 'carrierOrder'" :model-value="String(draft[field.key])" :disabled="busy" @update:model-value="draft[field.key] = $event" />
          <input v-else-if="field.type === 'switch'" type="checkbox" :checked="draft[field.key] === true" :aria-label="fieldName(field)" :disabled="busy" @change="setField(field.key, field.type, $event)">
          <select v-else-if="field.type === 'select'" :value="draft[field.key]" :aria-label="fieldName(field)" :disabled="busy" class="h-9 w-full rounded-md border border-border bg-background px-2" @change="setField(field.key, field.type, $event)"><option v-for="option in field.options?.split(',').map(s => s.trim()).filter(Boolean)" :key="option" :value="option">{{ optionLabel(option) }}</option></select>
          <textarea v-else-if="field.type === 'richtext'" :value="String(draft[field.key] ?? '')" :aria-label="fieldName(field)" :disabled="busy" rows="3" class="w-full rounded-md border border-border bg-background p-2 font-mono text-xs" @input="setField(field.key, field.type, $event)" />
          <input v-else :type="field.type === 'number' ? 'number' : field.key === 'exportSecondaryPassword' ? 'password' : 'text'" :value="String(draft[field.key] ?? '')" :aria-label="fieldName(field)" :disabled="busy" class="h-9 w-full rounded-md border border-border bg-background px-2" @input="setField(field.key, field.type, $event)">
          <span v-if="field.help" class="block text-xs text-muted-foreground">{{ fieldHelp(field) }}</span>
        </label>
      </div>
      <div class="flex flex-wrap gap-2">
        <details v-if="advancedFields.length" class="w-full space-y-3 rounded-md border border-border/50 p-3" data-route-raw-settings>
          <summary class="cursor-pointer text-sm font-medium">
            {{ tl('高级选项 · 原始 JSON 与可选插件连接', 'Advanced · Raw JSON & Optional Plugin Connection') }}
          </summary>
          <p class="my-2 text-xs text-muted-foreground">
            {{ tl('与上方可视化编辑共用 returnRouteConfig；不是第二套配置。修改 JSON 后保存本分类，发生并发修改会拒绝覆盖。', 'Shares returnRouteConfig with the visual editor above (single source of truth). Save this section after editing JSON; concurrent edits are rejected to prevent overwrites.') }}
          </p>
          <label v-for="field in advancedFields" :key="field.key" class="block space-y-1 text-sm">
            <span class="block font-medium">{{ fieldName(field) }}</span>
            <input v-if="field.type === 'switch'" type="checkbox" :checked="draft[field.key] === true" :aria-label="fieldName(field)" :disabled="busy" @change="setField(field.key, field.type, $event)">
            <textarea v-else :value="String(draft[field.key] ?? '')" :aria-label="fieldName(field)" :disabled="busy" rows="5" class="w-full rounded-md border border-border bg-background p-2 font-mono text-xs" @input="setField(field.key, field.type, $event)" />
            <span class="block text-xs text-muted-foreground">{{ fieldHelp(field) }}</span>
          </label>
        </details>
        <Button type="submit" :disabled="busy || !Object.keys(changes).length">
          {{ tl('保存本分类设置', 'Save Section Settings') }}
        </Button><Button type="button" variant="outline" :disabled="busy" @click="reload">
          {{ tl('重新加载设置', 'Reload Settings') }}
        </Button>
      </div>
    </form>
    <p v-else-if="busy" role="status" class="text-sm text-muted-foreground">
      {{ tl('正在读取托管主题配置…', 'Loading managed theme settings...') }}
    </p>
  </div>
</template>
