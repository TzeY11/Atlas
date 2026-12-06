<script setup lang="ts">
import type { ProtocolPaths } from '@/utils/routeProbeSnapshot'
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import { formatCarrierLabel, tl } from '@/utils/i18n'
import { RETURN_CARRIER_NAMES } from '@/utils/returnRouteClassification'
import { returnRouteTime } from '@/utils/returnRouteDisplay'
import { protocolEvidenceGroups } from '@/utils/routeProbeSnapshot'

const props = defineProps<{ uuid: string, routes?: ProtocolPaths }>()
const app = useAppStore()
const groups = computed(() => app.privateFeaturesAllowed && props.routes ? protocolEvidenceGroups(props.uuid, props.routes, app.returnRouteTtlHours, app.returnRouteNow) : [])

function formatRouteTime(at: string | null): string {
  const formatted = returnRouteTime(at)
  return formatted === '时间未提供' ? tl('时间未提供', 'Time unavailable') : formatted
}
</script>

<template>
  <section v-if="groups.length" data-protocol-evidence class="min-w-0 space-y-3 rounded-md border border-border/50 p-2 text-xs">
    <h4 class="font-medium">
      {{ tl('IPv4 TCP / UDP 独立路径证据（仅管理员）', 'IPv4 TCP / UDP Independent Path Evidence (Admin Only)') }}
    </h4>
    <p class="text-muted-foreground">
      {{ tl('不合并不同协议响应，不以 ASN、IP 前缀或 Ping 认证商业线路。固定目标 TCP 默认 443；CDN 使用双端管理员批准的端口。原始 IP 仅在管理员证据中展示。', 'Responses from different protocols are not merged; ASNs, IP prefixes, or pings do not certify commercial routes. Fixed-target TCP defaults to port 443; CDN uses admin-approved ports on both ends. Raw IPs are shown only in admin evidence.') }}
    </p>
    <div v-for="group in groups" :key="group.carrier" :data-protocol-carrier="group.carrier" class="min-w-0 space-y-2">
      <p class="font-medium" :data-protocol-comparison="group.summary.protocolState">
        {{ formatCarrierLabel(RETURN_CARRIER_NAMES[group.carrier]) }}{{ tl('：', ': ') }}{{ group.summary.protocolState === 'different' ? tl('TCP/UDP 路径不同（未合并）', 'TCP/UDP paths differ (unmerged)') : group.summary.protocolState === 'same' ? tl('TCP/UDP 路径一致（非认证）', 'TCP/UDP paths match (uncertified)') : group.summary.protocolState === 'single' ? tl('单协议采集', 'Single-protocol probe') : tl('部分失败或过期，待复核', 'Partially failed or expired, needs review') }}
      </p>
      <details v-for="row in group.rows" :key="row.protocol" :data-protocol-trace="row.protocol" :data-probe-status="row.trace.status ?? 'unknown'" class="min-w-0 rounded border border-border/40 p-2">
        <summary class="cursor-pointer break-words">
          {{ row.protocol.toUpperCase() }} · {{ row.display.label }} · {{ row.display.status }} · {{ row.trace.source === 'fixture' ? tl('模拟 fixture', 'Fixture') : row.trace.source === 'replay' ? tl('历史 Helper 实测回放', 'Helper replay') : tl('节点 Helper', 'Node Helper') }} · {{ formatRouteTime(row.trace.collectedAt) }}
        </summary>
        <p class="my-2 text-muted-foreground">
          {{ tl('采集状态', 'Probe status') }} {{ row.trace.status ?? 'unknown' }} · {{ row.display.detail }} · {{ tl('目标', 'Target') }} {{ row.trace.target }} · {{ row.trace.reachedTarget ? tl('已到达目标 IP（不代表服务可用）', 'Reached target IP (does not imply service availability)') : tl('未确认到达目标', 'Target reachability unconfirmed') }}
        </p>
        <p class="my-2 text-muted-foreground" data-asn-lookup>
          {{ row.trace.asnLookup?.enabled ? tl('Team Cymru 已启用（节点本地同意）', 'Team Cymru enabled (local node consent)') : tl('Team Cymru 未启用', 'Team Cymru disabled') }} · {{ tl('查询', 'Queries') }} {{ row.trace.asnLookup?.queries ?? 0 }} / {{ tl('缓存', 'Cache hits') }} {{ row.trace.asnLookup?.cacheHits ?? 0 }} / {{ tl('失败或预算不足', 'Failures / budget exhausted') }} {{ row.trace.asnLookup?.failures ?? 0 }}
        </p>
        <p v-if="row.trace.cdn" class="my-2 break-all text-muted-foreground" data-cdn-evidence>
          CDN {{ row.trace.cdn.hostname }} · {{ row.trace.cdn.selectedIPv4 }}:{{ row.trace.cdn.port }} · DNS {{ formatRouteTime(row.trace.cdn.resolvedAt) }} · {{ tl('命令退出码', 'Exit code') }} {{ row.trace.cdn.exitCode ?? tl('未启动', 'Not started') }} · {{ tl('执行状态', 'Exec status') }} {{ row.trace.cdn.executionStatus }} · {{ tl('原始 SHA256', 'Raw SHA256') }} {{ row.trace.cdn.rawSha256 }}
        </p>
        <div class="max-w-full overflow-x-auto">
          <table class="w-full text-left text-[10px]">
            <thead>
              <tr>
                <th class="p-1">
                  TTL
                </th>
                <th class="p-1">
                  {{ tl('响应 IPv4', 'Responder IPv4') }}
                </th>
                <th class="p-1">
                  {{ tl('实际 ASN / 来源', 'ASN / Source') }}
                </th>
                <th class="p-1">
                  {{ tl('低置信度前缀提示', 'Low-confidence Prefix Hint') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="hop in row.trace.hops" :key="hop.ttl" class="border-t border-border/30">
                <td class="p-1">
                  {{ hop.ttl }}
                </td>
                <td class="break-all p-1">
                  {{ hop.ips?.join(' / ') || tl('* 隐藏跳', '* Hidden hop') }}
                </td>
                <td class="break-words p-1">
                  {{ hop.asns.length ? hop.asns.map(n => `AS${n}`).join(' / ') : tl('未知', 'Unknown') }} · {{ hop.asnSource ?? tl('旧版未记录', 'Legacy (unrecorded)') }}
                </td>
                <td class="p-1">
                  {{ hop.prefixHints?.length ? tl(`${hop.prefixHints.join(' / ')}（疑似，非 ASN）`, `${hop.prefixHints.join(' / ')} (suspected, non-ASN)`) : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </div>
  </section>
</template>
