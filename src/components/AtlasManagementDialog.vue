<script setup lang="ts">
import type { SettingsGroup } from '@/utils/themeSettings'
import { computed, ref } from 'vue'
import ProtocolRouteEvidence from '@/components/ProtocolRouteEvidence.vue'
import ThemeSettingsPanel from '@/components/ThemeSettingsPanel.vue'
import { AppDialog } from '@/components/ui/app-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAtlasManagement } from '@/composables/useAtlasManagement'
import { useAppStore } from '@/stores/app'
import { tl } from '@/utils/i18n'
import { RETURN_CARRIERS } from '@/utils/returnRouteClassification'
import { ATLAS_SETTINGS_GROUPS } from '@/utils/themeSettings'
import pluginManifest from '../../companion/enhanced-route-probe/komari-plugin.json'
import helperManifest from '../../companion/helper/helper-version.json'

const props = defineProps<{ open: boolean, initialGroup?: SettingsGroup }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const activeGroup = ref<SettingsGroup>(props.initialGroup ?? 'routes')
const advancedOpen = ref(false)
function moveTab(event: KeyboardEvent, index: number) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
    return
  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? ATLAS_SETTINGS_GROUPS.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + ATLAS_SETTINGS_GROUPS.length) % ATLAS_SETTINGS_GROUPS.length
  activeGroup.value = ATLAS_SETTINGS_GROUPS[next]!.id
  const button = event.currentTarget as HTMLButtonElement
  ;(button.parentElement?.querySelectorAll('button')[next] as HTMLButtonElement | undefined)?.focus()
}
const manager = useAtlasManagement(() => props.open && activeGroup.value === 'routes' && advancedOpen.value)
const app = useAppStore()
const { state, selected, draft, busy, dirty, confirmed, error, notice, choices, selectedProbe, presence, command, lastResult, refresh, save, enable } = manager
const labels = computed(() => ({
  telecom: tl('电信', 'China Telecom'),
  unicom: tl('联通', 'China Unicom'),
  mobile: tl('移动', 'China Mobile'),
}))
const settingsGroups = computed(() => {
  const groupText: Record<SettingsGroup, { label: string, title: string }> = {
    home: { label: tl('基础与首页', 'General & Home'), title: tl('01 · 基础与首页', '01 · General & Home') },
    nodes: { label: tl('节点与卡片', 'Nodes & Cards'), title: tl('02 · 节点与卡片', '02 · Nodes & Cards') },
    routes: { label: tl('线路与延迟', 'Routes & Latency'), title: tl('03 · 线路与延迟', '03 · Routes & Latency') },
    appearance: { label: tl('外观与背景', 'Appearance'), title: tl('04 · 外观与背景', '04 · Appearance') },
    advanced: { label: tl('高级设置', 'Advanced'), title: tl('05 · 高级设置', '05 · Advanced') },
  }
  return ATLAS_SETTINGS_GROUPS.map(group => ({
    id: group.id,
    label: groupText[group.id].label,
    title: groupText[group.id].title,
  }))
})
const productVersion = __BUILD_VERSION__
const commit = __BUILD_GIT_HASH__
</script>

<template>
  <AppDialog :open="props.open" :title="tl('Atlas 集中管理', 'Atlas Settings')" :description="tl('五分类主题设置 · 每节点独立流量周期 · 自动回程详细结果仅管理员读取', 'Five-section theme settings · Per-node billing cycles · Auto return-route details are admin-only')" @update:open="emit('update:open', $event)">
    <div class="space-y-4">
      <nav role="tablist" :aria-label="tl('Atlas 主题设置分类', 'Atlas theme settings categories')" class="grid grid-cols-3 gap-1 rounded-lg bg-slate-500/5 p-1 sm:grid-cols-5">
        <button v-for="(group, index) in settingsGroups" :id="`atlas-tab-${group.id}`" :key="group.id" type="button" role="tab" :aria-label="group.label" :aria-selected="activeGroup === group.id" :aria-controls="`atlas-panel-${group.id}`" :tabindex="activeGroup === group.id ? 0 : -1" class="min-w-0 rounded-md px-2 py-2 text-xs font-medium transition-colors" :class="activeGroup === group.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'" @click="activeGroup = group.id" @keydown="moveTab($event, index)">
          {{ group.title }}
        </button>
      </nav>
      <div :id="`atlas-panel-${activeGroup}`" role="tabpanel" :aria-labelledby="`atlas-tab-${activeGroup}`" class="space-y-4">
        <ThemeSettingsPanel :group="activeGroup" />
        <details v-show="activeGroup === 'routes'" data-optional-companion @toggle="advancedOpen = ($event.target as HTMLDetailsElement).open">
          <summary class="cursor-pointer rounded-md border border-border/60 p-3 text-sm font-medium">
            {{ tl('可选自动采集与运行诊断（高级）', 'Optional Auto-Probe & Diagnostics (Advanced)') }}
          </summary>
          <div v-if="advancedOpen" class="mt-3 space-y-4 text-sm" data-atlas-management>
            <p class="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
              {{ tl('本区仅用于可选实验链路；生产实时自动探测尚未通过验收，历史回放和模拟结果不代表实时识别。手动线路不需要 Plugin 或 Helper。本页面不会登录、安装或开启远端 VPS 的执行权限。', 'This section is for the optional experimental pipeline only. Production real-time auto-probing is not yet certified; replayed or fixture results do not represent live detection. Manual routes require neither Plugin nor Helper. This page never logs in, installs software, or enables remote execution on VPS nodes.') }}
            </p>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="break-all">{{ tl('产品', 'Release') }} {{ productVersion }} · commit {{ commit }}</span>
              <Button variant="outline" :disabled="busy" @click="refresh">
                {{ dirty ? tl('放弃更改并刷新', 'Discard Changes & Refresh') : tl('刷新状态', 'Refresh Status') }}
              </Button>
            </div>
            <p v-if="error" role="alert" class="break-words text-destructive">
              {{ error }}
            </p>
            <p v-if="app.returnRouteConfig.error" role="alert" data-route-config-error class="text-destructive">
              {{ tl('回程配置无效，请管理员检查主题设置。', 'Invalid return-route configuration; please check theme settings. ') }}{{ app.returnRouteConfig.error }}{{ tl('；未生成线路结果。', '; no route results generated.') }}
            </p>
            <p v-if="notice" role="status" class="text-success">
              {{ notice }}
            </p>
            <p v-if="busy && !state" role="status">
              {{ tl('正在核验管理员权限和组件状态…', 'Verifying admin permissions and component status...') }}
            </p>
            <template v-if="state">
              <dl class="grid grid-cols-1 gap-2 rounded-md border border-border/60 p-3 sm:grid-cols-2" data-atlas-versions>
                <div class="min-w-0 break-all">
                  <dt class="text-muted-foreground">
                    {{ tl('Komari / Atlas 主题', 'Komari / Atlas Theme') }}
                  </dt>
                  <dd>{{ state.komariVersion }} / {{ state.themeVersion ?? tl('未安装', 'Not installed') }}</dd>
                </div>
                <div class="min-w-0 break-all">
                  <dt class="text-muted-foreground">
                    {{ tl('插件 / 期望版本', 'Plugin / Expected Version') }}
                  </dt>
                  <dd>{{ state.plugin?.version ?? tl('未安装', 'Not installed') }} / {{ pluginManifest.version }}+git.{{ commit }}</dd>
                </div>
                <div>
                  <dt class="text-muted-foreground">
                    {{ tl('插件服务 / 存储', 'Plugin Service / Storage') }}
                  </dt>
                  <dd>{{ state.plugin?.running ? tl('运行中', 'Running') : tl('未运行', 'Stopped') }} / {{ state.health?.storage ?? tl('未能读取', 'Unavailable') }}</dd>
                </div>
                <div class="min-w-0 break-all">
                  <dt class="text-muted-foreground">
                    {{ tl('节点 Helper 期望版本', 'Expected Node Helper Version') }}
                  </dt>
                  <dd>{{ helperManifest.version }}+git.{{ commit }}</dd>
                </div>
              </dl>
              <p v-if="state.plugin && state.plugin.version !== `${pluginManifest.version}+git.${commit}`" class="text-warning" data-atlas-upgrade>
                {{ tl('插件与本次 Full 构建不同；请先用统一 CLI 检查/升级，不要把已安装当作版本匹配。', 'Plugin version differs from this Full build. Check or upgrade with the unified CLI; do not assume an installed plugin matches.') }}
              </p>
              <p v-if="state.error" role="alert" class="text-destructive">
                {{ state.error }}
              </p>
              <div v-if="!state.plugin" class="space-y-2 rounded-md border border-border/60 p-3">
                <p>{{ tl('可选 Plugin 未安装，手动线路仍可在上方正常保存与显示。只有需要实验性自动链路时，才在管理员本机用同构建 Full 包检查，默认先 dry-run：', 'Optional Plugin is not installed; manual routes still save and display normally above. Only if you need the experimental auto-probe pipeline, inspect with the matching Full bundle on your admin machine (dry-run by default):') }}</p>
                <code class="block whitespace-pre-wrap break-all">python3 manage.py install --panel 'HTTPS-TEST-PANEL' --username ADMIN</code>
                <p class="text-muted-foreground">
                  {{ tl('检查计划后显式加 --apply --approve-route-plugin --activate --backup-dir 私有新目录。Full ZIP 不是原生主题上传包；不会在这里静默请求额外权限。', 'After reviewing the plan, explicitly pass --apply --approve-route-plugin --activate --backup-dir <private-dir>. The Full ZIP is not a native theme upload package; no extra permissions are requested silently here.') }}
                </p>
              </div>
              <template v-else>
                <label class="block space-y-1">
                  <span>{{ tl('按节点 UUID 管理（改名不丢配置）', 'Manage by Node UUID (persists across renames)') }}</span>
                  <select v-model="selected" :aria-label="tl('管理节点 UUID', 'Managed node UUID')" class="w-full rounded-md border border-border bg-background p-2" :disabled="busy">
                    <option v-for="node in choices" :key="node.uuid" :value="node.uuid">{{ node.name }} · {{ node.uuid }}</option>
                  </select>
                </label>
                <p v-if="!choices.length" class="text-muted-foreground">
                  {{ tl('尚无节点；先在原生后台登记测试节点，再在节点上接入 Helper。', 'No nodes available yet. Register a test node in the native admin panel before connecting Helper.') }}
                </p>
                <template v-if="draft">
                  <section class="space-y-2 rounded-md border border-border/60 p-3" data-helper-status>
                    <p class="font-medium">
                      {{ presence }}
                    </p>
                    <p class="break-all">
                      {{ tl('UUID：', 'UUID: ') }}{{ selected }}
                    </p>
                    <p class="break-all">
                      {{ tl('Helper 版本：', 'Helper Version: ') }}{{ selectedProbe?.helperVersion ?? tl('未上报', 'Not reported') }}
                    </p>
                    <p>{{ tl('最后心跳：', 'Last Heartbeat: ') }}{{ selectedProbe?.seenAt ? new Date(selectedProbe.seenAt).toISOString() : tl('尚无', 'None') }} · {{ tl('心跳不等于探测成功', 'Heartbeat does not guarantee probe success') }}</p>
                    <p>{{ tl('最后回报：', 'Last Report: ') }}{{ lastResult }} · {{ tl('任务状态：', 'Job State: ') }}{{ selectedProbe?.state ?? tl('未检测', 'Not probed') }}</p>
                    <p v-for="(entry, carrier) in selectedProbe?.auto" :key="carrier" class="break-words">
                      {{ labels[carrier] }}{{ tl('：', ': ') }}{{ entry?.status ?? 'unknown' }} · {{ entry?.source === 'fixture' ? tl('模拟 fixture', 'Simulated fixture') : tl('节点 Helper', 'Node Helper') }}
                    </p>
                    <p v-if="Object.values(draft.manual).some(Boolean)">
                      {{ tl('存在手动覆盖；manual 优先于有效自动结果。', 'Manual override present; manual entries take precedence over valid auto results.') }}
                    </p>
                    <details>
                      <summary class="cursor-pointer font-medium">
                        {{ tl('安装 / 重新接入指引（必须在该测试节点执行）', 'Install / Reconnect Guide (run on the target node)') }}
                      </summary>
                      <p class="my-2 text-muted-foreground">
                        {{ tl('先核对同源可用的 Full 包，再替换本机路径；使用无特权用户和明确授权的该节点 0600 私有 Agent 配置。下列命令默认 dry-run，不登记、安装或探测。另行授权后仅加 --apply 可登记/安装但仍关闭；双协议须在本地私有配置中选择，探测试用分步授权并使用 --once，不能直接开启持续运行。不会修改 Agent 或授予 TCP 权限。', 'Verify a matching Full bundle first and replace the local path. Run as an unprivileged user with the node\'s authorized 0600 private Agent config. The command below defaults to dry-run without enrolling, installing, or probing. Passing --apply alone registers/installs while keeping probing disabled; dual-stack must be enabled in local private config, and trial probes require step-by-step authorization with --once rather than continuous mode. Agent binaries and TCP permissions are never modified.') }}
                      </p>
                      <pre class="max-w-full whitespace-pre-wrap break-all rounded bg-background/70 p-2 text-xs" data-node-bootstrap>{{ command }}</pre>
                      <p class="mt-2 text-muted-foreground">
                        {{ tl('1.6.0 没有本版本可用的原生短期 enrollment。节点必须本地保留原生凭据（0600），不进入浏览器或命令参数；若不接受该权限取舍，请只用手工线路。', 'Komari 1.6.0 does not provide native short-lived enrollment for this release. Nodes must retain local native credentials (0600) outside the browser and CLI arguments; if that trade-off is unacceptable, use manual routes only.') }}
                      </p>
                    </details>
                  </section>
                  <ProtocolRouteEvidence :uuid="selected" :routes="selectedProbe?.protocols" />
                  <form class="space-y-3" @submit.prevent="save">
                    <fieldset class="grid grid-cols-1 gap-3 rounded-md border border-border/60 p-3 sm:grid-cols-2" :disabled="busy || !state.plugin.running || !!state.error">
                      <legend class="px-1 font-medium">
                        {{ tl('一次填写策略和显示，不重复配置城市 / 周期', 'Configure policy & display in one place (no duplicate city/interval setup)') }}
                      </legend>
                      <label class="flex items-start gap-2"><input v-model="draft.globalEnabled" type="checkbox" :aria-label="tl('允许全局自动采集', 'Allow global auto-probing')"><span>{{ tl('允许全局自动采集（默认关闭；仍须逐节点授权）', 'Allow global auto-probing (off by default; per-node opt-in still required)') }}</span></label>
                      <label class="flex items-start gap-2"><input v-model="draft.nodeEnabled" type="checkbox" :aria-label="tl('授权当前节点采集', 'Authorize probing for this node')"><span>{{ tl('仅授权当前 UUID 的采集策略', 'Authorize probing policy for this UUID only') }}</span></label>
                      <label class="block space-y-1"><span>{{ tl('国内固定目标地区', 'Fixed China Target Region') }}</span><select v-model="draft.city" :aria-label="tl('回程城市', 'Return-route target region')" class="w-full rounded-md border border-border bg-background p-2"><option value="beijing">{{ tl('北京', 'Beijing') }}</option><option value="shanghai">{{ tl('上海', 'Shanghai') }}</option><option value="guangzhou">{{ tl('广州', 'Guangzhou') }}</option><option value="hubei">{{ tl('湖北', 'Hubei') }}</option><option value="hubei-cdn">{{ tl('湖北 CDN（需双端白名单）', 'Hubei CDN (dual-end allowlist required)') }}</option></select></label>
                      <label class="block space-y-1"><span>{{ tl('周期（分钟，60–10080）', 'Interval (minutes, 60–10080)') }}</span><Input v-model.number="draft.periodMinutes" type="number" min="60" max="10080" :aria-label="tl('回程周期分钟', 'Return-route interval in minutes')" /></label>
                      <label class="flex items-start gap-2"><input v-model="draft.displayEnabled" type="checkbox" :aria-label="tl('显示并消费回程结果', 'Display and consume return-route results')"><span>{{ tl('统一打开线路显示 / 自动消费 / 插件连接（仍仅管理员读取自动结果）', 'Enable route display / auto consumption / plugin connection (auto results remain admin-only)') }}</span></label>
                      <label class="block space-y-1"><span>{{ tl('结果 TTL（小时，1–168）', 'Result TTL (hours, 1–168)') }}</span><Input v-model.number="draft.ttlHours" type="number" min="1" max="168" :aria-label="tl('回程 TTL 小时', 'Return-route TTL in hours')" /></label>
                      <label v-for="carrier in RETURN_CARRIERS" :key="carrier" class="block space-y-1"><span>{{ tl(`${labels[carrier]}手动覆盖（留空使用自动 / 未检测）`, `${labels[carrier]} Manual Override (blank = auto / untested)`) }}</span><Input v-model="draft.manual[carrier]" maxlength="80" :aria-label="tl(`${labels[carrier]}手动覆盖`, `${labels[carrier]} manual override`)" /></label>
                    </fieldset>
                    <p class="text-xs text-muted-foreground">
                      {{ tl('保存仅改变当前 UUID 的策略/手动覆盖，以及明确显示的全局开关和 TTL。城市/周期仅存插件；不改其他节点、普通 tags、Ping 或 Agent。官方 API 无跨配置事务，请勿与其他管理员同时编辑。', 'Saving updates only this UUID\'s policy/manual overrides plus the visible global switches and TTL. Region and interval are stored in the plugin only; other nodes, normal tags, Ping, and Agent are untouched. The official API lacks cross-config transactions—avoid concurrent edits with other admins.') }}
                    </p>
                    <label class="flex items-start gap-2"><input v-model="confirmed" type="checkbox" :aria-label="tl('确认当前管理操作', 'Confirm this admin action')"><span>{{ tl('我确认上述影响范围；若启用插件服务，批准 Node 兼容 + HTTP routes（不含 system RPC / exec），现有已启用策略可能开始采集。', 'I confirm the scope above; if enabling the plugin service, I approve Node compatibility + HTTP routes (no system RPC/exec), and enabled policies may begin probing.') }}</span></label>
                    <div class="flex flex-wrap gap-2">
                      <Button type="submit" :disabled="busy || !confirmed || !state.plugin.running || !!state.error">
                        {{ tl('保存当前节点及显示设置', 'Save Node & Display Settings') }}
                      </Button>
                      <Button v-if="!state.plugin.running" type="button" variant="outline" :disabled="busy || !confirmed" @click="enable">
                        {{ tl('批准并启用插件服务', 'Approve & Enable Plugin Service') }}
                      </Button>
                    </div>
                  </form>
                </template>
              </template>
            </template>
          </div>
        </details>
      </div>
    </div>
  </AppDialog>
</template>
