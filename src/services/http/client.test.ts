import { describe, expect, it, vi } from 'vitest'
import { createHttpClient } from './client'

const me = '/api/v1/auth/me'
const refresh = '/api/v1/auth/refresh'
const json = (body: unknown, status = 200) => Response.json(body, { status })
const empty = () => new Response(null, { status: 204 })
const expired = () => json({ error: { code: 'security.not_authenticated' } }, 401)
const read = { path: me, response: { kind: 'json', decode: (body: unknown) => body }, session: 'refresh' } as const

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((settle) => { resolve = settle })
  return { promise, resolve }
}

describe('same-origin HTTP client', () => {
  it('sends relative URLs with encoded query parameters and cookie credentials', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json({ ok: true }))
    const client = createHttpClient(fetcher)
    const query = new URLSearchParams([['q', 'a + b'], ['ids', '1'], ['ids', '2']])
    await expect(client.request({ ...read, path: '/api/v1/users/lookup', query }))
      .resolves.toMatchObject({ status: 200, data: { ok: true } })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/users/lookup?q=a+%2B+b&ids=1&ids=2', expect.objectContaining({
      method: 'GET', credentials: 'include', redirect: 'error', signal: expect.any(AbortSignal),
    }))
    for (const path of ['https://elsewhere.test/api/v1/users', '//elsewhere.test/api/v1/users', '/internal/v1/auth', '/api/v1/../internal', '/api/v1/..%2Finternal']) {
      await expect(client.request({ ...read, path })).rejects.toThrow('API path')
    }
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('handles 204 and preserves response headers with blob and raw request bodies', async () => {
    const data = new Blob(['image'], { type: 'image/png' })
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(empty())
      .mockResolvedValueOnce(new Response(data, { headers: { ETag: '"file-v1"' } }))
    const client = createHttpClient(fetcher)
    await expect(client.request({ method: 'DELETE', path: '/api/v1/users/me/avatar', response: { kind: 'empty' } }))
      .resolves.toMatchObject({ status: 204, data: undefined })
    const result = await client.request({
      method: 'PUT', path: '/api/v1/users/me/avatar', body: { kind: 'raw', data, mime: 'image/png' },
      response: { kind: 'blob' },
    })
    expect(await result.data.text()).toBe('image')
    expect(result.headers.get('etag')).toBe('"file-v1"')
    expect(fetcher.mock.calls[1][1]?.body).toBe(data)
    expect(new Headers(fetcher.mock.calls[1][1]?.headers).get('content-type')).toBe('image/png')
  })

  it('rejects invalid JSON and an empty successful JSON body as invalid responses', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{bad', { headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(null, { headers: { 'Content-Type': 'application/json' } }))
    const client = createHttpClient(fetcher)
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(client.request(read)).rejects.toMatchObject({ kind: 'invalid_response', status: 200 })
    }
  })

  it('normalizes Problem field errors and request ID on a 422', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      error: { code: 'request.invalid', message: 'raw detail', request_id: 'validation-123', details: {
        errors: [{ field: 'body.email', message: 'Field required' }],
      } },
    }, { status: 422, headers: { 'X-Request-ID': 'header-id' } }))
    const client = createHttpClient(fetcher)
    const operation = { ...read, method: 'POST', path: '/api/v1/auth/login', body: { kind: 'json', data: { email: 'analyst@example.test' } } } as const
    await expect(client.request(operation)).rejects.toMatchObject({
      kind: 'http', status: 422, code: 'request.invalid', requestId: 'validation-123',
      fieldErrors: [{ field: 'email', message: 'Field required' }],
    })
    expect(fetcher.mock.calls[0][1]?.body).toBe('{"email":"analyst@example.test"}')
  })

  it('discards gateway HTML and detail text and preserves Retry-After without a retry', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<p>private upstream</p>', { status: 502, headers: { 'X-Request-ID': 'gateway-1' } }))
      .mockResolvedValueOnce(json({ detail: 'private detail' }, 429))
      .mockResolvedValueOnce(new Response('private failure', { status: 503, headers: { 'Retry-After': '12' } }))
    const client = createHttpClient(fetcher)
    await expect(client.request(read)).rejects.toMatchObject({
      kind: 'http', status: 502, code: 'http.502', requestId: 'gateway-1', message: 'The service is temporarily unavailable.',
    })
    await expect(client.request(read)).rejects.toMatchObject({ status: 429, message: 'Too many requests. Try again later.' })
    await expect(client.request(read)).rejects.toMatchObject({ status: 503, retryAfter: '12' })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('distinguishes a failed network request from a cancelled request', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('network details'))
    const client = createHttpClient(fetcher)
    await expect(client.request(read)).rejects.toMatchObject({ kind: 'network' })
    const controller = new AbortController()
    controller.abort()
    await expect(client.request({ ...read, signal: controller.signal })).rejects.toMatchObject({ kind: 'abort' })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('cookie session refresh', () => {
  it('shares one successful refresh even when the second old 401 arrives after it completes', async () => {
    const late = deferred<Response>()
    let reads = 0
    const fetcher = vi.fn<typeof fetch>(async (url) => {
      if (url === refresh) return empty()
      reads++
      if (reads === 1) return expired()
      if (reads === 2) return late.promise
      return json({ ok: true })
    })
    const client = createHttpClient(fetcher)
    const first = client.request(read)
    const second = client.request(read)
    await first
    late.resolve(expired())
    await second
    expect(fetcher.mock.calls.filter(([url]) => url === refresh)).toHaveLength(1)
    expect(fetcher.mock.calls.filter(([url]) => url === me)).toHaveLength(4)
    expect(fetcher).toHaveBeenCalledWith(refresh, expect.objectContaining({ method: 'POST', credentials: 'include' }))
  })

  it('stops after the one permitted retry and skips refresh for auth actions and Origin errors', async () => {
    const fetcher = vi.fn<typeof fetch>(async (url) => url === refresh ? empty() : expired())
    const client = createHttpClient(fetcher)
    await expect(client.request(read)).rejects.toMatchObject({ status: 401 })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([me, refresh, me])
    fetcher.mockClear().mockImplementation(async (url) => url === me
      ? json({ error: { code: 'security.origin_forbidden' } }, 403)
      : expired())
    for (const path of ['/api/v1/auth/otp/verify', '/api/v1/auth/login', '/api/v1/auth/logout']) {
      await expect(client.request({ ...read, path, method: 'POST' })).rejects.toMatchObject({ status: 401 })
    }
    await expect(client.request(read)).rejects.toMatchObject({
      status: 403, code: 'security.origin_forbidden',
      message: 'The gateway does not allow this browser origin.',
    })
    expect(fetcher.mock.calls.filter(([url]) => url === refresh)).toHaveLength(0)
  })

  it('avoids replaying ordinary writes and keeps the key and body on an explicitly idempotent retry', async () => {
    let writes = 0
    const fetcher = vi.fn<typeof fetch>(async (url) => url === refresh
      ? empty()
      : ++writes === 3 ? json({ id: 'test' }, 202) : expired())
    const client = createHttpClient(fetcher)
    const req = { ...read, method: 'POST', path: '/api/v1/incidents/fixture/investigations', body: { kind: 'json', data: { context_note: 'demo' } } } as const
    await expect(client.request(req)).rejects.toMatchObject({ status: 401 })
    await expect(client.request({ ...req, session: 'idempotent', headers: { 'Idempotency-Key': 'intent-a' } }))
      .resolves.toMatchObject({ status: 202 })
    const init = fetcher.mock.calls.filter(([url]) => url === req.path).slice(1).map(([, options]) => options)
    expect(init.map((options) => new Headers(options?.headers).get('Idempotency-Key'))).toEqual(['intent-a', 'intent-a'])
    expect(init.map((options) => options?.body)).toEqual(['{"context_note":"demo"}', '{"context_note":"demo"}'])
  })

  it('declines automatic replay for an unsafe body even when a key is supplied', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => expired())
    const client = createHttpClient(fetcher)
    await expect(client.request({
      ...read, path: '/api/v1/users/me/avatar', method: 'PUT', session: 'idempotent',
      headers: { 'Idempotency-Key': 'fixture-intent' },
      body: { kind: 'raw', data: new Blob(['image']), mime: 'image/png' },
    })).rejects.toMatchObject({ status: 401 })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(['/api/v1/users/me/avatar'])
  })

  it('cancels a waiter during refresh without cancelling the other protected read', async () => {
    const gate = deferred<Response>()
    let reads = 0
    const fetcher = vi.fn<typeof fetch>(async (url) => url === refresh
      ? gate.promise : ++reads <= 2 ? expired() : json({ ok: true }))
    const client = createHttpClient(fetcher)
    const controller = new AbortController()
    const first = client.request({ ...read, signal: controller.signal })
    const second = client.request(read)
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
    controller.abort()
    await expect(first).rejects.toMatchObject({ kind: 'abort' })
    gate.resolve(empty())
    await expect(second).resolves.toMatchObject({ data: { ok: true } })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([me, me, refresh, me])
  })

  it('invalidates an outstanding refresh and an old request when the session is cleared', async () => {
    const gate = deferred<Response>()
    const late = deferred<Response>()
    const fetcher = vi.fn<typeof fetch>(async (url) => url === refresh ? gate.promise : url === me ? expired() : late.promise)
    const client = createHttpClient(fetcher)
    const first = client.request(read)
    const second = client.request({ ...read, path: '/api/v1/projects' })
    const outcomes = Promise.allSettled([first, second])
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
    client.resetSession()
    expect(fetcher.mock.calls[2][1]?.signal?.aborted).toBe(true)
    gate.resolve(empty())
    late.resolve(json({ items: [] }))
    expect(await outcomes).toEqual([
      { status: 'rejected', reason: expect.objectContaining({ kind: 'abort' }) },
      { status: 'rejected', reason: expect.objectContaining({ kind: 'abort' }) },
    ])
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
})
