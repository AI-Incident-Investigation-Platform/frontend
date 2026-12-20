import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { paths } from '../../app/navigation'
import { useScope } from '../../app/useScope'
import { isUuid } from '../../services/http/decode'
import { describeHttpError } from '../../services/http/errors'
import type { ProjectsApi } from '../../services/projects/projectsApi'
import { useScopedServiceNames, type useCatalogPage } from '../../services/projects/useCatalogPage'
import { useResource } from '../../services/useResource'
import { Button, Select } from '../../shared/ui/controls'
import { DataTable, EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'

export function CatalogPager({ label, page, pages, disabled, change }: {
  label: string; page: number; pages: number; disabled?: boolean; change: (page: number) => void
}) {
  if (pages <= 1 && page <= 1) return null
  return <div className="catalog-actions" aria-label={label + ' pagination'}>
    <Button disabled={disabled || page <= 1} onClick={() => change(page - 1)}>Previous {label} page</Button>
    <span>Page {page} of {Math.max(pages, 1)}</span>
    <Button disabled={disabled || page >= pages} onClick={() => change(page + 1)}>Next {label} page</Button>
  </div>
}

export function Deployments({ api, serviceId, detailId, names, catalog }: {
  api: ProjectsApi; serviceId: string | null; detailId: string | null
  names: ReadonlyMap<string, string>; catalog: ReturnType<typeof useCatalogPage>
}) {
  const { project: { id: projectId, name: project }, environment: { id: environmentId, name: environment },
    date, zone, searchScope } = useScope()
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState('')
  const invalid = (serviceId !== null && !isUuid(serviceId)) || (detailId !== null && !isUuid(detailId))
  const loadDetail = useCallback((signal: AbortSignal) =>
    api.deployment({ projectId, environmentId }, detailId ?? '', signal, serviceId ?? undefined),
    [api, detailId, environmentId, projectId, serviceId])
  const detail = useResource(!invalid && detailId ? loadDetail : null)
  const loadService = useCallback((signal: AbortSignal) => api.service({ projectId, environmentId },
    serviceId ?? '', signal), [api, environmentId, projectId, serviceId])
  const service = useResource(!invalid && !detailId && serviceId ? loadService : null)
  const loadRows = useCallback((signal: AbortSignal) => api.deployments({ projectId, environmentId },
    page, signal, serviceId ?? (filter || undefined), !!serviceId), [api, projectId, environmentId, page, filter, serviceId])
  const list = useResource(!invalid && !detailId && (!serviceId || !!service.data) ? loadRows : null)
  const projectLink = paths.serviceMap + searchScope + '&tab=deployments'
  const base = projectLink + (serviceId && !invalid ? '&service_id=' + serviceId : '')
  const serviceIds = detail.data ? [detail.data.service] : []
  const labels = new Map(names)
  if (service.data) labels.set(service.data.id, service.data.name)
  const resolved = useScopedServiceNames(api, projectId, environmentId, catalog.loading ? [] : serviceIds, labels)
  const name = (id: string) => resolved.names.get(id) ?? id
  if (invalid) return <ErrorState title={detailId !== null ? 'Deployment not found' : 'Service not found'} description="Invalid UUID." />
  if (detailId) {
    const row = detail.data
    return <Panel title="Deployment details" meta={zone}>
      <div className="catalog-content"><Link className="text-link" to={base}>Back to deployments</Link></div>
      {detail.loading ? <LoadingState title="Loading deployment…" />
        : detail.error ? <ErrorState title="Deployment unavailable" description={describeHttpError(detail.error)}
          action={<Button onClick={detail.reload}>Retry deployment</Button>} />
        : row ? <dl className="catalog-content catalog-facts">
          <div><dt>Version</dt><dd>{row.version}</dd></div>
          <div><dt>Status</dt><dd>{row.status}</dd></div>
          <div><dt>Commit SHA</dt><dd><code>{row.commit ?? 'Not recorded'}</code></dd></div>
          <div><dt>Deployed at</dt><dd><time dateTime={row.at}>{date(row.at)} {zone}</time></dd></div>
          <div><dt>Project</dt><dd>{project}</dd></div><div><dt>Environment</dt><dd>{environment}</dd></div>
          <div><dt>Service</dt><dd>{name(row.service)}</dd></div><div><dt>Source</dt><dd>{row.source}</dd></div>
          {row.sourceUrl && <div><dt>Source URL</dt><dd><code>{row.sourceUrl}</code></dd></div>}
        </dl> : <ErrorState title="Deployment not found" description="HTTP 404. This deployment is not available in the selected scope." />}
    </Panel>
  }
  return <Panel title={serviceId ? 'Service deployments' : 'Project deployments'} meta={zone}>
    <div className="catalog-content">
      <p>{project} · {environment}{service.data && ' · ' + service.data.name}</p>
      {serviceId ? <Link className="text-link" to={projectLink}>All project deployments</Link>
        : <div className="catalog-actions">
          <Select label="Deployment service" value={filter} onChange={(event) => {
            setFilter(event.currentTarget.value)
            setPage(1)
          }}>
            <option value="">All services</option>
            {filter && !catalog.data?.items.some(({ id }) => id === filter) && <option value={filter}>{name(filter)}</option>}
            {catalog.data?.items.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
          </Select>
          <CatalogPager label="service filter" page={catalog.page} pages={catalog.data?.pages ?? 0}
            disabled={catalog.refreshing} change={catalog.setPage} />
        </div>}
      {!serviceId && !!catalog.error && <ErrorState title="Deployment filters unavailable"
        description={describeHttpError(catalog.error)} action={<Button onClick={catalog.reload}>Retry services</Button>} />}
    </div>
    {service.loading || list.loading ? <LoadingState title="Loading deployments…" />
      : service.error ? <ErrorState title="Service unavailable" description={describeHttpError(service.error)}
        action={<Button onClick={service.reload}>Retry service</Button>} />
      : list.error ? <ErrorState title="Deployments unavailable" description={describeHttpError(list.error)}
        action={<Button onClick={list.reload}>Retry deployments</Button>} />
      : list.data && <>
        {list.data.items.length ? <DataTable label="Deployments">
          <thead><tr><th>Version</th><th>Status</th><th>Commit SHA</th><th>Deployed at</th><th>Service</th></tr></thead>
          <tbody>{list.data.items.map((row) => <tr key={row.id}>
            <td><Link className="text-link" to={base + '&deployment_id=' + row.id}>{row.version}</Link></td>
            <td>{row.status}</td><td><code>{row.commit ?? '—'}</code></td>
            <td><time dateTime={row.at}>{date(row.at)}</time></td><td>{name(row.service)}</td>
          </tr>)}</tbody>
        </DataTable> : <EmptyState title="No deployments in this scope" />}
        <div className="catalog-content">
          <CatalogPager label="deployments" page={list.data.page} pages={list.data.pages} change={setPage} />
        </div>
      </>}
  </Panel>
}
