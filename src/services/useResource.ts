import { useCallback, useEffect, useState } from 'react'

type Load<T> = (signal: AbortSignal) => Promise<T>
type Result<T> = { data: T; error?: never } | { error: unknown; data?: never }

// The callback identity includes every input. Never expose a previous scope during render.
export function useResource<T>(load: Load<T> | null, retainOnReload = false) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ load: Load<T>; revision: number; value: Result<T> }>()

  if (result && (result.load !== load || (!retainOnReload && result.revision !== revision))) setResult(undefined)

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    const { signal } = controller
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const data = await load(signal)
        if (!signal.aborted) setResult({ load, revision, value: { data } })
      } catch (error) {
        if (!signal.aborted) setResult({ load, revision, value: { error } })
      }
    })
    return () => controller.abort()
  }, [load, revision])

  const current = result?.load === load && (retainOnReload || result.revision === revision) ? result.value : undefined
  const reload = useCallback(() => setRevision((n) => n + 1), [])
  function update(data: T) {
    if (load) setResult({ load, revision, value: { data } })
  }
  return { data: current?.data, error: current?.error, loading: !!load && !current,
    refreshing: !!load && result?.revision !== revision, reload, update }
}
