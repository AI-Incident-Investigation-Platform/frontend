import type { HttpClient } from './http/client'
import { cursorPage, record, stringField, timestamp, uuid } from './http/decode'
import { HttpError } from './http/errors'

export type ReviewInput = {
  investigation_id: string
  decision: 'confirmed' | 'rejected' | 'corrected'
  comment: string
  corrected_root_cause?: string
}

function strings(value: unknown) {
  if (!Array.isArray(value)) throw new Error('Expected array')
  return value.map(stringField)
}

function scoped(value: unknown, run: string) {
  const item = record(value)
  if (item.investigation_id !== run) throw new Error('Investigation mismatch')
  return item
}

function optional(value: unknown) {
  return value == null ? null : stringField(value)
}

function evidence(value: unknown, run: string) {
  const item = scoped(value, run)
  const source = record(item.source)
  return {
    id: uuid(item.id), title: stringField(item.title), summary: stringField(item.summary),
    source: stringField(source.source_type), sourceId: optional(source.source_id), url: optional(source.url),
    observed: source.observed_at == null ? null : timestamp(source.observed_at),
    collected: timestamp(item.collected_at), note: optional(item.confidence_note), excerpt: optional(item.excerpt),
    services: strings(item.service_ids).map(uuid), hypotheses: strings(item.hypothesis_ids).map(uuid),
  }
}

function review(value: unknown, incident: string) {
  const item = record(value)
  if (item.incident_id !== incident) throw new Error('Incident mismatch')
  return {
    id: uuid(item.id), run: uuid(item.investigation_id), reviewer: uuid(item.reviewer_id),
    decision: stringField(item.decision), comment: stringField(item.comment), corrected: optional(item.corrected_root_cause),
    at: timestamp(item.created_at),
  }
}

function report(value: unknown, run: string, incident: string) {
  const item = scoped(value, run)
  const cause = item.root_cause === null ? null : stringField(item.root_cause)
  const references = strings(item.evidence_ids).map(uuid)
  if (item.incident_id !== incident || !['completed', 'inconclusive'].includes(stringField(item.outcome))
    || item.outcome === 'completed' && (!cause?.trim() || !references.length)) throw new Error('Invalid RCA')
  return {
    id: uuid(item.id), outcome: stringField(item.outcome), at: timestamp(item.generated_at),
    confidence: stringField(item.confidence), summary: stringField(item.summary), cause, references,
    sections: {
      Symptoms: strings(item.symptoms), 'Affected services': strings(item.root_cause_service_ids).map(uuid),
      'Causal chain': strings(item.causal_chain), Hypotheses: strings(item.hypothesis_ids).map(uuid),
      Timeline: strings(item.timeline_entry_ids).map(uuid), Remediation: strings(item.remediation),
      Prevention: strings(item.prevention), Limitations: strings(item.limitations),
    },
  }
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, ms)
    function abort() { clearTimeout(timer); reject(signal.reason) }
    signal.addEventListener('abort', abort, { once: true })
  })
}

export function createReportsApi(http: HttpClient, incident: string, run: string) {
  const root = '/api/v1/investigations/' + uuid(run)
  const reviewsPath = '/api/v1/incidents/' + uuid(incident) + '/reviews'
  async function get<T>(path: string, signal: AbortSignal, decode: (body: unknown) => T, cursor?: string | null) {
    const query = cursor === undefined ? undefined : new URLSearchParams({ limit: '20' })
    if (cursor) query?.set('cursor', cursor)
    return (await http.request({ path, signal, session: 'refresh', query, response: { kind: 'json', decode } })).data
  }
  return {
    hypotheses(signal: AbortSignal) {
      return get(root + '/hypotheses', signal, (value) => cursorPage(value, (row) => {
        const item = scoped(row, run)
        return {
          id: uuid(item.id), title: stringField(item.title), explanation: stringField(item.explanation),
          status: stringField(item.status), confidence: stringField(item.confidence),
          at: timestamp(item.updated_at), references: strings(item.evidence_ids).map(uuid),
        }
      }))
    },
    evidence(cursor: string | null, signal: AbortSignal) {
      return get(root + '/evidence', signal, (value) => cursorPage(value, (row) => evidence(row, run)), cursor)
    },
    item(id: string, signal: AbortSignal) {
      return get('/api/v1/evidence/' + uuid(id), signal, (value) => {
        const result = evidence(value, run)
        if (result.id !== id) throw new Error('Evidence mismatch')
        return result
      })
    },
    async report(signal: AbortSignal) {
      for (const ms of [0, 500, 1000, 2000]) {
        if (ms) await delay(ms, signal)
        try {
          return await get(root + '/report', signal, (value) => report(value, run, incident))
        } catch (error) {
          if (!(error instanceof HttpError) || error.status !== 404) throw error
        }
      }
      return null
    },
    reviews(cursor: string | null, signal: AbortSignal) {
      return get(reviewsPath, signal, (value) => {
        const page = cursorPage(value, (item) => review(item, incident))
        return { ...page, items: page.items.filter((item) => item.run === run) }
      }, cursor)
    },
    async submit(data: ReviewInput, key: string, signal: AbortSignal) {
      const result = await http.request({
        path: reviewsPath, method: 'POST', signal, session: 'idempotent', headers: { 'Idempotency-Key': key },
        body: { kind: 'json', data }, response: { kind: 'json', decode(value) {
          const item = review(value, incident)
          if (item.run !== run) throw new Error('Review mismatch')
          return item
        } },
      })
      if (result.status !== 201) throw new HttpError('invalid_response', 'Review not confirmed.')
      return result.data
    },
  }
}

export type ReportsApi = ReturnType<typeof createReportsApi>
