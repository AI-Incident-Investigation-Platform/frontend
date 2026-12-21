import { useCallback, useEffect } from 'react'
import { useRealtime } from '../../app/RealtimeScope'
import { HttpError } from '../../services/http/errors'
import { activeStatuses, type InvestigationsApi } from '../../services/investigationsApi'
import { useResource } from '../../services/useResource'

export function useRunStatus(api: InvestigationsApi, id: string | undefined, incidentId?: string) {
  const { connection } = useRealtime()
  const read = useCallback((signal: AbortSignal) => api.read(id!, incidentId, signal), [api, id, incidentId])
  const result = useResource(id ? read : null, true)
  const { data, error, refreshing, reload } = result
  const retryable = error instanceof HttpError && (error.kind === 'network' || (error.status ?? 0) >= 500)
  const shouldPoll = retryable || (data !== undefined && activeStatuses.includes(data.status))
  useEffect(() => {
    if (!shouldPoll || refreshing) return
    const timer = window.setTimeout(reload, connection === 'Connected' ? 30000 : 5000)
    return () => window.clearTimeout(timer)
  }, [shouldPoll, refreshing, reload, connection])
  return result
}
