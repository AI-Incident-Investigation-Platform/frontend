import type { ProjectPage } from '../../entities/project'
import type { HttpClient } from '../http/client'
import { isRecord, isUuid } from '../http/decode'

type ProjectDto = { id: string; name: string; slug: string }
type ProjectsPageDto = { items: ProjectDto[]; page: number; per_page: number; total: number; pages: number }

function decodeProject(body: unknown): ProjectDto {
  if (!isRecord(body) || !isUuid(body.id) || typeof body.name !== 'string' || typeof body.slug !== 'string') {
    throw new Error('Invalid project summary')
  }
  return { id: body.id, name: body.name, slug: body.slug }
}

function integerAtLeast(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum
}

function decodePage<T>(body: unknown, decode: (item: unknown) => T) {
  if (!isRecord(body) || !Array.isArray(body.items) || !integerAtLeast(body.page, 1)
    || !integerAtLeast(body.per_page, 1) || !integerAtLeast(body.total, 0) || !integerAtLeast(body.pages, 0)) {
    throw new Error('Invalid projects page')
  }
  return { items: body.items.map(decode), page: body.page, per_page: body.per_page, total: body.total, pages: body.pages }
}

function decodeProjectsPage(body: unknown): ProjectsPageDto {
  return decodePage(body, decodeProject)
}

function scopedItem(body: unknown, projectId: string) {
  if (!isRecord(body) || !isUuid(body.id) || body.project_id !== projectId || typeof body.name !== 'string') {
    throw new Error('Invalid project item')
  }
  return { id: body.id, name: body.name }
}

function decodeAccess(body: unknown) {
  if (!isRecord(body) || !integerAtLeast(body.acl_version, 0) || typeof body.role !== 'string'
    || !Array.isArray(body.permissions) || !body.permissions.every((value): value is string => typeof value === 'string')) {
    throw new Error('Invalid project permissions')
  }
  return { role: body.role, aclVersion: body.acl_version, permissions: new Set(body.permissions) }
}

function invitation(item: unknown, userId: string, status: string) {
  if (!isRecord(item) || !isUuid(item.id) || item.user_id !== userId || item.status !== status
    || !isRecord(item.role) || typeof item.role.name !== 'string') throw new Error('Invalid invitation')
  return { id: item.id, project: decodeProject(item.project), role: item.role.name }
}

export type Invitation = ReturnType<typeof invitation>
export type ProjectsApi = ReturnType<typeof createProjectsApi>
export type Access = ReturnType<typeof decodeAccess>

export function createProjectsApi(http: HttpClient) {
  async function get<T>(path: string, signal: AbortSignal, decode: (body: unknown) => T, query?: URLSearchParams) {
    return (await http.request({
      path: '/api/v1' + path, query, signal, session: 'refresh', response: { kind: 'json', decode },
    })).data
  }

  return {
    project(id: string, signal: AbortSignal) {
      return get('/projects/' + id, signal, (body) => {
        const item = decodeProject(body)
        if (item.id !== id) throw new Error('Project mismatch')
        return item
      })
    },
    access(id: string, signal: AbortSignal) {
      return get('/projects/' + id + '/my-permissions', signal, decodeAccess)
    },
    environments(id: string, page: number, signal: AbortSignal) {
      return get('/projects/' + id + '/environments', signal, (body) => decodePage(body, (item) => {
        if (!isRecord(item) || typeof item.is_production !== 'boolean' || typeof item.slug !== 'string') {
          throw new Error('Invalid environment')
        }
        return { ...scopedItem(item, id), production: item.is_production, slug: item.slug }
      }), new URLSearchParams({ page: String(page), per_page: '20' }))
    },
    services(id: string, environmentId: string, page: number, signal: AbortSignal) {
      return get('/projects/' + id + '/services', signal, (body) => decodePage(body, (item) => {
        if (!isRecord(item) || item.environment_id !== environmentId) throw new Error('Environment mismatch')
        return scopedItem(item, id)
      }), new URLSearchParams({ page: String(page), per_page: '20', environment_id: environmentId }))
    },
    async create(data: { name: string; slug: string; description?: string }, signal: AbortSignal) {
      return (await http.request({
        path: '/api/v1/projects', method: 'POST', signal, body: { kind: 'json', data },
        response: { kind: 'json', decode: decodeProject },
      })).data
    },
    invitations(userId: string, signal: AbortSignal) {
      return get('/invitations', signal, (body) => {
        if (!isRecord(body) || !Array.isArray(body.items)) throw new Error('Invalid invitations')
        return body.items.map((item) => invitation(item, userId, 'pending'))
      })
    },
    async accept(userId: string, invite: Invitation, signal: AbortSignal) {
      return (await http.request({
        path: '/api/v1/invitations/' + invite.id + '/accept', method: 'POST', signal,
        response: { kind: 'json', decode(body) {
          const result = invitation(body, userId, 'accepted')
          if (result.id !== invite.id || result.project.id !== invite.project.id) throw new Error('Invitation mismatch')
          return result.project
        } },
      })).data
    },
    async decline(id: string, signal: AbortSignal) {
      await http.request({
        path: '/api/v1/invitations/' + id + '/decline', method: 'POST', signal, response: { kind: 'empty' },
      })
    },
    async list({ page, perPage, signal }: { page: number; perPage: number; signal?: AbortSignal }): Promise<ProjectPage> {
      const query = new URLSearchParams({ page: String(page), per_page: String(perPage) })
      const { data } = await http.request({
        path: '/api/v1/projects', query, signal, session: 'refresh', response: { kind: 'json', decode: decodeProjectsPage },
      })
      return {
        projects: data.items.map(({ id, name, slug }) => ({ projectId: id, name, slug })),
        page: data.page, perPage: data.per_page, total: data.total, pages: data.pages,
      }
    },
  }
}
