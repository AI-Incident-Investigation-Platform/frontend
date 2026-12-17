import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { paths } from '../../app/navigation'
import { readOverviewFixture } from '../../mocks/overview'
import type { AuthApi } from '../../services/auth/authApi'
import { HttpError } from '../../services/http/errors'
import { Button } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, MetricCard, Panel } from '../../shared/ui/surfaces'
import { IncidentTable } from './IncidentTable'
import { ServiceHealthRow } from './ServiceHealthRow'
import './overview.css'

type OverviewFixture = ReturnType<typeof readOverviewFixture>
type ReadyOverview = Extract<OverviewFixture, { status: 'ready' }>

function OverviewContent({ metrics, recentIncidents, affectedServices }: ReadyOverview) {
  const latencyChange = metrics.latencyChangeMs > 0 ? `+${metrics.latencyChangeMs}` : metrics.latencyChangeMs

  return (
    <>
      <section className="overview-kpis" aria-label="Operational metrics">
        <MetricCard label="Active Incidents" value={metrics.active} hint={`${metrics.critical} critical`}
          tone={metrics.critical ? 'danger' : 'neutral'} />
        <MetricCard label="Investigating" value={String(metrics.investigating).padStart(2, '0')}
          hint={`${metrics.running} ${metrics.running === 1 ? 'agent' : 'agents'} running`} tone="info" />
        <MetricCard label="P95 Latency" value={`${metrics.latencyMs} ms`}
          hint={`${latencyChange} ms / ${metrics.latencyIntervalHours} h`}
          tone={metrics.latencyChangeMs > 0 ? 'warning' : 'neutral'} />
        <MetricCard label="Healthy Services" value={`${metrics.healthy} / ${metrics.totalServices}`}
          hint={`${affectedServices.length} require attention`} tone="success" />
      </section>

      <div className="overview-panels">
        <Panel title="Recent incidents" meta={`${recentIncidents.length} records`}>
          {recentIncidents.length > 0
            ? <IncidentTable incidents={recentIncidents} />
            : <EmptyState title="No recent incidents" description="This demo snapshot contains no incident records." />}
        </Panel>
        <Panel title="Services requiring attention" meta={`${affectedServices.length} services`}
          className="overview-services-panel">
          <ul className="overview-service-list">
            {affectedServices.map((service) => <ServiceHealthRow key={service.serviceId} service={service} />)}
          </ul>
        </Panel>
      </div>
    </>
  )
}

export type OverviewSource =
  | { mode: 'demo'; read: typeof readOverviewFixture }
  | { mode: 'backend'; auth: AuthApi }

type SessionResult = { status: 'verified' } | { status: 'error'; message: string }

const demoOverview: OverviewSource = { mode: 'demo', read: readOverviewFixture }

function describeSessionError(error: unknown) {
  if (!(error instanceof HttpError)) return 'The session check could not be completed.'
  return [error.message, error.status && 'HTTP ' + error.status + '.', error.requestId && 'Request ID ' + error.requestId + '.']
    .filter(Boolean).join(' ')
}

export function OverviewPage({ source = demoOverview }: { source?: OverviewSource }) {
  const [searchParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const [session, setSession] = useState<{ auth: AuthApi; result: SessionResult }>()
  const auth = source.mode === 'backend' ? source.auth : undefined

  useEffect(() => {
    if (!auth) return
    const controller = new AbortController()
    void auth.readSession(controller.signal).then(
      () => {
        if (!controller.signal.aborted) setSession({ auth, result: { status: 'verified' } })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setSession({ auth, result: { status: 'error', message: describeSessionError(error) } })
      },
    )
    return () => controller.abort()
  }, [auth, attempt])

  function checkSession() {
    setSession(undefined)
    setAttempt((current) => current + 1)
  }

  const result = source.mode === 'demo'
    ? source.read(searchParams.get('demo'))
    : session?.auth === source.auth ? session.result : { status: 'loading' } as const
  const retry = auth
    ? <Button onClick={checkSession}>Check session</Button>
    : <Link className="text-link" to={paths.overview}>Open default demo</Link>

  return (
    <div className="overview-page">
      <h1 className="page-title">{auth ? 'Backend connection' : 'Service observability'}</h1>
      <p className="overview-description">
        {auth ? 'Data source: Backend' : 'Telemetry health and active incidents across connected systems'}
      </p>
      {result.status === 'ready' && <OverviewContent {...result} />}
      {result.status === 'loading' && (
        <Panel className="overview-state">
          <LoadingState title={auth ? 'Checking backend session…' : 'Loading overview…'} />
        </Panel>
      )}
      {result.status === 'error' && (
        <Panel className="overview-state">
          <ErrorState
            title={auth ? 'Backend session unavailable' : 'Overview unavailable'}
            description={result.message}
            action={retry}
          />
        </Panel>
      )}
      {result.status === 'verified' && (
        <Panel className="overview-state">
          <EmptyState title="Session verified" description="The gateway returned a valid session." action={retry} />
        </Panel>
      )}
    </div>
  )
}
