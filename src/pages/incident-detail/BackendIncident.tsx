import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { paths } from '../../app/navigation'
import { isUuid } from '../../services/http/decode'
import { describeHttpError } from '../../services/http/errors'
import { useCursor } from '../../services/useCursor'
import { useResource } from '../../services/useResource'
import { SeverityBadge } from '../../shared/ui/badges'
import { Button } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import { Tabs } from '../../shared/ui/Tabs'
import { ReportPanels } from './ReportPanels'
import { StatusAction } from './IncidentDecisions'
import { BackendRuns } from '../investigations/BackendRuns'
import { IncidentEditor } from '../incidents/IncidentEditor'
import { CatalogState } from '../incidents/IncidentList'
import { useCatalog, useIncidents } from '../incidents/useIncidents'

function History({ id, panel }: { id: string; panel: 'alerts' | 'timeline' }) {
  const { api, access, date, zone, searchScope } = useIncidents()
  const full = access.permissions.has('report.read')
  const rows = useCursor(useCallback((cursor, signal) =>
    api.history(id, panel, full, cursor, signal), [api, id, panel, full]))
  return <Panel title={panel === 'alerts' ? 'Alerts' : full ? 'Timeline' : 'Technical timeline'} meta={zone}>
    {rows.items.map((row) => <article className="project-body" key={row.id}>
      <span>{date(row.at)} · {row.kind}</span>
      <strong>{row.title}</strong>
      {row.description && <span>{row.description}</span>}
      {'deploymentId' in row && row.deploymentId && <Link className="text-link"
        to={paths.serviceMap + searchScope + '&tab=deployments&deployment_id=' + row.deploymentId}>View deployment</Link>}
    </article>)}
    {rows.error ? <ErrorState title="History unavailable" description={describeHttpError(rows.error)}
      action={<Button onClick={rows.reload}>Retry history</Button>} />
      : rows.loading ? <LoadingState title="Loading history…" />
      : !rows.items.length && <EmptyState title={panel === 'alerts' ? 'No alerts' : 'No timeline events'} />}
    {rows.more && <Button onClick={rows.more}>Load more</Button>}
  </Panel>
}

function Detail({ id }: { id: string }) {
  const { api, manage, date, zone, searchScope, access } = useIncidents()
  const [params, setParams] = useSearchParams()
  const result = useResource(useCallback((signal: AbortSignal) => api.detail(id, signal), [api, id]), true)
  const catalog = useCatalog()
  const [editing, setEditing] = useState(false)
  const incident = result.data
  if (result.error) return <ErrorState title="Incident unavailable" description={describeHttpError(result.error)}
    action={<Button onClick={result.reload}>Retry incident</Button>} />
  if (!incident) return <LoadingState title="Loading incident…" />
  const names = new Map(catalog.items.map((item) => [item.id, item.name]))
  const overview = <Panel title="Incident details" meta={'Version ' + incident.version}>
    <div className="project-body">
      <div className="incident-buttons"><SeverityBadge severity={incident.severity} /> {incident.status} · {incident.source}</div>
      <span>Detected {date(incident.detectedAt)} {zone} · Updated {date(incident.updatedAt)} {zone}</span>
      {incident.resolvedAt && <span>Resolved {date(incident.resolvedAt)} {zone}</span>}
      <span>{incident.description || 'No description'}</span>
      <strong>Affected services</strong>
      {incident.services.map((service) => <Link className="text-link" key={service}
        to={paths.serviceMap + searchScope + '&service_id=' + service.toLowerCase()}>{names.get(service) ?? service}</Link>)}
      {!incident.services.length && 'No linked services'}
      <CatalogState catalog={catalog} />
    </div>
  </Panel>
  return <div className="live-incidents">
    <Link className="text-link" to={paths.incidents + searchScope}>Incidents</Link>
    <div className="registry-heading">
      <div><h1 className="page-title">{incident.title}</h1><p>{incident.id}</p></div>
      <div className="incident-buttons">
        <Button onClick={result.reload} disabled={editing}>Refresh</Button>
        {manage && !editing && <Button onClick={() => setEditing(true)}>Edit incident</Button>}
      </div>
    </div>
    {manage && !editing && <StatusAction incident={incident} refresh={result.reload} apply={result.update} refreshing={result.refreshing} />}
    {manage && editing && <IncidentEditor catalog={catalog} initial={incident} close={() => { setEditing(false); result.reload() }}
      saved={() => { setEditing(false); result.reload() }} reconcile={result.reload} />}
    <Tabs label="Incident" value={params.get('tab') ?? 'overview'} onChange={(tab) => {
      const next = new URLSearchParams(params)
      next.set('tab', tab)
      if (tab !== 'evidence') next.delete('evidence')
      setParams(next)
    }} tabs={[
      { id: 'overview', label: 'Overview', content: overview },
      { id: 'live', label: 'Live investigation', content: <BackendRuns incidentId={id} reloadIncident={result.reload} resolved={incident.status === 'resolved'} /> },
      ...(access.permissions.has('report.read') ? [
        { id: 'hypotheses', label: 'Hypotheses', content: <ReportPanels incident={id} tab="hypotheses" refresh={result.reload} /> },
        { id: 'evidence', label: 'Evidence', content: <ReportPanels incident={id} tab="evidence" refresh={result.reload} /> },
      ] : []),
      ...(access.permissions.has('report.read') || access.permissions.has('review.write') ? [
        { id: 'rca', label: 'RCA report', content: <ReportPanels incident={id} tab="rca" refresh={result.reload} /> },
      ] : []),
      { id: 'timeline', label: 'Timeline', content: <History id={id} panel="timeline" /> },
      { id: 'alerts', label: 'Alerts', content: <History id={id} panel="alerts" /> },
    ]} />
  </div>
}

export function BackendIncident() {
  const { incidentId } = useParams()
  return isUuid(incidentId) ? <Detail key={incidentId} id={incidentId} /> : <ErrorState title="Invalid incident UUID" />
}
