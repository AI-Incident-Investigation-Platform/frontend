import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { challengeStatus, isOtpCode, type AuthAdapter, type AuthChallenge } from '../../features/auth/authModel'
import { describeCodeError, describeDeliveryError, retryDeadline, timeRemaining } from '../../features/auth/backendAuthState'
import { useAuthRequest } from '../../features/auth/useAuthRequest'
import type { AuthApi, SignInChallenge } from '../../services/auth/authApi'
import { HttpError } from '../../services/http/errors'
import { Button, TextInput } from '../../shared/ui/controls'

type Props = {
  loginPath: string
  loginState?: unknown
  onVerified: () => void
  onAbandon: () => void
} & (
  | { backend?: false; adapter: AuthAdapter; challenge: AuthChallenge; onChallenge: (challenge: AuthChallenge) => void }
  | { backend: true; adapter: AuthApi; challenge: SignInChallenge; onChallenge: (challenge: SignInChallenge) => void }
)

export function EmailOtpPage(props: Props) {
  const { challenge, loginPath, loginState, onVerified, onAbandon } = props
  const [code, setCode] = useState('')
  const [now, setNow] = useState(Date.now)
  const [codeError, setCodeError] = useState('')
  const [requestError, setRequestError] = useState('')
  const [notice, setNotice] = useState('')
  const codeField = useRef<HTMLInputElement>(null)
  const { pending, run } = useAuthRequest<'verify' | 'resend'>()
  const status = props.backend
    ? challenge.attemptsRemaining === 0 ? 'locked' : challenge.expiresAt <= now ? 'expired' : 'pending'
    : challengeStatus(props.challenge, now)
  const canResend = status !== 'locked' && now >= challenge.resendAvailableAt
  const challengeError = status === 'locked' ? 'Too many attempts. Go back to login to start again.'
    : status === 'expired' ? props.backend ? 'This code has expired. Request a new code.'
      : 'This code has expired. Resend to generate a new demo code.' : ''

  useEffect(() => {
    codeField.current?.focus()
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  function changeCode(value: string) {
    setCode(value)
    setCodeError('')
    setRequestError('')
    setNotice('')
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    if (pending || status !== 'pending') return
    const value = event.clipboardData.getData('text').trim()
    if (isOtpCode(value)) changeCode(value)
    else setCodeError('Paste exactly six digits.')
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || status !== 'pending') return
    setRequestError('')
    setNotice('')
    if (!isOtpCode(code)) {
      setCodeError('Enter exactly six digits.')
      codeField.current?.focus()
      return
    }
    if (props.backend) {
      try {
        const verified = await run('verify', async (signal) => {
          await props.adapter.verifyOtp(props.challenge, code, signal)
          return true
        })
        if (verified) onVerified()
      } catch (error) {
        setNow(Date.now())
        if (error instanceof HttpError && error.code === 'auth.otp_invalid') {
          props.onChallenge({ ...props.challenge, attemptsRemaining: error.details.attemptsLeft })
          setCodeError(describeCodeError(error))
          codeField.current?.focus()
        } else {
          if (error instanceof HttpError && error.status === 410) {
            props.onChallenge(error.code === 'auth.otp_expired'
              ? { ...props.challenge, expiresAt: Date.now() }
              : { ...props.challenge, attemptsRemaining: 0 })
          }
          setRequestError(describeCodeError(error))
        }
      }
      return
    }

    const result = await run('verify', () => props.adapter.verifyOtp(props.challenge, code))
    if (!result) return
    setNow(Date.now())
    if (result.status === 'network-error') {
      setRequestError('Simulated network error. Try verifying again.')
    } else if (result.status === 'verified') {
      onVerified()
    } else {
      props.onChallenge(result.challenge)
      if (result.status === 'invalid') {
        setCodeError('Incorrect code. Attempts remaining: ' + result.challenge.attemptsRemaining + '.')
      }
    }
  }

  async function resend() {
    if (pending || !canResend) return
    setRequestError('')
    setNotice('')
    if (props.backend) {
      try {
        const next = await run('resend', (signal) => props.adapter.resendOtp(props.challenge, signal))
        if (!next) return
        setNow(Date.now())
        props.onChallenge(next)
        changeCode('')
        setNotice('A new verification email was queued.')
        codeField.current?.focus()
      } catch (error) {
        const receivedAt = Date.now()
        setNow(receivedAt)
        if (error instanceof HttpError && error.status === 429) {
          const retryAt = retryDeadline(error.retryAfter, receivedAt)
          if (retryAt !== undefined) props.onChallenge({ ...props.challenge, resendAvailableAt: retryAt })
        } else if (error instanceof HttpError && error.status === 410) {
          props.onChallenge({ ...props.challenge, attemptsRemaining: 0 })
          setRequestError(describeCodeError(error))
          return
        }
        setRequestError(describeDeliveryError(error))
      }
      return
    }

    const result = await run('resend', () => props.adapter.resendOtp(props.challenge))
    if (!result) return
    setNow(Date.now())
    if (result.status === 'network-error') {
      setRequestError('Simulated network error. Try resending again.')
    } else if (result.status === 'challenge') {
      props.onChallenge(result.challenge)
      changeCode('')
      setNotice('New demo code generated.')
      codeField.current?.focus()
    }
  }

  return (
    <>
      <div className="auth-heading">
        <h1 className="page-title">Verify your email</h1>
        {props.backend
          ? <p>A {props.challenge.purpose === 'register' ? 'registration' : 'sign-in'} email was queued for <strong>{challenge.maskedEmail}</strong>.</p>
          : <p>Enter the demo code for <strong>{challenge.maskedEmail}</strong>.</p>}
      </div>
      <form className="auth-form" noValidate aria-busy={Boolean(pending)} onSubmit={verify}>
        <div>
          <TextInput label="Verification code" id="demo-otp" name="otp" ref={codeField} type="text" inputMode="numeric"
            autoComplete="one-time-code" spellCheck={false} required maxLength={6} pattern="[0-9]{6}"
            className="auth-code" placeholder={props.backend ? undefined : '000000'} readOnly={Boolean(pending) || status !== 'pending'}
            aria-invalid={Boolean(codeError)} aria-describedby={codeError ? 'demo-otp-help demo-otp-error' : 'demo-otp-help'}
            value={code} onChange={(event) => {
              if (/^[0-9]{0,6}$/.test(event.currentTarget.value)) changeCode(event.currentTarget.value)
              else setCodeError('Enter digits only.')
            }} onPaste={paste} />
          <p id="demo-otp-help" className="auth-help">Type or paste all 6 digits.</p>
          {codeError && <p id="demo-otp-error" className="auth-error" role="alert">{codeError}</p>}
        </div>
        {challengeError && <p className="auth-error" role="alert">{challengeError}</p>}
        {requestError && <p className="auth-error" role="alert">{requestError}</p>}
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        {status === 'pending' && <div className="auth-timing">
          <span>Expires in {timeRemaining(challenge.expiresAt, now)}</span>
          {challenge.attemptsRemaining !== undefined &&
            <span>{challenge.attemptsRemaining} {challenge.attemptsRemaining === 1 ? 'attempt' : 'attempts'} left</span>}
        </div>}
        <Button className="auth-primary" type="submit" variant="primary" disabled={Boolean(pending) || status !== 'pending'}>
          {pending === 'verify' ? 'Verifying…' : 'Verify'}
        </Button>
        <div className="auth-actions">
          <Link className="text-link" to={loginPath} state={loginState} onClick={onAbandon}>Back to login</Link>
          <Button data-auth-resend disabled={Boolean(pending) || !canResend} onClick={resend}>
            {pending === 'resend' ? 'Resending…' : status !== 'locked' && !canResend
              ? 'Resend (' + timeRemaining(challenge.resendAvailableAt, now) + ')' : 'Resend'}
          </Button>
        </div>
      </form>
      {!props.backend && <aside className="auth-demo">
        <strong>Development demo</strong>
        <p>{status === 'pending'
          ? <>Use <code data-demo-code>{props.challenge.developmentCode}</code> for this local challenge.</>
          : 'Generate a new local challenge to continue.'}</p>
      </aside>}
    </>
  )
}
