import type { ReturnCarrier } from '@/utils/returnRouteClassification'
import type { ProbeNode } from '@/utils/routeProbeSnapshot'
import { CDN_ID, parseCdnProfiles } from '@/utils/cdnRouteEvidence'
import { tl } from '@/utils/i18n'
import { RETURN_CARRIERS } from '@/utils/returnRouteClassification'
import { parseReturnRouteConfig, serializeReturnRoutes } from '@/utils/returnRoutes'

export const PROBE_SHORT = 'enhanced-route-probe'
// Atlas owns its configuration identity; legacy settings are migrated separately.
export const THEME_SHORT = 'Atlas'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const PROBE_CITIES = ['beijing', 'shanghai', 'guangzhou', 'hubei', CDN_ID] as const
export interface NodeProbePolicy { enabled: boolean, city: string, periodMinutes: number, collector?: 'tcpquality' }
export interface ProbePolicy { enabled: boolean, nodes: Record<string, NodeProbePolicy>, cdnTargets?: ReturnType<typeof parseCdnProfiles> }
export interface ManagementDraft {
  uuid: string
  globalEnabled: boolean
  nodeEnabled: boolean
  city: string
  periodMinutes: number
  ttlHours: number
  displayEnabled: boolean
  manual: Record<ReturnCarrier, string>
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error(tl('需要有效配置对象', 'Valid configuration object required'))
  return value as Record<string, unknown>
}
export function stableValue(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(stableValue).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stableValue(v)}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}
export function parseProbePolicy(raw: Record<string, unknown>): ProbePolicy {
  const nodes = record(typeof raw.nodes === 'string' ? JSON.parse(raw.nodes) : raw.nodes ?? {})
  const cdnTargets = parseCdnProfiles(raw.cdnTargets)
  if (Object.keys(nodes).length > 200 || Object.keys(raw).some(k => !['enabled', 'nodes', 'cdnTargets', 'publicSummaryEnabled'].includes(k)) || (raw.publicSummaryEnabled !== undefined && typeof raw.publicSummaryEnabled !== 'boolean'))
    throw new Error(tl('插件配置不兼容，需在官方后台检查', 'Incompatible plugin configuration; please check in the official admin panel'))
  for (const [uuid, value] of Object.entries(nodes)) {
    const node = record(value)
    if (!UUID.test(uuid) || typeof node.enabled !== 'boolean' || !PROBE_CITIES.includes(node.city as typeof PROBE_CITIES[number]) || !Number.isInteger(node.periodMinutes) || Number(node.periodMinutes) < 60 || Number(node.periodMinutes) > 10080 || Object.keys(node).some(k => !['enabled', 'city', 'periodMinutes', 'collector'].includes(k)) || (node.collector !== undefined && node.collector !== 'tcpquality'))
      throw new Error(tl('插件策略需要有效 UUID、固定城市及 60–10080 分钟周期', 'Plugin policy requires a valid UUID, fixed city, and a 60–10080 minute interval'))
    if (node.city === CDN_ID && !cdnTargets[CDN_ID])
      throw new Error(tl('请先在 Plugin 和 Helper 本地双端配置 CDN 白名单', 'Please configure the CDN allowlist on both Plugin and Helper first'))
  }
  return { enabled: raw.enabled === true, nodes: nodes as unknown as ProbePolicy['nodes'], ...(raw.cdnTargets !== undefined ? { cdnTargets } : {}) }
}
export function managementChanges(settings: Record<string, unknown>, config: Record<string, unknown>, draft: ManagementDraft, at = new Date().toISOString()) {
  const policy = parseProbePolicy(config)
  if (!UUID.test(draft.uuid) || !PROBE_CITIES.includes(draft.city as typeof PROBE_CITIES[number]) || !Number.isInteger(draft.periodMinutes) || draft.periodMinutes < 60 || draft.periodMinutes > 10080 || !Number.isInteger(draft.ttlHours) || draft.ttlHours < 1 || draft.ttlHours > 168)
    throw new Error(tl('请检查节点 UUID、城市、周期或 TTL', 'Please check the node UUID, city, interval, or TTL'))
  const parsed = parseReturnRouteConfig(settings.returnRouteConfig)
  if (parsed.error)
    throw new Error(tl('原有手动线路配置无效；不会覆盖，请先在官方后台修复', 'Existing manual route configuration is invalid; nothing overwritten, please fix it in the official admin panel first'))
  const document = structuredClone(parsed.document)
  const node = document.nodes[draft.uuid] ?? { manual: {}, auto: {} }
  for (const carrier of RETURN_CARRIERS) {
    const label = draft.manual[carrier].trim()
    if (!label) {
      delete node.manual[carrier]
    }
    else if (label !== node.manual[carrier]?.label) {
      node.manual[carrier] = { label, updatedAt: at }
    }
  }
  document.nodes[draft.uuid] = node
  const serialized = serializeReturnRoutes(document)
  const plugin = { ...config, enabled: draft.globalEnabled, nodes: JSON.stringify({ ...policy.nodes, [draft.uuid]: { ...policy.nodes[draft.uuid], enabled: draft.nodeEnabled, city: draft.city, periodMinutes: draft.periodMinutes } }) }
  parseProbePolicy(plugin)
  return {
    theme: { ...settings, returnRoutesVisible: draft.displayEnabled, returnRouteAutoEnabled: draft.displayEnabled, returnRouteCompanionEnabled: draft.displayEnabled, returnRouteTtlHours: draft.ttlHours, returnRouteConfig: serialized },
    plugin,
  }
}
export function helperPresence(node: ProbeNode | undefined, now: number): string {
  if (node?.quality)
    return tl('Komari TcpQuality 附件已接入', 'Komari TcpQuality attachment connected')
  if (!node?.seenAt)
    return node?.registeredAt ? tl('Helper 已登记，尚未轮询', 'Helper registered, awaiting first poll') : tl('未登记 Helper', 'Helper not registered')
  if (node.seenAt > now + 60000 || now - node.seenAt > 90000)
    return tl('Helper 离线或心跳已过期', 'Helper offline or heartbeat expired')
  return node.helperVersion ? tl('Helper 在线', 'Helper online') : tl('旧版 Helper 在线（版本未上报）', 'Legacy Helper online (version unreported)')
}
export function nodeBootstrapCommand(panel: string, uuid: string, collector?: 'tcpquality'): string {
  if (!UUID.test(uuid))
    return ''
  const url = new URL(panel)
  if (url.origin !== panel || !['https:', 'http:'].includes(url.protocol))
    return ''
  const quote = (value: string) => `'${value.replaceAll('\'', '\'\\\'\'')}'`
  const local = ['127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol === 'http:' && !local)
    return tl('此面板未使用 HTTPS，拒绝生成会传递节点凭据的接入命令。', 'This panel does not use HTTPS; refusing to generate a bootstrap command that transmits node credentials.')
  if (collector === 'tcpquality') {
    return tl(
      `# 在节点的 Komari 附件代码目录执行；沿用该节点 Agent 身份，不创建独立服务。\npython3 prepare.py --data '/var/lib/komari-agent/attachments/tcpquality'\npython3 enroll.py --agent-config '/etc/komari-agent/config.json' --uuid ${quote(uuid)} --data '/var/lib/komari-agent/attachments/tcpquality' --config '/etc/komari-agent/attachments/tcpquality/attachment.json'\npython3 collector.py run --config '/etc/komari-agent/attachments/tcpquality/attachment.json'\n# 验收通过后，重复 enroll 命令并添加 --enable-schedule；后台周期默认 60 分钟。`,
      `# Run in the node's Komari attachment directory; reuses the node Agent identity without creating a standalone service.\npython3 prepare.py --data '/var/lib/komari-agent/attachments/tcpquality'\npython3 enroll.py --agent-config '/etc/komari-agent/config.json' --uuid ${quote(uuid)} --data '/var/lib/komari-agent/attachments/tcpquality' --config '/etc/komari-agent/attachments/tcpquality/attachment.json'\npython3 collector.py run --config '/etc/komari-agent/attachments/tcpquality/attachment.json'\n# Once verified, re-run enroll with --enable-schedule; default background interval is 60 minutes.`,
    )
  }
  return `python3 manage.py node --panel ${quote(panel)} --uuid ${quote(uuid)}${local && url.protocol === 'http:' ? ' --allow-loopback-http' : ''} \\\n  --agent-config '/absolute/private/node-agent.json' \\\n  --prefix '/absolute/owned/helper-VERSION' --state-dir '/absolute/private/helper-state'`
}
