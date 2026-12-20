import { useCallback, useEffect, useRef } from 'react'
import { useRealtime } from '../../app/RealtimeScope'
import { activeStatuses, type InvestigationsApi } from '../../services/investigationsApi'
import { useResource } from '../../services/useResource'

export function useRunStatus(api: InvestigationsApi, id: string | undefined, incidentId?: string) {
  const { connection } = useRealtime()
  const read = useCallback((signal: AbortSignal) => api.read(id!, incidentId, signal), [api, id, incidentId])
  const result = useResource(id ? read : null, true)
  const { data, reload } = result
  const polls = useRef({ id, count: 0 })
  useEffect(() => {
    if (polls.current.id !== id) polls.current = { id, count: 0 }
    if (!data || !activeStatuses.includes(data.status) || polls.current.count >= 60) return
    const timer = window.setTimeout(() => {
      polls.current.count++
      reload()
    }, connection === 'Connected' ? 30000 : 5000)
    return () => window.clearTimeout(timer)
  }, [data, id, reload, connection])
  return result
}
