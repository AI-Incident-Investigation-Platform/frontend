import { HttpError, invalidResponse, isJson, toHttpError } from './errors'

const authPrefix = '/api/v1/auth/'
const refreshPath = authPrefix + 'refresh'

type RequestBody =
  | { kind: 'json'; data: unknown }
  | { kind: 'raw'; data: BodyInit; mime: string }

type RequestOptions = {
  path: string
  method?: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: URLSearchParams
  body?: RequestBody
  headers?: HeadersInit
  signal?: AbortSignal
  session?: 'refresh' | 'idempotent'
}

type JsonResponse<T> = { kind: 'json'; decode: (body: unknown) => T }
type BlobResponse = { kind: 'blob' }
type EmptyResponse = { kind: 'empty' }
type ResponseFormat = JsonResponse<unknown> | BlobResponse | EmptyResponse

type HttpResponse<T> = { data: T; status: number; headers: Headers }

type Session = {
  controller: AbortController
  refresh?: Promise<void>
  refreshPending: boolean
  completedRefreshes: number
}

function apiUrl(path: string, query?: URLSearchParams) {
  if (!path.startsWith('/api/v1/') || /[\\?#\s]|%(?:2f|5c|25)/i.test(path)) {
    throw new TypeError('Expected a relative /api/v1/ API path.')
  }
  const normalized = new URL(path, 'https://api.invalid')
  if (normalized.pathname !== path) throw new TypeError('Expected a normalized API path.')
  const params = query?.toString()
  return params ? path + '?' + params : path
}

function cancelled() {
  return new HttpError('abort', 'The request was cancelled.')
}

function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw cancelled()
}

function waitForRefresh(operation: Promise<void>, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => reject(cancelled())
    signal.addEventListener('abort', onAbort, { once: true })
    operation.then(
      () => { signal.removeEventListener('abort', onAbort); resolve() },
      (error: unknown) => { signal.removeEventListener('abort', onAbort); reject(error) },
    )
    if (signal.aborted) onAbort()
  })
}

function freshSession(): Session {
  return { controller: new AbortController(), refreshPending: false, completedRefreshes: 0 }
}

export function createHttpClient(fetcher: typeof fetch = globalThis.fetch) {
  let session = freshSession()
  const denied = new Set<() => void>()

  function onForbidden(listener: () => void) {
    denied.add(listener)
    return () => { denied.delete(listener) }
  }

  async function send(url: string, request: RequestInit, format: ResponseFormat, signal: AbortSignal) {
    checkAbort(signal)
    let response: Response
    try {
      response = await fetcher(url, { ...request, credentials: 'include', redirect: 'error', signal })
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.name === 'AbortError')) throw cancelled()
      throw new HttpError('network', 'Could not reach the backend.')
    }
    checkAbort(signal)

    if (!response.ok) {
      const error = await toHttpError(response)
      checkAbort(signal)
      if (response.status === 403 && !url.endsWith('/my-permissions') && error.code !== 'security.origin_forbidden') {
        denied.forEach((listener) => listener())
      }
      throw error
    }
    let data: unknown
    try {
      if (format.kind === 'empty') {
        if (response.status !== 204 && await response.text() !== '') throw invalidResponse(response)
      } else if (format.kind === 'blob') {
        data = await response.blob()
      } else {
        if (!isJson(response)) throw invalidResponse(response)
        const body: unknown = await response.json()
        data = format.decode(body)
      }
    } catch {
      checkAbort(signal)
      throw invalidResponse(response)
    }
    checkAbort(signal)
    return { data, status: response.status, headers: response.headers }
  }

  function refreshFor(scope: Session, atSend: number) {
    if (!scope.refresh || (!scope.refreshPending && scope.completedRefreshes === atSend)) {
      scope.refreshPending = true
      scope.refresh = send(refreshPath, { method: 'POST' }, { kind: 'empty' }, scope.controller.signal)
        .then(() => undefined).finally(() => {
          scope.completedRefreshes++
          scope.refreshPending = false
        })
    }
    return scope.refresh
  }

  function request<T>(options: RequestOptions & { response: JsonResponse<T> }): Promise<HttpResponse<T>>
  function request(options: RequestOptions & { response: BlobResponse }): Promise<HttpResponse<Blob>>
  function request(options: RequestOptions & { response: EmptyResponse }): Promise<HttpResponse<undefined>>
  async function request(options: RequestOptions & { response: ResponseFormat }): Promise<HttpResponse<unknown>> {
    const { path, query, method = 'GET', body, response } = options
    const url = apiUrl(path, query)
    const headers = new Headers(options.headers)
    const rawBody = body?.kind === 'raw' ? body.data : body && JSON.stringify(body.data)
    if (body) headers.set('content-type', body.kind === 'raw' ? body.mime : 'application/json')
    const init = { method, headers, body: rawBody }
    const scope = session
    const atSend = scope.completedRefreshes
    const signal = options.signal ? AbortSignal.any([options.signal, scope.controller.signal]) : scope.controller.signal
    try {
      return await send(url, init, response, signal)
    } catch (error) {
      const read = method === 'GET' || method === 'HEAD'
      const canReplay = options.session === 'refresh' && read
        || options.session === 'idempotent' && !read && body?.kind !== 'raw' && Boolean(headers.get('idempotency-key'))
      const sessionAction = path.startsWith(authPrefix) && path !== authPrefix + 'me'
      if (!(error instanceof HttpError) || error.status !== 401 || !canReplay || sessionAction) throw error
      checkAbort(signal)
      try {
        await waitForRefresh(refreshFor(scope, atSend), signal)
      } catch (refreshError) {
        if (refreshError instanceof HttpError && refreshError.status === 401) throw error
        throw refreshError
      }
      return send(url, init, response, signal)
    }
  }

  function resetSession() {
    const previous = session
    session = freshSession()
    previous.controller.abort()
  }

  function refreshSession() {
    return refreshFor(session, session.completedRefreshes)
  }

  return { request, resetSession, onForbidden, refreshSession }
}

export type HttpClient = ReturnType<typeof createHttpClient>
