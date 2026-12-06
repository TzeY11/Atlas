import type { NodeData } from '@/stores/nodes'
import { getIntlLocale, tl } from '@/utils/i18n'
import { isFreeNode } from '@/utils/tagHelper'

export type CurrencyCode = 'CNY' | 'USD' | 'HKD' | 'EUR' | 'GBP' | 'JPY' | 'RUB' | 'CHF' | 'INR' | 'VND' | 'THB' | 'CAD' | 'SGD'
export type ExchangeRates = Record<CurrencyCode, number> & Record<string, number>
export type ExchangeRateSource = 'cache' | 'network' | 'stale-cache' | 'default' | 'unavailable'

export type MeteredTrafficMode = 'sum' | 'max' | 'up' | 'down'

export interface MeteredEstimateSettings {
  currency: CurrencyCode
  trafficMode: MeteredTrafficMode
  trafficRate: number
  timeRate: number
  manualHours: number
  oneTimeFee: number
}

export interface MeteredEstimate {
  trafficBytes: number
  trafficTiB: number
  runtimeHours: number
  trafficCost: number
  timeCost: number
  oneTimeCost: number
  totalCost: number
}

const OVERRIDES_KEY = 'komari_finance_exchange_rate_overrides_v1'
const FINANCE_CURRENCY_KEY = 'fin_currency'
const EXCLUDE_FREE_KEY = 'fin_exclude_free'
const METERED_SETTINGS_KEY_PREFIX = 'theme:usage-estimator:v1:'
export const MAX_ESTIMATE_INPUT = 1e12
export const SUPPORTED_CURRENCIES: CurrencyCode[] = ['CNY', 'USD', 'HKD', 'EUR', 'GBP', 'JPY', 'RUB', 'CHF', 'INR', 'VND', 'THB', 'CAD', 'SGD']
const MS_PER_DAY = 24 * 60 * 60 * 1000
const LONG_TERM_YEARS = 100

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  CNY: 1,
  USD: 0.142536,
  HKD: 1.108377,
  EUR: 0.12102,
  GBP: 0.105581,
  JPY: 22.231552,
  RUB: 13.5,
  CHF: 0.12,
  INR: 11.8,
  VND: 3500,
  THB: 5.0,
  CAD: 0.19,
  SGD: 0.188746,
}

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  CNY: '¥',
  USD: '$',
  HKD: 'HK$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  RUB: '₽',
  CHF: '₣',
  INR: '₹',
  VND: '₫',
  THB: '฿',
  CAD: 'CA$',
  SGD: 'S$',
}

export function normalizeCurrency(currency: string | null | undefined): CurrencyCode {
  const value = String(currency || 'CNY').trim().toUpperCase()

  if (value === 'USD' || value === '$')
    return 'USD'
  if (value === 'HKD' || value === 'HK$')
    return 'HKD'
  if (value === 'EUR' || value === '€')
    return 'EUR'
  if (value === 'GBP' || value === '£')
    return 'GBP'
  if (value === 'JPY')
    return 'JPY'
  if (value === 'RUB' || value === '₽')
    return 'RUB'
  if (value === 'CHF' || value === '₣')
    return 'CHF'
  if (value === 'INR' || value === '₹')
    return 'INR'
  if (value === 'VND' || value === '₫')
    return 'VND'
  if (value === 'THB' || value === '฿')
    return 'THB'
  if (value === 'CAD' || value === 'CA$' || value === 'C$' || value === 'CAD$')
    return 'CAD'
  if (value === 'SGD' || value === 'S$')
    return 'SGD'

  return 'CNY'
}

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Node metadata is input, not a request to convert an unknown currency to CNY. */
export function nativeCurrency(currency: string | null | undefined): string {
  const input = String(currency ?? '').trim()
  const normalized = normalizeCurrency(input)
  return normalized !== 'CNY' || ['', 'CNY', 'RMB', '¥', '￥'].includes(input.toUpperCase()) ? normalized : input
}

export function shouldExcludeFreeNodes(): boolean {
  const value = getLocalStorageItem(EXCLUDE_FREE_KEY)
  return value === null ? true : value === 'true'
}

export function getStoredFinanceCurrency(): CurrencyCode {
  return normalizeCurrency(getLocalStorageItem(FINANCE_CURRENCY_KEY) || 'CNY')
}

export function setStoredFinanceCurrency(currency: CurrencyCode): void {
  setLocalStorageItem(FINANCE_CURRENCY_KEY, currency)
}

export function setExcludeFreeNodes(exclude: boolean): void {
  setLocalStorageItem(EXCLUDE_FREE_KEY, String(exclude))
}

export function getStoredMeteredEstimateSettings(nodeUuid: string): MeteredEstimateSettings {
  const defaults: MeteredEstimateSettings = {
    currency: 'USD',
    trafficMode: 'sum',
    trafficRate: 0,
    timeRate: 0,
    manualHours: 0,
    oneTimeFee: 0,
  }

  try {
    const rawValue = getLocalStorageItem(`${METERED_SETTINGS_KEY_PREFIX}${nodeUuid}`)
    if (!rawValue)
      return defaults

    const value = JSON.parse(rawValue) as Partial<Record<keyof MeteredEstimateSettings, unknown>>
    const trafficMode = value.trafficMode === 'max' || value.trafficMode === 'up' || value.trafficMode === 'down'
      ? value.trafficMode
      : 'sum'

    return {
      currency: normalizeCurrency(typeof value.currency === 'string' ? value.currency : defaults.currency),
      trafficMode,
      trafficRate: normalizeOptionalCost(value.trafficRate),
      timeRate: normalizeOptionalCost(value.timeRate),
      manualHours: normalizeOptionalCost(value.manualHours),
      oneTimeFee: normalizeOptionalCost(value.oneTimeFee),
    }
  }
  catch {
    return defaults
  }
}

export function setStoredMeteredEstimateSettings(nodeUuid: string, settings: MeteredEstimateSettings): void {
  if (!nodeUuid.trim())
    return

  setLocalStorageItem(`${METERED_SETTINGS_KEY_PREFIX}${nodeUuid}`, JSON.stringify({
    currency: normalizeCurrency(settings.currency),
    trafficMode: settings.trafficMode,
    trafficRate: normalizeOptionalCost(settings.trafficRate),
    timeRate: normalizeOptionalCost(settings.timeRate),
    manualHours: normalizeOptionalCost(settings.manualHours),
    oneTimeFee: normalizeOptionalCost(settings.oneTimeFee),
  }))
}

export function clearStoredMeteredEstimateSettings(nodeUuid: string): void {
  if (nodeUuid.trim())
    removeLocalStorageItem(`${METERED_SETTINGS_KEY_PREFIX}${nodeUuid}`)
}

export function calculateMeteredEstimate(node: NodeData, settings: MeteredEstimateSettings): MeteredEstimate {
  const normalizeTrafficCounter = (value: unknown) => {
    const numericValue = Number(value)
    if (!Number.isFinite(numericValue) || numericValue <= 0)
      return 0
    return Math.min(numericValue, Number.MAX_SAFE_INTEGER)
  }
  const up = normalizeTrafficCounter(node.net_total_up)
  const down = normalizeTrafficCounter(node.net_total_down)
  let trafficBytes = up + down

  if (settings.trafficMode === 'max')
    trafficBytes = Math.max(up, down)
  else if (settings.trafficMode === 'up')
    trafficBytes = up
  else if (settings.trafficMode === 'down')
    trafficBytes = down

  const trafficTiB = trafficBytes / 1024 ** 4
  const runtimeHours = normalizeOptionalCost(settings.manualHours)
  const trafficCost = trafficTiB * normalizeOptionalCost(settings.trafficRate)
  const timeCost = runtimeHours * normalizeOptionalCost(settings.timeRate)
  const oneTimeCost = normalizeOptionalCost(settings.oneTimeFee)

  return {
    trafficBytes,
    trafficTiB,
    runtimeHours,
    trafficCost,
    timeCost,
    oneTimeCost,
    totalCost: trafficCost + timeCost + oneTimeCost,
  }
}

export function applyExchangeRateOverrides(rates: ExchangeRates): ExchangeRates {
  const overrides = readExchangeRateOverrides()
  return { ...rates, ...overrides, CNY: 1 }
}

export function setExchangeRateOverride(currency: CurrencyCode, value: number): void {
  if (currency === 'CNY' || !Number.isFinite(value) || value <= 0)
    return
  const overrides = readExchangeRateOverrides()
  overrides[currency] = value
  setLocalStorageItem(OVERRIDES_KEY, JSON.stringify(overrides))
}

export function clearExchangeRateOverrides(): void {
  removeLocalStorageItem(OVERRIDES_KEY)
}

export function hasExchangeRateOverrides(): boolean {
  return Object.keys(readExchangeRateOverrides()).length > 0
}

export function calculateTotalRemainingValueCNY(
  nodes: NodeData[],
  exchangeRates: ExchangeRates,
  excludeFreeTags = true,
  now = new Date(),
): number {
  return nodes.reduce((sum, node) => {
    if (excludeFreeTags && isFreeNode(node))
      return sum

    return sum + calculateRemainingValueCNY(node, exchangeRates, now)
  }, 0)
}

export function calculateTotalValueCNY(
  nodes: NodeData[],
  exchangeRates: ExchangeRates,
  excludeFreeTags = true,
): number {
  return nodes.reduce((sum, node) => {
    if (excludeFreeTags && isFreeNode(node))
      return sum

    return sum + getPriceCNY(node, exchangeRates)
  }, 0)
}

export function calculateMonthlyCostCNY(
  node: NodeData,
  exchangeRates: ExchangeRates,
): number {
  const priceCNY = getPriceCNY(node, exchangeRates)
  if (priceCNY <= 0)
    return 0

  const billingCycle = Number(node.billing_cycle)
  if (!Number.isFinite(billingCycle) || billingCycle <= 0)
    return priceCNY

  return priceCNY / billingCycle * 30
}

export function calculateTotalMonthlyCostCNY(
  nodes: NodeData[],
  exchangeRates: ExchangeRates,
  excludeFreeTags = true,
): number {
  return nodes.reduce((sum, node) => {
    if (excludeFreeTags && isFreeNode(node))
      return sum

    return sum + calculateMonthlyCostCNY(node, exchangeRates)
  }, 0)
}

export function calculatePeriodCostCNY(
  node: NodeData,
  exchangeRates: ExchangeRates,
  periodDays: number,
): number {
  const monthlyCostCNY = calculateMonthlyCostCNY(node, exchangeRates)
  if (monthlyCostCNY <= 0)
    return 0

  return monthlyCostCNY / 30 * periodDays
}

export function calculateRemainingValueCNY(
  node: NodeData,
  exchangeRates: ExchangeRates,
  now = new Date(),
): number {
  if (!node.expired_at)
    return 0

  const priceCNY = getPriceCNY(node, exchangeRates)
  if (priceCNY <= 0)
    return 0

  const expiredAt = new Date(node.expired_at).getTime()
  if (!Number.isFinite(expiredAt))
    return 0

  const diffMs = expiredAt - now.getTime()
  if (diffMs <= 0)
    return 0

  const diffYears = diffMs / (MS_PER_DAY * 365)
  if (diffYears > LONG_TERM_YEARS)
    return priceCNY

  const billingCycle = Number(node.billing_cycle)
  if (!Number.isFinite(billingCycle) || billingCycle <= 0)
    return priceCNY

  const remainingDays = Math.ceil(diffMs / MS_PER_DAY)
  const fraction = remainingDays / billingCycle
  return priceCNY * fraction
}

export function calculateMonthlyCostNative(node: NodeData): number {
  const price = Number(node.price)
  if (!Number.isFinite(price) || price <= 0)
    return 0
  const cycle = Number(node.billing_cycle)
  return Number.isFinite(cycle) && cycle > 0 ? price / cycle * 30 : price
}

export function calculateRemainingValueNative(node: NodeData, now = new Date()): number {
  // Unit-rate conversion reuses identical prorating without a network lookup.
  return calculateRemainingValueCNY({ ...node, currency: 'CNY' }, { CNY: 1 } as ExchangeRates, now)
}

export function nativeMonthlyTotals(nodes: NodeData[]): Array<{ currency: string, amount: number }> {
  const totals = new Map<string, number>()
  for (const node of nodes) {
    const currency = nativeCurrency(node.currency)
    totals.set(currency, (totals.get(currency) ?? 0) + calculateMonthlyCostNative(node))
  }
  return Array.from(totals, ([currency, amount]) => ({ currency, amount }))
}

export function formatNativeAmount(amount: number, currency: string): string {
  const code = nativeCurrency(currency)
  const formatted = formatFinanceAmount(amount, code)
  return `${formatted.symbol}${formatted.value} ${code}`
}

export function formatFinanceAmount<T extends string>(amount: number, currency: T): {
  currency: T
  symbol: string
  value: string
} {
  if (!Number.isFinite(amount))
    return { currency, symbol: '', value: tl('汇率不可用', 'Rate unavailable') }
  const safeAmount = amount
  const value = new Intl.NumberFormat(getIntlLocale(), {
    maximumFractionDigits: 2,
    minimumFractionDigits: Math.abs(safeAmount) < 100000 ? 2 : 0,
    notation: Math.abs(safeAmount) >= 100000 ? 'compact' : 'standard',
  }).format(safeAmount)

  return {
    currency,
    symbol: (CURRENCY_SYMBOLS as Record<string, string>)[currency] ?? '',
    value,
  }
}

export async function getDailyExchangeRates(required: string[] = SUPPORTED_CURRENCIES) {
  const { getSummaryExchangeRates } = await import('@/services/exchangeRates.service')
  return getSummaryExchangeRates(required)
}

export function getPriceCNY(node: NodeData, exchangeRates: ExchangeRates): number {
  const price = Number(node.price)
  if (!Number.isFinite(price) || price <= 0)
    return 0

  const currency = nativeCurrency(node.currency).toUpperCase()
  if (currency === 'CNY')
    return price

  const rate = exchangeRates[currency]
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? price / rate : Number.NaN
}

function readExchangeRateOverrides(): Partial<ExchangeRates> {
  try {
    const rawValue = getLocalStorageItem(OVERRIDES_KEY)
    if (!rawValue)
      return {}
    const record = JSON.parse(rawValue) as Record<string, unknown>
    const result: Partial<ExchangeRates> = {}
    for (const currency of SUPPORTED_CURRENCIES) {
      if (currency === 'CNY')
        continue
      const value = Number(record[currency])
      if (Number.isFinite(value) && value > 0)
        result[currency] = value
    }
    return result
  }
  catch {
    return {}
  }
}

function normalizeOptionalCost(value: unknown): number {
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_ESTIMATE_INPUT ? amount : 0
}

function getLocalStorageItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  }
  catch {
    return null
  }
}

function setLocalStorageItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  }
  catch {
    // 缓存失败不应阻断价值计算，下一次刷新会重新尝试获取汇率。
  }
}

function removeLocalStorageItem(key: string): void {
  try {
    localStorage.removeItem(key)
  }
  catch {
    // 本地覆盖清理失败时继续使用当前内存值。
  }
}
