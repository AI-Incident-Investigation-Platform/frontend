import { useCallback, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useScope } from '../../app/useScope'
import { useRealtime } from '../../app/RealtimeScope'
import { useRunStatus } from '../../features/run-viewer/useRunStatus'
import { isUuid } from '../../services/http/decode'
import { describeHttpError } from '../../services/http/errors'
import { createInvestigationsApi, finalStatuses, type Run } from '../../services/investigationsApi'
import { createReportsApi, type ReportsApi } from '../../services/reportsApi'
import { useCursor } from '../../services/useCursor'
import { useResource } from '../../services/useResource'
import { Button } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import { Reviews } from './IncidentDecisions'

function References({ ids }: { ids: string[] }) {
  const [params] = useSearchParams()
  return <div className="incident-buttons">{ids.map((id) => {
    const next = new URLSearchParams(params)
    next.set('tab', 'evidence')
    next.set('evidence', id)
    return <Link key={id} className="text-link" to={'?' + next}>Evidence {id}</Link>
  })}</div>
}

function Hypotheses({ api }: { api: ReportsApi }) {
  const list = useResource(api.hypotheses)
  const { date, zone } = useScope()
  if (list.error) return <ErrorState title="Hypotheses unavailable" description={describeHttpError(list.error)}
    action={<Button onClick={list.reload}>Retry hypotheses</Button>} />
  if (!list.data) return <LoadingState title="Loading hypotheses…" />
  if (!list.data.items.length) return <EmptyState title="No hypotheses" />
  return <Panel title="Hypotheses">
    {list.data.items.map((row) => <article className="project-body" key={row.id}>
      <strong>{row.title} · {row.status}</strong>
      <span>{row.id} · {date(row.at)} {zone} · Confidence {row.confidence}</span>
      <span>{row.explanation}</span>
      <References ids={row.references} />
    </article>)}
  </Panel>
}

function safeLink(value: string | null) {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && url.origin === location.origin && !url.username && !url.password) return url.href
  } catch { return }
}

function EvidenceDetail({ api, id }: { api: ReportsApi; id: string }) {
  const { date, zone } = useScope()
  const result = useResource(useCallback((signal: AbortSignal) => api.item(id, signal), [api, id]))
  const row = result.data
  if (result.error) return <ErrorState title="Evidence unavailable" description={describeHttpError(result.error)}
    action={<Button onClick={result.reload}>Retry evidence</Button>} />
  if (!row) return <LoadingState title="Checking evidence…" />
  const url = safeLink(row.url)
  return <Panel title="Evidence details" meta={row.source}>
    <div className="project-body">
      <strong>{row.title}</strong>
      <span>{row.id} · {row.sourceId ?? 'Source ID unavailable'}</span>
      <span>{row.summary}</span>
      <span>Collected {date(row.collected)} {zone}</span>
      <span>{row.observed ? 'Observed ' + date(row.observed) + ' ' + zone : 'Observation time unavailable'}</span>
      {row.services.length > 0 && <span>Services · {row.services.join(', ')}</span>}
      {row.hypotheses.length > 0 && <span>Hypotheses · {row.hypotheses.join(', ')}</span>}
      {row.note && <span>{row.note}</span>}
      {url ? <a className="text-link" rel="noreferrer" target="_blank" href={url}>Open source</a> : <span>Source link unavailable</span>}
      {row.excerpt ? <details className="detail-excerpt"><summary>Source excerpt</summary>
        <pre tabIndex={0}>{row.excerpt}</pre></details> : <span>No excerpt available</span>}
    </div>
  </Panel>
}

function Evidence({ api }: { api: ReportsApi }) {
  const [params] = useSearchParams()
  const selected = params.get('evidence')
  const rows = useCursor(api.evidence)
  return <div className={selected ? 'detail-columns detail-evidence-columns' : undefined}>
    <Panel title="Evidence">
      {rows.items.map((item) => <article className="project-body" key={item.id}>
        <strong>{item.source} · {item.title}</strong>
        <span>{item.summary}</span>
        <References ids={[item.id]} />
      </article>)}
      {rows.error ? <ErrorState title="Evidence unavailable" description={describeHttpError(rows.error)}
        action={<Button onClick={rows.reload}>Retry list</Button>} />
        : rows.loading ? <LoadingState title="Loading evidence…" />
        : !rows.items.length && <EmptyState title="No evidence collected" />}
      {rows.more && <Button onClick={rows.more}>More evidence</Button>}
    </Panel>
    {selected !== null && (isUuid(selected) ? <EvidenceDetail api={api} id={selected} />
      : <ErrorState title="Incomplete evidence link" />)}
  </div>
}

function OriginalReport({ api }: { api: ReportsApi }) {
  const { date, zone } = useScope()
  const result = useResource(api.report)
  const report = result.data
  if (result.error) return <ErrorState title="Report unavailable" description={describeHttpError(result.error)}
    action={<Button onClick={result.reload}>Refresh report</Button>} />
  if (report === null) return <EmptyState title="No report available" action={<Button onClick={result.reload}>Refresh report</Button>} />
  if (!report) return <LoadingState title="Waiting for report…" />
  return <Panel title="Original RCA" meta={report.outcome}>
    <div className="project-body">
      <strong>{report.summary}</strong>
      <span>{date(report.at)} {zone} · Confidence {report.confidence}</span>
      <span>Root cause · {report.cause ?? 'Undetermined'}</span>
      <References ids={report.references} />
      {Object.entries(report.sections).map(([name, items]) => items.length > 0 && <section key={name}>
        <strong>{name}</strong>
        <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </section>)}
    </div>
  </Panel>
}

type Props = { incident: string; tab: string; refresh: () => void }

function Materials({ run, tab, refresh, reloadRun }: Omit<Props, 'incident'> & { run: Run; reloadRun: () => void }) {
  const { http, access } = useScope()
  const { live } = useRealtime()
  const api = useMemo(() => createReportsApi(http, run.incidentId, run.id), [http, run.id, run.incidentId])
  const read = access.permissions.has('report.read')
  const terminal = finalStatuses.includes(run.status)
  useEffect(() => {
    if (!read || terminal) return
    return live.subscribe({ topic: 'investigation', investigation_id: run.id }, (event) => {
      if (event.incident_id === run.incidentId && finalStatuses.some((s) => event.type === 'investigation.' + s)) {
        reloadRun()
        refresh()
      }
    })
  }, [live, read, terminal, run.id, run.incidentId, reloadRun, refresh])
  return <div className="live-incidents">
    <strong>Attempt {run.attempt} · {run.status} · {run.id}</strong>
    {read && tab === 'hypotheses' && <Hypotheses api={api} />}
    {read && tab === 'evidence' && <Evidence api={api} />}
    {tab === 'rca' && (!terminal ? <EmptyState title="Investigation has not finished" /> : <>
      {read && <OriginalReport api={api} />}
      {(read || access.permissions.has('review.write')) && <Reviews api={api} run={run.id} refresh={refresh} />}
    </>)}
  </div>
}

export function ReportPanels({ incident, tab, refresh }: Props) {
  const { http, project, environment } = useScope()
  const [params, setParams] = useSearchParams()
  const id = params.get('run')
  const api = useMemo(() => createInvestigationsApi(http, project.id, environment.id), [http, project.id, environment.id])
  const load = useCallback((signal: AbortSignal) => api.byIncident(incident, signal), [api, incident])
  const attempts = useResource(id === null ? load : null)
  const latest = attempts.data?.items[0]?.id
  useEffect(() => {
    if (!latest || id !== null) return
    const next = new URLSearchParams(params)
    next.set('run', latest)
    setParams(next, { replace: true })
  }, [latest, id, params, setParams])
  const status = useRunStatus(api, isUuid(id) ? id : undefined, incident)
  if (id !== null && !isUuid(id)) return <ErrorState title="Invalid investigation UUID" />
  if (attempts.error || status.error) return <ErrorState title="Attempt unavailable"
    description={describeHttpError(attempts.error || status.error)}
    action={<Button onClick={id === null ? attempts.reload : status.reload} disabled={id !== null && status.refreshing}>Refresh attempt</Button>} />
  if (!id && attempts.data && !latest) return <EmptyState title="No investigation attempts" />
  if (!status.data) return <LoadingState title="Checking investigation…" />
  return <Materials key={status.data.id + status.data.status} run={status.data} reloadRun={status.reload} tab={tab} refresh={refresh} />
}
