import type { HttpClient } from '../http/client'
import { count, record, stringField, timestamp, uuid } from '../http/decode'
import { HttpError } from '../http/errors'

export type EnvironmentFields = { name: string; slug: string; is_production: boolean }
export type ServiceFields = {
  name: string; external_names: string[]; description: string; repository_url: string | null; health_url: string | null
}

type Scope = { projectId: string; environmentId: string }

export function pageQuery(page: number) {
  return new URLSearchParams({ page: String(page), per_page: '20' })
}

export function decodePage<T>(value: unknown, decode: (item: unknown) => T) {
  const { items, page, per_page, total, pages } = record(value)
  if (!Array.isArray(items) || count(page) < 1 || count(per_page) < 1) throw new Error('Invalid projects page')
  return { items: items.map(decode), page: count(page), per_page: count(per_page), total: count(total), pages: count(pages) }
}

export function scopedItem(data: Record<string, unknown>, projectId: string) {
  if (data.project_id !== projectId) throw new Error('Project mismatch')
  return { id: uuid(data.id), name: stringField(data.name) }
}

export function decodeEnvironment(value: unknown, projectId: string, expected?: string) {
  const data = record(value)
  const item = scopedItem(data, projectId)
  if (typeof data.is_production !== 'boolean' || (expected && item.id !== expected)) throw new Error('Invalid environment')
  return { ...item, production: data.is_production, slug: stringField(data.slug) }
}

function nullableString(value: unknown) { return value === null ? null : stringField(value) }

function service(value: unknown, scope: Scope, expected?: string) {
  const data = record(value)
  const item = scopedItem(data, scope.projectId)
  if (data.environment_id !== scope.environmentId || (expected && item.id !== expected)
    || !Array.isArray(data.external_names)) throw new Error('Invalid service')
  return { ...item, description: stringField(data.description), external_names: data.external_names.map(stringField),
    repository_url: nullableString(data.repository_url), health_url: nullableString(data.health_url),
    createdAt: timestamp(data.created_at) }
}

function metric(value: unknown) {
  if (value === null || (typeof value === 'number' && Number.isFinite(value))) return value
  throw new Error('Invalid health metric')
}

function health(value: unknown, expected?: string) {
  const data = record(value)
  const id = uuid(data.service_id)
  if (expected && id !== expected) throw new Error('Service health mismatch')
  return { id, status: stringField(data.status), errorRate: metric(data.error_rate_pct),
    latency: metric(data.latency_p95_ms), updatedAt: timestamp(data.updated_at) }
}

function topology(value: unknown) {
  const data = record(value)
  if (!Array.isArray(data.services) || !Array.isArray(data.edges)) throw new Error('Invalid topology')
  const nodes = data.services.map((node) => health(node))
  const ids = new Set(nodes.map(({ id }) => id))
  const edges = data.edges.map((value) => {
    const data = record(value)
    const from = uuid(data.from_service_id), to = uuid(data.to_service_id)
    return { from, to, source: stringField(data.evidence_source),
      observedAt: data.last_observed_at === null ? null : timestamp(data.last_observed_at) }
  }).filter(({ from, to }) => from !== to && ids.has(from) && ids.has(to))
  return { nodes, edges, generatedAt: timestamp(data.generated_at) }
}

function dependencies(value: unknown, serviceId: string) {
  const { items } = record(value)
  if (!Array.isArray(items)) throw new Error('Invalid service dependencies')
  return items.map((value) => {
    const data = record(value)
    const from = uuid(data.from_service_id), to = uuid(data.to_service_id)
    if (from !== serviceId && to !== serviceId) throw new Error('Dependency mismatch')
    return { from, to, kind: stringField(data.kind) }
  })
}

function deployment(value: unknown, scope: Scope, serviceId?: string, deploymentId?: string) {
  const data = record(value)
  const id = uuid(data.id)
  const service = uuid(data.service_id)
  if (data.project_id !== scope.projectId || data.environment_id !== scope.environmentId
    || (serviceId && serviceId !== service) || (deploymentId && deploymentId !== id)) return null
  return { id, service, version: stringField(data.version), commit: nullableString(data.commit_sha),
    at: timestamp(data.deployed_at), status: stringField(data.status), source: stringField(data.source),
    sourceUrl: nullableString(data.source_url) }
}

export type Environment = ReturnType<typeof decodeEnvironment>
export type MonitoredService = ReturnType<typeof service>
export type Health = ReturnType<typeof health>
export type Topology = ReturnType<typeof topology>
export type Deployment = NonNullable<ReturnType<typeof deployment>>

export function createCatalogApi(http: HttpClient) {
  async function get<T>(path: string, signal: AbortSignal, decode: (body: unknown) => T, query?: URLSearchParams) {
    return (await http.request({ path: '/api/v1' + path, query, signal, session: 'refresh',
      response: { kind: 'json', decode } })).data
  }

  async function write<T>(path: string, method: 'POST' | 'PATCH', data: EnvironmentFields | Partial<EnvironmentFields>
    | (Partial<ServiceFields> & { environment_id?: string }), signal: AbortSignal, decode: (body: unknown) => T) {
    const result = await http.request({ path: '/api/v1' + path, method, signal, body: { kind: 'json', data },
      response: { kind: 'json', decode } })
    if (result.status !== (method === 'POST' ? 201 : 200)) {
      throw new HttpError('invalid_response', 'Unexpected save status.', { status: result.status })
    }
    return result.data
  }

  async function noContent(path: string, method: 'DELETE' | 'PUT', signal: AbortSignal, data?: { kind: string }) {
    const result = await http.request({ path: '/api/v1' + path, method, signal,
      ...(data && { body: { kind: 'json', data } }), response: { kind: 'empty' } })
    if (result.status !== 204) throw new HttpError('invalid_response', 'Expected HTTP 204.', { status: result.status })
  }

  const projectPath = (project: string) => '/projects/' + uuid(project)
  const envPath = (environment: string) => '/environments/' + uuid(environment)
  const servicePath = (service: string) => '/services/' + uuid(service)

  function getService(scope: Scope, id: string, signal: AbortSignal) {
    return get(servicePath(id), signal, (value) => service(value, scope, id))
  }

  return {
    createEnvironment(project: string, fields: EnvironmentFields, signal: AbortSignal) {
      return write(projectPath(project) + '/environments', 'POST', fields, signal, (value) => decodeEnvironment(value, project))
    },
    updateEnvironment(project: string, id: string, fields: Partial<EnvironmentFields>, signal: AbortSignal) {
      return write(envPath(id), 'PATCH', fields, signal, (value) => decodeEnvironment(value, project, id))
    },
    deleteEnvironment(id: string, signal: AbortSignal) {
      return noContent(envPath(id), 'DELETE', signal)
    },
    service: getService,
    createService(scope: Scope, fields: ServiceFields, signal: AbortSignal) {
      return write(projectPath(scope.projectId) + '/services', 'POST', { ...fields, environment_id: uuid(scope.environmentId) },
        signal, (value) => service(value, scope))
    },
    updateService(scope: Scope, id: string, fields: Partial<ServiceFields>, signal: AbortSignal) {
      return write(servicePath(id), 'PATCH', fields, signal, (value) => service(value, scope, id))
    },
    deleteService(id: string, signal: AbortSignal) {
      return noContent(servicePath(id), 'DELETE', signal)
    },
    topology(scope: Scope, signal: AbortSignal) {
      return get(projectPath(scope.projectId) + '/topology', signal, topology,
        new URLSearchParams({ environment_id: uuid(scope.environmentId) }))
    },
    health(id: string, signal: AbortSignal) {
      return get(servicePath(id) + '/health', signal, (value) => health(value, id))
    },
    dependencies(id: string, signal: AbortSignal) {
      return get(servicePath(id) + '/dependencies', signal, (value) => dependencies(value, id))
    },
    async changeDependency(scope: Scope, from: string, to: string, method: 'PUT' | 'DELETE', kind: string, signal: AbortSignal) {
      if (uuid(from) === uuid(to)) throw new Error('A service cannot depend on itself.')
      await Promise.all([getService(scope, from, signal), getService(scope, to, signal)])
      signal.throwIfAborted()
      return noContent(servicePath(from) + '/dependencies/' + uuid(to), method, signal, method === 'PUT' ? { kind } : undefined)
    },
    deployments(scope: Scope, page: number, signal: AbortSignal, filter?: string, serviceOnly = false) {
      const query = pageQuery(page)
      if (!serviceOnly) {
        query.set('environment_id', uuid(scope.environmentId))
        if (filter) query.set('service_id', uuid(filter))
      }
      const path = serviceOnly && filter ? servicePath(filter) : projectPath(scope.projectId)
      return get(path + '/deployments', signal, (value) => decodePage(value, (item) => {
        const row = deployment(item, scope, filter)
        if (!row) throw new Error('Deployment scope mismatch')
        return row
      }), query)
    },
    async deployment(scope: Scope, id: string, signal: AbortSignal, serviceId?: string) {
      try {
        return await get('/deployments/' + uuid(id), signal, (value) => deployment(value, scope, serviceId, id))
      } catch (error) {
        if (error instanceof HttpError && (error.status === 403 || error.status === 404)) return null
        throw error
      }
    },
  }
}
