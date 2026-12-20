import type { HttpClient } from './http/client'
import { count, cursorPage, record, stringField, timestamp, uuid } from './http/decode'
import { HttpError } from './http/errors'

export const activeStatuses = ['pending', 'running']
export const finalStatuses = ['completed', 'inconclusive', 'failed', 'timed_out', 'canceled']
export const statuses = [...activeStatuses, ...finalStatuses]

function decodeRun(value: unknown, project: string, environment?: string, incident?: string, id?: string) {
  const row = record(value)
  const budget = record(row.budget)
  if (row.project_id !== project || environment && row.environment_id !== environment
    || incident && row.incident_id !== incident || id && row.id !== id || typeof row.cancel_requested !== 'boolean') {
    throw new Error('Invalid investigation scope')
  }
  return {
    id: uuid(row.id), incidentId: uuid(row.incident_id), environmentId: uuid(row.environment_id), projectId: project,
    status: stringField(row.status), attempt: count(row.attempt), parent: row.parent_investigation_id === null
      ? null : uuid(row.parent_investigation_id),
    started: row.started_at === null ? null : timestamp(row.started_at), created: timestamp(row.created_at),
    finished: row.finished_at === null ? null : timestamp(row.finished_at),
    step: count(row.current_step), calls: count(row.tool_calls_count), cancelRequested: row.cancel_requested,
    maxSteps: count(budget.max_steps), maxCalls: count(budget.max_tool_calls), timeout: count(budget.timeout_seconds),
    failure: row.failure_code === null ? null : stringField(row.failure_code),
    message: row.failure_message === null ? null : stringField(row.failure_message),
  }
}

export type Run = ReturnType<typeof decodeRun>
export type Intent = { key: string; incidentId: string; parent?: string; note?: string }

function accepted<T>(response: { status: number; data: T }) {
  if (response.status !== 202) throw new HttpError('invalid_response', 'Unexpected investigation response.')
  return response.data
}

export function createInvestigationsApi(http: HttpClient, project: string, environment: string) {
  async function get<T>(path: string, signal: AbortSignal, decode: (body: unknown) => T, query?: URLSearchParams) {
    return (await http.request({ path: '/api/v1/' + path, signal, session: 'refresh', query,
      response: { kind: 'json', decode } })).data
  }
  const history = (id: string) => 'incidents/' + uuid(id) + '/investigations'
  const detail = (id: string) => 'investigations/' + uuid(id)
  return {
    byIncident(id: string, signal: AbortSignal) {
      return get(history(id), signal, (body) => cursorPage(body, (item) => decodeRun(item, project, environment, id)))
    },
    byProject(status: string, cursor: string | null, signal: AbortSignal) {
      const query = new URLSearchParams({ project_id: project, limit: '20' })
      if (status) query.set('status', status)
      if (cursor) query.set('cursor', cursor)
      return get('investigations', signal, (body) => {
        const page = cursorPage(body, (item) => decodeRun(item, project))
        return { ...page, items: page.items.filter((item) => item.environmentId === environment) }
      }, query)
    },
    read(id: string, incident: string | undefined, signal: AbortSignal) {
      return get(detail(id), signal, (body) => decodeRun(body, project, environment, incident, id))
    },
    async submit({ key, incidentId, parent, note }: Intent, signal: AbortSignal) {
      return accepted(await http.request({
        path: '/api/v1/' + (parent ? detail(parent) + '/retry' : history(incidentId)),
        signal, method: 'POST', session: 'idempotent', headers: { 'Idempotency-Key': key },
        body: parent ? undefined : { kind: 'json', data: note ? { context_note: note } : {} },
        response: { kind: 'json', decode(value) {
          const run = decodeRun(value, project, environment, incidentId)
          if (run.parent !== (parent ?? null) || run.id === parent) throw new Error('Unexpected parent')
          return run
        } },
      }))
    },
    async cancel(id: string, signal: AbortSignal) {
      return accepted(await http.request({
        path: '/api/v1/' + detail(id) + '/cancel', signal, method: 'POST',
        response: { kind: 'json', decode(value) {
          const ack = record(value)
          if (ack.investigation_id !== id) throw new Error('Unexpected cancellation')
          return stringField(ack.status)
        } },
      }))
    },
  }
}

export type InvestigationsApi = ReturnType<typeof createInvestigationsApi>
