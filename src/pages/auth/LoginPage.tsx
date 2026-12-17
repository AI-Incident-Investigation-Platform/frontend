import { useState, type FormEvent } from 'react'
import { validateEmail, validateLogin, type AuthAdapter, type AuthChallenge, type LoginErrors } from '../../features/auth/authModel'
import { describeDeliveryError } from '../../features/auth/backendAuthState'
import { useAuthRequest } from '../../features/auth/useAuthRequest'
import type { AuthApi, AuthPurpose, SignInChallenge } from '../../services/auth/authApi'
import { describeHttpError, HttpError } from '../../services/http/errors'
import { Button, TextInput } from '../../shared/ui/controls'

type Props =
  | { backend?: false; adapter: AuthAdapter; onChallenge: (challenge: AuthChallenge) => void }
  | { backend: true; adapter: AuthApi; onChallenge: (challenge: SignInChallenge) => void }

export function LoginPage(props: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isVisible, setIsVisible] = useState(false)
  const [errors, setErrors] = useState<LoginErrors>({})
  const [requestError, setRequestError] = useState('')
  const { pending, run } = useAuthRequest<AuthPurpose>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setRequestError('')
    const input = { email, password }
    const validation = props.backend ? { email: validateEmail(email) } : validateLogin(input)
    setErrors(validation)
    const first = validation.email ? 'email' : validation.password ? 'password' : null
    if (first) {
      const target = event.currentTarget.elements.namedItem(first)
      if (target instanceof HTMLElement) target.focus()
      return
    }
    if (props.backend) {
      const purpose = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'register' ? 'register' : 'login'
      try {
        const challenge = await run(purpose, (signal) => props.adapter.start(purpose, email.trim(), signal))
        if (challenge) props.onChallenge(challenge)
      } catch (error) {
        if (error instanceof HttpError && error.code === 'auth.email_not_registered') {
          setRequestError(describeHttpError(error, 'No account uses this email. Choose Create account to register.'))
        } else if (error instanceof HttpError && error.code === 'auth.email_taken') {
          setRequestError(describeHttpError(error, 'This email is already registered. Choose Sign in.'))
        } else if (error instanceof HttpError && error.status === 422) {
          setErrors({ email: describeHttpError(error, 'Enter a valid email address.') })
        } else {
          setRequestError(describeDeliveryError(error))
        }
      }
      return
    }

    const result = await run('login', () => props.adapter.login(input))
    if (result?.status === 'network-error') {
      setRequestError('Simulated network error. Try signing in again.')
    } else if (result?.status === 'invalid') {
      setErrors(result.errors)
    } else if (result?.status === 'challenge') {
      setPassword('')
      props.onChallenge(result.challenge)
    }
  }

  return (
    <>
      <div className="auth-heading">
        <h1 className="page-title">Sign in</h1>
        <p>{props.backend ? 'Use your email to sign in or create an account.' : 'Use a sample email and password to start demo verification.'}</p>
      </div>
      <form className="auth-form" noValidate autoComplete="off" onSubmit={submit} aria-busy={Boolean(pending)}>
        <div>
          <TextInput name="email" label="Email" type="email" placeholder={props.backend ? undefined : 'analyst@example.test'}
            autoComplete={props.backend ? 'email' : undefined} required disabled={Boolean(pending)}
            value={email} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'demo-email-error' : undefined}
            onChange={(event) => {
              setEmail(event.currentTarget.value)
              setErrors({ ...errors, email: undefined })
              setRequestError('')
            }} />
          {errors.email && <p id="demo-email-error" className="auth-error" role="alert">{errors.email}</p>}
        </div>
        {!props.backend && <div>
          <div className="auth-password">
            <TextInput id="demo-password" name="password" label="Password" type={isVisible ? 'text' : 'password'} required
              disabled={Boolean(pending)} value={password} aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'demo-password-error' : undefined}
              onChange={(event) => {
                setPassword(event.currentTarget.value)
                setErrors({ ...errors, password: undefined })
                setRequestError('')
              }} />
            <Button className="auth-password__toggle" aria-controls="demo-password" aria-pressed={isVisible}
              aria-label={isVisible ? 'Hide password' : 'Show password'} disabled={Boolean(pending)}
              onClick={() => setIsVisible(!isVisible)}>{isVisible ? 'Hide' : 'Show'}</Button>
          </div>
          {errors.password && <p id="demo-password-error" className="auth-error" role="alert">{errors.password}</p>}
        </div>}
        {requestError && <p className="auth-error" role="alert">{requestError}</p>}
        <Button className="auth-primary" type="submit" variant="primary" disabled={Boolean(pending)}>
          {pending === 'login' ? 'Starting verification…' : 'Sign in'}
        </Button>
        {props.backend && <Button className="auth-primary" type="submit" value="register" disabled={Boolean(pending)}>
          {pending === 'register' ? 'Starting registration…' : 'Create account'}
        </Button>}
      </form>
      {!props.backend && <aside className="auth-demo">
        <strong>Development demo</strong>
        <p>Verification uses a local challenge. The code appears in the next step.</p>
      </aside>}
    </>
  )
}
