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

function decodeProjectsPage(body: unknown): ProjectsPageDto {
  if (!isRecord(body) || !Array.isArray(body.items) || !integerAtLeast(body.page, 1)
    || !integerAtLeast(body.per_page, 1) || !integerAtLeast(body.total, 0) || !integerAtLeast(body.pages, 0)) {
    throw new Error('Invalid projects page')
  }
  return { items: body.items.map(decodeProject), page: body.page, per_page: body.per_page, total: body.total, pages: body.pages }
}

export function createProjectsApi(http: HttpClient) {
  return {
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
