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
