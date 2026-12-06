import type { ResetSchedule } from '@/utils/resetSchedule'
import type { ReturnCarrier } from '@/utils/returnRouteClassification'
import type { NodeReturnRoutes } from '@/utils/returnRoutes'
import type { PublicInfo } from '@/utils/rpc'
import { requirePermission } from '@/services/auth.service'
import { requestManager } from '@/services/request.service'
import { getSharedApi } from '@/utils/api'
import { stableValue } from '@/utils/atlasManagement'
import { tl } from '@/utils/i18n'
import { manualRouteConfig } from '@/utils/manualRouteSettings'
import { parseReturnRouteConfig } from '@/utils/returnRoutes'
import { getSharedRpc } from '@/utils/rpc'
import { validateThemePatch } from '@/utils/themeSettings'
import { changeTrafficReset, parseTrafficCycleConfig, TRAFFIC_CONFIG_KEY } from '@/utils/trafficCycle'

let saving = false
async function authorize() {
  if (!(await requirePermission('advancedTools', { force: true })).granted)
    throw new Error(tl('需要管理员重新登录；未修改主题配置', 'Admin re-authentication required; theme settings were not modified'))
}
async function current(): Promise<PublicInfo> {
  const data = await getSharedRpc().getPublicSettings()
  if (data.theme !== 'Atlas')
    throw new Error(tl('当前主题不是 Atlas；未写入', 'Active theme is not Atlas; nothing written'))
  return data
}
export async function loadManagedSettings(): Promise<PublicInfo> {
  await authorize()
  return requestManager.run('atlas:settings:read', current, { retryAttempts: 0 })
}
async function write(change: (before: Record<string, unknown>) => Record<string, unknown>): Promise<PublicInfo> {
  if (saving)
    throw new Error(tl('另一次主题保存尚未结束，请稍后重试', 'Another theme save is still in progress; please try again shortly'))
  saving = true
  try {
    await authorize()
    return await requestManager.run('atlas:settings:write', async (signal) => {
      const before = await current()
      const next = change(before.theme_settings)
      const checked = await current()
      if (stableValue(checked.theme_settings) !== stableValue(before.theme_settings))
        throw new Error(tl('设置已被其他管理员修改；本次未写入，请重新加载', 'Settings were modified by another admin; nothing written, please reload'))
      try {
        await getSharedApi().updateThemeSettings('Atlas', next, signal)
      }
      catch {
        // A transport error may follow a committed write. Only a readback of
        // exactly our intended map can establish success, never HTTP 200 alone.
        const after = await current()
        if (stableValue(after.theme_settings) === stableValue(next))
          return after
        throw new Error(tl('保存未确认；未强行覆盖其他设置，请重新加载核对', 'Save could not be confirmed; other settings were not overwritten, please reload and verify'))
      }
      const after = await current()
      if (stableValue(after.theme_settings) !== stableValue(next))
        throw new Error(tl('保存后读回不一致；未强行覆盖其他设置，请重新加载核对', 'Post-save readback mismatch; other settings were not overwritten, please reload and verify'))
      return after
    }, { retryAttempts: 0, timeout: 30000 })
  }
  finally {
    saving = false
  }
}
export async function saveManagedSettings(expected: Record<string, unknown>, patch: Record<string, unknown>): Promise<PublicInfo> {
  validateThemePatch(patch)
  if ('returnRouteConfig' in patch && parseReturnRouteConfig(patch.returnRouteConfig).error)
    throw new Error(tl('线路 JSON 无效；未覆盖，请修复后保存', 'Invalid route JSON; nothing overwritten, please fix and save again'))
  return write((before) => {
    for (const key of Object.keys(patch)) {
      if (stableValue(before[key]) !== stableValue(expected[key]))
        throw new Error(tl('该设置已被修改；本次未写入，请重新加载', 'This setting has been modified; nothing written, please reload'))
    }
    return { ...before, ...patch }
  })
}
export async function saveTrafficReset(uuid: string, resetDay: number | ResetSchedule | null, expectedResetDay: number | ResetSchedule | undefined): Promise<PublicInfo> {
  return write((before) => {
    const parsed = parseTrafficCycleConfig(before[TRAFFIC_CONFIG_KEY])
    if (parsed.error)
      throw new Error(parsed.error)
    const actual = parsed.document.nodes[uuid]
    if (typeof expectedResetDay === 'number' ? actual?.resetDay !== expectedResetDay : stableValue(actual) !== stableValue(expectedResetDay))
      throw new Error(tl('该节点的重置日已被其他操作修改；本次未覆盖', 'This node\'s reset day was modified elsewhere; nothing overwritten'))
    return { ...before, [TRAFFIC_CONFIG_KEY]: changeTrafficReset(before[TRAFFIC_CONFIG_KEY], uuid, resetDay) }
  })
}

export async function saveManualRoutes(uuid: string, values: Record<ReturnCarrier, string>, expectedNode: NodeReturnRoutes | undefined): Promise<PublicInfo> {
  return write((before) => {
    const parsed = parseReturnRouteConfig(before.returnRouteConfig)
    if (parsed.error)
      throw new Error(tl('原有线路 JSON 无效；未覆盖', 'Existing route JSON is invalid; nothing overwritten'))
    if (stableValue(parsed.document.nodes[uuid]) !== stableValue(expectedNode))
      throw new Error(tl('该节点线路已被其他管理员修改；请重新加载，本次未覆盖', 'This node\'s routes were modified by another admin; please reload (nothing overwritten)'))
    return { ...before, returnRouteConfig: manualRouteConfig(before.returnRouteConfig, uuid, values) }
  })
}
