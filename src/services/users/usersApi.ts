import type { HttpClient } from '../http/client'
import { isRecord, isUuid } from '../http/decode'

type WorkingHoursDto = { starts_at: string; ends_at: string; days: number[] }

export type UserPatch = {
  username?: string
  display_name?: string | null
  timezone?: string
  working_hours?: WorkingHoursDto | null
}

type UserDto = {
  id: string
  username: string
  display_name: string | null
  email: string
  timezone: string
  working_hours: WorkingHoursDto | null
  avatar_url: string | null
  onboarded_at: string | null
  created_at: string
}

export type Profile = {
  userId: string
  username: string
  displayName: string | null
  email: string
  timezone: string
  hours: { startsAt: string; endsAt: string; days: number[] } | null
  avatarUrl: string | null
  onboardedAt: string | null
}

export const usernamePattern = /^[A-Za-z0-9][A-Za-z0-9-]{1,30}[A-Za-z0-9]$/
export const avatarTypes = ['image/png', 'image/jpeg', 'image/webp']
export const defaultAvatarBytes = 1_048_576
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})?$/
const usersPath = '/api/v1/users'
const ownPath = usersPath + '/me'

function isTime(value: unknown): value is string {
  return typeof value === 'string' && timePattern.test(value)
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isAvatarUrl(value: unknown, userId: string): value is string {
  const prefix = usersPath + '/' + userId + '/avatar?v='
  return typeof value === 'string' && value.startsWith(prefix) && isUuid(value.slice(prefix.length))
}

function decodeHours(body: unknown): WorkingHoursDto | null {
  if (body === null) return null
  if (!isRecord(body) || !isTime(body.starts_at) || !isTime(body.ends_at)
    || !Array.isArray(body.days) || body.days.length < 1 || body.days.length > 7
    || !body.days.every((day: unknown) => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7)
    || new Set(body.days).size !== body.days.length) throw new Error('Invalid working hours')
  return { starts_at: body.starts_at, ends_at: body.ends_at, days: body.days }
}

function decodeUser(body: unknown): UserDto {
  if (!isRecord(body) || !isUuid(body.id) || typeof body.username !== 'string'
    || !(body.display_name === null || typeof body.display_name === 'string')
    || typeof body.email !== 'string' || typeof body.timezone !== 'string'
    || !(body.avatar_url === null || isAvatarUrl(body.avatar_url, body.id))
    || !(body.onboarded_at === null || isTimestamp(body.onboarded_at)) || !isTimestamp(body.created_at)) {
    throw new Error('Invalid user profile')
  }
  return {
    id: body.id, username: body.username, display_name: body.display_name, email: body.email,
    timezone: body.timezone, working_hours: decodeHours(body.working_hours), avatar_url: body.avatar_url,
    onboarded_at: body.onboarded_at, created_at: body.created_at,
  }
}

function toProfile(user: UserDto): Profile {
  const hours = user.working_hours
  return {
    userId: user.id, username: user.username, displayName: user.display_name, email: user.email,
    timezone: user.timezone, hours: hours && { startsAt: hours.starts_at, endsAt: hours.ends_at, days: hours.days },
    avatarUrl: user.avatar_url, onboardedAt: user.onboarded_at,
  }
}

function decodeAvailability(body: unknown) {
  if (!isRecord(body) || typeof body.username !== 'string' || typeof body.available !== 'boolean') {
    throw new Error('Invalid username availability')
  }
  return { username: body.username, available: body.available }
}

export function createUsersApi(http: HttpClient) {
  const userResponse = { kind: 'json', decode: decodeUser } as const
  return {
    async readProfile(signal: AbortSignal) {
      const { data } = await http.request({ path: ownPath, signal, session: 'refresh', response: userResponse })
      return toProfile(data)
    },
    async patchProfile(patch: UserPatch, signal: AbortSignal) {
      const { data } = await http.request({
        path: ownPath, method: 'PATCH', signal, body: { kind: 'json', data: patch }, response: userResponse,
      })
      return toProfile(data)
    },
    async checkUsername(username: string, signal: AbortSignal) {
      const { data } = await http.request({
        path: usersPath + '/username-availability', query: new URLSearchParams({ username }),
        signal, session: 'refresh', response: { kind: 'json', decode: decodeAvailability },
      })
      return data
    },
    async uploadAvatar(file: File, signal: AbortSignal) {
      const { data } = await http.request({
        path: ownPath + '/avatar', method: 'PUT', signal, body: { kind: 'raw', data: file, mime: file.type },
        response: userResponse,
      })
      return toProfile(data)
    },
    async deleteAvatar(signal: AbortSignal) {
      await http.request({ path: ownPath + '/avatar', method: 'DELETE', signal, response: { kind: 'empty' } })
    },
  }
}

export type UsersApi = ReturnType<typeof createUsersApi>
