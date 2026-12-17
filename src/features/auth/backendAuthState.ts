import { describeHttpError, HttpError } from '../../services/http/errors'

export function timeRemaining(deadline: number, now: number) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function retryDeadline(value: string | undefined, now: number) {
  if (!value) return undefined
  const deadline = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value)
  return Number.isFinite(deadline) ? Math.max(now, deadline) : undefined
}

export function describeCodeError(error: unknown) {
  if (!(error instanceof HttpError)) return describeHttpError(error)
  if (error.code === 'auth.otp_invalid') {
    const left = error.details.attemptsLeft
    return describeHttpError(error, left === undefined ? 'Incorrect code.' : 'Incorrect code. Attempts remaining: ' + left + '.')
  }
  if (error.code === 'auth.otp_expired') return describeHttpError(error, 'The code has expired.')
  if (error.status === 410) return describeHttpError(error, 'This verification is no longer valid. Start again.')
  return describeHttpError(error)
}

export function describeDeliveryError(error: unknown) {
  if (error instanceof HttpError && error.status && error.status >= 500) {
    return describeHttpError(error, 'Could not confirm that the email was queued. Try again.')
  }
  return describeHttpError(error)
}
