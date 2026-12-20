import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useProjectRefresh } from '../../app/RealtimeScope'
import { paths } from '../../app/navigation'
import { describeHttpError } from '../../services/http/errors'
import { severities } from '../../services/incidentsApi'
import { useCursor } from '../../services/useCursor'
import { useResource } from '../../services/useResource'
import { SeverityBadge } from '../../shared/ui/badges'
import { Button, Select, TextInput } from '../../shared/ui/controls'
import { DataTable, EmptyState, ErrorState, LoadingState, MetricCard, Panel } from '../../shared/ui/surfaces'
import { IncidentEditor } from './IncidentEditor'
import { useCatalog, useIncidents, type Catalog } from './useIncidents'
import './backend.css'

export function CatalogState({ catalog }: { catalog: Catalog }) {
  if (catalog.error) return <div role="alert">{describeHttpError(catalog.error)}
    <Button onClick={catalog.reload}>Retry services</Button></div>
  if (catalog.loading) return <span role="status">Loading services…</span>
  return catalog.more && <Button onClick={catalog.more}>More services</Button>
}

function Filters({ catalog, overview, filters }: { catalog: Catalog; overview: boolean; filters: string }) {
  const { searchScope } = useIncidents()
  const [, setParams] = useSearchParams()
  const values = new URLSearchParams(filters)
  const [message, setMessage] = useState('')
  const service = values.get('service_id')
  return <form className="incident-controls" onSubmit={(event) => {
    event.preventDefault()
    const next = new URLSearchParams(searchScope)
    for (const [key, field] of new FormData(event.currentTarget)) {
      const value = String(field).trim()
      if (value) next.set(key, key === 'from' || key === 'to' ? new Date(value + 'Z').toISOString() : value)
    }
    const start = next.get('from')
    const end = next.get('to')
    if (start && end && start >= end) return setMessage('End must be after start.')
    setMessage('')
    setParams(next)
  }}>
    {!overview && <>
      <TextInput name="search" label="Search" defaultValue={values.get('search') ?? ''} />
      <Select label="Service" name="service_id" defaultValue={service ?? ''}>
        <option value="">All services</option>
        {service && !catalog.items.some((item) => item.id === service) && <option value={service}>{service}</option>}
        {catalog.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
      <Select label="Severity" name="severity" defaultValue={values.get('severity') ?? ''}>
        <option value="">All severities</option>
        {severities.map((level) => <option key={level}>{level}</option>)}
      </Select>
      <Select label="Status" name="status" defaultValue={values.get('status') ?? ''}>
        <option value="">All statuses</option>
        <option value="open">Open</option>
        <option value="investigating">Investigating</option>
        <option value="awaiting_review">Awaiting review</option>
        <option value="resolved">Resolved</option>
      </Select>
      <Select label="Sort by" name="sort" defaultValue={values.get('sort') ?? ''}>
        <option value="">Newest first</option>
        {['detected_at_desc', '-detected_at', 'detected_at'].includes(values.get('sort') ?? '') &&
          <option value={values.get('sort')!}>{values.get('sort') === 'detected_at' ? 'Oldest first' : 'Newest first'}</option>}
        <option value="detected_at_asc">Oldest first</option>
        <option value="severity">Severity</option>
      </Select>
    </>}
    {['from', 'to'].map((key) => <TextInput type="datetime-local" key={key} name={key}
      label={key === 'from' ? 'From (UTC)' : 'To (UTC)'} defaultValue={values.get(key)?.slice(0, 16)} />)}
    <div className="incident-buttons">
      <Button type="submit">Apply filters</Button>
      <Button onClick={(event) => {
        event.currentTarget.form?.reset()
        setMessage('')
        setParams(new URLSearchParams(searchScope))
      }}>Reset</Button>
    </div>
    {message && <span role="alert">{message}</span>}
  </form>
}

function Metrics({ filters }: { filters: string }) {
  const { api, date, zone } = useIncidents()
  const result = useResource(useCallback((signal: AbortSignal) => api.overview(filters, signal), [api, filters]))
  const data = result.data
  if (result.error) return <ErrorState title="Metrics unavailable" description={describeHttpError(result.error)}
    action={<Button onClick={result.reload}>Retry metrics</Button>} />
  if (!data) return <LoadingState title="Loading metrics…" />
  return <section aria-label="Operational metrics">
    <div className="overview-kpis">
      <MetricCard label="Open incidents" value={String(data.open)} hint={data.critical + ' critical'} tone="danger" />
      <MetricCard label="Active investigations" value={String(data.active)} />
      <MetricCard label="Resolved · 24h" value={String(data.resolved)} />
      <MetricCard label="Healthy services" value={data.healthy + ' / ' + data.total} />
    </div>
    <p className="overview-description">Generated {date(data.generatedAt)} {zone}</p>
  </section>
}

export function IncidentList({ overview = false }: { overview?: boolean }) {
  const { api, manage, searchScope, date, zone } = useIncidents()
  const catalog = useCatalog()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [revision, setRevision] = useState(0)
  const query = new URLSearchParams()
  for (const key of overview ? ['from', 'to'] : ['search', 'severity', 'status', 'sort', 'service_id', 'from', 'to']) {
    const value = params.get(key)
    if (!value) continue
    if (key === 'from' || key === 'to') {
      if (/(Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value))) query.set(key, new Date(value).toISOString())
    } else query.set(key, value)
  }
  const filters = query.toString()
  const list = useCursor(useCallback((cursor, signal) =>
    api.list(filters, overview ? 5 : 20, cursor, signal), [api, filters, overview]))
  useProjectRefresh(() => {
    if (!list.loading && !list.appending) list.refresh()
    if (overview) setRevision((value) => value + 1)
  })
  const names = new Map(catalog.items.map((item) => [item.id, item.name]))
  const detail = (id: string) => paths.incidents + '/' + id + searchScope

  return <div className="live-incidents">
    <div className="registry-heading">
      <h1 className="page-title">{overview ? 'Service observability' : 'Incidents'}</h1>
      <div className="incident-buttons">
        <Button onClick={() => { list.refresh(); setRevision((value) => value + 1) }}>Refresh</Button>
        {!overview && manage && !creating && <Button variant="primary" onClick={() => setCreating(true)}>New incident</Button>}
      </div>
    </div>
    {creating && manage && <IncidentEditor catalog={catalog} close={() => setCreating(false)}
      saved={(item) => navigate(detail(item.id))} reconcile={list.refresh} />}
    <Panel><Filters key={filters} filters={filters} catalog={catalog} overview={overview} /></Panel>
    {overview && <Metrics key={revision} filters={filters} />}
    <Panel title={overview ? 'Recent incidents' : 'Incident registry'} meta={zone}>
      {!!list.items.length && <DataTable label="Incidents">
        <thead><tr><th>Title / ID</th><th>Services</th><th>Severity</th><th>Status</th><th>Detected</th></tr></thead>
        <tbody>{list.items.map((row) => <tr key={row.id}>
          <td><Link className="text-link" to={detail(row.id)}>{row.title}</Link><small>{row.id}</small></td>
          <td>{row.services.map((id) => names.get(id) ?? id).join(', ') || '—'}</td>
          <td><SeverityBadge severity={row.severity} /></td>
          <td><span className="badge badge--neutral">{row.status.replaceAll('_', ' ')}</span></td><td>{date(row.detectedAt)}</td>
        </tr>)}</tbody>
      </DataTable>}
      {list.loading && !list.appending && <LoadingState title="Loading incidents…" />}
      {!!list.error && <ErrorState title="Incidents unavailable" description={describeHttpError(list.error)}
        action={<Button onClick={list.reload}>Retry incidents</Button>} />}
      {!list.loading && !list.error && !list.items.length && <EmptyState title={filters ? 'No matching incidents' : 'No incidents'} />}
      <div className="incident-buttons incident-footer">
        <CatalogState catalog={catalog} />
        {overview ? <Link className="text-link" to={paths.incidents + searchScope + (filters && '&' + filters)}>All incidents</Link>
          : (list.more || list.appending) && <Button disabled={list.appending} onClick={list.more}>Load more</Button>}
      </div>
    </Panel>
  </div>
}
