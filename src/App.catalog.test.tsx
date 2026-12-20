// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'

const id = (n: number) => '00000000-0000-0000-0000-' + String(n).padStart(12, '0')
const project = id(1), staging = id(2), userId = id(3), worker = id(4), api = id(5), deploy = id(6), production = id(7)
const scope = '?project_id=' + project + '&environment_id=' + staging
const projectPath = '/projects/' + project
const createdAt = '2026-12-15T12:00:00Z'
const env = { id: staging, project_id: project, name: 'Staging', slug: 'staging', is_production: false }
const prod = { ...env, id: production, name: 'Production', slug: 'production', is_production: true }
const service = (serviceId: string, name: string) => ({
  id: serviceId, project_id: project, environment_id: staging, name, external_names: [], description: '',
  repository_url: null, health_url: null, created_at: createdAt,
})
const health = (serviceId: string, status = 'unknown') => ({
  service_id: serviceId, status, error_rate_pct: null, latency_p95_ms: null, updated_at: createdAt,
})
const release = { id: deploy, project_id: project, environment_id: staging, service_id: worker, version: 'v1.0.0',
  commit_sha: null, deployed_at: createdAt, status: 'rolled_back', source: 'pipeline', source_url: null }
const page = (items: unknown[], number = 1, pages = 1) => Response.json({
  items, page: number, per_page: 20, total: pages === 2 ? 21 : items.length, pages,
})
const fail = (status: number, code: string) => Response.json({ error: { code } }, { status })
const empty = () => new Response(null, { status: 204 })

type Handler = (init: RequestInit, query: URLSearchParams) => Response | Promise<Response>
function mock(routes: Record<string, Handler> = {}, manage = true) {
  const account = { id: userId, email: 'operator@example.test', created_at: createdAt }
  const workspace = { id: project, name: 'Payments', slug: 'payments' }
  const defaults: Record<string, Handler> = {
    'GET /auth/me': () => Response.json(account),
    'GET /users/me': () => Response.json({ ...account, username: 'operator', display_name: null, timezone: 'UTC',
      working_hours: null, onboarded_at: createdAt, avatar_url: null }),
    'GET /projects': () => page([workspace]),
    'GET /invitations': () => Response.json({ items: [] }),
    ['GET ' + projectPath]: () => Response.json(workspace),
    ['GET ' + projectPath + '/my-permissions']: () => Response.json({ role: 'member', acl_version: 1,
      permissions: manage ? ['project.read', 'project.manage'] : ['project.read'] }),
    ['GET ' + projectPath + '/environments']: () => page([env, prod]),
    ['GET ' + projectPath + '/services']: (_init, query) => {
      expect(query.get('page')).toBe('1')
      expect(query.get('per_page')).toBe('20')
      return page(query.get('environment_id') === staging ? [service(worker, 'Worker'), service(api, 'API')] : [])
    },
    ['GET ' + projectPath + '/topology']: (_init, query) => {
      expect(query.get('environment_id')).toBe(staging)
      return Response.json({ services: [health(worker), health(api, 'healthy')], edges: [], generated_at: createdAt })
    },
    ['GET /services/' + worker]: () => Response.json(service(worker, 'Worker')),
    ['GET /services/' + api]: () => Response.json(service(api, 'API')),
    ['GET /services/' + worker + '/health']: () => Response.json(health(worker)),
    ['GET /services/' + api + '/health']: () => Response.json(health(api, 'healthy')),
    ['GET /services/' + worker + '/dependencies']: () => Response.json({ items: [] }),
    ['GET /services/' + api + '/dependencies']: () => Response.json({ items: [] }),
    ['GET ' + projectPath + '/deployments']: () => page([]),
    ['GET /services/' + worker + '/deployments']: () => page([]),
    ['GET /services/' + api + '/deployments']: () => page([]),
  }
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    const { pathname, searchParams } = new URL(String(url), window.location.origin)
    const key = init?.method + ' ' + pathname.slice('/api/v1'.length)
    const handler = routes[key] ?? defaults[key]
    if (!handler) throw new Error('Unexpected request: ' + key)
    expect(init?.credentials).toBe('include')
    return handler(init ?? {}, searchParams)
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

let root: Root
let container: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('WebSocket', class { close() {} })
  vi.stubGlobal('matchMedia', () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubEnv('VITE_APP_MODE', 'backend')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function open(path: string) {
  window.history.replaceState(null, '', path)
  await act(() => root.render(<BrowserRouter><App /></BrowserRouter>))
}
function button(name: string) {
  const element = [...container.querySelectorAll('button')].find((item) => item.textContent?.trim() === name)
  if (!element) throw new Error('Missing button: ' + name)
  return element
}
async function click(name: string) { await act(() => button(name).click()) }
function control(label: string) {
  const element = [...container.querySelectorAll('label')].find((item) => item.textContent === label)?.control
  if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) throw new Error('Missing field: ' + label)
  return element
}
async function change(label: string, value: string) {
  const element = control(label)
  await act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set?.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

it('renders isolated topology nodes with neutral unknown health and excludes write controls for readers', async () => {
  mock({}, false)
  await open('/service-map' + scope)
  expect(container.querySelector('.map-node.map-health--unknown')?.textContent).toContain('Worker')
  expect(container.querySelectorAll('.map-node')).toHaveLength(2)
  expect(container.querySelectorAll('.map-edge')).toHaveLength(0)
  expect(container.textContent).not.toContain('Manage dependencies')
})

it('keeps the catalog readable after topology fails and never fills in demo edges', async () => {
  mock({ ['GET ' + projectPath + '/topology']: () => fail(503, 'unavailable') })
  await open('/service-map' + scope)
  expect(container.textContent).toContain('Topology unavailable')
  expect(container.textContent).toContain('Worker')
  expect(container.textContent).not.toContain('payment-service')
  expect(container.querySelectorAll('.map-edge')).toHaveLength(0)
})

it('submits only changed service fields and marks a duplicate on its input', async () => {
  mock({ ['PATCH /services/' + worker]: (init) => {
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Renamed' })
    return fail(409, 'service.name_taken')
  } })
  await open('/settings' + scope)
  await click('Edit Worker')
  await change('Service name', 'Renamed')
  await click('Save service')
  expect(control('Service name').getAttribute('aria-invalid')).toBe('true')
  expect(control('Service name').value).toBe('Renamed')
})

it('confirms the exact environment and updates scope only after a successful deletion', async () => {
  let requests = 0
  mock({
    ['GET ' + projectPath + '/environments']: () => page(requests === 2 ? [prod] : [env, prod]),
    ['DELETE /environments/' + staging]: () => ++requests === 1 ? fail(409, 'environment.has_services') : empty(),
  })
  await open('/settings' + scope)
  await click('Delete Staging')
  expect(requests).toBe(0)
  expect(container.textContent).toContain('Delete Staging?')
  await click('Confirm deletion')
  expect(window.location.search).toContain(staging)
  expect(container.textContent).toContain('HTTP 409')
  await click('Confirm deletion')
  expect(window.location.search).toContain(production)
  expect(window.location.search).not.toContain(staging)
})

it('reads the next deployment page in scope without using a global deployment list', async () => {
  mock({ ['GET ' + projectPath + '/deployments']: (_init, query) => {
    expect(query.get('environment_id')).toBe(staging)
    expect(query.get('per_page')).toBe('20')
    return page(query.get('page') === '2' ? [{ ...release, version: 'v2.0.0' }] : [release], Number(query.get('page')), 2)
  } })
  await open('/service-map' + scope)
  await click('Deployments')
  expect(container.textContent).toContain('rolled_back')
  await click('Next deployments page')
  expect(container.textContent).toContain('v2.0.0')
})

it('does not disclose a deployment from another environment', async () => {
  mock({ ['GET /deployments/' + deploy]: () => Response.json({ ...release, environment_id: production, version: 'private-release' }) })
  await open('/service-map' + scope + '&tab=deployments&deployment_id=' + deploy)
  expect(container.textContent).toContain('Deployment not found')
  expect(container.textContent).not.toContain('private-release')
})

it('creates the first environment without a selected scope and reloads the selector', async () => {
  let created = false
  mock({
    ['GET ' + projectPath + '/environments']: () => page(created ? [env] : [], 1, created ? 1 : 0),
    ['POST ' + projectPath + '/environments']: (init) => {
      expect(JSON.parse(String(init.body))).toEqual({ name: 'Staging', slug: 'staging', is_production: false })
      created = true
      return Response.json(env, { status: 201 })
    },
  })
  await open('/settings?project_id=' + project)
  await click('New environment')
  await change('Environment name', 'Staging')
  await change('Environment slug', 'staging')
  await click('Save environment')
  expect(created).toBe(true)
  expect(window.location.search).toContain(staging)
  expect(control('Environment').value).toBe(staging)
})

it('preserves the service draft and scope when a create is rejected', async () => {
  mock({
    ['POST ' + projectPath + '/services']: (init) => {
      expect(JSON.parse(String(init.body))).toEqual({ environment_id: staging, name: 'New service',
        description: '', external_names: [], repository_url: null, health_url: null })
      return fail(422, 'service.environment_invalid')
    },
  })
  await open('/settings' + scope)
  await click('New service')
  await change('Service name', 'New service')
  await click('Save service')
  expect(container.textContent).toContain('The environment does not belong to this project. HTTP 422')
  expect(control('Service name').value).toBe('New service')
  expect(control('Environment').value).toBe(staging)
})
it('keeps the active scope on denied writes and never retries a 403 mutation', async () => {
  let deletes = 0
  mock({ ['DELETE /services/' + worker]: () => {
    deletes++
    return fail(403, 'security.permission_denied')
  } })
  await open('/settings' + scope)
  await click('Delete Worker')
  await click('Confirm deletion')
  expect(container.textContent).toContain('HTTP 403')
  expect(deletes).toBe(1)
  expect(control('Environment').value).toBe(staging)
})

it('reconciles an unconfirmed service deletion through a scoped GET before any retry', async () => {
  let deletes = 0
  let serviceReads = 0
  mock({
    ['GET ' + projectPath + '/services']: (_init, query) => {
      serviceReads++
      expect(query.get('environment_id')).toBe(staging)
      return page(deletes ? [service(api, 'API')] : [service(worker, 'Worker'), service(api, 'API')])
    },
    ['DELETE /services/' + worker]: () => {
      deletes++
      throw new TypeError('Response lost')
    },
  })
  await open('/settings' + scope)
  await click('Delete Worker')
  await click('Confirm deletion')
  expect(container.textContent).toContain('The result is unknown')
  expect(() => button('Confirm deletion')).toThrow()
  const before = serviceReads
  await click('Check current state')
  expect(serviceReads).toBeGreaterThan(before)
  expect(deletes).toBe(1)
  expect(container.textContent).not.toContain('Delete Worker')
  expect(control('Environment').value).toBe(staging)
})

it('removes a service only after confirmation and refreshes the scoped catalog on 204', async () => {
  let removed = false
  mock({
    ['GET ' + projectPath + '/services']: (_init, query) => {
      expect(query.get('environment_id')).toBe(staging)
      return page(removed ? [] : [service(worker, 'Worker')])
    },
    ['DELETE /services/' + worker]: () => { removed = true; return empty() },
  })
  await open('/settings' + scope)
  await click('Delete Worker')
  expect(removed).toBe(false)
  await click('Confirm deletion')
  expect(removed).toBe(true)
  expect(container.textContent).toContain('No services in this environment')
})

it('refetches observed topology and configured connections separately after dependency writes', async () => {
  let link = false
  let topologyReads = 0
  let depsReads = 0
  const to = '/services/' + worker + '/dependencies/' + api
  mock({
    ['GET ' + projectPath + '/topology']: () => {
      topologyReads++
      return Response.json({ services: [health(worker), health(api)], edges: [], generated_at: createdAt })
    },
    ['GET /services/' + worker + '/dependencies']: () => {
      depsReads++
      return Response.json({ items: link ? [{ from_service_id: worker, to_service_id: api, kind: 'calls' }] : [] })
    },
    ['PUT ' + to]: (init) => {
      expect(JSON.parse(String(init.body))).toEqual({ kind: 'calls' })
      link = true
      return empty()
    },
    ['DELETE ' + to]: () => { link = false; return empty() },
  })
  await open('/service-map' + scope + '&service_id=' + worker)
  await click('Manage dependencies')
  const target = control('Target service') as HTMLSelectElement
  expect([...target.options].map((choice) => choice.value)).toEqual(['', api])
  await change('Target service', api)
  await click('Add dependency')
  expect(link).toBe(true)
  expect(topologyReads).toBe(2)
  expect(depsReads).toBe(2)
  expect(container.querySelectorAll('.map-edge')).toHaveLength(0)
  expect(container.textContent).toContain('Calls API')
  await click('Remove dependency to API')
  expect(link).toBe(false)
  expect(topologyReads).toBe(3)
  expect(depsReads).toBe(3)
})

it('cancels the older selected service request and ignores its late response', async () => {
  let finish: (value: Response) => void = () => { throw new Error('Request not started') }
  let signal: AbortSignal | null | undefined
  mock({ ['GET /services/' + worker]: (init) => {
    signal = init.signal
    return new Promise<Response>((resolve) => { finish = resolve })
  } })
  await open('/service-map' + scope + '&service_id=' + worker)
  await click('API')
  expect(signal?.aborted).toBe(true)
  await act(() => finish(Response.json({ ...service(worker, 'Worker'), description: 'Late description' })))
  expect(container.textContent).not.toContain('Late description')
  expect(window.location.search).toContain(api)
})

it('does not request unscoped health or dependency routes for a different environment', async () => {
  const fetcher = mock({ ['GET /services/' + worker]: () =>
    Response.json({ ...service(worker, 'Worker'), environment_id: production, description: 'Other environment' }) })
  await open('/service-map' + scope + '&service_id=' + worker)
  expect(container.textContent).toContain('Service unavailable')
  expect(container.textContent).not.toContain('Other environment')
  expect(fetcher.mock.calls.some(([url]) => /\/(health|dependencies)$/.test(String(url)))).toBe(false)
})

it('uses only service deployment pagination when opening the selected service list', async () => {
  const fetcher = mock({ ['GET /services/' + worker + '/deployments']: (_init, query) => {
    expect([...query]).toEqual([['page', '1'], ['per_page', '20']])
    return page([release])
  } })
  await open('/service-map' + scope + '&tab=deployments&service_id=' + worker)
  expect(container.textContent).toContain('v1.0.0')
  expect(fetcher.mock.calls.some(([url]) => String(url).includes(projectPath + '/deployments'))).toBe(false)
})

it('does not repeat an unresolved DELETE when a reopened confirmation cannot verify the resource', async () => {
  let deletes = 0
  let verifying = false
  let finish: (value: Response) => void = () => { throw new Error('Verification did not start') }
  mock({
    ['GET ' + projectPath + '/services']: () => verifying
      ? new Promise<Response>((resolve) => { finish = resolve }) : page([service(worker, 'Worker')]),
    ['DELETE /services/' + worker]: () => {
      deletes++
      throw new TypeError('Response lost')
    },
  })
  await open('/settings' + scope)
  await click('Delete Worker')
  await click('Confirm deletion')
  expect(deletes).toBe(1)
  await click('Cancel')
  await click('Delete Worker')
  verifying = true
  await click('Confirm deletion')
  expect(deletes).toBe(1)
  expect(button('Confirm deletion').disabled).toBe(true)
  await act(() => finish(fail(503, 'unavailable')))
  expect(deletes).toBe(1)
  expect(button('Check current state')).toBeDefined()
})
it('rejects a repository URL outside the owner DTO before sending a write', async () => {
  const fetcher = mock()
  await open('/settings' + scope)
  await click('Edit Worker')
  await change('Repository URL', 'HTTPS://example.test/worker')
  await click('Save service')
  expect(control('Repository URL').getAttribute('aria-invalid')).toBe('true')
  expect(fetcher.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
})

it('does not send a PATCH for a normalized no-op', async () => {
  const fetcher = mock()
  await open('/settings' + scope)
  await click('Edit Worker')
  await change('Service name', ' Worker ')
  await click('Save service')
  expect(fetcher.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
  expect(button('Edit Worker').disabled).toBe(false)
})

it('retains the selected service UUID in the backend Explorer return link', async () => {
  mock()
  await open('/logs-metrics' + scope + '&service_id=' + worker)
  const link = [...container.querySelectorAll('a')].find((item) => item.textContent === 'Open service in catalog')
  expect(link?.getAttribute('href')).toBe('/service-map' + scope + '&service_id=' + worker)
})
it('links Timeline only for a deployment source with a UUID and preserves other descriptions', async () => {
  const incident = id(8)
  const timeline = (n: number, title: string, type: string, sourceId: string | null) => ({
    id: id(n), incident_id: incident, title, description: title + ' description', event_type: 'change',
    occurred_at: createdAt, causality: 'unknown', service_ids: [], source: { source_type: type, source_id: sourceId },
  })
  mock({
    ['GET ' + projectPath + '/my-permissions']: () => Response.json({
      role: 'member', acl_version: 1, permissions: ['project.read', 'report.read'],
    }),
    ['GET /incidents/' + incident]: () => Response.json({
      id: incident, project_id: project, environment_id: staging, title: 'Checkout incident', severity: 'critical',
      status: 'open', version: 1, description: '', source: 'manual', service_ids: [worker],
      detected_at: createdAt, updated_at: createdAt, created_at: createdAt, resolved_at: null,
    }),
    ['GET /incidents/' + incident + '/timeline']: () => Response.json({
      items: [timeline(9, 'Known deploy', 'deployment', deploy), timeline(10, 'Untracked change', 'deployment', null),
        timeline(11, 'File change', 'file', deploy)],
      next_cursor: null,
    }),
  })
  await open('/incidents/' + incident + scope + '&tab=timeline')
  const links = [...container.querySelectorAll('a')].filter((item) => item.textContent === 'View deployment')
  expect(links.map((link) => link.getAttribute('href'))).toEqual(['/service-map' + scope + '&tab=deployments&deployment_id=' + deploy])
  expect(container.textContent).toContain('Untracked change description')
  expect(container.textContent).toContain('File change description')
})

it('keeps verified names when paging the catalog and resolves off-page configured endpoints', async () => {
  mock({
    ['GET ' + projectPath + '/services']: (_init, query) => {
      const current = Number(query.get('page'))
      return page(current === 1 ? [service(worker, 'Worker')] : [service(api, 'API')], current, 2)
    },
    ['GET /services/' + worker + '/dependencies']: () => Response.json({
      items: [{ from_service_id: worker, to_service_id: api, kind: 'calls' }],
    }),
  })
  await open('/service-map' + scope + '&service_id=' + worker)
  expect(container.textContent).toContain('Calls API')
  await click('Next catalog page')
  expect(container.querySelector('.map-node.map-health--unknown')?.textContent).toContain('Worker')
  expect(container.textContent).toContain('Calls API')
})

it('applies the environment selector to the whole service view without showing stale services', async () => {
  mock({ ['GET ' + projectPath + '/topology']: (_init, query) => Response.json({
    services: query.get('environment_id') === staging ? [health(worker)] : [], edges: [], generated_at: createdAt,
  }) })
  await open('/service-map' + scope + '&service_id=' + worker)
  expect(container.textContent).toContain('Worker')
  await change('Environment', production)
  expect(container.textContent).toContain('No services in this environment')
  expect(container.textContent).not.toContain('Worker')
  expect(window.location.search).not.toContain(worker)
})

it('does not fetch detail for every off-page topology node and resolves the selected node once', async () => {
  const other = id(30)
  const fetcher = mock({
    ['GET ' + projectPath + '/services']: () => page([service(worker, 'Worker')], 1, 2),
    ['GET ' + projectPath + '/topology']: () =>
      Response.json({ services: [health(worker), health(api), health(other)], edges: [], generated_at: createdAt }),
  })
  const detailRequests = () => fetcher.mock.calls.map(([url]) => String(url)).filter((url) => /\/services\/[\da-f-]{36}$/.test(url))
  await open('/service-map' + scope)
  expect(container.querySelectorAll('.map-node')).toHaveLength(3)
  expect(detailRequests()).toEqual([])
  const node = [...container.querySelectorAll<HTMLButtonElement>('.map-node')].find((item) => item.title === api)
  expect(node).toBeDefined()
  await act(() => node?.click())
  expect(detailRequests()).toEqual(['/api/v1/services/' + api])
  expect(node?.title).toBe('API')
  expect(container.querySelector('.map-details h3')?.textContent).toBe('API')
})

type MapPoint = { x: number; y: number }

function svgPoints(path: SVGPathElement) {
  const commands = (path.getAttribute('d') ?? '').matchAll(/([MLHVh])\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g)
  const points: MapPoint[] = []
  let x = 0, y = 0
  for (const [, command, first, second] of commands) {
    if (command === 'H') x = Number(first)
    else if (command === 'h') x += Number(first)
    else if (command === 'V') y = Number(first)
    else { x = Number(first); y = Number(second) }
    points.push({ x, y })
  }
  expect(points.length).toBeGreaterThan(1)
  return points
}

function pathSegments(points: MapPoint[]) {
  return points.slice(1).map((point, index) => [points[index], point] as const)
}

const topologyCases = [
  { total: 0, connections: [] },
  { total: 1, connections: [] },
  { total: 3, connections: [[0, 1], [1, 0], [0, 2], [2, 0]] },
  { total: 7, connections: [[0, 6]] },
  { total: 9, connections: [[0, 7], [2, 6], [0, 5], [2, 3]] },
  { total: 10, connections: [[3, 6], [6, 3], [0, 7], [7, 0], [2, 9], [9, 2], [0, 8], [2, 8], [8, 3]] },
  { total: 21, connections: [[0, 18], [18, 0], [2, 20], [20, 2], [1, 15], [6, 19], [6, 10], [11, 12], [20, 8]] },
]

it.each(topologyCases)('routes observed edges around service cards with $total topology nodes', async ({ total, connections }) => {
  const services = Array.from({ length: total }, (_, index) => service(id(100 + index), 'Service ' + (index + 1)))
  mock({
    ['GET ' + projectPath + '/services']: () => page(services.slice(0, 20), 1, Math.ceil(total / 20)),
    ['GET ' + projectPath + '/topology']: () => Response.json({
      services: services.map(({ id }) => health(id)),
      edges: connections.map(([from, to]) => ({
        from_service_id: services[from].id, to_service_id: services[to].id, evidence_source: 'trace', last_observed_at: null,
      })),
      generated_at: createdAt,
    }),
  })
  await open('/service-map' + scope)
  const nodes = [...container.querySelectorAll<HTMLButtonElement>('.catalog-map-canvas .map-node')]
  const paths = [...container.querySelectorAll<SVGPathElement>('.catalog-map-canvas .map-edge')]
  expect(nodes).toHaveLength(total)
  expect(paths).toHaveLength(connections.length)
  if (!total) expect(container.textContent).toContain('No topology nodes in this environment')
  if (!connections.length) return

  const [,, width, height] = paths[0].ownerSVGElement!.getAttribute('viewBox')!.split(' ').map(Number)
  const points = paths.map(svgPoints)
  const centers = nodes.map(({ style }) => ({
    x: parseFloat(style.left) / 100 * width, y: parseFloat(style.top) / 100 * height,
  }))

  for (const [index, [from, to]] of connections.entries()) {
    const route = points[index]
    for (const { x, y } of route) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(width)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(height)
    }
    const segments = pathSegments(route).filter(([a, b]) => a.x !== b.x || a.y !== b.y)
    for (const [a, b] of segments) {
      expect(a.x === b.x || a.y === b.y).toBe(true)
      centers.forEach(({ x, y }, node) => {
        const clearance = node === from || node === to ? -0.01 : 2
        const hits = Math.max(a.x, b.x) > x - 88 - clearance && Math.min(a.x, b.x) < x + 88 + clearance
          && Math.max(a.y, b.y) > y - 28 - clearance && Math.min(a.y, b.y) < y + 28 + clearance
        expect(hits, 'Edge ' + (from + 1) + ' to ' + (to + 1) + ' crosses card ' + (node + 1)).toBe(false)
      })
    }

    const [start] = segments[0]
    const [beforeEnd, end] = segments[segments.length - 1]
    const edgeDistance = ({ x, y }: MapPoint, center: MapPoint) =>
      Math.max(Math.abs(x - center.x) - 88, Math.abs(y - center.y) - 28)
    expect(edgeDistance(start, centers[from])).toBeLessThan(5)
    expect(edgeDistance(end, centers[to])).toBeLessThan(5)
    expect(edgeDistance(beforeEnd, centers[to])).toBeGreaterThan(edgeDistance(end, centers[to]))
    expect(paths[index].getAttribute('marker-end')).toMatch(/^url\(#.+\)$/)

    for (const [other, [otherFrom, otherTo]] of connections.entries()) {
      if (other <= index) continue
      const reverse = otherFrom === to && otherTo === from
      const independent = ![from, to].includes(otherFrom) && ![from, to].includes(otherTo)
      if (!reverse && !independent) continue
      for (const [a, b] of segments) for (const [c, d] of pathSegments(points[other])) {
        const overlapX = Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) > Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x))
        const overlapY = Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) > Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y))
        expect((a.y === b.y && a.y === c.y && a.y === d.y && overlapX)
          || (a.x === b.x && a.x === c.x && a.x === d.x && overlapY),
          'Edges ' + (from + 1) + ' to ' + (to + 1) + ' and ' + (otherFrom + 1) + ' to ' + (otherTo + 1) + ' share a segment').toBe(false)
      }
    }
  }
})

it.each([
  { method: 'PUT', moved: worker },
  { method: 'PUT', moved: api },
  { method: 'DELETE', moved: worker },
  { method: 'DELETE', moved: api },
])('does not send $method when either dependency endpoint changes environments', async ({ method, moved }) => {
  let changed = false
  const to = '/services/' + worker + '/dependencies/' + api
  const fetcher = mock({
    ['GET /services/' + moved]: () => Response.json({
      ...service(moved, moved === worker ? 'Worker' : 'API'),
      environment_id: changed ? production : staging,
    }),
    ['GET /services/' + worker + '/dependencies']: () => Response.json({
      items: method === 'DELETE' ? [{ from_service_id: worker, to_service_id: api, kind: 'calls' }] : [],
    }),
    [method + ' ' + to]: empty,
  })
  await open('/service-map' + scope + '&service_id=' + worker)
  await click('Manage dependencies')
  if (method === 'PUT') await change('Target service', api)
  changed = true
  const before = fetcher.mock.calls.length
  await click(method === 'PUT' ? 'Add dependency' : 'Remove dependency to API')
  const requests = fetcher.mock.calls.slice(before)
  expect(requests.some(([, init]) => init?.method === method)).toBe(false)
  expect(requests.some(([url, init]) => init?.method === 'GET' && String(url).endsWith('/services/' + moved))).toBe(true)
})
