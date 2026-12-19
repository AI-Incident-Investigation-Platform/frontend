import { expect, it, vi } from 'vitest'
import { createHttpClient } from '../http/client'
import { createProjectsApi } from './projectsApi'

it('decodes the projects page and keeps cursor pagination separate', async () => {
  const id = '085f6793-ff54-4bfc-b79c-391dbbb68251'
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({
      items: [{ id, name: 'Test Project', slug: 'test-project' }], page: 2, per_page: 1, total: 2, pages: 2,
    }))
    .mockResolvedValueOnce(Response.json({ items: [], next_cursor: 'fixture-cursor' }))
    .mockResolvedValueOnce(Response.json({ items: [], next_cursor: null }))
  const client = createHttpClient(fetcher)
  const projects = createProjectsApi(client)
  await expect(projects.list({ page: 2, perPage: 1 })).resolves.toEqual({
    projects: [{ projectId: id, name: 'Test Project', slug: 'test-project' }], page: 2, perPage: 1, total: 2, pages: 2,
  })
  const query = new URLSearchParams({ project_id: id, cursor: 'a+b /' })
  await expect(client.request({ path: '/api/v1/incidents', query, response: { kind: 'json', decode: (value) => value } }))
    .resolves.toMatchObject({ data: { items: [], next_cursor: 'fixture-cursor' } })
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    '/api/v1/projects?page=2&per_page=1',
    '/api/v1/incidents?project_id=' + id + '&cursor=a%2Bb+%2F',
  ])
  await expect(projects.list({ page: 1, perPage: 3 })).rejects.toMatchObject({ kind: 'invalid_response' })
})

it('validates paginated environments and services against both scope IDs', async () => {
  const project = '085f6793-ff54-4bfc-b79c-391dbbb68251'
  const env = '085f6793-ff54-4bfc-b79c-391dbbb68252'
  const service = '085f6793-ff54-4bfc-b79c-391dbbb68253'
  const page = { page: 2, per_page: 20, pages: 2, total: 21 }
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ ...page, items: [
      { id: env, project_id: project, name: 'Production', slug: 'prod', is_production: true },
    ] }))
    .mockResolvedValueOnce(Response.json({ ...page, items: [
      { id: service, project_id: project, environment_id: project, name: 'Wrong scope' },
    ] }))
    .mockResolvedValueOnce(Response.json({ ...page, page: 3, items: [] }))
  const api = createProjectsApi(createHttpClient(fetcher))
  const signal = new AbortController().signal
  await expect(api.environments(project, 2, signal)).resolves.toMatchObject({ items: [{ id: env }] })
  await expect(api.services(project, env, 2, signal)).rejects.toMatchObject({ kind: 'invalid_response' })
  await expect(api.environments(project, 3, signal)).resolves.toMatchObject({ page: 3, pages: 2, total: 21, items: [] })
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    '/api/v1/projects/' + project + '/environments?page=2&per_page=20',
    '/api/v1/projects/' + project + '/services?page=2&per_page=20&environment_id=' + env,
    '/api/v1/projects/' + project + '/environments?page=3&per_page=20',
  ])
})
