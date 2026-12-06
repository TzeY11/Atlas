<script setup lang="ts">
import type { SettingsGroup } from '@/utils/themeSettings'
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, inject, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import VisitorInfo from '@/components/VisitorInfo.vue'
import { useAdminNavigation } from '@/composables/useAdminNavigation'
import { useVisitorAudit } from '@/composables/useVisitorAudit'
import { useAppStore } from '@/stores/app'
import { isEnglish, tl, toggleLocale } from '@/utils/i18n'

const router = useRouter()
const appStore = useAppStore()
const { openAdmin, navigating } = useAdminNavigation()
const { record: recordVisitorEvent } = useVisitorAudit()
const AtlasManagementDialog = defineAsyncComponent(() => import('@/components/AtlasManagementDialog.vue'))
const managementOpen = ref(false)
const settingsParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
const settingsQuery = settingsParams?.get('atlas_settings') ?? settingsParams?.get('enhanced_settings') ?? null
const initialManagementGroup: SettingsGroup = settingsQuery && ['home', 'nodes', 'routes', 'appearance', 'advanced'].includes(settingsQuery) ? settingsQuery as SettingsGroup : 'routes'
let settingsQueryHandled = false
watch([() => appStore.privateFeaturesAllowed, () => appStore.publicSettings?.theme], ([allowed, theme]) => {
  if (allowed && theme === 'Atlas' && settingsQuery && !settingsQueryHandled) {
    settingsQueryHandled = true
    void appStore.requireLoginPermission('advancedTools', { force: true }).then((granted) => {
      managementOpen.value = granted
    })
  }
}, { immediate: true })
watch(() => appStore.privateFeaturesAllowed, (allowed) => {
  if (!allowed)
    managementOpen.value = false
})

const isScrolled = inject<ReturnType<typeof ref<boolean>>>('isScrolled', ref(false))

const siteFavicon = ref('/favicon.ico')

const actionButtons = computed(() => {
  const themeTitleMap = {
    auto: appStore.managedThemeMode === 'beijing'
      ? appStore.isBeijingDaytime
        ? tl('自动主题：北京时间日间', 'Auto Theme: Beijing Daytime')
        : tl('自动主题：北京时间夜间', 'Auto Theme: Beijing Nighttime')
      : appStore.managedThemeMode === 'light'
        ? tl('自动主题：后台浅色', 'Auto Theme: Light')
        : tl('自动主题：后台深色', 'Auto Theme: Dark'),
    light: tl('浅色主题', 'Light Theme'),
    dark: tl('深色主题', 'Dark Theme'),
  } as const

  const themeIconMap = {
    auto: appStore.isDark ? 'icon-park-outline:moon' : 'icon-park-outline:sun-one',
    light: 'icon-park-outline:sun-one',
    dark: 'icon-park-outline:moon',
  } as const

  const buttons: Array<{ title: string, icon: string, action: string, pressed?: boolean, label?: string }> = []

  if (appStore.privateFeaturesAllowed && appStore.publicSettings?.theme === 'Atlas') {
    buttons.push({ title: tl('Atlas 管理', 'Atlas Settings'), icon: 'tabler:package', action: 'atlasManagement', pressed: managementOpen.value })
  }

  if (router.currentRoute.value.name === 'home' && appStore.homeToolsEnabled) {
    buttons.push({
      title: appStore.homeAdvancedToolsVisible ? tl('收起首页工具', 'Hide Home Tools') : tl('显示首页工具', 'Show Home Tools'),
      icon: 'tabler:tools',
      action: 'toggleHomeTools',
      pressed: appStore.homeAdvancedToolsVisible,
    })
  }

  buttons.push({
    title: isEnglish.value ? '切换到中文 (Switch to Chinese)' : 'Switch to English (切换到英文)',
    icon: 'tabler:language',
    action: 'toggleLanguage',
    label: isEnglish.value ? 'EN' : '中',
  })

  buttons.push({
    title: `${themeTitleMap[appStore.themeMode]}${tl('（点击切换）', ' (Click to switch)')}`,
    icon: themeIconMap[appStore.themeMode],
    action: 'toggleTheme',
  })

  if (!appStore.loading && (appStore.privateFeaturesAllowed || !appStore.hideAdminEntryWhenLoggedOut)) {
    buttons.push({
      title: tl('后台管理', 'Admin Panel'),
      icon: 'icon-park-outline:setting',
      action: 'jumpToSetting',
    })
  }
  return buttons
})

function handleButtonClick(action: string) {
  switch (action) {
    case 'atlasManagement':
      void appStore.requireLoginPermission('advancedTools', { force: true }).then((allowed) => {
        managementOpen.value = allowed
      })
      break
    case 'toggleLanguage':
      toggleLocale()
      break
    case 'toggleTheme':
      appStore.updateThemeMode()
      void recordVisitorEvent({
        event: 'theme_mode_change',
        path: router.currentRoute.value.path,
        route: String(router.currentRoute.value.name ?? ''),
        target: appStore.themeMode,
      })
      break
    case 'toggleHomeTools':
      appStore.homeAdvancedToolsVisible = !appStore.homeAdvancedToolsVisible
      break
    case 'jumpToSetting':
      void recordVisitorEvent({
        event: 'admin_entry_click',
        path: router.currentRoute.value.path,
        route: String(router.currentRoute.value.name ?? ''),
      })
      void openAdmin()
      break
  }
}

const sitename = computed(() => appStore.publicSettings?.sitename || 'Atlas')
watch(sitename, (name) => {
  document.title = name === 'Atlas' ? 'Atlas' : `${name} · Atlas`
}, { immediate: true })
</script>

<template>
  <!-- 访客 IP 组件，全局悬浮 -->
  <VisitorInfo v-if="!appStore.loading && appStore.visitorInfoEnabled" />
  <AtlasManagementDialog v-if="managementOpen" :open="managementOpen" :initial-group="initialManagementGroup" @update:open="managementOpen = $event" />

  <div
    class="site-header transition-all duration-200 top-0 sticky z-10 border-b border-transparent"
    :class="isScrolled ? '!border-slate-500/10 backdrop-blur-lg' : 'bg-transparent'"
  >
    <div class="px-4 flex-between h-14 max-w-[1720px] mx-auto">
      <div class="flex items-center gap-3 cursor-pointer" @click="router.push('/')">
        <Avatar class="size-8">
          <AvatarImage :src="siteFavicon" :alt="sitename" />
          <AvatarFallback>{{ sitename.slice(0, 1) }}</AvatarFallback>
        </Avatar>
        <h3 class="m-0 text-lg font-semibold">
          {{ sitename }}
        </h3>
      </div>
      <TooltipProvider :delay-duration="200">
        <div class="flex items-center gap-2">
          <Tooltip v-for="button in actionButtons" :key="button.action">
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                :size="button.label ? 'sm' : 'icon-sm'"
                :aria-label="button.title"
                :disabled="button.action === 'jumpToSetting' && navigating"
                :aria-pressed="button.pressed"
                :class="[button.pressed && 'bg-background/70 text-selection', button.label && 'h-8 px-2 gap-1 text-xs font-medium']"
                @click="handleButtonClick(button.action)"
              >
                <Icon :icon="button.icon" :width="18" :height="18" />
                <span v-if="button.label">{{ button.label }}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{{ button.title }}</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
    </div>
  </div>
</template>

<style scoped>
/* viewport-fit=cover and translucent A2HS status bars need one inset owner.
   Zero on non-overlapping viewports; sticky padding survives scrolling. */
.site-header {
  padding-top: var(--header-safe-area-top, env(safe-area-inset-top, 0px));
}
</style>
