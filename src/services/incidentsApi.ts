import type { Severity } from '../entities/investigation'
import type { HttpClient } from './http/client'
import { count, cursorPage, isUuid, record, stringField, timestamp, uuid } from './http/decode'
import { HttpError } from './http/errors'

export const severities = ['critical', 'high', 'medium', 'low'] as const
export type Changes = { title: string; description: string | null; severity: Severity; service_ids: string[] }

function ids(value: unknown) {
  if (!Array.isArray(value)) throw new Error('Invalid services')
  return value.map(uuid)
}

function summary(value: unknown) {
  const data = record(value)
  return {
    open: count(data.open_incidents), critical: count(data.critical_incidents),
    active: count(data.active_investigations), resolved: count(data.resolved_last_24h),
    healthy: count(data.healthy_services), total: count(data.total_services), generatedAt: timestamp(data.generated_at),
  }
}

function historyEntry(value: unknown, incidentId: string, alerts: boolean, full: boolean) {
  const data = record(value)
  if (data.incident_id !== incidentId) throw new Error('Unexpected incident')
  const common = { id: uuid(data.id), title: stringField(data.title) }
  if (alerts) {
    const labels = Object.entries(record(data.labels)).map(([key, val]) => key + '=' + stringField(val))
    return { ...common, at: timestamp(data.received_at), kind: stringField(data.severity),
      description: [stringField(data.source), stringField(data.source_event_id), timestamp(data.started_at), ...labels].join(' · ') }
  }
  const description = stringField(data.description)
  const services = ids(data.service_ids)
  if (!full && (description || services.length)) throw new Error('Expected technical timeline')
  const source = full ? record(data.source) : undefined
  const deploymentId = source?.source_type === 'deployment' && isUuid(source.source_id) ? source.source_id : undefined
  return { ...common, at: timestamp(data.occurred_at), kind: stringField(data.event_type), deploymentId,
    description: full ? [description, stringField(data.causality), ...services, JSON.stringify(source)].join(' · ') : '' }
}

export function createIncidentsApi(http: HttpClient, projectId: string, environmentId: string) {
  const scope = { project_id: projectId, environment_id: environmentId }

  function incident(value: unknown, expected?: string) {
    const data = record(value)
    const severity = severities.find((level) => level === data.severity)
    if (!severity || data.project_id !== projectId || data.environment_id !== environmentId
      || expected && data.id !== expected) throw new Error('Unexpected incident')
    return {
      id: uuid(data.id), projectId, environmentId, title: stringField(data.title), version: count(data.version),
      description: data.description === null ? null : stringField(data.description), services: ids(data.service_ids),
      status: stringField(data.status), severity, source: stringField(data.source), detectedAt: timestamp(data.detected_at),
      updatedAt: timestamp(data.updated_at), createdAt: timestamp(data.created_at),
      resolvedAt: data.resolved_at === null ? null : timestamp(data.resolved_at),
    }
  }

  async function get<T>(path: string, signal: AbortSignal, decode: (data: unknown) => T, query?: URLSearchParams) {
    return (await http.request({ path: '/api/v1/' + path, signal, session: 'refresh', query,
      response: { kind: 'json', decode } })).data
  }

  return {
    overview(range: string, signal: AbortSignal) {
      const query = new URLSearchParams(scope)
      for (const [key, value] of new URLSearchParams(range)) if (key === 'from' || key === 'to') query.set(key, value)
      return get('overview', signal, summary, query)
    },
    list(filters: string, limit: number, cursor: string | null, signal: AbortSignal) {
      const query = new URLSearchParams(scope)
      for (const [key, value] of new URLSearchParams(filters)) {
        if (['from', 'to', 'status', 'severity', 'service_id', 'search', 'sort'].includes(key)) query.set(key, value)
      }
      query.set('limit', String(limit))
      if (cursor) query.set('cursor', cursor)
      return get('incidents', signal, (value) => cursorPage(value, (item) => incident(item)), query)
    },
    detail(id: string, signal: AbortSignal) {
      return get('incidents/' + uuid(id), signal, (value) => incident(value, id))
    },
    history(id: string, panel: 'alerts' | 'timeline', full: boolean, cursor: string | null, signal: AbortSignal) {
      const query = new URLSearchParams({ limit: '20' })
      if (cursor) query.set('cursor', cursor)
      return get('incidents/' + uuid(id) + '/' + panel, signal,
        (body) => cursorPage(body, (item) => historyEntry(item, id, panel === 'alerts', full)), query)
    },
    async create(fields: Changes, detectedAt: string, signal: AbortSignal) {
      const result = await http.request({
        path: '/api/v1/incidents', method: 'POST', signal,
        body: { kind: 'json', data: { ...scope, ...fields, detected_at: detectedAt } },
        response: { kind: 'json', decode: (value) => incident(value) },
      })
      if (result.status !== 201) throw new HttpError('invalid_response', 'Unexpected creation status.', { status: result.status })
      return result.data
    },
    async changeStatus(id: string, status: 'resolved' | 'open', comment: string, key: string, signal: AbortSignal) {
      return (await http.request({
        path: '/api/v1/incidents/' + uuid(id) + '/status', method: 'PATCH', signal, session: 'idempotent',
        headers: { 'Idempotency-Key': key }, body: { kind: 'json', data: { status, comment: comment || undefined } },
        response: { kind: 'json', decode: (value) => incident(value, id) },
      })).data
    },
    async edit(id: string, version: number, fields: Partial<Changes>, signal: AbortSignal) {
      return (await http.request({
        path: '/api/v1/incidents/' + uuid(id), method: 'PATCH', signal,
        headers: { 'If-Match': String(version) }, body: { kind: 'json', data: fields },
        response: { kind: 'json', decode: (value) => incident(value, id) },
      })).data
    },
  }
}

export type IncidentsApi = ReturnType<typeof createIncidentsApi>
export type IncidentRecord = Awaited<ReturnType<IncidentsApi['detail']>>
