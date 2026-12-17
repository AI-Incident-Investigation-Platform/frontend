import { describeHttpError, HttpError } from '../../services/http/errors'

export function describeProfileWriteError(error: unknown) {
  if (error instanceof HttpError) {
    if (error.status === 401) return describeHttpError(error, 'Refresh the profile to check your session, then try again.')
    if (error.kind === 'network' || error.kind === 'invalid_response' || (error.status ?? 0) >= 500) {
      return describeHttpError(error, 'The change could not be confirmed. Refresh the profile to check.')
    }
  }
  return describeHttpError(error)
}
