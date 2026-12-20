import { useEffect, useRef, useState } from 'react'
import { Link, matchPath, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { readAccount, type Account } from '../features/auth/sessionModel'
import { AuthLayout } from '../pages/auth/AuthLayout'
import { EmailOtpPage } from '../pages/auth/EmailOtpPage'
import { LoginPage } from '../pages/auth/LoginPage'
import { BackendIncident } from '../pages/incident-detail/BackendIncident'
import { BackendRuns } from '../pages/investigations/BackendRuns'
import { IncidentList } from '../pages/incidents/IncidentList'
import { NotFoundPage } from '../pages/NotFoundPage'
import { ProfilePage } from '../pages/settings/ProfilePage'
import { BackendServiceMap, ExplorerServiceContext } from '../pages/service-map/BackendServiceMap'
import { createAuthApi, type SignInChallenge } from '../services/auth/authApi'
import { createHttpClient } from '../services/http/client'
import { isRecord } from '../services/http/decode'
import { describeHttpError, HttpError } from '../services/http/errors'
import { createUsersApi } from '../services/users/usersApi'
import { Button } from '../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../shared/ui/surfaces'
import { ProjectShell } from './ProjectShell'
import { paths } from './navigation'

const protectedPaths = Object.values(paths).filter((path) => path !== paths.login && path !== paths.verifyEmailOtp)

function isProtected(pathname: string) {
  return protectedPaths.some((path) => matchPath(path, pathname))
}

function returnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s]/.test(value)) {
    return paths.overview
  }
  const [pathname] = value.split(/[?#]/, 1)
  if (!/^\/[A-Za-z0-9/_-]+$/.test(pathname) || !isProtected(pathname)) return paths.overview
  return value
}

type Session =
  | { status: 'checking' | 'signed-out' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; account: Account }

export function BackendApp() {
  const location = useLocation()
  const navigate = useNavigate()
  const [{ http, auth, users }] = useState(() => {
    const http = createHttpClient()
    return { http, auth: createAuthApi(http), users: createUsersApi(http) }
  })
  const [session, setSession] = useState<Session>(() => ({
    status: location.pathname === '/' || isProtected(location.pathname) ? 'checking' : 'signed-out',
  }))
  const [challenge, setChallenge] = useState<SignInChallenge>()
  const [logout, setLogout] = useState<{ status: 'pending' } | { status: 'unconfirmed'; error: unknown }>()
  const channel = useRef<BroadcastChannel>(null)

  const destination = returnPath(isRecord(location.state) ? location.state.returnTo : undefined)
  const loginState = { returnTo: destination }

  useEffect(() => {
    if (session.status !== 'checking') return
    const controller = new AbortController()
    // The setup can be discarded before any request is sent (including StrictMode's first setup).
    queueMicrotask(async () => {
      if (controller.signal.aborted) return
      try {
        const account = await readAccount(auth, users, controller.signal)
        if (!controller.signal.aborted) setSession({ status: 'ready', account })
      } catch (error) {
        if (controller.signal.aborted) return
        setSession(error instanceof HttpError && error.status === 401 ? { status: 'signed-out' } : { status: 'error', error })
      }
    })
    return () => controller.abort()
  }, [auth, session, users])

  useEffect(() => {
    if (typeof window.BroadcastChannel !== 'function') return
    const tabs = new window.BroadcastChannel('aiip-session')
    channel.current = tabs
    tabs.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data !== 'signed-out' && data !== 'signed-in') return
      http.resetSession()
      setChallenge(undefined)
      setSession((current) => data === 'signed-in' && (current.status === 'ready' || current.status === 'checking')
        ? { status: 'checking' } : { status: 'signed-out' })
    }
    return () => { tabs.close(); channel.current = null }
  }, [http])

  function recheck() {
    http.resetSession()
    setSession({ status: 'checking' })
  }

  async function signOut() {
    setChallenge(undefined)
    setSession({ status: 'signed-out' })
    setLogout({ status: 'pending' })
    channel.current?.postMessage('signed-out')
    navigate(paths.login, { replace: true })
    try {
      await auth.logout()
      setLogout(undefined)
    } catch (error) {
      setLogout({ status: 'unconfirmed', error })
    }
  }

  const account = session.status === 'ready' ? session.account : undefined
  const gate = !account && (session.status === 'signed-out'
    ? <Navigate to={paths.login} replace state={{
      returnTo: returnPath(location.pathname + location.search + location.hash),
    }} />
    : <AuthLayout>
      {session.status === 'error'
        ? <ErrorState title="Backend session unavailable" description={describeHttpError(session.error)}
          action={<Button onClick={recheck}>Check session</Button>} />
        : <LoadingState title="Checking backend session and profile…" />}
    </AuthLayout>)

  return (
    <Routes>
      <Route path="/" element={<Navigate to={paths.overview} replace />} />
      <Route element={<AuthLayout />}>
        <Route path={paths.login} element={account ? <Navigate to={destination} replace /> : <>
          {logout?.status === 'pending' && <LoadingState title="Signing out…" />}
          {logout?.status === 'unconfirmed' && <ErrorState title="Server sign-out could not be confirmed"
            description={describeHttpError(logout.error)} action={<Button onClick={() => void signOut()}>Retry sign-out</Button>} />}
          {logout?.status !== 'pending' && <LoginPage backend adapter={auth} onChallenge={(next) => {
            setLogout(undefined)
            setChallenge(next)
            navigate(paths.verifyEmailOtp, { replace: true, state: loginState })
          }} />}
        </>} />
        <Route path={paths.verifyEmailOtp} element={challenge
          ? <EmailOtpPage backend adapter={auth} challenge={challenge} loginPath={paths.login} loginState={loginState}
            onChallenge={setChallenge} onAbandon={() => setChallenge(undefined)} onVerified={() => {
              setChallenge(undefined)
              recheck()
              channel.current?.postMessage('signed-in')
              navigate(destination, { replace: true })
            }} />
          : <Navigate to={paths.login} replace state={loginState} />} />
      </Route>
      <Route element={account
        ? <ProjectShell onExpired={() => {
          http.resetSession()
          setSession({ status: 'signed-out' })
        }} timezone={account.profile.timezone} key={account.identity.userId} userId={account.identity.userId} http={http} accountName={account.profile.displayName || account.profile.username}
          onLogout={() => void signOut()} />
        : gate}>
        <Route path={paths.settings} element={account ? <ProfilePage key={account.identity.userId} {...account}
          auth={auth} users={users} onSessionChanged={recheck} onAccount={(next) => {
            setSession((current) => current.status === 'ready' && current.account.identity.userId === next.identity.userId
              ? { status: 'ready', account: next } : current)
          }} /> : null} />
        <Route path={paths.overview} element={<IncidentList overview />} />
        <Route path={paths.incidents} element={<IncidentList />} />
        <Route path={paths.incidentDetail} element={<BackendIncident />} />
        <Route path={paths.investigations} element={<BackendRuns />} />
        <Route path={paths.serviceMap} element={<BackendServiceMap />} />
        {protectedPaths.filter((path) => path !== paths.settings && path !== paths.overview
          && path !== paths.investigations && path !== paths.incidents && path !== paths.incidentDetail && path !== paths.serviceMap).map((path) => (
          <Route key={path} path={path} element={account ? <Panel>
            <EmptyState title="Session verified" description={account.profile.onboardedAt === null
              ? 'Complete your profile to finish account setup.' : 'Your backend session is active.'}
            action={<Link className="text-link" to={paths.settings + location.search}>{account.profile.onboardedAt === null ? 'Complete profile' : 'Open profile'}</Link>} />
            {(path === paths.logsMetrics || path === paths.traces) && <ExplorerServiceContext />}
          </Panel> : null} />
        ))}
        {account && <Route path="*" element={<NotFoundPage />} />}
      </Route>
      {!account && <Route path="*" element={<AuthLayout><NotFoundPage /></AuthLayout>} />}
    </Routes>
  )
}
