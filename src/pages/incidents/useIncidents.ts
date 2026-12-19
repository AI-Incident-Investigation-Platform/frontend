import { useCallback, useMemo, useState } from 'react'
import { useScope } from '../../app/useScope'
import { createIncidentsApi } from '../../services/incidentsApi'
import { createProjectsApi } from '../../services/projects/projectsApi'
import { useResource } from '../../services/useResource'

export function useIncidents() {
  const scope = useScope()
  const { http, project: { id: project }, environment: { id: environment } } = scope
  const api = useMemo(() => createIncidentsApi(http, project, environment), [http, project, environment])
  return { ...scope, api, manage: scope.access.permissions.has('incident.manage') }
}

export function useCatalog() {
  const { http, project: { id: project }, environment: { id: environment } } = useScope()
  const [page, setPage] = useState(1)
  const [previous, setPrevious] = useState<{ id: string; name: string }[]>([])
  const result = useResource(useCallback((signal: AbortSignal) =>
    createProjectsApi(http).services(project, environment, page, signal), [http, project, environment, page]))
  const items = [...previous, ...result.data?.items ?? []]
  function more() {
    if (!result.data || result.data.pages <= page) return
    setPrevious(items)
    setPage(page + 1)
  }
  return { ...result, items, more: page < (result.data?.pages ?? 0) ? more : undefined }
}

export type Catalog = ReturnType<typeof useCatalog>
