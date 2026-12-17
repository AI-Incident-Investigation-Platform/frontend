import { useState, type FormEvent } from 'react'
import { useAuthRequest } from '../../features/auth/useAuthRequest'
import { readAccount, type Account } from '../../features/auth/sessionModel'
import type { AuthApi } from '../../services/auth/authApi'
import { describeHttpError, HttpError } from '../../services/http/errors'
import { avatarTypes, defaultAvatarBytes, type Profile, type UserPatch, type UsersApi } from '../../services/users/usersApi'
import { Button, TextInput } from '../../shared/ui/controls'
import { Panel } from '../../shared/ui/surfaces'
import { EmailChangeForm } from './EmailChangeForm'
import { ProfileForm } from './ProfileForm'
import { describeProfileWriteError } from './profileErrors'
import './profile.css'

type Props = Account & {
  auth: AuthApi
  users: UsersApi
  onAccount: (account: Account) => void
  onSessionChanged: () => void
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  const [unavailable, setUnavailable] = useState(false)
  return url && !unavailable
    ? <img className="profile-avatar" src={url} alt="Profile avatar" onError={() => setUnavailable(true)} />
    : <span className="profile-avatar profile-avatar--fallback" aria-label="Default avatar" role="img">
      {Array.from(name.trim()).slice(0, 2).join('').toUpperCase()}
    </span>
}

export function ProfilePage({ identity, profile, auth, users, onAccount, onSessionChanged }: Props) {
  const [file, setFile] = useState<File>()
  const [fileInputKey, setFileInputKey] = useState(0)
  const [avatarError, setAvatarError] = useState('')
  const [maxBytes, setMaxBytes] = useState<number>()
  const [refreshError, setRefreshError] = useState('')
  const [emailVerified, setEmailVerified] = useState(false)
  const { pending, run } = useAuthRequest<'profile' | 'avatar' | 'sync' | 'email-start' | 'email-verify'>()
  const busy = pending !== null

  function acceptProfile(updated: Profile) {
    if (updated.userId !== identity.userId) {
      onSessionChanged()
      return
    }
    onAccount({ identity, profile: updated })
  }

  async function save(patch: UserPatch) {
    const updated = await run('profile', (signal) => users.patchProfile(patch, signal))
    if (updated) acceptProfile(updated)
    return updated
  }

  async function sync() {
    setRefreshError('')
    try {
      const current = await run('sync', (signal) => readAccount(auth, users, signal))
      if (!current) return
      if (current.identity.userId !== identity.userId) onSessionChanged()
      else onAccount(current)
    } catch (error) {
      if (error instanceof HttpError && (error.status === 401 || error.code === 'session.profile_mismatch')) onSessionChanged()
      else setRefreshError(describeHttpError(error))
    }
  }

  async function changeAvatar(remove: boolean) {
    setAvatarError('')
    if (busy) return
    if (!remove && (!file || !avatarTypes.includes(file.type))) {
      setAvatarError('Choose a PNG, JPEG or WebP image.')
      return
    }
    try {
      const updated = await run('avatar', async (signal) => {
        if (remove) {
          await users.deleteAvatar(signal)
          return { ...profile, avatarUrl: null }
        }
        if (file) return users.uploadAvatar(file, signal)
      })
      if (!updated) return
      acceptProfile(updated)
      setFile(undefined)
      setFileInputKey((key) => key + 1)
      if (updated.userId === identity.userId) await sync()
    } catch (error) {
      if (error instanceof HttpError && error.code === 'user.avatar_too_large') {
        setMaxBytes(error.details.maxBytes)
        const limit = error.details.maxBytes
        setAvatarError(describeHttpError(error, limit ? 'The gateway limit is ' + limit.toLocaleString('en-US') + ' bytes.' : 'The image exceeds the gateway size limit.'))
      } else if (error instanceof HttpError && error.status === 422) {
        setAvatarError(describeHttpError(error, 'The image was rejected. Choose a valid PNG, JPEG or WebP file.'))
      } else {
        setAvatarError(describeProfileWriteError(error))
      }
    }
  }

  function submitAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void changeAvatar(false)
  }

  const emailOutOfSync = profile.email !== identity.email
  return (
    <div className="profile-page">
      <header className="profile-header">
        <div>
          <h1 className="page-title">Profile</h1>
          <p>{profile.onboardedAt === null ? 'Save your profile to complete account setup.' : '@' + profile.username}</p>
        </div>
        <Button disabled={busy} onClick={() => void sync()}>{pending === 'sync' ? 'Refreshing…' : 'Refresh profile'}</Button>
      </header>
      {refreshError && <p className="auth-error" role="alert">{refreshError}</p>}
      {emailOutOfSync && <p className="profile-help" role="status">Sign-in email has changed. The profile still shows the previous email. Refresh profile to check again.</p>}
      {emailVerified && !emailOutOfSync && !refreshError && pending !== 'sync' &&
        <p className="auth-notice" role="status">Email change confirmed.</p>}
      <div className="profile-grid">
        <ProfileForm profile={profile} users={users} busy={busy} onSave={save} />
        <div className="profile-side">
          <Panel title="Avatar">
            <form className="profile-form" onSubmit={submitAvatar} aria-busy={busy}>
              <Avatar key={profile.avatarUrl} url={profile.avatarUrl} name={profile.displayName || profile.username} />
              <TextInput key={fileInputKey} type="file" label="Avatar image" accept={avatarTypes.join(',')}
                disabled={busy} aria-describedby="profile-avatar-hint"
                onChange={(event) => { setFile(event.currentTarget.files?.[0]); setAvatarError('') }} />
              <p className="profile-help" id="profile-avatar-hint">PNG, JPEG or WebP. {maxBytes
                ? 'Gateway limit: ' + maxBytes.toLocaleString('en-US') + ' bytes.'
                : 'Default service limit: ' + (defaultAvatarBytes / (1024 * 1024)) + ' MiB.'}</p>
              {avatarError && <p className="auth-error" role="alert">{avatarError}</p>}
              <div className="profile-actions">
                <Button type="submit" disabled={busy || !file}>Upload avatar</Button>
                <Button disabled={busy || !profile.avatarUrl} onClick={() => void changeAvatar(true)}>Remove avatar</Button>
              </div>
            </form>
          </Panel>
          <EmailChangeForm auth={auth} busy={busy} email={profile.email} run={run} onVerified={() => {
            setEmailVerified(true)
            void sync()
          }} />
        </div>
      </div>
    </div>
  )
}
