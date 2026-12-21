import { HttpError } from './http/errors'
import { isRecord } from './http/decode'

type Topic = { topic: 'project'; project_id: string } | { topic: 'inbox' }
  | { topic: 'investigation'; investigation_id: string }
type Subscription = {
  topic: Topic
  receive: (event: Record<string, unknown>) => void
  cursor?: () => number
  resume?: () => void
}
type Options = {
  connect?: () => WebSocket
  refresh: () => Promise<void>
  check: (signal: AbortSignal) => Promise<void>
  expired: () => void
  forbidden: () => void
}

export type Realtime = ReturnType<typeof createRealtime>

export function createRealtime(options: Options) {
  const subscriptions = new Map<string, Subscription>()
  const listeners = new Set<() => void>()
  let state = 'Connecting'
  let socket: WebSocket | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller = new AbortController()
  let retries = 0
  let refreshed = false
  let checked = false
  let connected = false
  let opened = false
  let stopped = true

  function update(value: string) {
    state = value
    listeners.forEach((listen) => listen())
  }

  function recovered() {
    retries = 0
    refreshed = false
    checked = false
    update('Connected')
  }

  function send(id: string, sub: Subscription) {
    if (!connected || socket?.readyState !== 1) return
    socket.send(JSON.stringify({ action: 'subscribe', ...sub.topic, subscription_id: id,
      after_sequence: sub.topic.topic === 'investigation' ? sub.cursor?.() ?? 0 : undefined }))
  }

  function detach() {
    connected = false
    const old = socket
    socket = undefined
    if (!old) return
    old.onopen = old.onclose = old.onmessage = old.onerror = null
    old.close()
  }

  function stop() {
    stopped = true
    controller.abort()
    clearTimeout(timer)
    detach()
  }

  async function reconnect(code: number) {
    detach()
    if (stopped) return
    if (code === 4403) {
      stop()
      update('Offline · REST available')
      options.forbidden()
      return
    }
    const { signal } = controller
    update('Reconnecting')
    try {
      if (code === 4401) {
        if (refreshed) {
          stop()
          options.expired()
          return
        }
        refreshed = true
        await options.refresh()
      } else if (code === 1006 && !checked) {
        checked = true
        await options.check(signal)
      }
    } catch (error) {
      if (signal.aborted) return
      if (code === 4401 || error instanceof HttpError && error.status === 401) {
        stop()
        options.expired()
        return
      }
    }
    if (signal.aborted) return
    if (retries >= 5) {
      update('Offline · REST available')
      return
    }
    const delay = 500 * 2 ** retries++ + Math.floor(Math.random() * 300)
    clearTimeout(timer)
    timer = setTimeout(open, delay)
  }

  function receive(raw: unknown) {
    if (typeof raw !== 'string') return
    let event: unknown
    try { event = JSON.parse(raw) } catch { return }
    if (!isRecord(event) || typeof event.type !== 'string') return
    if (event.type === 'heartbeat') return
    if (event.type === 'resync_required') {
      void reconnect(1012)
      return
    }
    if (event.type === 'subscription.ack' || event.type === 'subscription.error') {
      if (typeof event.subscription_id !== 'string' || !subscriptions.has(event.subscription_id)) return
      if (event.type === 'subscription.ack') recovered()
      else if (isRecord(event.error) && event.error.code === 'forbidden') {
        subscriptions.delete(event.subscription_id)
        if (!subscriptions.size) update('Offline · REST available')
        options.forbidden()
      }
      else update('Subscription unavailable')
      return
    }
    for (const { topic, receive } of subscriptions.values()) {
      if (topic.topic === 'investigation' && event.investigation_id === topic.investigation_id
        || topic.topic === 'project' && event.project_id === topic.project_id
        || topic.topic === 'inbox' && !event.investigation_id) receive(event)
    }
  }

  function open() {
    if (stopped) return
    let current: WebSocket
    try {
      current = options.connect?.() ?? new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') +
        location.host + '/ws/v1/events')
    } catch {
      void reconnect(1006)
      return
    }
    socket = current
    current.onopen = () => {
      if (socket !== current) return
      connected = true
      update('Subscribing')
      subscriptions.forEach((sub, id) => {
        if (opened || retries) sub.resume?.()
        send(id, sub)
      })
      opened = true
      if (!subscriptions.size) recovered()
    }
    current.onmessage = ({ data }) => { if (socket === current) receive(data) }
    current.onclose = ({ code }) => { if (socket === current) void reconnect(code) }
  }

  return {
    start() {
      if (!stopped) return
      stopped = false
      controller = new AbortController()
      open()
    },
    stop,
    status: () => state,
    listen(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    subscribe(topic: Topic, receive: Subscription['receive'], cursor?: () => number, resume?: () => void) {
      const id = crypto.randomUUID()
      const sub = { topic, receive, cursor, resume }
      subscriptions.set(id, sub)
      send(id, sub)
      return () => {
        if (subscriptions.delete(id) && socket?.readyState === 1) {
          socket.send(JSON.stringify({ action: 'unsubscribe', subscription_id: id }))
        }
      }
    },
  }
}
