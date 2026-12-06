import { computed, ref, watch } from 'vue'

export type Locale = 'en-US' | 'zh-CN'

const LOCALE_STORAGE_KEY = 'atlas-locale'

function readInitialLocale(): Locale {
  if (typeof window === 'undefined')
    return 'en-US'

  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (saved === 'en-US' || saved === 'zh-CN')
      return saved
    if (saved === 'en')
      return 'en-US'
    if (saved === 'zh')
      return 'zh-CN'
  }
  catch {
    // Ignore storage access errors in restricted environments.
  }

  return 'en-US'
}

export const currentLocale = ref<Locale>(readInitialLocale())

export const isEnglish = computed(() => currentLocale.value === 'en-US')

function syncDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined')
    document.documentElement.lang = locale === 'en-US' ? 'en' : 'zh-CN'
}

syncDocumentLang(currentLocale.value)

watch(currentLocale, (locale) => {
  syncDocumentLang(locale)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    }
    catch {
      // Ignore storage write errors.
    }
  }
})

export function setLocale(locale: Locale): void {
  currentLocale.value = locale
}

export function toggleLocale(): Locale {
  currentLocale.value = currentLocale.value === 'en-US' ? 'zh-CN' : 'en-US'
  return currentLocale.value
}

/**
 * Reactive bilingual text helper.
 * Default locale is English ('en-US'); switches reactively when toggled to 'zh-CN'.
 */
export function tl(zh: string, en: string): string {
  return currentLocale.value === 'en-US' ? en : zh
}

export function getRegionLang(): 'en' | 'zh' {
  return currentLocale.value === 'en-US' ? 'en' : 'zh'
}

export function getIntlLocale(): string {
  return currentLocale.value === 'en-US' ? 'en-US' : 'zh-CN'
}

export function formatCarrierLabel(carrier: string): string {
  if (currentLocale.value !== 'en-US')
    return carrier

  const normalized = carrier.trim()
  switch (normalized) {
    case '电信':
    case '中国电信':
      return 'CT'
    case '联通':
    case '中国联通':
      return 'CU'
    case '移动':
    case '中国移动':
      return 'CM'
    case '教育网':
      return 'CERNET'
    case '广电':
      return 'CBN'
    default:
      return normalized
  }
}
