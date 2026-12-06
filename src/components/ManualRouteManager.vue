<script setup lang="ts">
import type { NodeReturnRoutes } from '@/utils/returnRoutes'
import { computed, onMounted, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { loadManagedSettings, saveManualRoutes } from '@/services/themeSettings.service'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { stableValue } from '@/utils/atlasManagement'
import { tl } from '@/utils/i18n'
import { manualValues } from '@/utils/manualRouteSettings'

const app = useAppStore()
const nodes = useNodesStore()
const selected = ref('')
const labels = ref(manualValues(undefined))
const expected = ref<NodeReturnRoutes>()
const busy = ref(false)
const errorState = ref<{ kind: 'load-failed' | 'save-failed' | 'custom', message?: string } | null>(null)
const error = computed(() => {
  if (!errorState.value)
    return ''
  if (errorState.value.kind === 'load-failed')
    return tl('读取失败', 'Failed to load')
  if (errorState.value.kind === 'save-failed')
    return tl('保存失败', 'Failed to save')
  return errorState.value.message ?? ''
})
const savedNotice = ref(false)
const notice = computed(() => savedNotice.value
  ? tl('手动线路已保存并读回；其他节点、自动结果和所有开关保持原样。', 'Manual routes saved and verified; other nodes, auto results, and all toggles remain unchanged.')
  : '')
const carrierLabels = computed(() => ({
  unicom: tl('联通', 'China Unicom'),
  telecom: tl('电信', 'China Telecom'),
  mobile: tl('移动', 'China Mobile'),
}))
const choices = computed(() => {
  const all = new Map(nodes.nodes.map(n => [n.uuid, n.name]))
  for (const uuid of Object.keys(app.returnRouteConfig.document.nodes)) {
    if (!all.has(uuid))
      all.set(uuid, uuid)
  }
  return Array.from(all, ([uuid, name]) => ({ uuid, name }))
})
function hydrate() {
  const row = app.returnRouteConfig.document.nodes[selected.value]
  expected.value = row ? JSON.parse(JSON.stringify(row)) : undefined
  labels.value = manualValues(row)
}
async function reload() {
  busy.value = true
  errorState.value = null
  savedNotice.value = false
  try {
    app.publicSettings = await loadManagedSettings()
    if (!choices.value.some(n => n.uuid === selected.value))
      selected.value = choices.value[0]?.uuid ?? ''
    hydrate()
  }
  catch (cause) {
    errorState.value = cause instanceof Error ? { kind: 'custom', message: cause.message } : { kind: 'load-failed' }
  }
  finally { busy.value = false }
}
async function save() {
  busy.value = true
  errorState.value = null
  savedNotice.value = false
  try {
    app.publicSettings = await saveManualRoutes(selected.value, labels.value, expected.value)
    hydrate()
    savedNotice.value = true
  }
  catch (cause) {
    errorState.value = cause instanceof Error ? { kind: 'custom', message: cause.message } : { kind: 'save-failed' }
  }
  finally { busy.value = false }
}
watch(selected, () => {
  savedNotice.value = false
  hydrate()
})
watch(() => app.returnRouteConfig.document.nodes[selected.value], () => {
  if (stableValue(labels.value) === stableValue(manualValues(expected.value)))
    hydrate()
})
onMounted(() => void reload())
</script>

<template>
  <section :aria-label="tl('手动线路', 'Manual Routes')" data-manual-route-manager class="space-y-3 rounded-lg border border-border/60 p-4">
    <div>
      <h3 class="font-semibold">
        {{ tl('手动线路 · 无额外依赖', 'Manual Routes · Zero Dependencies') }}
      </h3>
      <p class="mt-1 text-xs text-muted-foreground">
        {{ tl('只使用 Atlas 托管主题配置。无需 Plugin、Helper、SSH 或远程执行；不会安装软件或自动开启采集。公开名称中不要填写 token、密码或私有 IP。', 'Uses Atlas managed theme settings only. Requires no Plugin, Helper, SSH, or remote execution; never installs software or auto-enables probing. Do not enter tokens, passwords, or private IPs in public route labels.') }}
      </p>
    </div>
    <label class="block space-y-1 text-sm"><span>{{ tl('手动线路节点', 'Node for Manual Routes') }}</span><select v-model="selected" :aria-label="tl('手动线路节点', 'Node for manual routes')" :disabled="busy" class="h-10 w-full rounded-md border border-border bg-background px-2"><option v-for="node in choices" :key="node.uuid" :value="node.uuid">{{ node.name }} · {{ node.uuid }}</option></select></label>
    <p v-if="!choices.length" class="text-sm text-muted-foreground">
      {{ tl('暂无可管理节点。', 'No manageable nodes available.') }}
    </p>
    <form v-else class="space-y-3" @submit.prevent="save">
      <div class="grid gap-3 sm:grid-cols-3">
        <label v-for="carrier in (['unicom', 'telecom', 'mobile'] as const)" :key="carrier" class="space-y-1 text-sm"><span>{{ tl(`${carrierLabels[carrier]}手动线路`, `${carrierLabels[carrier]} Manual Route`) }}</span><input v-model="labels[carrier]" :aria-label="tl(`${carrierLabels[carrier]}手动线路`, `${carrierLabels[carrier]} manual route`)" :disabled="busy" maxlength="80" class="h-10 w-full rounded-md border border-border bg-background px-2"></label>
      </div>
      <p class="text-xs text-muted-foreground">
        {{ tl('留空只移除本节点对应手动覆盖；名称不推断商业线路。显示由下方「显示回程线路」开关控制，自动结果开关与手动线路互不绑定。', 'Leave blank to clear this node\'s override for that carrier; labels do not infer commercial route types. Visibility is controlled by "Show Return Routes" below and is independent of auto-result toggles.') }}
      </p>
      <div class="flex flex-wrap gap-2">
        <Button type="submit" :disabled="busy || !selected || Boolean(app.returnRouteConfig.error)">
          {{ tl('保存本节点手动线路', 'Save Node Manual Routes') }}
        </Button><Button type="button" variant="outline" :disabled="busy" @click="reload">
          {{ tl('重新加载手动线路', 'Reload Manual Routes') }}
        </Button>
      </div>
    </form>
    <p v-if="app.returnRouteConfig.error" role="alert" data-route-config-error class="text-sm text-destructive">
      {{ tl('回程配置无效；', 'Invalid return-route configuration; ') }}{{ app.returnRouteConfig.error }}{{ tl('；未生成线路结果。', '; no route results generated.') }}
    </p>
    <p v-if="error" role="alert" class="text-sm text-destructive">
      {{ error }}
    </p>
    <p v-if="notice" role="status" class="text-sm text-success">
      {{ notice }}
    </p>
  </section>
</template>
