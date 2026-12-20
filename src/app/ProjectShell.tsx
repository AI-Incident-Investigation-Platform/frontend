import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { matchPath, Outlet, useLocation, useNavigate } from 'react-router-dom'
import type { HttpClient } from '../services/http/client'
import { isUuid } from '../services/http/decode'
import { describeHttpError, HttpError } from '../services/http/errors'
import { createProjectsApi } from '../services/projects/projectsApi'
import { useResource } from '../services/useResource'
import { Button, Select } from '../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../shared/ui/surfaces'
import { AppShell } from './AppShell'
import { paths } from './navigation'
import { RealtimeScope } from './RealtimeScope'
import { ProjectActions } from './ProjectActions'
import { CatalogSettings } from '../pages/settings/CatalogSettings'

type Props = { onExpired: () => void; timezone: string; userId: string; http: HttpClient; accountName: string; onLogout: () => void }

function searchFor(project: string, environment = '') {
  return project ? '?project_id=' + project + (environment ? '&environment_id=' + environment : '') : ''
}

export function ProjectShell({ onExpired, timezone, userId, http, accountName, onLogout }: Props) {
  const api = useMemo(() => createProjectsApi(http), [http])
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()
  const settings = !!matchPath(paths.settings, pathname)
  const params = new URLSearchParams(search)
  const projectId = params.get('project_id') ?? ''
  const environmentId = params.get('environment_id') ?? ''
  const invalid = ['project_id', 'environment_id'].some((key) =>
    params.has(key) && (params.getAll(key).length !== 1 || !isUuid(params.get(key))))
    || (!!environmentId && !projectId)

  const [page, setPage] = useState(1)
  const [envPage, setEnvPage] = useState(1)
  const list = useResource(useCallback((signal: AbortSignal) => api.list({ page, perPage: 20, signal }), [api, page]))
  const loadProject = useCallback((signal: AbortSignal) => api.project(projectId, signal), [api, projectId])
  const project = useResource(!invalid && projectId ? loadProject : null)
  const loadAccess = useCallback((signal: AbortSignal) => api.access(projectId, signal), [api, projectId])
  const access = useResource(project.data ? loadAccess : null, true)
  const loadEnvironments = useCallback((signal: AbortSignal) =>
    api.environments(projectId, envPage, signal), [api, projectId, envPage])
  const environments = useResource(project.data ? loadEnvironments : null)
  const env = environments.data
  const onPage = env?.items.find((item) => item.id === environmentId)
  const pages = env?.pages ?? 0
  const findEnvironment = useCallback(async (signal: AbortSignal) => {
    // Environments have no individual GET. A shared link can target a different page.
    for (let n = 1; n <= pages; n++) {
      if (n === envPage) continue
      const other = await api.environments(projectId, n, signal)
      const match = other.items.find((item) => item.id === environmentId)
      if (match) return match
    }
    return null
  }, [api, projectId, environmentId, envPage, pages])
  const lookup = useResource(env && environmentId && !onPage && pages > 1 ? findEnvironment : null)
  const acl = access.data
  const searchScope = invalid ? '' : searchFor(projectId, environmentId)
  const selected = onPage ?? lookup.data
  const ready = !!selected && !!acl && acl.permissions.has('project.read')
  const reloadAccess = access.reload

  useEffect(() => {
    if (!acl) return
    const refresh = () => reloadAccess()
    const unsubscribe = http.onForbidden(refresh)
    window.addEventListener('focus', refresh)
    return () => {
      unsubscribe()
      window.removeEventListener('focus', refresh)
    }
  }, [acl, http, reloadAccess])

  useEffect(() => {
    if (invalid || !projectId || environmentId || !env?.items.length || !acl?.permissions.has('project.read')) return
    const query = new URLSearchParams(search)
    query.set('environment_id', env.items[0].id)
    navigate({ pathname, search: query.toString(), hash }, { replace: true })
  }, [acl, env, invalid, environmentId, projectId, navigate, pathname, search, hash])

  const readableScope = useRef<string | null>(null)
  useEffect(() => {
    if (!acl) return
    const lostRead = readableScope.current === searchScope && !acl.permissions.has('report.read')
    readableScope.current = acl.permissions.has('report.read') ? searchScope : null
    if (lostRead && ready && matchPath(paths.incidentDetail, pathname)) {
      navigate({ pathname, search: searchScope + '&tab=timeline' }, { replace: true })
    }
  }, [acl, navigate, pathname, ready, searchScope])

  function choose(id: string, environment = '') {
    if (projectId !== id) setEnvPage(1)
    const next = matchPath(paths.incidentDetail, pathname) ? paths.incidents : pathname
    navigate(next + searchFor(id, environment))
  }

  function refreshEnvironments(removed?: string) {
    if (removed) setEnvPage(1)
    environments.reload()
    lookup.reload()
    if (removed && removed === environmentId) {
      const query = new URLSearchParams(search)
      query.delete('environment_id')
      navigate({ pathname, search: query.toString(), hash }, { replace: true })
    }
  }

  function refresh() {
    list.reload()
    if (projectId) project.reload()
  }

  const controls = <div className="scope-controls">
    <Select label="Project" value={project.data?.id ?? ''} disabled={list.loading} onChange={(event) => {
      const value = event.target.value
      if (value === 'next' || value === 'previous') setPage(page + (value === 'next' ? 1 : -1))
      else choose(value)
    }}>
      <option value="">Choose project</option>
      {project.data && !list.data?.projects.some((p) => p.projectId === projectId)
        && <option value={projectId}>{project.data.name}</option>}
      {list.data?.projects.map((p) => <option key={p.projectId} value={p.projectId}>{p.name} · {p.slug}</option>)}
      {page > 1 && <option value="previous">Previous projects</option>}
      {page < (list.data?.pages ?? 0) && <option value="next">Next projects</option>}
    </Select>
    <Select label="Environment" value={selected?.id ?? ''} disabled={!env?.total} onChange={(event) => {
      const value = event.target.value
      if (value === 'next' || value === 'previous') setEnvPage(envPage + (value === 'next' ? 1 : -1))
      else choose(projectId, value)
    }}>
      <option disabled value="">Select environment</option>
      {selected && !onPage && <option value={selected.id}>{selected.name}</option>}
      {env?.items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.slug}</option>)}
      {envPage > 1 && <option value="previous">Previous environments</option>}
      {envPage < (env?.pages ?? 0) && <option value="next">Next environments</option>}
    </Select>
  </div>

  const failure = project.error || access.error || environments.error || lookup.error
  const actions = <ProjectActions key={projectId} api={api} userId={userId} onRefresh={refresh}
    onJoined={(id) => { refresh(); choose(id) }} />
  const reset = <Button onClick={() => choose('')}>Choose project</Button>
  const unavailable = invalid || (failure instanceof HttpError && [403, 404].includes(failure.status ?? 0))
  function content() {
    if (unavailable || failure) return <ErrorState title="Project unavailable"
      description={invalid ? 'Invalid project or environment link.' : describeHttpError(failure)}
      action={<>{reset} {!invalid && <Button onClick={refresh}>Retry</Button>}</>} />
    if (!projectId) {
      if (list.loading) return <LoadingState title="Loading projects…" />
      return list.data && <EmptyState title={!list.data.total ? 'No projects' : !list.data.projects.length
          ? 'No projects on this page' : 'Choose a project in the header'} />
    }
    if (lookup.loading || !acl || !env || !project.data) return <LoadingState title="Checking project access…" />
    if (!acl.permissions.has('project.read')) return <ErrorState title="Project access denied" action={reset} />
    if (environmentId && !selected) return <ErrorState title="Environment unavailable" action={reset} />
    return <>
      {settings && <Panel title={project.data.name} meta={'ACL ' + acl.aclVersion}>
        <div className="project-body">
          <strong>{project.data.slug} · {acl.role}</strong>
          <span>{[...acl.permissions].join(', ')}</span>
          <Button onClick={reloadAccess}>Refresh permissions</Button>
        </div>
      </Panel>}
      {settings && acl.permissions.has('project.manage') && <CatalogSettings key={searchScope + ':' + acl.aclVersion}
        api={api} projectId={projectId} selected={selected} environments={env} page={envPage} setPage={setEnvPage}
        refreshEnvironments={refreshEnvironments} />}
      {!env.total && (!settings || !acl.permissions.has('project.manage')) ? <EmptyState title="No environments"
        description="Ask a project manager to configure an environment." />
        : settings ? null
        : !env.items.length ? <EmptyState title="No environments on this page" action={<Button onClick={() => setEnvPage(1)}>First page</Button>} />
        : !ready ? <LoadingState title="Selecting environment…" />
        : <RealtimeScope key={searchScope + ':' + acl.aclVersion + ':' + [...acl.permissions].sort().join(',')}
          http={http} projectId={projectId} userId={userId} expired={onExpired} forbidden={reloadAccess}>
          <Outlet context={{ http, timezone, userId, project: project.data, environment: selected, access: acl, reloadAccess, searchScope }} />
        </RealtimeScope>}
    </>
  }

  return <AppShell mode="backend" accountName={accountName} onLogout={onLogout} controls={controls} search={searchScope}>
    {settings && <Outlet />}
    <div className="project-area">
      {!!list.error && <ErrorState title="Project list unavailable" description={describeHttpError(list.error)}
        action={<Button onClick={list.reload}>Retry projects</Button>} />}
      <fieldset disabled={!!acl && access.refreshing} style={{ display: 'contents' }}>
        {content()}
      </fieldset>
      {!invalid && (!projectId || settings) && actions}
    </div>
  </AppShell>
}
