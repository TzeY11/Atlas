import { validCarrierOrder } from '@/utils/displayPreferences'
import { isEnglish, tl } from '@/utils/i18n'
import manifest from '../../komari-theme.json' with { type: 'json' }

export const ATLAS_SETTINGS_GROUPS = [
  { id: 'home', get label() { return tl('基础与首页', 'General & Home') }, title: '01 · 基础与首页' },
  { id: 'nodes', get label() { return tl('节点与卡片', 'Nodes & Cards') }, title: '02 · 节点与卡片' },
  { id: 'routes', get label() { return tl('线路与延迟', 'Routes & Latency') }, title: '03 · 线路与延迟' },
  { id: 'appearance', get label() { return tl('外观与背景', 'Appearance & Background') }, title: '04 · 外观与背景' },
  { id: 'advanced', get label() { return tl('高级设置', 'Advanced') }, title: '05 · 高级设置' },
] as const
export type SettingsGroup = typeof ATLAS_SETTINGS_GROUPS[number]['id']
export interface ThemeField { key: string, name: string | Record<string, string>, type: string, help?: string | Record<string, string>, default?: unknown, options?: string }
export const THEME_FIELDS = manifest.configuration.data.filter(f => 'key' in f) as ThemeField[]
const FIELD_GROUPS = new Map<string, SettingsGroup>()
let group: SettingsGroup = 'home'
for (const field of manifest.configuration.data) {
  if (field.type === 'title')
    group = ATLAS_SETTINGS_GROUPS.find(g => g.title === field.name)?.id ?? 'home'
  else if ('key' in field && typeof field.key === 'string')
    FIELD_GROUPS.set(field.key, group)
}
export function settingGroup(key: string): SettingsGroup {
  return FIELD_GROUPS.get(key) ?? 'home'
}
export function settingText(value: string | Record<string, string> | undefined): string {
  return typeof value === 'string'
    ? value
    : isEnglish.value
      ? (value?.en ?? value?.['en-US'] ?? value?.['zh-CN'] ?? '')
      : (value?.['zh-CN'] ?? value?.en ?? '')
}
export function validateThemePatch(patch: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'carrierOrder' && !validCarrierOrder(value))
      throw new Error(tl('三网顺序必须包含三家运营商且不重复；未写入', 'Carrier order must include all three carriers without duplicates; nothing written'))
    const field = THEME_FIELDS.find(f => f.key === key)
    if (!field || key === 'trafficCycleConfig')
      throw new Error(tl('不支持的设置字段；未写入', 'Unsupported setting field; nothing written'))
    if ((field.type === 'switch' && typeof value !== 'boolean') || (field.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) || (['string', 'richtext', 'select'].includes(field.type) && typeof value !== 'string'))
      throw new Error(tl('设置类型无效；未写入', 'Invalid setting type; nothing written'))
    if (field.type === 'select' && !field.options?.split(',').map(s => s.trim()).includes(value as string))
      throw new Error(tl('请选择声明的设置选项；未写入', 'Please select a declared option; nothing written'))
  }
}
