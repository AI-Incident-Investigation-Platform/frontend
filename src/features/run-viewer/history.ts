import type { HttpClient } from '../../services/http/client'
import { count, cursorPage, record, stringField, timestamp, uuid } from '../../services/http/decode'
import { finalStatuses } from '../../services/investigationsApi'

type Target = { id: string; incidentId: string }
const terminal = finalStatuses.map((status) => 'investigation.' + status)
const types = new Set([...terminal, 'investigation.pending', 'investigation.started', 'investigation.progress',
  'tool.started', 'tool.completed', 'tool.failed', 'hypothesis.updated', 'evidence.added'])

export function decodeEvent(value: unknown, target: Target) {
  const row = record(value)
  const type = stringField(row.type)
  const sequence = count(row.sequence)
  if (row.schema_version !== '1.0' || row.investigation_id !== target.id || row.incident_id !== target.incidentId
    || !sequence || !types.has(type)) throw new Error('Invalid event')
  const data = record(row.data)
  if (type === 'investigation.progress' && data.current_step !== undefined) count(data.current_step)
  const tool = type.startsWith('tool.') && data.tool_name !== undefined ? stringField(data.tool_name) : undefined
  const summary = type === 'tool.completed' && data.output_summary !== undefined ? stringField(data.output_summary) : undefined
  const duration = type === 'tool.completed' && data.duration_ms !== undefined ? count(data.duration_ms) : undefined
  return { id: uuid(row.event_id), sequence, type, time: timestamp(row.occurred_at), tool, summary, duration,
    terminal: terminal.includes(type) }
}

type Entry = ReturnType<typeof decodeEvent>

export function emptyHistory() {
  return { last: 0, events: [] as Entry[], ids: new Set<string>(), buffer: new Map<number, Entry>(), overflow: false }
}

type History = ReturnType<typeof emptyHistory>

export function fold(state: History, event: Entry): History {
  if (event.sequence <= state.last || state.ids.has(event.id) || state.buffer.has(event.sequence)) return state
  if (event.sequence > state.last + 1 && state.buffer.size >= 100) return { ...state, overflow: true }
  const buffer = new Map(state.buffer)
  const ids = new Set(state.ids)
  const events = state.events.slice()
  let last = state.last
  ids.add(event.id)
  buffer.set(event.sequence, event)
  while (buffer.has(last + 1)) {
    events.push(buffer.get(++last)!)
    buffer.delete(last)
  }
  return { last, events, ids, buffer, overflow: state.overflow }
}

export async function reconcile(http: HttpClient, target: Target, signal: AbortSignal,
  current: () => History, apply: (event: Entry) => void) {
  let gaps = 0
  for (let page = 0; page < 50; page++) {
    const after = current().last
    const { data } = await http.request({
      path: '/api/v1/investigations/' + uuid(target.id) + '/events', signal, session: 'refresh',
      query: new URLSearchParams({ after_sequence: String(after), limit: '100' }),
      response: { kind: 'json', decode: (body) => cursorPage(body, (row) => decodeEvent(row, target)) },
    })
    if (signal.aborted) return
    let previous = after
    for (const event of data.items) {
      if (event.sequence <= previous) throw new Error('Out of order history')
      previous = event.sequence
      apply(event)
    }
    const state = current()
    if (data.next && (!data.items.length || state.last <= after)) break
    if (!data.next && !state.buffer.size && !state.overflow) return
    gaps = state.last > after ? 0 : gaps + 1
    if (state.overflow || gaps >= 3) break
  }
  throw new Error('Incomplete history')
}
