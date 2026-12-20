import { expect, it, vi } from 'vitest'
import { createHttpClient } from './http/client'
import { createReportsApi, type ReviewInput } from './reportsApi'

it('replays an identical review as 201 and rejects different content on a reserved key', async () => {
  const run = crypto.randomUUID()
  const incident = crypto.randomUUID()
  const key = crypto.randomUUID()
  const body: ReviewInput = { investigation_id: run, decision: 'confirmed', comment: 'Checked' }
  const stored = { ...body, id: crypto.randomUUID(), incident_id: incident, reviewer_id: crypto.randomUUID(),
    corrected_root_cause: null, created_at: '2026-12-01T10:00:00Z' }
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    expect(url).toBe('/api/v1/incidents/' + incident + '/reviews')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('idempotency-key')).toBe(key)
    return init?.body === JSON.stringify(body) ? Response.json(stored, { status: 201 })
      : Response.json({ detail: 'Conflict' }, { status: 409 })
  })
  const api = createReportsApi(createHttpClient(fetcher), incident, run)
  const signal = new AbortController().signal
  const first = await api.submit(body, key, signal)
  expect(first.id).toBe(stored.id)
  await expect(api.submit(body, key, signal)).resolves.toEqual(first)
  await expect(api.submit({ ...body, comment: 'Changed' }, key, signal)).rejects.toMatchObject({ status: 409 })
})
