import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { paths } from '../../app/navigation'
import { useRealtime } from '../../app/RealtimeScope'
import { RunHistory } from '../../features/run-viewer/RunHistory'
import { useScope } from '../../app/useScope'
import { useAuthRequest } from '../../features/auth/useAuthRequest'
import { useRunStatus } from '../../features/run-viewer/useRunStatus'
import { isUuid } from '../../services/http/decode'
import { describeHttpError, HttpError } from '../../services/http/errors'
import {
  activeStatuses, createInvestigationsApi, finalStatuses, statuses, type Intent, type Run,
} from '../../services/investigationsApi'
import { useCursor } from '../../services/useCursor'
import { Button, Select, TextInput } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import './investigations.css'

function RunDetails({ run }: { run: Run }) {
  const { date, zone, searchScope } = useScope()
  return <div className="project-body">
    <strong>{statuses.includes(run.status) ? run.status : 'Unknown status · ' + run.status}</strong>
    <code>{run.id}</code>
    <Link className="text-link" to={paths.incidents + '/' + run.incidentId + searchScope + '&tab=live&run=' + run.id}>
      Incident {run.incidentId}
    </Link>
    {run.parent && <span>Parent · {run.parent}</span>}
    <span>Created {date(run.created)} {zone}</span>
    {run.started && <span>Started {date(run.started)} {zone}</span>}
    {run.finished && <span>Finished {date(run.finished)} {zone}</span>}
    <span>Steps {run.step} / {run.maxSteps} · Tool calls {run.calls} / {run.maxCalls} · Timeout {run.timeout}s</span>
    {(run.failure || run.message) && <span>{[run.failure, run.message].filter(Boolean).join(' · ')}</span>}
  </div>
}

export function BackendRuns({ incidentId, resolved, reloadIncident }: {
  incidentId?: string; resolved?: boolean; reloadIncident?: () => void
}) {
  const { connection } = useRealtime()
  const { http, project, environment, access, date } = useScope()
  const api = useMemo(() => createInvestigationsApi(http, project.id, environment.id), [http, project.id, environment.id])
  const [params, setParams] = useSearchParams()
  const filter = incidentId ? '' : params.get('status') ?? ''
  const list = useCursor(useCallback((cursor, signal) => incidentId
    ? api.byIncident(incidentId, signal) : api.byProject(filter, cursor, signal), [api, filter, incidentId]))
  const requested = params.get('run')
  const id = requested ?? list.items[0]?.id
  const selected = list.items.find((item) => item.id === id)
  const status = useRunStatus(api, isUuid(id) ? id : undefined, incidentId)
  const mismatch = selected && status.data && status.data.incidentId !== selected.incidentId
  const run = mismatch ? undefined : status.data
  const [note, setNote] = useState('')
  const [uncertain, setUncertain] = useState<{ intent: Intent; known: Set<string> }>()
  const [message, setMessage] = useState('')
  const [canceling, setCanceling] = useState<string>()
  const { pending, run: execute } = useAuthRequest()
  const canRun = access.permissions.has('investigation.run')
  const active = run && activeStatuses.includes(run.status)
  const terminal = run && finalStatuses.includes(run.status)
  const cancelRequested = active && (run.cancelRequested || canceling === run.id)
  const recovered = uncertain && list.items.find((item) =>
    !uncertain.known.has(item.id) && item.incidentId === uncertain.intent.incidentId
    && item.parent === (uncertain.intent.parent ?? null) && activeStatuses.includes(item.status))?.id
  if (recovered && requested === recovered) {
    setUncertain(undefined)
    setMessage('')
    setNote('')
  }
  const busy = !!pending || !!uncertain
  const hasActive = list.items.some((item) => item.id !== id && activeStatuses.includes(item.status)
    && item.incidentId === (incidentId ?? run?.incidentId))

  useEffect(() => {
    const target = recovered ?? id
    if ((requested === null || recovered) && target && target !== requested && isUuid(target)) {
      const next = new URLSearchParams(params)
      next.set('run', target)
      if (recovered) next.delete('evidence')
      setParams(next, { replace: true })
    }
  }, [id, recovered, requested, params, setParams])

  function choose(value: string, changeStatus = false) {
    const next = new URLSearchParams(params)
    next.delete('run')
    next.delete('evidence')
    if (changeStatus && !value) next.delete('status')
    else next.set(changeStatus ? 'status' : 'run', value)
    setMessage('')
    setParams(next)
  }

  async function submit(intent: Intent) {
    if (pending) return
    setMessage('')
    try {
      const result = await execute('submit', (signal) => api.submit(intent, signal))
      if (!result) return
      setUncertain(undefined)
      setNote('')
      const next = new URLSearchParams(params)
      next.set('run', result.id)
      next.delete('evidence')
      if (!incidentId) next.delete('status')
      setParams(next)
      list.refresh()
    } catch (error) {
      list.refresh()
      const unknown = !(error instanceof HttpError) || error.kind !== 'http' || (error.status ?? 500) >= 500
      setUncertain(unknown ? { intent, known: new Set(list.items.map((item) => item.id)) } : undefined)
      setMessage(describeHttpError(error, unknown ? 'Outcome unknown. Check the attempt list before repeating.'
        : error.status === 409 ? 'Investigation conflict. Check the latest attempt.' : undefined))
      if (!unknown) status.reload()
    }
  }

  async function cancel(value: string) {
    try {
      const ack = await execute('cancel', (signal) => api.cancel(value, signal))
      if (!ack) return
      setMessage('')
      setCanceling(value)
    } catch (error) {
      setMessage(describeHttpError(error))
    }
    status.reload()
    list.refresh()
  }

  return <div className="backend-runs">
    <div className="run-hero">
      {!incidentId && <>
        <h1 className="page-title">Live investigations</h1>
        <Select label="Run status" disabled={busy} value={filter} onChange={(event) => choose(event.target.value, true)}>
          <option value="">All statuses</option>
          {statuses.map((value) => <option key={value}>{value}</option>)}
        </Select>
      </>}
      <span className="run-description" role="status">{connection}</span>
      <Button disabled={!!pending} onClick={() => { list.refresh(); status.reload() }}>Refresh attempts</Button>
    </div>
    {message && <div role="alert" className="project-body">{message}</div>}
    {uncertain && canRun && <Button disabled={!!pending || list.loading || !!list.error}
      onClick={() => void submit(uncertain.intent)}>Repeat request</Button>}
    <div className="run-grid">
      <Panel title="Investigation attempts">
        {list.loading && <LoadingState title="Loading attempts…" />}
        {!!list.error && <ErrorState title="Attempts unavailable" description={describeHttpError(list.error)} />}
        {!list.loading && !list.error && !list.items.length && <EmptyState title={list.more
          ? 'No attempts in this environment on this page' : 'No attempts'} />}
        <ul className="run-list">{list.items.map((row) => {
          const item = run?.id === row.id ? run : row
          return <li key={item.id}>
            <button type="button" className="run-select" aria-pressed={id === item.id} disabled={!!pending}
              onClick={() => choose(item.id)}>
              <span className="run-select__top">Attempt {item.attempt} · {item.status}</span>
              <span className="run-select__service">{item.id}</span>
              <span className="run-select__meta">{date(item.created)}</span>
            </button>
          </li>
        })}</ul>
        {list.more && <Button onClick={list.more}>More attempts</Button>}
      </Panel>
      <Panel title={run ? 'Attempt ' + run.attempt : 'Investigation'}>
        {(requested !== null && !isUuid(requested)) ? <ErrorState title="Invalid investigation UUID" />
          : mismatch ? <ErrorState title="Attempt incident mismatch" />
          : status.error ? <ErrorState title="Attempt unavailable" description={describeHttpError(status.error)} />
          : status.loading ? <LoadingState title="Loading attempt…" />
          : run ? <RunDetails run={run} /> : <EmptyState title="No attempt selected" />}
        {cancelRequested && <p role="status" className="project-body">Cancellation requested</p>}
        {canRun && <div className="project-body">
          {incidentId && !resolved && !hasActive && !list.error && !list.loading && (!id || terminal) &&
            <form className="incident-buttons" onSubmit={(event) => {
              event.preventDefault()
              if (!busy) void submit({ incidentId, note, key: crypto.randomUUID() })
            }}>
              <TextInput label="Context note" maxLength={2000} value={note} disabled={busy}
                onChange={(event) => setNote(event.target.value)} />
              <Button type="submit" variant="primary" disabled={busy}>Start investigation</Button>
            </form>}
          {active && <Button disabled={!!pending || cancelRequested} onClick={() => void cancel(run.id)}>Cancel investigation</Button>}
          {terminal && !resolved && !hasActive && !list.loading && !list.error && <Button disabled={busy} onClick={() =>
            void submit({ key: crypto.randomUUID(), incidentId: run.incidentId, parent: run.id })}>Retry investigation</Button>}
        </div>}
      </Panel>
    </div>
    {run && connection !== 'Live access denied' && access.permissions.has('report.read') && <RunHistory key={run.id} id={run.id}
      incidentId={run.incidentId} reload={status.reload} reloadIncident={reloadIncident} />}
  </div>
}
