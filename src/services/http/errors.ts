import { isRecord } from './decode'

export type FieldError = { field: string; message: string }

type ErrorDetails = {
  status?: number
  code?: string
  requestId?: string
  retryAfter?: string
  fieldErrors?: FieldError[]
}

export class HttpError extends Error {
  constructor(
    readonly kind: 'abort' | 'network' | 'http' | 'invalid_response',
    message: string,
    readonly details: ErrorDetails = {},
  ) {
    super(message)
    this.name = 'HttpError'
  }

  get status() { return this.details.status }
  get code() { return this.details.code }
  get requestId() { return this.details.requestId }
  get retryAfter() { return this.details.retryAfter }
  get fieldErrors() { return this.details.fieldErrors ?? [] }
}

function identifier(value: unknown) {
  return typeof value === 'string' && /^[a-z0-9_.:-]{1,128}$/i.test(value) ? value : undefined
}

function fieldErrors(value: unknown): FieldError[] {
  if (!isRecord(value) || !Array.isArray(value.errors)) return []
  return value.errors.flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.field !== 'string' || typeof entry.message !== 'string') return []
    const field = identifier(entry.field.replace(/^(body|query|path|header)\./, ''))
    const message = entry.message.trim().slice(0, 256)
    return field && message ? [{ field, message }] : []
  })
}

function statusMessage(status: number, code: string) {
  if (status === 403 && code === 'security.origin_forbidden') return 'The gateway does not allow this browser origin.'
  if (status === 401) return 'A backend session is required.'
  if (status === 403) return 'Access is forbidden.'
  if (status === 422) return 'Check the submitted fields.'
  if (status === 429) return 'Too many requests. Try again later.'
  if (status >= 500) return 'The service is temporarily unavailable.'
  return 'The request could not be completed.'
}

export function isJson(response: Response) {
  const type = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  return type === 'application/json' || Boolean(type?.endsWith('+json'))
}

export function invalidResponse(response: Response) {
  return new HttpError('invalid_response', 'The backend returned an unexpected response.', {
    status: response.status, requestId: identifier(response.headers.get('x-request-id')),
  })
}

export async function toHttpError(response: Response) {
  const body: unknown = isJson(response) ? await response.json().catch(() => undefined) : undefined
  const error = isRecord(body) && isRecord(body.error) ? body.error : undefined
  const code = identifier(error?.code) ?? 'http.' + response.status
  return new HttpError('http', statusMessage(response.status, code), {
    status: response.status,
    code,
    requestId: identifier(error?.request_id) ?? identifier(response.headers.get('x-request-id')),
    retryAfter: response.headers.get('retry-after') ?? undefined,
    fieldErrors: fieldErrors(error?.details),
  })
}
