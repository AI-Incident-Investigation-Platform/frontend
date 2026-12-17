import type { AuthApi } from '../../services/auth/authApi'
import { HttpError } from '../../services/http/errors'
import type { Profile, UsersApi } from '../../services/users/usersApi'

export type SessionIdentity = {
  userId: string
  email: string
}

export type Account = { identity: SessionIdentity; profile: Profile }

export async function readAccount(auth: AuthApi, users: UsersApi, signal: AbortSignal): Promise<Account> {
  const identity = await auth.readSession(signal)
  const profile = await users.readProfile(signal)
  if (identity.userId !== profile.userId) {
    throw new HttpError('invalid_response', 'The profile does not match the session.', { code: 'session.profile_mismatch' })
  }
  return { identity, profile }
}
