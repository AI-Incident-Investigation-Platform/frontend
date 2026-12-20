import { useCallback, useState } from 'react'
import type { CursorPage } from './http/decode'
import { useResource } from './useResource'

type LoadPage<T> = (cursor: string | null, signal: AbortSignal) => Promise<CursorPage<T>>

export function useCursor<T extends { id: string }>(load: LoadPage<T>) {
  const [state, setState] = useState<{ load: LoadPage<T>; items: T[]; cursors: string[] }>({ load, items: [], cursors: [] })
  if (state.load !== load) setState({ load, items: [], cursors: [] })
  const cursor = state.cursors.at(-1) ?? null
  const page = useResource(useCallback((signal: AbortSignal) => load(cursor, signal), [load, cursor]))
  const items = [...new Map([...state.items, ...page.data?.items ?? []].map((row) => [row.id, row])).values()]
  const next = page.data?.next
  const more = next && !state.cursors.includes(next) ? () =>
    setState({ load, items, cursors: [...state.cursors, next] }) : undefined
  function refresh() {
    if (cursor) setState({ load, items: [], cursors: [] })
    else page.reload()
  }
  return { ...page, items, more, refresh, appending: !!cursor && page.loading }
}
