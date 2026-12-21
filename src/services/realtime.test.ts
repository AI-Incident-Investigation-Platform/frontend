import { afterEach, expect, it, vi } from 'vitest'
import { createRealtime } from './realtime'

afterEach(() => vi.useRealTimers())

function setup() {
  vi.useFakeTimers()
  const sockets: WebSocket[] = []
  const refresh = vi.fn(async () => {})
  const forbidden = vi.fn()
  const expired = vi.fn()
  const check = vi.fn(async () => {})
  const live = createRealtime({ refresh, forbidden, expired, check, connect: () => {
    const socket = { send: vi.fn(), close: vi.fn(), readyState: 1 } as unknown as WebSocket
    sockets.push(socket)
    return socket
  } })
  live.start()
  const socket = sockets[0]
  socket.onopen?.call(socket, new Event('open'))
  const close = (code: number, current = socket) => current.onclose?.call(current, { code } as CloseEvent)
  const frame = (value: unknown) => socket.onmessage?.call(socket, { data: JSON.stringify(value) } as MessageEvent)
  return { live, sockets, refresh, check, expired, forbidden, socket, close, frame }
}

it('accepts replay before ack and discards late packets after unsubscribe and reconnect', async () => {
  const { live, sockets, socket, frame, close } = setup()
  const receive = vi.fn()
  const off = live.subscribe({ topic: 'investigation', investigation_id: 'run' }, receive, () => 4)
  const command = JSON.parse(vi.mocked(socket.send).mock.calls[0][0] as string)
  expect(command).toEqual({ action: 'subscribe', topic: 'investigation', investigation_id: 'run',
    subscription_id: expect.any(String), after_sequence: 4 })
  frame({ type: 'investigation.progress', investigation_id: 'run' })
  frame({ type: 'subscription.ack', subscription_id: command.subscription_id })
  frame({ type: 'heartbeat' })
  expect(receive).toHaveBeenCalledTimes(1)
  off()
  expect(socket.send).toHaveBeenLastCalledWith(JSON.stringify({ action: 'unsubscribe', subscription_id: command.subscription_id }))
  frame({ type: 'investigation.progress', investigation_id: 'run' })
  close(1012)
  await vi.advanceTimersByTimeAsync(2000)
  expect(sockets).toHaveLength(2)
  expect(receive).toHaveBeenCalledTimes(1)
  live.stop()
  expect(vi.getTimerCount()).toBe(0)
})

it('refreshes once for 4401 and returns to session handling on repeated failure', async () => {
  const { live, sockets, refresh, close, expired } = setup()
  close(4401)
  await vi.advanceTimersByTimeAsync(2000)
  close(4401, sockets[1])
  await vi.advanceTimersByTimeAsync(2000)
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(expired).toHaveBeenCalledOnce()
  live.stop()
})

it('stops reconnect on 4403, leaves REST available and reconciles permissions', async () => {
  const { live, sockets, forbidden, close } = setup()
  live.subscribe({ topic: 'project', project_id: 'p' }, vi.fn())
  close(4403)
  await vi.advanceTimersByTimeAsync(60000)
  expect(forbidden).toHaveBeenCalledOnce()
  expect(sockets).toHaveLength(1)
  expect(live.status()).toBe('Offline · REST available')
  live.stop()
})

it('removes a forbidden subscription while continuing to receive project events', () => {
  const { live, socket, frame, forbidden } = setup()
  const projectReceive = vi.fn()
  const runReceive = vi.fn()
  live.subscribe({ topic: 'project', project_id: 'p' }, projectReceive)
  live.subscribe({ topic: 'investigation', investigation_id: 'run' }, runReceive)
  const [project, run] = vi.mocked(socket.send).mock.calls.map(([message]) => JSON.parse(message as string))
  frame({ type: 'subscription.ack', subscription_id: project.subscription_id })
  frame({ type: 'subscription.error', subscription_id: run.subscription_id, error: { code: 'forbidden' } })
  frame({ type: 'investigation.progress', investigation_id: 'run' })
  frame({ type: 'incident.updated', project_id: 'p' })
  expect(forbidden).toHaveBeenCalledOnce()
  expect(runReceive).not.toHaveBeenCalled()
  expect(projectReceive).toHaveBeenCalledOnce()
  expect(live.status()).toBe('Connected')
  live.stop()
})

it('checks the cookie session after abnormal close and bounds reconnection', async () => {
  const { live, check, sockets, close } = setup()
  close(1006)
  await vi.advanceTimersByTimeAsync(2000)
  expect(check).toHaveBeenCalledOnce()
  expect(sockets).toHaveLength(2)
  live.stop()
})

it('reconciles once on resync and resumes at the most recent contiguous sequence', async () => {
  const { live, sockets, frame } = setup()
  const resume = vi.fn()
  let cursor = 0
  live.subscribe({ topic: 'investigation', investigation_id: 'run' }, vi.fn(), () => cursor, resume)
  frame({ type: 'resync_required', reason: 'broker_lost' })
  cursor = 12
  await vi.advanceTimersByTimeAsync(2000)
  const next = sockets[1]
  next.onopen?.call(next, new Event('open'))
  expect(resume).toHaveBeenCalledOnce()
  expect(JSON.parse(vi.mocked(next.send).mock.calls[0][0] as string).after_sequence).toBe(12)
  live.stop()
})

it('stops the retry timer on scope disposal', async () => {
  const { live, sockets, close } = setup()
  close(1012)
  live.stop()
  await vi.advanceTimersByTimeAsync(30000)
  expect(sockets).toHaveLength(1)
})

it.each([1012, 4401, 1006])('renews the recovery budget after successful subscriptions (%i)', async (code) => {
  const { live, sockets, refresh, check, expired, close } = setup()
  live.subscribe({ topic: 'inbox' }, vi.fn())
  for (let i = 0; i < 6; i++) {
    close(code, sockets[i])
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets).toHaveLength(i + 2)
    const next = sockets[i + 1]
    next.onopen?.call(next, new Event('open'))
    const command = JSON.parse(vi.mocked(next.send).mock.calls[0][0] as string)
    const data = JSON.stringify({ type: 'subscription.ack', subscription_id: command.subscription_id })
    next.onmessage?.call(next, { data } as MessageEvent)
    expect(live.status()).toBe('Connected')
  }
  expect(refresh).toHaveBeenCalledTimes(code === 4401 ? 6 : 0)
  expect(check).toHaveBeenCalledTimes(code === 1006 ? 6 : 0)
  expect(expired).not.toHaveBeenCalled()
  live.stop()
})

it('bounds consecutive failed connections without recovery', async () => {
  const { live, sockets, close } = setup()
  for (let i = 0; i < 6; i++) {
    close(1012, sockets[i])
    await vi.advanceTimersByTimeAsync(10000)
  }
  expect(sockets).toHaveLength(6)
  expect(live.status()).toContain('Offline')
  live.stop()
})
