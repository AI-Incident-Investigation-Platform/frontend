export type ProjectSummary = {
  projectId: string
  name: string
  slug: string
}

export type ProjectPage = {
  projects: ProjectSummary[]
  page: number
  perPage: number
  total: number
  pages: number
}
