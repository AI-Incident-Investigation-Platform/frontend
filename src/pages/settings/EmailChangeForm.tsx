import { useEffect, useState, type FormEvent } from 'react'
import { isOtpCode, validateEmail } from '../../features/auth/authModel'
import { describeCodeError, describeDeliveryError, timeRemaining } from '../../features/auth/backendAuthState'
import type { AuthApi, EmailChangeChallenge } from '../../services/auth/authApi'
import { describeHttpError, HttpError } from '../../services/http/errors'
import { Button, TextInput } from '../../shared/ui/controls'
import { Panel } from '../../shared/ui/surfaces'
import { describeProfileWriteError } from './profileErrors'

type Props = {
  auth: AuthApi
  busy: boolean
  email: string
  run: <T>(action: 'email-start' | 'email-verify', work: (signal: AbortSignal) => Promise<T>) => Promise<T | undefined>
  onVerified: () => void
}

export function EmailChangeForm({ auth, busy, email, run, onVerified }: Props) {
  const [newEmail, setNewEmail] = useState('')
  const [challenge, setChallenge] = useState<EmailChangeChallenge>()
  const [code, setCode] = useState('')
  const [newCode, setNewCode] = useState('')
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  const challengeId = challenge?.id

  useEffect(() => {
    if (!challengeId) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [challengeId])

  function reset() {
    setChallenge(undefined)
    setCode('')
    setNewCode('')
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (!challenge) {
      const emailError = validateEmail(newEmail)
      if (emailError) {
        setError(emailError)
        return
      }
      try {
        const next = await run('email-start', (signal) => auth.startEmailChange(newEmail.trim(), signal))
        if (next) {
          setNow(Date.now())
          setChallenge(next)
        }
      } catch (error) {
        if (error instanceof HttpError && error.code === 'auth.email_taken') {
          setError(describeHttpError(error, 'This email is already registered.'))
        } else if (error instanceof HttpError && error.code === 'auth.email_unchanged') {
          setError(describeHttpError(error, 'Enter a different email address.'))
        } else if (error instanceof HttpError && error.status === 401) {
          setError(describeProfileWriteError(error))
        } else {
          setError(describeDeliveryError(error))
        }
      }
      return
    }

    if (!isOtpCode(code) || !isOtpCode(newCode)) {
      setError('Enter both six-digit codes.')
      return
    }
    try {
      const verified = await run('email-verify', async (signal) => {
        await auth.verifyEmailChange(challenge, code, newCode, signal)
        return true
      })
      if (verified) {
        reset()
        setNewEmail('')
        onVerified()
      }
    } catch (error) {
      if (error instanceof HttpError && (error.status === 410 || error.details.attemptsLeft === 0)) reset()
      setError(error instanceof HttpError && (error.code === 'auth.otp_invalid' || error.status === 410)
        ? describeCodeError(error) : describeProfileWriteError(error))
    }
  }

  const expired = challenge !== undefined && challenge.expiresAt <= now
  return (
    <Panel title="Email address">
      <form className="profile-form" onSubmit={submit} noValidate aria-busy={busy}>
        <p className="profile-email">Current profile email <strong>{email}</strong></p>
        {!challenge ? <TextInput label="New email" type="email" autoComplete="email" required disabled={busy}
          value={newEmail} onChange={(event) => { setNewEmail(event.currentTarget.value); setError('') }} />
          : <>
            <p className="profile-help" role="status">Two verification emails were queued.</p>
            <TextInput label={'Code for current email (' + challenge.maskedEmail + ')'} type="text" inputMode="numeric"
              maxLength={6} autoComplete="off" disabled={busy || expired} value={code}
              onChange={(event) => {
                if (/^[0-9]{0,6}$/.test(event.currentTarget.value)) setCode(event.currentTarget.value)
              }} />
            <TextInput label={'Code for new email (' + challenge.maskedNewEmail + ')'} type="text" inputMode="numeric"
              maxLength={6} autoComplete="off" disabled={busy || expired} value={newCode}
              onChange={(event) => {
                if (/^[0-9]{0,6}$/.test(event.currentTarget.value)) setNewCode(event.currentTarget.value)
              }} />
            {expired
              ? <p className="auth-error" role="alert">The codes have expired. Cancel and request new codes.</p>
              : <p className="profile-help">Expires in {timeRemaining(challenge.expiresAt, now)}</p>}
          </>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="profile-actions">
          <Button type="submit" disabled={busy || expired}>{challenge ? 'Verify email change' : 'Request email change'}</Button>
          {challenge && <Button disabled={busy} onClick={reset}>Cancel</Button>}
        </div>
      </form>
    </Panel>
  )
}
