import { useRef, useState } from 'react'
import { useRealtime } from '../../app/RealtimeScope'
import { useScope } from '../../app/useScope'
import { useAuthRequest } from '../../features/auth/useAuthRequest'
import { describeHttpError, HttpError } from '../../services/http/errors'
import type { IncidentRecord } from '../../services/incidentsApi'
import type { ReportsApi, ReviewInput } from '../../services/reportsApi'
import { useCursor } from '../../services/useCursor'
import { Button, Select, TextInput } from '../../shared/ui/controls'
import { ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import { useIncidents } from '../incidents/useIncidents'

function useDecision(refresh: () => void) {
  const request = useAuthRequest()
  const previous = useRef<{ body: string; key: string } | null>(null)
  const [message, setMessage] = useState('')
  async function send<T>(input: unknown, submit: (key: string, signal: AbortSignal) => Promise<T>,
    success: string, apply?: (item: T) => void) {
    if (request.pending) return
    const body = JSON.stringify(input)
    const key = previous.current?.body === body ? previous.current.key : crypto.randomUUID()
    previous.current = { body, key }
    setMessage('')
    try {
      const result = await request.run('submit', (signal) => submit(key, signal))
      if (result) {
        previous.current = null
        setMessage(success)
        if (apply) apply(result)
        else refresh()
        return true
      }
    } catch (error) {
      const uncertain = !(error instanceof HttpError) || error.kind !== 'http' || (error.status ?? 500) >= 500
      if (!uncertain) previous.current = null
      setMessage(describeHttpError(error, uncertain ? 'Outcome unknown. Check the latest state before retrying.' : undefined))
      if (uncertain || error.status === 409 || error.status === 412 || error.status === 403) refresh()
    }
    return false
  }
  return { send, busy: !!request.pending, message, setMessage }
}

export function StatusAction({ incident, refresh, apply, refreshing }: {
  incident: IncidentRecord; refresh: () => void; apply: (item: IncidentRecord) => void; refreshing: boolean
}) {
  const { api } = useIncidents()
  const { send, busy, message } = useDecision(refresh)
  const [comment, setComment] = useState('')
  const status = incident.status === 'resolved' ? 'open' : 'resolved'
  return <form className="incident-buttons" onSubmit={async (event) => {
    event.preventDefault()
    const saved = await send({ status, comment }, (key, signal) =>
      api.changeStatus(incident.id, status, comment.trim(), key, signal), 'Incident status updated', apply)
    if (saved) setComment('')
  }}>
    <TextInput label="Status comment (optional)" value={comment} disabled={busy} onChange={(event) => setComment(event.target.value)} />
    <Button type="submit" disabled={busy || refreshing}>{status === 'resolved' ? 'Resolve' : 'Reopen'}</Button>
    {message && <span role="status">{message}</span>}
  </form>
}

function ReviewList({ api }: { api: ReportsApi }) {
  const { date, zone } = useScope()
  const list = useCursor(api.reviews)
  return <>
    {list.items.map((item) => <article className="project-body" key={item.id}>
      <strong>{item.decision} · {date(item.at)} {zone}</strong>
      <span>Reviewer {item.reviewer}</span>
      {item.corrected && <span>Corrected root cause · {item.corrected}</span>}
      <span>{item.comment}</span>
    </article>)}
    {list.error ? <ErrorState title="Reviews unavailable" description={describeHttpError(list.error)}
      action={<Button onClick={list.reload}>Retry reviews</Button>} />
      : list.loading ? <LoadingState title="Loading reviews…" />
      : !list.items.length && <p className="project-body">No reviews for this attempt on this page.</p>}
    {list.more && <Button onClick={list.more}>More reviews</Button>}
  </>
}

export function Reviews({ api, run, refresh }: { api: ReportsApi; run: string; refresh: () => void }) {
  const { access } = useScope()
  const { connection } = useRealtime()
  const [revision, setRevision] = useState(0)
  const { send, busy, message, setMessage } = useDecision(() => { setRevision((n) => n + 1); refresh() })
  const [decision, setDecision] = useState<ReviewInput['decision']>('confirmed')
  return <Panel title="Human review">
    {connection !== 'Live access denied' && access.permissions.has('report.read') && <ReviewList key={revision} api={api} />}
    {access.permissions.has('review.write') && <form className="project-body" onSubmit={async (event) => {
      event.preventDefault()
      const form = event.currentTarget
      const fields = new FormData(form)
      const comment = String(fields.get('comment')).trim()
      const correction = String(fields.get('correction') ?? '').trim()
      if (!comment || decision === 'corrected' && !correction) return setMessage('Complete all review fields.')
      const body: ReviewInput = { investigation_id: run, decision, comment }
      if (decision === 'corrected') body.corrected_root_cause = correction
      if (await send(body, (key, signal) => api.submit(body, key, signal), 'Review saved')) {
        form.reset()
        setDecision('confirmed')
      }
    }}>
      <Select label="Decision" name="decision" disabled={busy} value={decision} onChange={(event) => {
        const value = event.target.value
        if (value === 'confirmed' || value === 'rejected' || value === 'corrected') setDecision(value)
      }}>
        <option value="confirmed">Confirm</option>
        <option value="rejected">Reject</option>
        <option value="corrected">Correct</option>
      </Select>
      {decision === 'corrected' && <TextInput label="Corrected root cause" name="correction" disabled={busy} required />}
      <TextInput label="Review comment" name="comment" disabled={busy} required maxLength={4000} />
      {message && <span role="status">{message}</span>}
      <Button type="submit" variant="primary" disabled={busy}>Submit review</Button>
    </form>}
  </Panel>
}
