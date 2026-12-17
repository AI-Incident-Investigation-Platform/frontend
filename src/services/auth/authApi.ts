import type { SessionIdentity } from '../../features/auth/sessionModel'
import type { HttpClient } from '../http/client'
import { isRecord, isUuid } from '../http/decode'
import { HttpError } from '../http/errors'

type AuthUserDto = { id: string; email: string; created_at: string }
export type AuthPurpose = 'login' | 'register'
type ChallengeTimingDto = { challenge_id: string; expires_in: number; resend_after: number; delivery_status: 'queued' }
type ChallengeDto = ChallengeTimingDto & { masked_email: string }
type EmailChangeDto = ChallengeDto & { masked_new_email: string }

export type BackendChallenge = {
  id: string
  maskedEmail: string
  expiresAt: number
  resendAvailableAt: number
  attemptsRemaining?: number
}

export type SignInChallenge = BackendChallenge & { purpose: AuthPurpose }
export type EmailChangeChallenge = BackendChallenge & { maskedNewEmail: string }

function decodeAuthUser(body: unknown): AuthUserDto {
  if (!isRecord(body) || !isUuid(body.id) || typeof body.email !== 'string'
    || typeof body.created_at !== 'string' || !Number.isFinite(Date.parse(body.created_at))) {
    throw new Error('Invalid auth session')
  }
  return { id: body.id, email: body.email, created_at: body.created_at }
}

function challengeTiming(body: Record<string, unknown>): ChallengeTimingDto {
  const { challenge_id, expires_in, resend_after, delivery_status } = body
  if (typeof challenge_id !== 'string' || !/^ch_[\w-]{20,120}$/.test(challenge_id)
    || typeof expires_in !== 'number' || !Number.isSafeInteger(expires_in)
    || typeof resend_after !== 'number' || !Number.isSafeInteger(resend_after) || resend_after < 0
    || delivery_status !== 'queued') throw new Error('Invalid OTP challenge')
  return { challenge_id, expires_in, resend_after, delivery_status }
}

function decodeResend(body: unknown) {
  if (!isRecord(body)) throw new Error('Invalid OTP resend')
  return challengeTiming(body)
}

function decodeChallenge(body: unknown): ChallengeDto {
  if (!isRecord(body) || typeof body.masked_email !== 'string' || !body.masked_email) {
    throw new Error('Invalid sign-in challenge')
  }
  return { ...challengeTiming(body), masked_email: body.masked_email }
}

function decodeEmailChange(body: unknown): EmailChangeDto {
  if (!isRecord(body) || typeof body.masked_new_email !== 'string' || !body.masked_new_email) {
    throw new Error('Invalid email change challenge')
  }
  return { ...decodeChallenge(body), masked_new_email: body.masked_new_email }
}

function decodeVerified(body: unknown) {
  if (!isRecord(body) || typeof body.account_created !== 'boolean') throw new Error('Invalid verification response')
  return { user: decodeAuthUser(body.user), account_created: body.account_created }
}

function challengeState(dto: ChallengeTimingDto, maskedEmail: string): BackendChallenge {
  const now = Date.now()
  return {
    id: dto.challenge_id, maskedEmail,
    expiresAt: now + dto.expires_in * 1000, resendAvailableAt: now + dto.resend_after * 1000,
  }
}

export function createAuthApi(http: HttpClient) {
  async function post<T>(action: string, data: unknown, status: number, decode: (body: unknown) => T, signal: AbortSignal) {
    const response = await http.request({
      method: 'POST', path: '/api/v1/auth/' + action, signal,
      body: { kind: 'json', data }, response: { kind: 'json', decode },
    })
    if (response.status !== status) {
      throw new HttpError('invalid_response', 'The backend returned an unexpected status.', { status: response.status })
    }
    return response.data
  }

  return {
    async start(purpose: AuthPurpose, email: string, signal: AbortSignal): Promise<SignInChallenge> {
      const data = await post(purpose, { email }, 202, decodeChallenge, signal)
      return { ...challengeState(data, data.masked_email), purpose }
    },
    async verifyOtp(challenge: SignInChallenge, code: string, signal: AbortSignal) {
      await post('otp/verify', { challenge_id: challenge.id, code }, 200, decodeVerified, signal)
    },
    async resendOtp(challenge: SignInChallenge, signal: AbortSignal): Promise<SignInChallenge> {
      const data = await post('otp/resend', { challenge_id: challenge.id }, 202, decodeResend, signal)
      return { ...challengeState(data, challenge.maskedEmail), purpose: challenge.purpose }
    },
    async startEmailChange(email: string, signal: AbortSignal): Promise<EmailChangeChallenge> {
      const data = await post('email/change', { new_email: email }, 202, decodeEmailChange, signal)
      return { ...challengeState(data, data.masked_email), maskedNewEmail: data.masked_new_email }
    },
    async verifyEmailChange(challenge: EmailChangeChallenge, code: string, newCode: string, signal: AbortSignal) {
      await post('email/change/verify', { challenge_id: challenge.id, code, new_code: newCode }, 200, decodeAuthUser, signal)
    },
    async readSession(signal?: AbortSignal): Promise<SessionIdentity> {
      const { data } = await http.request({
        path: '/api/v1/auth/me', signal, session: 'refresh', response: { kind: 'json', decode: decodeAuthUser },
      })
      return { userId: data.id, email: data.email }
    },
    async logout(signal?: AbortSignal) {
      http.resetSession()
      return http.request({ method: 'POST', path: '/api/v1/auth/logout', signal, response: { kind: 'empty' } })
    },
  }
}

export type AuthApi = ReturnType<typeof createAuthApi>
