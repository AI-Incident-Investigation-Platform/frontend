export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}

export function record(value: unknown) {
  if (!isRecord(value)) throw new Error('Expected object')
  return value
}

export function stringField(value: unknown) {
  if (typeof value !== 'string') throw new Error('Expected string')
  return value
}

export function uuid(value: unknown) {
  if (!isUuid(value)) throw new Error('Expected UUID')
  return value
}

export function timestamp(value: unknown) {
  const date = stringField(value)
  if (!/(Z|[+-]\d\d:\d\d)$/.test(date) || !Number.isFinite(Date.parse(date))) throw new Error('Invalid timestamp')
  return date
}

export function count(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid count')
  return value
}

export type CursorPage<T> = { items: T[]; next: string | null }

export function cursorPage<T>(value: unknown, decode: (item: unknown) => T): CursorPage<T> {
  const { items, next_cursor: next } = record(value)
  if (!Array.isArray(items) || !(next === null || typeof next === 'string' && next)) throw new Error('Invalid page')
  return { items: items.map(decode), next }
}
