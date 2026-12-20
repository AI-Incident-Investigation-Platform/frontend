import { useCallback, useEffect, useRef, useState } from 'react'
import { HttpError } from '../http/errors'
import { useResource } from '../useResource'
import type { ProjectsApi } from './projectsApi'

export function useCatalogPage(api: ProjectsApi, projectId: string, environmentId?: string) {
  const [page, setPage] = useState(1)
  const [labels, setLabels] = useState<{ scope: string; names: ReadonlyMap<string, string> }>()
  const scope = projectId + ':' + environmentId
  const load = useCallback(async (signal: AbortSignal) => {
    const result = await api.services(projectId, environmentId ?? '', page, signal)
    if (!signal.aborted) setLabels((previous) => {
      const names = new Map(previous?.scope === scope ? previous.names : undefined)
      for (const { id, name } of result.items) names.set(id, name)
      return { scope, names }
    })
    return result
  }, [api, projectId, environmentId, page, scope])
  const result = useResource(environmentId ? load : null, true)
  function reset() {
    setLabels(undefined)
    setPage(1)
    result.reload()
  }
  return { ...result, page, setPage, reset, labels: labels?.scope === scope ? labels.names : undefined }
}

export function useCatalogMutation() {
  const active = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  useEffect(() => () => active.current?.abort(), [])

  async function run<T>(operation: (signal: AbortSignal) => Promise<T>, done: (value: T) => void, failed?: (error: unknown) => void) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setPending(true)
    setError(undefined)
    try {
      const result = await operation(controller.signal)
      if (!controller.signal.aborted) done(result)
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error)
        failed?.(error)
      }
    } finally {
      if (active.current === controller) active.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return { pending, error, clearError: () => setError(undefined), run }
}

export function uncertainOutcome(error: unknown) {
  return error instanceof HttpError && (error.kind === 'network' || error.kind === 'invalid_response'
    || (error.status !== undefined && error.status >= 500))
}

export function useScopedServiceNames(api: ProjectsApi, projectId: string, environmentId: string,
  ids: readonly string[], known: ReadonlyMap<string, string>) {
  const unknown = [...new Set(ids)].filter((id) => !known.has(id)).sort().join(',')
  const load = useCallback(async (signal: AbortSignal) => {
    const labels = new Map<string, string>()
    const missing = unknown.split(',')
    for (let start = 0; start < missing.length && !signal.aborted; start += 4) {
      await Promise.all(missing.slice(start, start + 4).map(async (id) => {
        try {
          const service = await api.service({ projectId, environmentId }, id, signal)
          labels.set(service.id, service.name)
        } catch { /* Do not expose a label unless the service is verified in this scope. */ }
      }))
    }
    return labels
  }, [api, projectId, environmentId, unknown])
  const result = useResource(unknown ? load : null)
  return { names: new Map([...known, ...result.data ?? []]), resolving: result.loading }
}
