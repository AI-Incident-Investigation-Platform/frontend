import { expect, it, vi } from 'vitest'
import { createHttpClient } from '../http/client'
import { createAuthApi } from './authApi'

it('cancels a pending session read before logout and reports an unconfirmed logout', async () => {
  let finishRead!: (value: Response) => void
  const pending = new Promise<Response>((resolve) => { finishRead = resolve })
  const fetcher = vi.fn<typeof fetch>(async (url) => url === '/api/v1/auth/me'
    ? pending : new Response(null, { status: 503, headers: { 'X-Request-ID': 'logout-unconfirmed' } }))
  const auth = createAuthApi(createHttpClient(fetcher))
  const read = auth.readSession()
  await expect(auth.logout()).rejects.toMatchObject({ status: 503, requestId: 'logout-unconfirmed' })
  expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(fetcher.mock.calls).toEqual([
    ['/api/v1/auth/me', expect.objectContaining({ method: 'GET', credentials: 'include' })],
    ['/api/v1/auth/logout', expect.objectContaining({ method: 'POST', credentials: 'include' })],
  ])
  finishRead(Response.json({
    id: '085f6793-ff54-4bfc-b79c-391dbbb68251', email: 'analyst@example.test', created_at: '2026-12-15T12:00:00Z',
  }))
  await expect(read).rejects.toMatchObject({ kind: 'abort' })
})
