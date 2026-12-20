import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { paths } from '../../app/navigation'
import { useScope } from '../../app/useScope'
import { isUuid } from '../../services/http/decode'
import { describeHttpError } from '../../services/http/errors'
import type { Health, MonitoredService, Topology } from '../../services/projects/catalogApi'
import { createProjectsApi, type ProjectsApi } from '../../services/projects/projectsApi'
import { uncertainOutcome, useCatalogMutation, useCatalogPage, useScopedServiceNames } from '../../services/projects/useCatalogPage'
import { useResource } from '../../services/useResource'
import { Button, Select, TextInput } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import { CatalogPager, Deployments } from './Deployments'
import './service-map.css'

function healthTone(status: string) {
  return ['healthy', 'degraded', 'critical'].includes(status) ? status : 'unknown'
}
function healthText(status: string) {
  switch (status) {
    case 'healthy': return 'Healthy'
    case 'degraded': return 'Degraded'
    case 'critical': return 'Critical'
    case 'unknown': return 'Unknown'
    default: return 'Unknown (' + status + ')'
  }
}
const columns = 3, columnWidth = 220, rowHeight = 120
const cardWidth = 176, cardHeight = 56
type MapPoint = [number, number]

function reserveLane(lanes: Map<number, number>, center: number) {
  const index = lanes.get(center) ?? 0
  lanes.set(center, index + 1)
  return () => {
    const count = lanes.get(center) ?? 1
    return center + (index - (count - 1) / 2) * Math.min(7, 22 / count)
  }
}

function topologyPath([sx, sy]: MapPoint, [tx, ty]: MapPoint, rowLanes: Map<number, number>, columnLanes: Map<number, number>) {
  const horizontal = Math.sign(tx - sx)
  const vertical = Math.sign(ty - sy)
  const arrowGap = 3
  if (!vertical) {
    if (Math.abs(tx - sx) === columnWidth) {
      return () => 'M ' + (sx + horizontal * cardWidth / 2) + ' ' + (sy + horizontal * 6)
        + ' H ' + (tx - horizontal * (cardWidth / 2 + arrowGap))
    }
    const side = -horizontal
    const laneY = sy + side * (rowHeight / 2 - 20)
    return () => 'M ' + sx + ' ' + (sy + side * cardHeight / 2) + ' V ' + laneY + ' H ' + tx
      + ' V ' + (ty + side * (cardHeight / 2 + arrowGap))
  }

  // Keep the entry and exit ports separate even where both use the same corridor.
  const sourceX = sx + vertical * 12 + horizontal * 3
  const targetX = tx + vertical * 4 - horizontal * 3
  const sourceY = sy + vertical * cardHeight / 2
  const targetY = ty - vertical * (cardHeight / 2 + arrowGap)
  const outY = sy + vertical * rowHeight / 2
  const inY = ty - vertical * rowHeight / 2
  const exit = reserveLane(rowLanes, outY)
  const entry = outY === inY ? exit : reserveLane(rowLanes, inY)
  const gap = Math.min(Math.floor(Math.min(sx, tx) / columnWidth) + 1, columns - 1)
  const laneX = outY === inY ? null : reserveLane(columnLanes, gap * columnWidth)
  return () => {
    const bend = laneX ? ' H ' + laneX() + ' V ' + entry() : ''
    return 'M ' + sourceX + ' ' + sourceY + ' V ' + exit() + bend + ' H ' + targetX + ' V ' + targetY
  }
}

function TopologyMap({ topology, names, selected, select }: {
  topology: Topology; names: ReadonlyMap<string, string>; selected: string | null; select: (id: string) => void
}) {
  const marker = useId()
  const { nodes, edges } = topology
  const width = columns * columnWidth
  const height = Math.ceil(nodes.length / columns) * rowHeight
  const { positions, edgePaths } = useMemo(() => {
    const positions = new Map<string, MapPoint>(nodes.map(({ id }, index) => [id,
      [(index % columns + .5) * columnWidth, (Math.floor(index / columns) + .5) * rowHeight]]))
    const rowLanes = new Map<number, number>(), columnLanes = new Map<number, number>()
    const routes = edges.map(({ from, to }) => {
      const start = positions.get(from), end = positions.get(to)
      return start && end ? topologyPath(start, end, rowLanes, columnLanes) : null
    })
    return { positions, edgePaths: routes.map((route) => route?.()) }
  }, [nodes, edges])
  if (!nodes.length) return <EmptyState title="No topology nodes in this environment" />
  return <>
    <div className="map-viewport" tabIndex={0} role="region" aria-label="Service dependency topology">
      <div className="map-canvas catalog-map-canvas" style={{ aspectRatio: width + ' / ' + height }}>
        <svg viewBox={'0 0 ' + width + ' ' + height} aria-hidden="true">
          <defs><marker id={marker} viewBox="0 0 8 8" markerWidth="6" markerHeight="6" refX="8" refY="4" orient="auto">
            <path d="M 0 0 L 8 4 L 0 8" fill="none" stroke="context-stroke" />
          </marker></defs>
          {edges.map(({ from, to, source }, index) => {
            const d = edgePaths[index]
            if (!d) return null
            return <path key={from + ':' + to + ':' + index} d={d} markerEnd={'url(#' + marker + ')'}
              className={'map-edge' + (selected === from || selected === to ? ' map-edge--selected' : '')}><title>{source}</title></path>
          })}
        </svg>
        {nodes.map(({ id, status }) => {
          const point = positions.get(id)
          if (!point) return null
          const label = names.get(id) ?? id
          return <Button key={id} className={'map-node map-health--' + healthTone(status)} aria-pressed={selected === id}
            title={label} onClick={() => select(id)} style={{
              left: point[0] / width * 100 + '%', top: point[1] / height * 100 + '%',
              width: cardWidth / width * 100 + '%', height: cardHeight / height * 100 + '%',
            }}>
            <strong>{label}</strong><small>{healthText(status)}</small>
          </Button>
        })}
      </div>
    </div>
    {!!edges.length && <details className="catalog-content"><summary>Observed connections ({edges.length})</summary>
      <ul className="catalog-links">{edges.map(({ from, to, source }, index) =>
        <li key={from + ':' + to + ':' + index}>{names.get(from) ?? from} → {names.get(to) ?? to} · {source}</li>)}</ul>
    </details>}
  </>
}
function HealthFacts({ value }: { value: Health }) {
  const { date, zone } = useScope()
  return <>
    <p><span className={'map-health-label map-health--' + healthTone(value.status)}>{healthText(value.status)}</span></p>
    <dl className="catalog-facts">
      <div><dt>Error rate</dt><dd>{value.errorRate === null ? '—' : value.errorRate + '%'}</dd></div>
      <div><dt>P95 latency</dt><dd>{value.latency === null ? '—' : value.latency + ' ms'}</dd></div>
      <div><dt>Health updated</dt><dd><time dateTime={value.updatedAt}>{date(value.updatedAt)} {zone}</time></dd></div>
    </dl>
  </>
}
type Dependency = { from: string; to: string; kind: string }

function DependencyEditor({ api, serviceId, neighbors, names, reload, close }: {
  api: ProjectsApi; serviceId: string; neighbors: Dependency[]; names: ReadonlyMap<string, string>; reload: () => void; close: () => void
}) {
  const { project: { id: projectId }, environment: { id: environmentId } } = useScope()
  const [target, setTarget] = useState('')
  const [kind, setKind] = useState('calls')
  const [status, setStatus] = useState('')
  const mutation = useCatalogMutation()
  const available = [...names.entries()].filter(([id]) => id !== serviceId)
  const outbound = new Map<string, string[]>()
  for (const edge of neighbors) {
    if (edge.from === serviceId && names.has(edge.to) && edge.to !== serviceId) {
      outbound.set(edge.to, [...outbound.get(edge.to) ?? [], edge.kind])
    }
  }
  function change(to: string, method: 'PUT' | 'DELETE') {
    if (to === serviceId || !names.has(to) || (method === 'DELETE' && !outbound.has(to))) return
    const trimmed = kind.trim()
    if (method === 'PUT' && (!trimmed || trimmed.length > 32 || outbound.get(to)?.includes(trimmed))) return
    setStatus('')
    void mutation.run((signal) => api.changeDependency({ projectId, environmentId }, serviceId, to, method, trimmed, signal), () => {
      reload()
      setStatus(method === 'PUT' ? 'Dependency saved.' : 'Dependency removed.')
      setTarget('')
    }, (error) => { if (uncertainOutcome(error)) reload() })
  }

  return <section aria-label="Manage dependencies" className="catalog-editor" onKeyDown={(event) => {
    if (event.key === 'Escape' && !mutation.pending) { event.preventDefault(); close() }
  }}>
    <h3>Manage dependencies</h3>
    <p>Changes apply to configured dependencies. The map shows observed connections.</p>
    <form className="catalog-form" onSubmit={(event) => {
      event.preventDefault()
      change(target, 'PUT')
    }}>
      <Select label="Target service" autoFocus value={names.has(target) ? target : ''} disabled={mutation.pending}
        onChange={(event) => setTarget(event.currentTarget.value)}>
        <option value="">Select a service in this environment</option>
        {available.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </Select>
      <TextInput label="Dependency kind" value={kind} maxLength={32} required disabled={mutation.pending}
        onChange={(event) => setKind(event.currentTarget.value)} />
      <Button type="submit" disabled={!names.has(target) || mutation.pending || !!outbound.get(target)?.includes(kind.trim())}>Add dependency</Button>
    </form>
    <ul className="catalog-links">{[...outbound].map(([to, kinds]) => <li key={to}>
      <span>{names.get(to)} · {kinds.join(', ')}</span>
      <Button disabled={mutation.pending} onClick={() => change(to, 'DELETE')}>Remove dependency to {names.get(to)}</Button>
    </li>)}</ul>
    {!!mutation.error && <p role="alert">{describeHttpError(mutation.error)}</p>}
    {status && <p role="status">{status}</p>}
    <div><Button onClick={close} disabled={mutation.pending}>Close dependency editor</Button></div>
  </section>
}
function SelectedService({ api, id, details, names: catalogNames, members, reloadTopology }: {
  api: ProjectsApi; id: string; details: ReturnType<typeof useResource<MonitoredService>>
  names: ReadonlyMap<string, string>; members: readonly string[]; reloadTopology: () => void
}) {
  const { project: { id: projectId }, environment: { id: environmentId }, searchScope, access } = useScope()
  const [editing, setEditing] = useState(false)
  const manage = useRef<HTMLButtonElement>(null)
  // Only request unscoped health and dependencies after verifying the service's environment.
  const healthResult = useResource(useCallback((signal: AbortSignal) => details.data ? api.health(id, signal) : Promise.resolve(null),
    [api, details.data, id]))
  const dependencyResult = useResource(useCallback((signal: AbortSignal) =>
    details.data ? api.dependencies(id, signal) : Promise.resolve(null), [api, details.data, id]), true)
  const allowed = access.permissions.has('project.manage')
  const remoteIds = (dependencyResult.data ?? []).map(({ from, to }) => from === id ? to : from)
  const { names: verifiedNames, resolving } = useScopedServiceNames(api, projectId, environmentId, remoteIds, catalogNames)
  const names = new Map(verifiedNames)
  // A scoped topology verifies membership, not the name of its nodes.
  for (const member of members) if (!names.has(member)) names.set(member, member)
  const neighbors = dependencyResult.data?.filter((edge) => names.has(edge.from === id ? edge.to : edge.from))
  const unresolved = (dependencyResult.data?.length ?? 0) - (neighbors?.length ?? 0)
  return <Panel title="Selected service details" className="map-details">
    {details.loading ? <LoadingState title="Loading service…" />
      : details.error ? <ErrorState title="Service unavailable" description={describeHttpError(details.error)}
        action={<Button onClick={details.reload}>Retry service</Button>} />
      : details.data && <div className="catalog-content">
        <h3>{details.data.name}</h3>
        <p><code>{id}</code></p>
        {details.data.description && <p>{details.data.description}</p>}
        <dl className="catalog-facts">
          {!!details.data.external_names.length && <div><dt>External names</dt><dd>{details.data.external_names.join(', ')}</dd></div>}
          {details.data.repository_url && <div><dt>Repository URL</dt><dd><code>{details.data.repository_url}</code></dd></div>}
          {details.data.health_url && <div><dt>Health URL</dt><dd><code>{details.data.health_url}</code></dd></div>}
        </dl>
        {healthResult.loading ? <LoadingState title="Loading health…" />
          : healthResult.error ? <ErrorState title="Health unavailable" description={describeHttpError(healthResult.error)}
            action={<Button onClick={healthResult.reload}>Retry health</Button>} />
          : healthResult.data && <HealthFacts value={healthResult.data} />}
        <h3>Configured dependencies in this environment</h3>
        {dependencyResult.loading ? <LoadingState title="Loading dependencies…" />
          : dependencyResult.error ? <ErrorState title="Dependencies unavailable" description={describeHttpError(dependencyResult.error)}
            action={<Button onClick={dependencyResult.reload}>Retry dependencies</Button>} />
          : neighbors?.length ? <ul className="catalog-links">{neighbors.map(({ from, to, kind }) =>
            <li key={from + ':' + to + ':' + kind}>{from === id ? 'Calls ' : 'Called by '}
              {names.get(from === id ? to : from)} · {kind}</li>)}</ul> : !unresolved && <p>No configured connections in this environment.</p>}
        {!!unresolved && <p role="status">{resolving ? 'Verifying additional connections…'
          : unresolved + ' connection(s) not shown because the other service could not be verified in this environment.'}</p>}
        <div className="catalog-actions">
          <Link className="text-link" to={paths.serviceMap + searchScope + '&tab=deployments&service_id=' + id}>View service deployments</Link>
          <Link className="text-link" to={paths.logsMetrics + searchScope + '&service_id=' + id}>Service in Explorer</Link>
          {allowed && !!dependencyResult.data && <Button ref={manage} aria-expanded={editing} disabled={editing}
            onClick={() => setEditing(true)}>Manage dependencies</Button>}
        </div>
        {allowed && editing && !!dependencyResult.data && <fieldset className="catalog-fieldset" disabled={dependencyResult.refreshing}>
          <DependencyEditor api={api} serviceId={id} neighbors={neighbors ?? []} names={names} close={() => {
            setEditing(false)
            requestAnimationFrame(() => manage.current?.focus())
          }} reload={() => {
            reloadTopology()
            dependencyResult.reload()
            healthResult.reload()
          }} />
        </fieldset>}
      </div>}
  </Panel>
}
export function BackendServiceMap() {
  const { http, project: { id: projectId }, environment: { id: environmentId, name: environment },
    access, searchScope, date, zone } = useScope()
  const [params, setParams] = useSearchParams()
  const api = useMemo(() => createProjectsApi(http), [http])
  const catalog = useCatalogPage(api, projectId, environmentId)
  const serviceId = params.get('service_id')?.toLowerCase() ?? null
  const detail = params.get('deployment_id')?.toLowerCase() ?? null
  const deployments = params.get('tab') === 'deployments' || detail !== null
  const getTopology = useCallback((signal: AbortSignal) =>
    api.topology({ projectId, environmentId }, signal), [api, projectId, environmentId])
  const topology = useResource(deployments ? null : getTopology, true)
  const loadSelected = useCallback((signal: AbortSignal) => api.service({ projectId, environmentId }, serviceId ?? '', signal),
    [api, projectId, environmentId, serviceId])
  const selected = useResource(!deployments && isUuid(serviceId) ? loadSelected : null)
  const nodeIds = (topology.data?.nodes ?? []).map(({ id }) => id)
  const names = new Map(catalog.labels)
  if (selected.data) names.set(selected.data.id, selected.data.name)

  function setView(view: 'map' | 'deployments', id?: string) {
    const next = new URLSearchParams(searchScope)
    if (view === 'deployments') next.set('tab', 'deployments')
    if (id) next.set('service_id', id)
    setParams(next, { preventScrollReset: true })
  }
  return <div className="service-map-page catalog-page">
    <div className="map-hero telemetry-hero">
      <div><h1 className="page-title">Service map</h1><p>Service catalog, dependency topology and deployments · {environment}</p></div>
      <div className="catalog-actions" aria-label="Service map view">
        <Button aria-pressed={!deployments} onClick={() => setView('map')}>Topology and catalog</Button>
        <Button aria-pressed={deployments} onClick={() => setView('deployments')}>Deployments</Button>
      </div>
    </div>
    {deployments ? <Deployments key={serviceId ?? ''} api={api} serviceId={serviceId} detailId={detail} names={names} catalog={catalog} /> : <>
      <Panel title="Service catalog" meta={environment}>
        {catalog.loading ? <LoadingState title="Loading service catalog…" />
          : catalog.error ? <ErrorState title="Service catalog unavailable" description={describeHttpError(catalog.error)}
            action={<Button onClick={catalog.reload}>Retry catalog</Button>} />
          : catalog.data && <div className="catalog-content">
            {catalog.data.items.length ? <ul className="catalog-links catalog-service-list">{catalog.data.items.map(({ id, name }) =>
              <li key={id}><Button onClick={() => setView('map', id)} aria-pressed={id === serviceId}>{name}</Button></li>)}</ul>
              : <p>No services in this environment.</p>}
            <CatalogPager label="catalog" page={catalog.page} pages={catalog.data.pages}
              disabled={catalog.refreshing} change={catalog.setPage} />
          </div>}
        {access.permissions.has('project.manage') && <div className="catalog-content">
          <Link className="text-link" to={paths.settings + searchScope + '#service-catalog'}>Manage catalog in Settings</Link>
        </div>}
      </Panel>
      <div className="map-panels catalog-map-panels">
        <Panel title="Service dependency map" meta={topology.data ? date(topology.data.generatedAt) + ' ' + zone : undefined}>
          {topology.loading ? <LoadingState title="Loading topology…" />
            : topology.error ? <ErrorState title="Topology unavailable" description={describeHttpError(topology.error)}
              action={<Button onClick={topology.reload}>Retry topology</Button>} />
            : topology.data && <TopologyMap topology={topology.data} names={names} selected={serviceId} select={(id) => setView('map', id)} />}
        </Panel>
        {isUuid(serviceId) ? <SelectedService key={serviceId} api={api} id={serviceId} details={selected} names={names} members={nodeIds} reloadTopology={topology.reload} />
          : <Panel title="Selected service details"><EmptyState title={serviceId ? 'Invalid service UUID' : 'Select a service'} /></Panel>}
      </div>
    </>}
  </div>
}
export function ExplorerServiceContext() {
  const [params] = useSearchParams()
  const { searchScope } = useScope()
  const serviceId = params.get('service_id')?.toLowerCase()
  if (!isUuid(serviceId)) return null
  return <div className="catalog-content">
    <p>Explorer retains the selected service. Live telemetry search is not connected in this view.</p>
    <Link className="text-link" to={paths.serviceMap + searchScope + '&service_id=' + serviceId}>Open service in catalog</Link>
  </div>
}
