import { computed, shallowRef } from 'vue'
import { getAuthSession } from '@/services/auth.service'
import { requestManager } from '@/services/request.service'
import { tl } from '@/utils/i18n'
import { parseProbeSnapshot } from '@/utils/routeProbeSnapshot'

type ProbeConnectionState = 'disconnected' | 'connected' | 'stopped' | 'unavailable'

const KEY = 'return-route:companion:snapshot'
const probeConnectionState = shallowRef<ProbeConnectionState>('disconnected')
export const probeSnapshot = shallowRef<ReturnType<typeof parseProbeSnapshot>>({ nodes: {} })
export const probeConnection = computed(() => {
  switch (probeConnectionState.value) {
    case 'connected':
      return tl('已连接（管理员）', 'Connected (Admin)')
    case 'stopped':
      return tl('已停止', 'Stopped')
    case 'unavailable':
      return tl('伴生插件不可用或鉴权失败', 'Companion plugin unavailable or unauthorized')
    default:
      return tl('未连接', 'Disconnected')
  }
})
export const publicProbeSnapshot = shallowRef<ReturnType<typeof parseProbeSnapshot>>({ nodes: {} })
let publicReferences = 0
let publicTimer: ReturnType<typeof setInterval> | undefined

export function subscribePublicRouteProbe(): () => void {
  async function refreshPublic() {
    try {
      const snapshot = await requestManager.run(`${KEY}:public`, async (signal) => {
        const response = await fetch('/api/enhanced-route-probe/v1/summary', { credentials: 'same-origin', signal, redirect: 'error' })
        if (!response.ok)
          throw new Error('public-summary-unavailable')
        const body = await response.text()
        if (body.length > 4194304)
          throw new Error('public-summary-too-large')
        return parseProbeSnapshot(JSON.parse(body))
      }, { retryAttempts: 0, timeout: 10000 })
      if (publicReferences)
        publicProbeSnapshot.value = snapshot
    }
    catch {
      if (publicReferences)
        publicProbeSnapshot.value = { nodes: {} }
    }
  }
  if (++publicReferences === 1) {
    void refreshPublic()
    publicTimer = setInterval(() => void refreshPublic(), 30000)
  }
  let released = false
  return () => {
    if (released)
      return
    released = true
    if (--publicReferences === 0) {
      clearInterval(publicTimer)
      publicTimer = undefined
      requestManager.abort(`${KEY}:public`)
      publicProbeSnapshot.value = { nodes: {} }
    }
  }
}
let references = 0
let timer: ReturnType<typeof setInterval> | undefined

async function refresh() {
  if (!getAuthSession().authenticated)
    return
  try {
    const snapshot = await requestManager.run(KEY, async (signal) => {
      const response = await fetch('/api/enhanced-route-probe/v1/snapshot', {
        credentials: 'same-origin',
        headers: { 'X-Enhanced-Route': '1' },
        signal,
      })
      if (!response.ok)
        throw new Error(response.status === 403 ? tl('需要管理员登录', 'Admin login required') : tl('伴生插件不可用', 'Companion plugin unavailable'))
      const body = await response.text()
      if (body.length > 4194304)
        throw new Error(tl('伴生结果超过限制', 'Companion response exceeds size limit'))
      return parseProbeSnapshot(JSON.parse(body))
    }, { retryAttempts: 0, timeout: 10000 })
    if (references && getAuthSession().authenticated) {
      probeSnapshot.value = snapshot
      probeConnectionState.value = 'connected'
    }
  }
  catch (error) {
    if (references) {
      probeSnapshot.value = { nodes: {} }
      probeConnectionState.value = error instanceof Error && error.name === 'AbortError' ? 'stopped' : 'unavailable'
    }
  }
}

export function subscribeRouteProbe(): () => void {
  references++
  if (references === 1) {
    void refresh()
    timer = setInterval(() => void refresh(), 30000)
  }
  let released = false
  return () => {
    if (released)
      return
    released = true
    if (--references === 0) {
      clearInterval(timer)
      timer = undefined
      requestManager.abort(KEY)
      probeSnapshot.value = { nodes: {} }
      probeConnectionState.value = 'disconnected'
    }
  }
}
