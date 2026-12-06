import type { AuditLogEntry } from '@/utils/rpc'
import { tl } from '@/utils/i18n'

export interface ParsedVisitorAuditMessage {
  event: string
  path: string
  route: string
  target: string
  userAgent: string
  detail: Record<string, unknown>
}

export interface VisitorEventMeta {
  label: string
  icon: string
}

const VISITOR_MESSAGE_PREFIX = 'visitor event: '
const EDGE_VERSION_REGEX = /Edg\/([\d.]+)/
const FIREFOX_VERSION_REGEX = /Firefox\/([\d.]+)/
const CHROME_VERSION_REGEX = /Chrome\/([\d.]+)/
const SAFARI_VERSION_REGEX = /Version\/([\d.]+)/
const SAFARI_MARKER_REGEX = /Safari\//
const ANDROID_REGEX = /Android/i
const IOS_REGEX = /iPhone|iPad|iPod/i
const WINDOWS_REGEX = /Windows/i
const MACOS_REGEX = /Macintosh|Mac OS X/i
const LINUX_REGEX = /Linux/i
const EVENT_ICONS: Record<string, string> = {
  page_view: 'tabler:eye',
  node_open: 'tabler:server',
  search: 'tabler:search',
  search_clear: 'tabler:search-off',
  group_change: 'tabler:category',
  filter_change: 'tabler:filter',
  view_mode_change: 'tabler:layout-grid',
  admin_entry_click: 'tabler:settings',
  home_tool_open: 'tabler:tool',
  audit_refresh: 'tabler:refresh',
  audit_page_change: 'tabler:chevrons-right',
  audit_export_json: 'tabler:braces',
  audit_export_csv: 'tabler:file-spreadsheet',
  export_json: 'tabler:braces',
  export_csv: 'tabler:file-spreadsheet',
}

function getVisitorEventLabel(event: string): string {
  switch (event) {
    case 'page_view':
      return tl('页面访问', 'Page view')
    case 'node_open':
      return tl('打开节点', 'Open node')
    case 'search':
      return tl('节点搜索', 'Node search')
    case 'search_clear':
      return tl('清空搜索', 'Clear search')
    case 'group_change':
      return tl('切换分组', 'Switch group')
    case 'filter_change':
      return tl('快捷筛选', 'Quick filter')
    case 'view_mode_change':
      return tl('切换视图', 'Switch view')
    case 'admin_entry_click':
      return tl('进入后台', 'Open admin')
    case 'home_tool_open':
      return tl('打开工具', 'Open tool')
    case 'audit_refresh':
      return tl('刷新审计', 'Refresh audit')
    case 'audit_page_change':
      return tl('审计翻页', 'Audit page change')
    case 'audit_export_json':
      return tl('导出审计 JSON', 'Export audit JSON')
    case 'audit_export_csv':
      return tl('导出审计 CSV', 'Export audit CSV')
    case 'export_json':
      return tl('导出 JSON', 'Export JSON')
    case 'export_csv':
      return tl('导出 CSV', 'Export CSV')
    default:
      return event || tl('访客事件', 'Visitor event')
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value : ''
}

export function parseVisitorAuditMessage(log: AuditLogEntry): ParsedVisitorAuditMessage | null {
  if (log.msg_type !== 'visitor' || !log.message.startsWith(VISITOR_MESSAGE_PREFIX))
    return null

  try {
    const parsed = JSON.parse(log.message.slice(VISITOR_MESSAGE_PREFIX.length)) as unknown
    if (!isRecord(parsed))
      return null

    return {
      event: readString(parsed, 'event') || 'visitor',
      path: readString(parsed, 'path'),
      route: readString(parsed, 'route'),
      target: readString(parsed, 'target'),
      userAgent: readString(parsed, 'user_agent'),
      detail: isRecord(parsed.detail) ? parsed.detail : {},
    }
  }
  catch {
    return null
  }
}

export function getVisitorEventMeta(event: string): VisitorEventMeta {
  return {
    label: getVisitorEventLabel(event),
    icon: EVENT_ICONS[event] ?? 'tabler:activity',
  }
}

export function summarizeUserAgent(userAgent: string): string {
  if (!userAgent)
    return tl('未知客户端', 'Unknown client')

  const edgeVersion = EDGE_VERSION_REGEX.exec(userAgent)?.[1]
  const firefoxVersion = FIREFOX_VERSION_REGEX.exec(userAgent)?.[1]
  const chromeVersion = CHROME_VERSION_REGEX.exec(userAgent)?.[1]
  const safariVersion = SAFARI_MARKER_REGEX.test(userAgent) ? SAFARI_VERSION_REGEX.exec(userAgent)?.[1] : undefined
  const browser = edgeVersion
    ? `Edge ${edgeVersion}`
    : firefoxVersion
      ? `Firefox ${firefoxVersion}`
      : chromeVersion
        ? `Chrome ${chromeVersion}`
        : safariVersion ? `Safari ${safariVersion}` : tl('其他浏览器', 'Other browser')
  const system = ANDROID_REGEX.test(userAgent)
    ? 'Android'
    : IOS_REGEX.test(userAgent)
      ? 'iOS'
      : WINDOWS_REGEX.test(userAgent)
        ? 'Windows'
        : MACOS_REGEX.test(userAgent)
          ? 'macOS'
          : LINUX_REGEX.test(userAgent) ? 'Linux' : tl('未知系统', 'Unknown OS')
  return `${browser} · ${system}`
}

export function formatVisitorDetail(detail: Record<string, unknown>): string {
  const entries = Object.entries(detail)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .slice(0, 12)
  if (!entries.length)
    return '-'

  return entries.map(([key, value]) => {
    const encoded = typeof value === 'string' ? value : JSON.stringify(value)
    return `${key}: ${encoded}`
  }).join('\n')
}
