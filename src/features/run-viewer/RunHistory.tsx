import { useEffect, useState } from 'react'
import { useRealtime } from '../../app/RealtimeScope'
import { useScope } from '../../app/useScope'
import { describeHttpError, HttpError } from '../../services/http/errors'
import { Button } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import { decodeEvent, emptyHistory, fold, reconcile } from './history'

type Props = { id: string; incidentId: string; reload: () => void; reloadIncident?: () => void }

export function RunHistory({ id, incidentId, reload, reloadIncident }: Props) {
  const { live } = useRealtime()
  const { http, zone, date } = useScope()
  const [history, setHistory] = useState(emptyHistory)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const target = { id, incidentId }
    let current = emptyHistory()
    let syncing = false
    let blocked = false
    let unsubscribe: (() => void) | undefined

    function apply(event: ReturnType<typeof decodeEvent>) {
      if (signal.aborted) return
      const next = fold(current, event)
      if (next === current) return
      current = next
      setHistory(current)
      if (event.terminal) {
        reload()
        reloadIncident?.()
      }
    }

    function receive(frame: unknown) {
      if (signal.aborted) return
      try {
        apply(decodeEvent(frame, target))
        if (current.buffer.size || current.overflow) void sync()
      } catch {
        void sync()
      }
    }

    async function sync() {
      if (signal.aborted || syncing || blocked) return
      syncing = true
      try {
        await reconcile(http, target, signal, () => current, apply)
        if (!signal.aborted && !unsubscribe) {
          unsubscribe = live.subscribe({ topic: 'investigation', investigation_id: id }, receive,
            () => current.last, () => { reload(); void sync() })
        }
      } catch (reason) {
        if (signal.aborted) return
        blocked = true
        if (reason instanceof HttpError && reason.status === 403) {
          unsubscribe?.()
          controller.abort()
          current = emptyHistory()
          setHistory(current)
        }
        setError(describeHttpError(reason, 'History may be incomplete. Run status is available separately.'))
      } finally {
        syncing = false
        if (!signal.aborted || blocked) setLoading(false)
      }
    }

    queueMicrotask(() => void sync())
    return () => { controller.abort(); unsubscribe?.() }
  }, [live, http, id, incidentId, reload, reloadIncident, revision])

  return <Panel title="Investigation events" meta={zone}>
    {loading && <LoadingState title="Loading events…" />}
    {error && <ErrorState title="History unavailable" description={error} action={<Button onClick={() => {
      setHistory(emptyHistory())
      setError('')
      setLoading(true)
      setRevision((value) => value + 1)
    }}>Refresh history</Button>} />}
    {!error && !loading && !history.events.length && <EmptyState title="No events received" />}
    <ol className="run-events">
      {history.events.map((event) => <li className="project-body" key={event.id}>
        <time dateTime={event.time}>{event.sequence} · {date(event.time)}</time>
        <strong>{event.type} {event.tool} {event.duration !== undefined && '· ' + event.duration + ' ms'}</strong>
        {event.summary && <span>{event.summary}</span>}
      </li>)}
    </ol>
  </Panel>
}
