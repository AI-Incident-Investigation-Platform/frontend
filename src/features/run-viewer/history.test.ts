import { expect, it, vi } from 'vitest'
import { createHttpClient } from '../../services/http/client'
import { decodeEvent, emptyHistory, fold, reconcile } from './history'

const id = '085f6793-ff54-4bfc-b79c-391dbbb68251'
const incidentId = '085f6793-ff54-4bfc-b79c-391dbbb68252'
const target = { id, incidentId }
function frame(sequence: number) {
  return { schema_version: '1.0', event_id: crypto.randomUUID(), investigation_id: id, incident_id: incidentId,
    sequence, type: 'investigation.progress', occurred_at: '2026-12-01T10:00:00Z', data: { step: sequence } }
}

it('only advances across contiguous events, ignores duplicate IDs and positions and checks scope', () => {
  const events = [1, 3, 2].map((n) => decodeEvent(frame(n), target))
  let state = fold(emptyHistory(), events[0])
  state = fold(state, events[1])
  expect(state.last).toBe(1)
  expect(fold(state, { ...events[1], sequence: 2 })).toBe(state)
  state = fold(state, events[2])
  expect(state.last).toBe(3)
  expect(state.events.map((row) => row.sequence)).toEqual([1, 2, 3])
  expect(fold(state, decodeEvent(frame(3), target))).toBe(state)
  expect(() => decodeEvent(frame(1), { ...target, id: incidentId })).toThrow()
  expect(() => decodeEvent({ ...frame(1), data: null }, target)).toThrow()
})

it('reads pages using sequence rather than opaque cursor and caps unresolved gaps', async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ items: [frame(1)], next_cursor: 'opaque' }))
    .mockResolvedValueOnce(Response.json({ items: [frame(2), frame(3)], next_cursor: null }))
    .mockImplementation(async () => Response.json({ items: [], next_cursor: null }))
  let state = fold(emptyHistory(), decodeEvent(frame(3), target))
  const sync = () => reconcile(createHttpClient(fetcher), target, new AbortController().signal,
    () => state, (event) => { state = fold(state, event) })
  await sync()
  expect(fetcher.mock.calls[1][0]).toBe('/api/v1/investigations/' + id + '/events?after_sequence=1&limit=100')
  expect(state.last).toBe(3)
  state = fold(state, decodeEvent(frame(5), target))
  await expect(sync()).rejects.toThrow()
  expect(fetcher.mock.calls.length).toBeLessThanOrEqual(5)
  expect(state.last).toBe(3)
})

it('rejects a stalled page and never exposes raw tool payloads', async () => {
  const event = decodeEvent({ ...frame(1), type: 'tool.completed',
    data: { tool_name: 'query', duration_ms: 0, output_summary: 'Nothing found', raw: 'private' } }, target)
  expect(event).toMatchObject({ tool: 'query', duration: 0, summary: 'Nothing found' })
  expect(JSON.stringify(event)).not.toContain('private')
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ items: [], next_cursor: 'same' }))
  await expect(reconcile(createHttpClient(fetcher), target, new AbortController().signal, emptyHistory, vi.fn())).rejects.toThrow()
  expect(fetcher).toHaveBeenCalledOnce()
})

it('catches up across five advancing pages behind a buffered event', async () => {
  let state = fold(emptyHistory(), decodeEvent(frame(402), target))
  const offsets: number[] = []
  const fetcher: typeof fetch = async (input) => {
    const after = Number(new URL(String(input), 'http://localhost').searchParams.get('after_sequence'))
    offsets.push(after)
    const items = Array.from({ length: Math.min(100, 401 - after) }, (_, index) => frame(after + index + 1))
    return Response.json({ items, next_cursor: after < 400 ? 'more' : null })
  }
  await reconcile(createHttpClient(fetcher), target, new AbortController().signal,
    () => state, (event) => { state = fold(state, event) })
  expect(offsets).toEqual([0, 100, 200, 300, 400])
  expect(state.events.map((row) => row.sequence)).toEqual(Array.from({ length: 402 }, (_, i) => i + 1))
  expect(state.buffer.size).toBe(0)
})
