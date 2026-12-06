import type { MaybeRefOrGetter } from 'vue'
import type { AtlasManagementState } from '@/services/atlasManagement.service'
import type { ManagementDraft } from '@/utils/atlasManagement'
import { computed, onMounted, onScopeDispose, ref, shallowRef, toValue, watch } from 'vue'
import { enableAtlasPlugin, loadAtlasManagement, saveAtlasManagement } from '@/services/atlasManagement.service'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { helperPresence, nodeBootstrapCommand } from '@/utils/atlasManagement'
import { tl } from '@/utils/i18n'

export function useAtlasManagement(active: MaybeRefOrGetter<boolean> = true) {
  const app = useAppStore()
  const nodes = useNodesStore()
  const state = shallowRef<AtlasManagementState | null>(null)
  const selected = ref('')
  const draft = ref<ManagementDraft | null>(null)
  const busy = ref(false)
  const dirty = ref(false)
  const confirmed = ref(false)
  const error = ref('')
  const notice = ref('')
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  let disposed = false
  let hydrating = false
  const choices = computed(() => {
    const all = new Map(nodes.nodes.map(n => [n.uuid, n.name]))
    for (const uuid of [...Object.keys(state.value?.policy?.nodes ?? {}), ...Object.keys(state.value?.snapshot.nodes ?? {})]) {
      if (!all.has(uuid))
        all.set(uuid, uuid)
    }
    return Array.from(all, ([uuid, name]) => ({ uuid, name }))
  })
  function hydrate() {
    const data = state.value
    if (!data || !selected.value)
      return
    hydrating = true
    const policy = data.policy?.nodes[selected.value]
    const manual = app.returnRouteConfig.document.nodes[selected.value]?.manual
    draft.value = {
      uuid: selected.value,
      globalEnabled: data.policy?.enabled ?? false,
      nodeEnabled: policy?.enabled ?? false,
      city: policy?.city ?? 'beijing',
      periodMinutes: policy?.periodMinutes ?? 360,
      ttlHours: app.returnRouteTtlHours,
      displayEnabled: app.returnRoutesVisible && app.returnRouteAutoEnabled && app.returnRouteCompanionEnabled,
      manual: { telecom: manual?.telecom?.label ?? '', unicom: manual?.unicom?.label ?? '', mobile: manual?.mobile?.label ?? '' },
    }
    dirty.value = false
    confirmed.value = false
    hydrating = false
  }
  function adopt(data: AtlasManagementState) {
    if (disposed)
      return
    state.value = data
    app.publicSettings = data.public
    if (!choices.value.some(n => n.uuid === selected.value))
      selected.value = choices.value[0]?.uuid ?? ''
    hydrate()
  }
  async function refresh() {
    if (busy.value || !toValue(active))
      return
    busy.value = true
    error.value = ''
    try {
      adopt(await loadAtlasManagement())
    }
    catch {
      state.value = null
      error.value = tl('无法读取集中管理；请确认管理员登录、Komari 1.6.0 和插件安装状态。', 'Unable to load centralized management. Please verify admin login, Komari 1.6.0, and plugin installation.')
    }
    finally {
      busy.value = false
    }
  }
  async function save() {
    if (!state.value || !draft.value || !confirmed.value || busy.value)
      return
    busy.value = true
    error.value = ''
    notice.value = ''
    try {
      adopt(await saveAtlasManagement(state.value, draft.value))
      notice.value = tl('已保存并读取确认；其他节点策略及原有主题设置保留。', 'Saved and verified. Other node policies and existing theme settings were preserved.')
    }
    catch (cause) {
      error.value = cause instanceof Error ? cause.message : tl('保存失败，请刷新核对', 'Save failed. Please refresh and verify.')
    }
    finally {
      busy.value = false
    }
  }
  async function enable() {
    if (!confirmed.value || busy.value)
      return
    busy.value = true
    error.value = ''
    try {
      adopt(await enableAtlasPlugin())
      notice.value = tl('插件服务已启用；采集仍遵循现有全局/节点开关。', 'Plugin service enabled. Collection still follows existing global and node switches.')
    }
    catch {
      error.value = tl('插件未能启用，请查看官方后台；没有绕过权限审批。', 'Failed to enable plugin. Please check the official admin panel; permission approval was not bypassed.')
    }
    finally {
      busy.value = false
    }
  }
  watch(selected, hydrate)
  watch(() => toValue(active), (enabled) => {
    if (enabled)
      void refresh()
  })
  watch(draft, () => {
    if (!hydrating) {
      dirty.value = true
      confirmed.value = false
    }
  }, { deep: true, flush: 'sync' })
  watch(() => app.privateFeaturesAllowed, (allowed) => {
    if (!allowed) {
      state.value = null
      draft.value = null
    }
  })
  onMounted(() => {
    void refresh()
    timer = setInterval(() => {
      now.value = Date.now()
      if (!dirty.value)
        void refresh()
    }, 30000)
  })
  onScopeDispose(() => {
    disposed = true
    clearInterval(timer)
  })
  const selectedProbe = computed(() => state.value?.snapshot.nodes[selected.value])
  const presence = computed(() => helperPresence(selectedProbe.value, now.value))
  const command = computed(() => nodeBootstrapCommand(window.location.origin, selected.value, state.value?.policy?.nodes[selected.value]?.collector))
  const lastResult = computed(() => selectedProbe.value?.quality?.collectedAt ?? Object.values(selectedProbe.value?.auto ?? {}).map(v => v.collectedAt).sort().at(-1) ?? tl('尚无回报', 'No reports yet'))
  return { state, selected, draft, busy, dirty, confirmed, error, notice, choices, selectedProbe, presence, command, lastResult, refresh, save, enable }
}
