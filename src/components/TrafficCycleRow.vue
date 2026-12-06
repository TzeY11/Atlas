<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import { computed, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { useNodeTraffic } from '@/composables/useNodeTraffic'
import { saveTrafficReset } from '@/services/themeSettings.service'
import { useAppStore } from '@/stores/app'
import { stableValue } from '@/utils/atlasManagement'
import { formatBytesWithConfig } from '@/utils/helper'
import { tl } from '@/utils/i18n'
import { formatScheduleTime, validTimeZone } from '@/utils/resetSchedule'

const props = defineProps<{ node: NodeData }>()
const app = useAppStore()
const traffic = useNodeTraffic(() => props.node)
const { schedule, resetDay, available, label, snapshot, used, basis, up, down, percentage, remaining } = traffic
const selectedDay = ref('')
const selectedZone = ref('Asia/Shanghai')
const selectedTime = ref('00:00')
const busy = ref(false)
const errorState = ref<{ kind: 'save-failed' | 'custom', message?: string } | null>(null)
const error = computed(() => {
  if (!errorState.value)
    return ''
  if (errorState.value.kind === 'save-failed')
    return tl('保存失败，请重新加载', 'Save failed; please reload')
  return errorState.value.message ?? ''
})
const savedNotice = ref(false)
const notice = computed(() => savedNotice.value
  ? tl('已保存并读回；仅重新计算本节点，不清零累计计数器。', 'Saved and verified; recalculates this node only without resetting cumulative counters.')
  : '')
watch(schedule, (value) => {
  selectedDay.value = value ? String(value.resetDay) : ''
  selectedZone.value = value?.timeZone ?? 'Asia/Shanghai'
  selectedTime.value = `${String(value?.hour ?? 0).padStart(2, '0')}:${String(value?.minute ?? 0).padStart(2, '0')}`
}, { immediate: true })
function selection() {
  if (!selectedDay.value)
    return null
  const [hour, minute] = selectedTime.value.split(':').map(Number)
  return { ...schedule.value, resetDay: Number(selectedDay.value), timeZone: selectedZone.value, hour: hour!, minute: minute! }
}
const dateTime = (value: number | undefined) => value === undefined || !schedule.value ? tl('未设置', 'Not set') : formatScheduleTime(value, schedule.value.timeZone)
async function save() {
  if (busy.value)
    return
  busy.value = true
  errorState.value = null
  savedNotice.value = false
  try {
    const data = await saveTrafficReset(props.node.uuid, selection(), schedule.value)
    app.publicSettings = data
    savedNotice.value = true
  }
  catch (cause) {
    errorState.value = cause instanceof Error ? { kind: 'custom', message: cause.message } : { kind: 'save-failed' }
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <tr :data-traffic-cycle-node="node.uuid" class="border-t border-border/50 align-top">
    <td class="max-w-44 px-2 py-3">
      <span class="block break-words font-medium">{{ node.name }}</span><code class="mt-1 block break-all text-[10px] text-muted-foreground">{{ node.uuid }}</code>
    </td>
    <td class="px-2 py-3">
      <label class="sr-only" :for="`reset-${node.uuid}`">{{ tl(`${node.name} 流量重置日`, `${node.name} traffic reset day`) }}</label>
      <select :id="`reset-${node.uuid}`" v-model="selectedDay" class="h-8 rounded-md border border-border bg-background px-2" :disabled="busy || !!app.trafficCycleConfig.error">
        <option value="">
          {{ tl('未设置', 'Not set') }}
        </option><option v-for="day in 31" :key="day" :value="String(day)">
          {{ tl(`每月 ${day} 日`, `Day ${day}`) }}
        </option>
      </select>
      <label class="mt-2 block text-xs" :for="`zone-${node.uuid}`">{{ tl('时区（IANA / 固定偏移）', 'Time Zone (IANA / Fixed Offset)') }}</label>
      <input :id="`zone-${node.uuid}`" v-model="selectedZone" :aria-label="tl(`${node.name} 重置时区`, `${node.name} reset time zone`)" :placeholder="tl('America/Los_Angeles 或 +08:00', 'America/Los_Angeles or +08:00')" class="mt-1 h-8 w-56 rounded-md border border-border bg-background px-2 text-xs" :disabled="busy || !selectedDay" :aria-invalid="!validTimeZone(selectedZone)">
      <label class="mt-2 block text-xs" :for="`time-${node.uuid}`">{{ tl('当地时间', 'Local Time') }}</label>
      <input :id="`time-${node.uuid}`" v-model="selectedTime" type="time" step="60" :aria-label="tl(`${node.name} 重置时分`, `${node.name} reset time`)" class="mt-1 h-8 rounded-md border border-border bg-background px-2" :disabled="busy || !selectedDay">
      <p v-if="selectedDay && !validTimeZone(selectedZone)" role="alert" class="mt-1 text-xs text-destructive">
        {{ tl('请输入有效的 IANA 时区或 ±HH:MM。', 'Enter a valid IANA time zone or ±HH:MM offset.') }}
      </p>
    </td>
    <td class="whitespace-nowrap px-2 py-3 text-xs">
      <span class="block">{{ dateTime(snapshot?.period.start) }}</span><span class="block text-muted-foreground">{{ tl(`至 ${dateTime(snapshot?.period.end)}（不含）`, `to ${dateTime(snapshot?.period.end)} (excl.)`) }}</span>
    </td>
    <td class="whitespace-nowrap px-2 py-3 text-xs">
      {{ dateTime(snapshot?.period.end) }}
    </td>
    <td class="px-2 py-3">
      <span data-cycle-used :data-traffic-basis="basis" :data-traffic-used="resetDay ? used : null" :data-traffic-percentage="resetDay ? percentage : null" :data-traffic-remaining="remaining">{{ !resetDay ? tl('未设置', 'Not set') : available && used !== null ? `${basis === 'billing-cycle-partial' ? `${label} ` : ''}${formatBytesWithConfig(used, app.byteDecimals)}` : label }}</span>
      <span v-if="available && resetDay" data-cycle-breakdown class="mt-1 block text-[10px] text-muted-foreground">↑ {{ formatBytesWithConfig(up ?? 0, app.byteDecimals) }} / ↓ {{ formatBytesWithConfig(down ?? 0, app.byteDecimals) }}</span>
      <span v-if="remaining !== null && percentage !== null" data-cycle-quota class="mt-1 block text-[10px] text-muted-foreground">{{ tl('剩余', 'Remaining') }} {{ formatBytesWithConfig(remaining, app.byteDecimals) }} · {{ percentage.toFixed(1) }}%</span>
      <span class="mt-1 block max-w-52 text-[10px] text-muted-foreground">{{ snapshot?.reason ?? tl('仅保留原始累计流量，不假定每月 1 日', 'Keeps raw cumulative traffic; does not assume reset on the 1st') }}</span>
    </td>
    <td class="min-w-32 px-2 py-3">
      <Button size="sm" :disabled="busy || !!app.trafficCycleConfig.error || (!!selectedDay && (!validTimeZone(selectedZone) || !/^\d{2}:\d{2}$/.test(selectedTime))) || stableValue(selection()) === stableValue(schedule ?? null)" :aria-label="tl(`保存 ${node.name} 流量周期`, `Save traffic cycle for ${node.name}`)" @click="save">
        {{ busy ? tl('保存中', 'Saving...') : tl('保存', 'Save') }}
      </Button><p v-if="error" role="alert" class="mt-1 max-w-52 text-xs text-destructive">
        {{ error }}
      </p><p v-if="notice" role="status" class="mt-1 max-w-52 text-xs text-success">
        {{ notice }}
      </p>
    </td>
  </tr>
</template>
