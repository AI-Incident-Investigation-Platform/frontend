import { useEffect, useState, type FormEvent } from 'react'
import { describeHttpError, HttpError } from '../../services/http/errors'
import { usernamePattern, type Profile, type UserPatch, type UsersApi } from '../../services/users/usersApi'
import { Button, TextInput } from '../../shared/ui/controls'
import { Panel } from '../../shared/ui/surfaces'
import { describeProfileWriteError } from './profileErrors'

const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

type Props = {
  profile: Profile
  users: UsersApi
  busy: boolean
  onSave: (patch: UserPatch) => Promise<Profile | undefined>
}

export function ProfileForm({ profile, users, busy, onSave }: Props) {
  const [draft, setDraft] = useState<Partial<Pick<Profile, 'username' | 'displayName' | 'timezone' | 'hours'>>>({})
  const { username, displayName, timezone, hours } = { ...profile, ...draft }
  const [availability, setAvailability] = useState<{ username: string; message: string }>()
  const [error, setError] = useState<{ field?: string; message: string }>()
  const [saved, setSaved] = useState(false)
  const checkName = username.trim().toLowerCase()

  useEffect(() => {
    if (checkName === profile.username || !usernamePattern.test(checkName)) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const result = await users.checkUsername(checkName, controller.signal)
        if (!controller.signal.aborted && result.username === checkName) {
          setAvailability({ username: checkName, message: result.available ? 'Username available.' : 'Username may be taken.' })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setAvailability({ username: checkName, message: describeHttpError(error, 'Could not check username availability.') })
        }
      }
    }, 300)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [checkName, profile.username, users])

  function edit(changes: typeof draft) {
    setDraft({ ...draft, ...changes })
    if (changes.username !== undefined) setAvailability(undefined)
    setError(undefined)
    setSaved(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError(undefined)
    setSaved(false)
    if (!usernamePattern.test(checkName)) {
      setError({ field: 'username', message: 'Use 3–32 letters, digits or hyphens, starting and ending with a letter or digit.' })
      return
    }
    if (!timezone.trim()) {
      setError({ field: 'timezone', message: 'Enter an IANA time zone such as UTC or Europe/Paris.' })
      return
    }
    if (hours && (!hours.startsAt || !hours.endsAt || hours.startsAt === hours.endsAt || !hours.days.length)) {
      setError({ field: 'working_hours', message: 'Choose different start and end times and at least one weekday.' })
      return
    }
    const patch: UserPatch = {}
    if (checkName !== profile.username) patch.username = checkName
    if (draft.displayName !== undefined) patch.display_name = displayName?.trim() || null
    if (timezone.trim() !== profile.timezone) patch.timezone = timezone.trim()
    if (draft.hours !== undefined) patch.working_hours = hours &&
      { starts_at: hours.startsAt, ends_at: hours.endsAt, days: hours.days }
    try {
      if (await onSave(patch)) {
        setDraft({})
        setAvailability(undefined)
        setSaved(true)
      }
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setError({ field: 'username', message: describeHttpError(error, 'This username is already taken.') })
      } else {
        const field = error instanceof HttpError ? error.fieldErrors[0]?.field : undefined
        setError({ field: field?.split('.')[0], message: describeProfileWriteError(error) })
      }
    }
  }

  function fieldError(field: string) {
    return error?.field === field ? { 'aria-invalid': true, 'aria-describedby': 'profile-save-error' } : {}
  }

  return (
    <Panel title="Profile details">
      <form className="profile-form" onSubmit={submit} aria-busy={busy}>
        <fieldset className="profile-fields" disabled={busy}>
          <TextInput label="Username" autoComplete="username" value={username} maxLength={32}
            aria-describedby="profile-username-hint" {...fieldError('username')}
            onChange={(event) => edit({ username: event.currentTarget.value })} />
          <p className="profile-help" id="profile-username-hint" role="status">
            {availability?.username === checkName && !error ? availability.message : '3–32 letters, digits or hyphens.'}
          </p>
          <TextInput label="Display name" autoComplete="name" value={displayName ?? ''} maxLength={120}
            {...fieldError('display_name')} onChange={(event) => edit({ displayName: event.currentTarget.value })} />
          <TextInput label="Time zone" value={timezone} maxLength={64} placeholder="Europe/Paris"
            {...fieldError('timezone')} onChange={(event) => edit({ timezone: event.currentTarget.value })} />
          <fieldset className="profile-hours" {...fieldError('working_hours')}>
            <legend>Working hours</legend>
            <label className="profile-checkbox">
              <input type="checkbox" checked={hours !== null} onChange={(event) => {
                edit({ hours: event.currentTarget.checked ? { startsAt: '', endsAt: '', days: [] } : null })
              }} />
              Set working hours
            </label>
            {hours && <>
              <p className="profile-help">Use 24-hour time, for example 09:00.</p>
              <div className="profile-times">
                <TextInput label="Starts at" placeholder="09:00" value={hours.startsAt}
                  onChange={(event) => edit({ hours: { ...hours, startsAt: event.currentTarget.value } })} />
                <TextInput label="Ends at" placeholder="17:00" value={hours.endsAt}
                  onChange={(event) => edit({ hours: { ...hours, endsAt: event.currentTarget.value } })} />
              </div>
              <div className="profile-days">
                {week.map((day, index) => <label key={day} className="profile-checkbox">
                  <input type="checkbox" checked={hours.days.includes(index + 1)} onChange={(event) => {
                    edit({ hours: { ...hours, days: event.currentTarget.checked
                      ? [...hours.days, index + 1].sort((a, b) => a - b) : hours.days.filter((day) => day !== index + 1) } })
                  }} />
                  {day}
                </label>)}
              </div>
            </>}
          </fieldset>
          {error && <p className="auth-error" id="profile-save-error" role="alert">{error.message}</p>}
          {saved && <p className="auth-notice" role="status">Profile saved.</p>}
          <div className="profile-actions">
            <Button type="submit" variant="primary">Save profile</Button>
          </div>
        </fieldset>
      </form>
    </Panel>
  )
}
