import { useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { HttpClient } from '../services/http/client'
import type { Access } from '../services/projects/projectsApi'

type Scope = {
  userId: string
  timezone: string
  http: HttpClient
  project: { id: string; name: string; slug: string }
  environment: { id: string; name: string; slug: string; production: boolean }
  access: Access
  reloadAccess: () => void
  searchScope: string
}

export function useScope() {
  const scope = useOutletContext<Scope>()
  const zone = scope.timezone
  const format = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: zone })
    } catch {
      return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' })
    }
  }, [zone])
  return { ...scope, zone: format.resolvedOptions().timeZone, date: (value: string) => format.format(new Date(value)) }
}
