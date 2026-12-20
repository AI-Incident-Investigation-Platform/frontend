import { createContext, useContext, useEffect, useEffectEvent, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createAuthApi } from '../services/auth/authApi'
import type { HttpClient } from '../services/http/client'
import { createRealtime } from '../services/realtime'

type Props = {
  http: HttpClient
  projectId: string
  userId: string
  forbidden: () => void
  expired: () => void
  children: ReactNode
}

function createChannel({ http, forbidden, expired, userId }: Props) {
  const live = createRealtime({
    forbidden, expired, refresh: http.refreshSession,
    async check(signal) {
      const session = await createAuthApi(http).readSession(signal)
      if (!signal.aborted && session.userId !== userId) expired()
    },
  })
  const listeners = new Set<() => void>()
  return { live, listeners }
}

const Channel = createContext<ReturnType<typeof createChannel> | null>(null)

export function RealtimeScope(props: Props) {
  const [channel] = useState(() => createChannel(props))
  const { projectId } = props
  useEffect(() => {
    const { live, listeners } = channel
    let timer: number | undefined
    const refresh = () => listeners.forEach((listener) => listener())
    const notify = () => {
      if (timer !== undefined) return
      timer = window.setTimeout(() => { timer = undefined; refresh() }, 200)
    }
    const off = live.subscribe({ topic: 'project', project_id: projectId }, (event) => {
      if (event.type === 'incident.created' || event.type === 'incident.updated') notify()
    }, undefined, notify)
    const interval = window.setInterval(refresh, 60000)
    let disposed = false
    queueMicrotask(() => { if (!disposed) live.start() })
    return () => {
      disposed = true
      window.clearTimeout(timer)
      window.clearInterval(interval)
      off()
      live.stop()
    }
  }, [channel, projectId])
  return <Channel.Provider value={channel}>{props.children}</Channel.Provider>
}

export function useProjectRefresh(refresh: () => void) {
  const channel = useContext(Channel)
  const notify = useEffectEvent(refresh)
  useEffect(() => {
    const listener = () => notify()
    channel?.listeners.add(listener)
    return () => { channel?.listeners.delete(listener) }
  }, [channel])
}

export function useRealtime() {
  const channel = useContext(Channel)
  if (!channel) throw new Error('Missing realtime scope')
  const { live } = channel
  const connection = useSyncExternalStore(live.listen, live.status)
  return { live, connection }
}
