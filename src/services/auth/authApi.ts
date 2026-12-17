import type { SessionIdentity } from '../../features/auth/sessionModel'
import type { HttpClient } from '../http/client'
import { isRecord, isUuid } from '../http/decode'

type AuthUserDto = { id: string; email: string; created_at: string }

function decodeAuthUser(body: unknown): AuthUserDto {
  if (!isRecord(body) || !isUuid(body.id) || typeof body.email !== 'string'
    || typeof body.created_at !== 'string' || !Number.isFinite(Date.parse(body.created_at))) {
    throw new Error('Invalid auth session')
  }
  return { id: body.id, email: body.email, created_at: body.created_at }
}

export function createAuthApi(http: HttpClient) {
  return {
    async readSession(signal?: AbortSignal): Promise<SessionIdentity> {
      const { data } = await http.request({
        path: '/api/v1/auth/me', signal, session: 'refresh', response: { kind: 'json', decode: decodeAuthUser },
      })
      return { userId: data.id }
    },
    async logout(signal?: AbortSignal) {
      http.resetSession()
      return http.request({ method: 'POST', path: '/api/v1/auth/logout', signal, response: { kind: 'empty' } })
    },
  }
}

export type AuthApi = ReturnType<typeof createAuthApi>
