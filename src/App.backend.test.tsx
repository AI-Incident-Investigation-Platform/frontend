// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'

const userId = '085f6793-ff54-4bfc-b79c-391dbbb68251'
const createdAt = '2026-12-15T12:00:00Z'
const user = { id: userId, email: 'account@example.test', created_at: createdAt }
const profile = {
  ...user, username: 'operator', display_name: 'Operator', timezone: 'UTC', working_hours: null,
  onboarded_at: null, avatar_url: null,
}
const challengeId = 'ch_11111111111111111111'
const nextId = 'ch_22222222222222222222'
const timing = { challenge_id: challengeId, expires_in: 60, resend_after: 2, delivery_status: 'queued' }
const challenge = { ...timing, masked_email: 'a***@example.test' }
const prefix = '/api/v1'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('WebSocket', class { close() {} })
  vi.stubGlobal('matchMedia', () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubEnv('VITE_APP_MODE', 'backend')
  window.localStorage.clear()
  window.sessionStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function open(url: string, routerState?: unknown) {
  window.history.replaceState({ usr: routerState }, '', url)
  await act(() => root.render(<BrowserRouter><App /></BrowserRouter>))
}

async function reload() {
  await act(() => root.unmount())
  root = createRoot(container)
  await act(() => root.render(<BrowserRouter><App /></BrowserRouter>))
}

function button(name: string) {
  const found = [...container.querySelectorAll('button')].find((item) => item.textContent === name)
  if (!found) throw new Error('Missing button ' + name)
  return found
}

function input(label: string) {
  const found = [...container.querySelectorAll('label')].find((item) => item.textContent === label)?.control
  if (!(found instanceof HTMLInputElement)) throw new Error('Missing field ' + label)
  return found
}

async function type(label: string, value: string) {
  const field = input(label)
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function pasteCode(value: string) {
  const paste = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(paste, 'clipboardData', { value: { getData: () => value } })
  await act(() => input('Verification code').dispatchEvent(paste))
}

async function click(name: string) {
  await act(() => button(name).click())
}

function responseError(status: number, code: string, details?: unknown, headers?: HeadersInit) {
  return Response.json({ error: { code, request_id: 'mock-' + status, details } }, { status, headers })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((settle) => { resolve = settle })
  return { promise, resolve }
}

type Handler = (init: RequestInit) => Response | Promise<Response>

function mockGateway(routes: Record<string, Handler>) {
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    expect(init).toMatchObject({ credentials: 'include' })
    expect(new Headers(init?.headers).get('authorization')).toBeNull()
    const handler = routes[init?.method + ' ' + String(url).slice(prefix.length)]
    if (!handler) throw new Error('Unexpected request ' + init?.method + ' ' + url)
    return handler(init ?? {})
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

const signedInRoutes = {
  'GET /auth/me': () => Response.json(user),
  'GET /users/me': () => Response.json(profile),
  'GET /projects?page=1&per_page=20': () => page([]),
  'GET /invitations': () => Response.json({ items: [] }),
}

function requestJson(init: RequestInit) {
  expect(new Headers(init.headers).get('content-type')).toBe('application/json')
  return JSON.parse(String(init.body)) as unknown
}

it('keeps demo available without backend requests', async () => {
  vi.stubEnv('VITE_APP_MODE', 'demo')
  const fetcher = mockGateway({})
  await open('/overview')
  expect(container.textContent).toContain('INC-1042')
  expect(container.textContent).toContain('Demo sign-in')
  expect(fetcher).not.toHaveBeenCalled()
})

it('waits for auth and profile before opening the protected shell and restores the same account on reload', async () => {
  const readProfile = deferred<Response>()
  const fetcher = mockGateway({ ...signedInRoutes, 'GET /users/me': () => readProfile.promise })
  await open('/settings?section=profile')
  expect(container.querySelector('.app-shell')).toBeNull()
  expect(container.textContent).toContain('Checking backend session and profile')
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([prefix + '/auth/me', prefix + '/users/me'])
  await act(() => readProfile.resolve(Response.json(profile)))
  expect(container.textContent).toContain('Save your profile to complete account setup.')
  expect(input('Username').value).toBe('operator')
  fetcher.mockImplementation(async (url) => Response.json(url === prefix + '/auth/me' ? user : profile))
  await reload()
  expect(window.location.pathname + window.location.search).toBe('/settings?section=profile')
  expect(input('Username').value).toBe('operator')
  expect(window.localStorage.length + window.sessionStorage.length).toBe(0)
})

it('shows gateway and incompatible session failures outside the protected shell', async () => {
  const fetcher = mockGateway({
    'GET /auth/me': () => new Response('<html>upstream details</html>', { status: 502, headers: { 'X-Request-ID': 'mock-502' } }),
  })
  await open('/overview')
  expect(container.querySelector('[role=alert]')?.textContent).toContain('HTTP 502. Request ID mock-502.')
  expect(container.textContent).not.toMatch(/INC-1042|upstream details|Session verified/)
  expect(container.querySelector('.app-shell')).toBeNull()
  fetcher.mockResolvedValue(Response.json({ id: 'wrong', username: 'different' }))
  await click('Check session')
  expect(container.querySelector('[role=alert]')?.textContent).toContain('unexpected response')
  expect(container.querySelector('.app-shell')).toBeNull()
})

it('does not open a profile owned by a different account', async () => {
  mockGateway({
    ...signedInRoutes,
    'GET /users/me': () => Response.json({ ...profile, id: '4313aa87-b558-42dc-a881-6cb46e581000' }),
  })
  await open('/settings')
  expect(container.querySelector('[role=alert]')?.textContent).toContain('The profile does not match the session.')
  expect(container.querySelector('.app-shell')).toBeNull()
  expect(container.textContent).not.toContain('Operator')
})

it('validates email and handles login 404, registration 409 and a queue failure without opening verification', async () => {
  let attempts = 0
  const fetcher = mockGateway({
    'POST /auth/login': (init) => {
      expect(requestJson(init)).toEqual({ email: user.email })
      return ++attempts === 1 ? responseError(404, 'auth.email_not_registered') : responseError(503, 'email.unavailable')
    },
    'POST /auth/register': () => responseError(409, 'auth.email_taken'),
  })
  await open('/login')
  expect(container.querySelector('input[type=password]')).toBeNull()
  await type('Email', 'account@example..test')
  await click('Sign in')
  expect(input('Email').getAttribute('aria-invalid')).toBe('true')
  expect(fetcher).not.toHaveBeenCalled()
  await type('Email', user.email)
  await click('Sign in')
  expect(container.textContent).toContain('HTTP 404')
  await click('Create account')
  expect(container.textContent).toContain('HTTP 409')
  await click('Sign in')
  expect(container.textContent).toContain('Could not confirm that the email was queued. Try again. HTTP 503')
  expect(window.location.pathname).toBe('/login')
})

it('blocks double register, preserves pasted zeroes, observes cooldown and verifies the replacement challenge', async () => {
  let attempts = 0
  let resends = 0
  let signedIn = false
  const start = deferred<Response>()
  const fetcher = mockGateway({
    ...signedInRoutes,
    'GET /auth/me': () => signedIn ? Response.json(user) : responseError(401, 'security.unauthenticated'),
    'POST /auth/refresh': () => responseError(401, 'auth.invalid_refresh_token'),
    'POST /auth/register': (init) => {
      expect(requestJson(init)).toEqual({ email: user.email })
      return start.promise
    },
    'POST /auth/otp/verify': (init) => {
      expect(requestJson(init)).toEqual({ challenge_id: attempts ? nextId : challengeId, code: '001234' })
      if (++attempts === 1) return responseError(401, 'auth.otp_invalid', { attempts_left: 2 })
      signedIn = true
      return Response.json({ user, account_created: true })
    },
    'POST /auth/otp/resend': (init) => {
      expect(requestJson(init)).toEqual({ challenge_id: challengeId })
      if (++resends === 1) return responseError(429, 'auth.otp_rate_limited', undefined, { 'Retry-After': '3' })
      return Response.json({ ...timing, challenge_id: nextId }, { status: 202 })
    },
  })
  await open('/settings?section=profile#edit')
  expect(window.location.pathname).toBe('/login')
  await type('Email', user.email)
  const register = button('Create account')
  await act(() => { register.click(); register.click() })
  expect(button('Starting registration…').disabled).toBe(true)
  expect(fetcher.mock.calls.filter(([url]) => url === prefix + '/auth/register')).toHaveLength(1)
  await act(() => start.resolve(Response.json(challenge, { status: 202 })))
  expect(window.location.pathname).toBe('/verify-email-otp')
  expect(container.textContent).toContain('registration email was queued')
  expect(container.textContent).not.toContain('Development demo')
  expect(container.querySelector('.app-shell')).toBeNull()
  expect(button('Resend (0:02)').disabled).toBe(true)
  await pasteCode('001234')
  await click('Verify')
  expect(container.textContent).toContain('Attempts remaining: 2.')
  expect(fetcher.mock.calls.filter(([url]) => url === prefix + '/auth/refresh')).toHaveLength(1)
  await act(() => vi.advanceTimersByTimeAsync(2000))
  await click('Resend')
  expect(container.textContent).toContain('HTTP 429')
  expect(button('Resend (0:03)').disabled).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(3000))
  await click('Resend')
  expect(container.textContent).toContain(challenge.masked_email)
  expect(input('Verification code').value).toBe('')
  await pasteCode('001234')
  await click('Verify')
  expect(window.location.pathname + window.location.search + window.location.hash).toBe('/settings?section=profile#edit')
  expect(input('Username').value).toBe('operator')
  expect(window.localStorage.length + window.sessionStorage.length).toBe(0)
})

it('drops an unverified challenge on reload and rejects an external return target', async () => {
  mockGateway({
    ...signedInRoutes,
    'POST /auth/login': () => Response.json(challenge, { status: 202 }),
    'POST /auth/otp/verify': () => Response.json({ user, account_created: false }),
  })
  await open('/verify-email-otp', { returnTo: '//example.test/settings' })
  expect(window.location.pathname).toBe('/login')
  await type('Email', user.email)
  await click('Sign in')
  expect(window.location.pathname).toBe('/verify-email-otp')
  await reload()
  expect(window.location.pathname).toBe('/login')
  await type('Email', user.email)
  await click('Sign in')
  await pasteCode('000123')
  await click('Verify')
  expect(window.location.pathname).toBe('/overview')
})

it('handles expired and invalid challenges with the server statuses', async () => {
  mockGateway({
    'POST /auth/login': () => Response.json({ ...challenge, resend_after: 0 }, { status: 202 }),
    'POST /auth/otp/verify': () => responseError(410, 'auth.otp_expired'),
    'POST /auth/otp/resend': () => responseError(410, 'auth.challenge_invalid'),
  })
  await open('/login')
  await type('Email', user.email)
  await click('Sign in')
  await pasteCode('000123')
  await click('Verify')
  expect(container.textContent).toContain('The code has expired. HTTP 410')
  expect(button('Verify').disabled).toBe(true)
  await click('Resend')
  expect(container.textContent).toContain('This verification is no longer valid. Start again.')
  expect(button('Resend').disabled).toBe(true)
})

it('aborts obsolete username checks, treats availability as a hint and keeps the draft after PATCH 409', async () => {
  const delayedHint = deferred<Response>()
  const fetcher = mockGateway({
    ...signedInRoutes,
    'GET /users/username-availability?username=first-name': () => delayedHint.promise,
    'GET /users/username-availability?username=next-name': () => Response.json({ username: 'next-name', available: true }),
    'PATCH /users/me': (init) => {
      expect(requestJson(init)).toEqual({ username: 'next-name', display_name: null })
      return responseError(409, 'user.username_taken')
    },
  })
  await open('/settings')
  await type('Username', 'first-name')
  await act(() => vi.advanceTimersByTimeAsync(299))
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    prefix + '/auth/me', prefix + '/users/me', prefix + '/invitations', prefix + '/projects?page=1&per_page=20',
  ])
  await act(() => vi.advanceTimersByTimeAsync(1))
  await type('Username', 'next-name')
  expect(fetcher.mock.calls[4][1]?.signal?.aborted).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(300))
  await act(() => delayedHint.resolve(Response.json({ username: 'first-name', available: false })))
  expect(container.textContent).toContain('Username available.')
  await type('Display name', '')
  await click('Save profile')
  expect(input('Username').value).toBe('next-name')
  expect(input('Username').getAttribute('aria-invalid')).toBe('true')
  expect(container.textContent).toContain('This username is already taken. HTTP 409')
  expect(container.querySelector('.shell-account')?.textContent).toBe('Operator')
})

it('sends schedule settings as a partial patch and clears only the nullable field when disabled', async () => {
  let saves = 0
  const workingHours = { starts_at: '22:00', ends_at: '06:00', days: [1] }
  mockGateway({
    ...signedInRoutes,
    'PATCH /users/me': (init) => {
      if (++saves === 1) {
        expect(requestJson(init)).toEqual({ timezone: 'Europe/Paris', working_hours: workingHours })
        return Response.json({ ...profile, timezone: 'Europe/Paris', working_hours: workingHours, onboarded_at: createdAt })
      }
      expect(requestJson(init)).toEqual({ working_hours: null })
      return Response.json({ ...profile, timezone: 'Europe/Paris', onboarded_at: createdAt })
    },
  })
  await open('/settings')
  await type('Time zone', 'Europe/Paris')
  await act(() => input('Set working hours').click())
  await type('Starts at', '22:00')
  await type('Ends at', '06:00')
  await act(() => input('Mon').click())
  await click('Save profile')
  expect(container.textContent).toContain('Profile saved.')
  expect(container.textContent).not.toContain('Save your profile to complete account setup.')
  expect(input('Set working hours').checked).toBe(true)
  await act(() => input('Set working hours').click())
  await click('Save profile')
  expect(input('Time zone').value).toBe('Europe/Paris')
  expect(input('Set working hours').checked).toBe(false)
})

it('sends raw avatar bytes, shows 422, then uses the returned versioned URL and handles image failure and removal', async () => {
  let current: Omit<typeof profile, 'avatar_url'> & { avatar_url: string | null } = profile
  const avatarUrl = prefix + '/users/' + userId + '/avatar?v=13494602-ff54-4bfc-b79c-391dbbb68251'
  const file = new File(['mock-image'], 'fixture.png', { type: 'image/png' })
  let uploads = 0
  mockGateway({
    ...signedInRoutes,
    'GET /users/me': () => Response.json(current),
    'PUT /users/me/avatar': (init) => {
      expect(new Headers(init.headers).get('content-type')).toBe(file.type)
      expect(init.body).toBe(file)
      if (++uploads === 1) return responseError(422, 'user.avatar_too_large', { max_bytes: 100 })
      current = { ...profile, avatar_url: avatarUrl }
      return Response.json(current)
    },
    'DELETE /users/me/avatar': () => {
      current = profile
      return new Response(null, { status: 204 })
    },
  })
  await open('/settings')
  const uploadField = input('Avatar image')
  Object.defineProperty(uploadField, 'files', { value: [file] })
  await act(() => uploadField.dispatchEvent(new Event('change', { bubbles: true })))
  await click('Upload avatar')
  expect(container.textContent).toContain('The gateway limit is 100 bytes. HTTP 422')
  expect(container.querySelector('[aria-label="Default avatar"]')).not.toBeNull()
  await click('Upload avatar')
  const avatar = container.querySelector('img[alt="Profile avatar"]')
  expect(avatar?.getAttribute('src')).toBe(avatarUrl)
  await act(() => avatar?.dispatchEvent(new Event('error')))
  expect(container.querySelector('[aria-label="Default avatar"]')).not.toBeNull()
  await click('Remove avatar')
  expect(button('Remove avatar').disabled).toBe(true)
})

it('submits the two email codes separately and shows the actual profile until the event arrives', async () => {
  const newEmail = 'updated@example.test'
  let verified = false
  let synced = false
  mockGateway({
    'GET /auth/me': () => Response.json(verified ? { ...user, email: newEmail } : user),
    'GET /users/me': () => Response.json(synced ? { ...profile, email: newEmail } : profile),
    'POST /auth/email/change': (init) => {
      expect(requestJson(init)).toEqual({ new_email: newEmail })
      return Response.json({ ...challenge, masked_new_email: 'u***@example.test' }, { status: 202 })
    },
    'POST /auth/email/change/verify': (init) => {
      expect(requestJson(init)).toEqual({ challenge_id: challengeId, code: '001234', new_code: '000123' })
      verified = true
      return Response.json({ ...user, email: newEmail })
    },
  })
  await open('/settings')
  await type('New email', newEmail)
  await click('Request email change')
  await type('Code for current email (a***@example.test)', '001234')
  await type('Code for new email (u***@example.test)', '000123')
  await click('Verify email change')
  expect(container.textContent).toContain('The profile still shows the previous email.')
  expect(container.querySelector('.profile-email strong')?.textContent).toBe(user.email)
  synced = true
  await click('Refresh profile')
  expect(container.querySelector('.profile-email strong')?.textContent).toBe(newEmail)
})

it('hides the account in both tabs during logout and ignores a late refresh when logout is unconfirmed', async () => {
  class Channel {
    static current: Channel
    onmessage?: (event: MessageEvent) => void
    postMessage = vi.fn()
    close = vi.fn()
    constructor() { Channel.current = this }
  }
  vi.stubGlobal('BroadcastChannel', Channel)
  let reads = 0
  const refresh = deferred<Response>()
  const fetcher = mockGateway({
    ...signedInRoutes,
    'GET /auth/me': () => ++reads === 1 ? Response.json(user) : responseError(401, 'security.unauthenticated'),
    'POST /auth/refresh': () => refresh.promise,
    'POST /auth/logout': () => responseError(503, 'service.unavailable'),
  })
  await open('/settings')
  await click('Refresh profile')
  expect(fetcher.mock.calls.at(-1)?.[0]).toBe(prefix + '/auth/refresh')
  await click('Sign out')
  expect(Channel.current.postMessage).toHaveBeenCalledWith('signed-out')
  expect(container.querySelector('.app-shell')).toBeNull()
  expect(container.textContent).toContain('Server sign-out could not be confirmed')
  await act(() => refresh.resolve(new Response(null, { status: 204 })))
  expect(fetcher.mock.calls.filter(([url]) => url === prefix + '/auth/me')).toHaveLength(2)
  expect(window.location.pathname).toBe('/login')

  fetcher.mockImplementation(async (url) => Response.json(url === prefix + '/auth/me' ? user : profile))
  await act(() => root.unmount())
  root = createRoot(container)
  await open('/settings')
  expect(container.querySelector('.app-shell')).not.toBeNull()
  const count = fetcher.mock.calls.length
  await act(() => Channel.current.onmessage?.(new MessageEvent('message', { data: 'signed-out' })))
  expect(container.querySelector('.app-shell')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(count)
  expect(window.location.pathname).toBe('/login')
})

const alpha = { id: '085f6793-ff54-4bfc-b79c-391dbbb68255', name: 'Alpha', slug: 'alpha' }
const beta = { id: '085f6793-ff54-4bfc-b79c-391dbbb68256', name: 'Beta', slug: 'beta' }
const prod = { id: '085f6793-ff54-4bfc-b79c-391dbbb68257',
  project_id: alpha.id, name: 'Live', slug: 'live', is_production: true }
const invite = { id: '085f6793-ff54-4bfc-b79c-391dbbb68258',
  user_id: userId, project: alpha, status: 'pending', role: { name: 'Viewer', key: 'viewer' } }
function page(items: unknown[]) {
  return Response.json({ items, page: 1, per_page: 20, total: items.length, pages: Number(!!items.length) })
}
const projectRoutes = {
  ...signedInRoutes,
  'GET /projects?page=1&per_page=20': () => page([alpha, beta]),
  'GET /invitations': () => Response.json({ items: [] }),
  ['GET /projects/' + alpha.id]: () => Response.json(alpha),
  ['GET /projects/' + alpha.id + '/environments?page=1&per_page=20']: () => page([prod]),
  ['GET /projects/' + alpha.id + '/my-permissions']: () =>
    Response.json({ role: 'owner', permissions: ['project.read', 'review.write'], acl_version: 2 }),
}

it('resets the incident URL on loss of report access within the same scope', async () => {
  let read = true
  mockGateway({
    ...projectRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () => Response.json({
      role: 'custom', permissions: read ? ['project.read', 'report.read'] : ['project.read', 'review.write'],
      acl_version: read ? 1 : 2,
    }),
  })
  const query = '?project_id=' + alpha.id + '&environment_id=' + prod.id
  await open('/incidents/' + beta.id + query + '&tab=rca&run=' + beta.id + '&cursor=old')
  read = false
  await act(() => { window.dispatchEvent(new Event('focus')) })
  expect(window.location.search).toBe(query + '&tab=timeline')
})

it('opens an accepted invitation, rechecks permissions and keeps reading independent of writing', async () => {
  let accepted = false
  mockGateway({
    ...projectRoutes,
    'GET /projects?page=1&per_page=20': () => page(accepted ? [alpha] : []),
    'GET /invitations': () => Response.json({ items: accepted ? [] : [invite] }),
    ['POST /invitations/' + invite.id + '/accept']: () => {
      accepted = true
      return Response.json({ ...invite, status: 'accepted' })
    },
  })
  await open('/settings')
  expect(container.textContent).toContain('Create project')
  await click('Accept')
  expect(window.location.search).toContain(alpha.id)
  expect(window.location.search).toContain(prod.id)
  expect(container.textContent).toContain('review.write')
  expect(container.textContent).not.toContain('report.read')
})

it.each([403, 404])('offers a safe selection for inaccessible projects (%i)', async (status) => {
  mockGateway({ ...projectRoutes, ['GET /projects/' + beta.id]: () => responseError(status, 'denied') })
  await open('/overview?project_id=' + beta.id)
  expect(container.textContent).toContain('HTTP ' + status)
  await click('Choose project')
  expect(window.location.search).not.toContain(beta.id)
})

it('rejects an environment from another project', async () => {
  mockGateway(projectRoutes)
  await open('/overview?project_id=' + alpha.id + '&environment_id=' + beta.id)
  expect(container.textContent).toContain('Environment unavailable')
  expect(container.textContent).not.toContain('Session verified')
})

it('drops filters and ignores a pending ACL after switching project', async () => {
  const late = deferred<Response>()
  const fetcher = mockGateway({
    ...projectRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () => late.promise,
    ['GET /projects/' + beta.id]: () => Response.json(beta),
    ['GET /projects/' + beta.id + '/environments?page=1&per_page=20']: () => page([]),
    ['GET /projects/' + beta.id + '/my-permissions']: () =>
      Response.json({ role: 'viewer', permissions: ['project.read'], acl_version: 1 }),
  })
  await open('/settings?project_id=' + alpha.id + '&run=old')
  const select = container.querySelector<HTMLSelectElement>('header select')!
  await act(() => {
    select.value = beta.id
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(fetcher.mock.calls.find(([url]) => String(url).includes(alpha.id + '/my-permissions'))?.[1]?.signal?.aborted).toBe(true)
  await act(() => late.resolve(Response.json({ role: 'admin', permissions: ['report.read'], acl_version: 9 })))
  expect(window.location.search).toBe('?project_id=' + beta.id)
  expect(container.textContent).toContain('No environments')
  expect(container.textContent).not.toContain('report.read')
})

it('preserves the create draft on conflict and opens the returned project with no environments', async () => {
  let created = false
  let attempts = 0
  mockGateway({
    ...projectRoutes,
    'GET /projects?page=1&per_page=20': () => page(created ? [alpha] : []),
    ['GET /projects/' + alpha.id + '/environments?page=1&per_page=20']: () => page([]),
    'POST /projects': (init) => {
      expect(requestJson(init)).toEqual({ name: 'Alpha', slug: 'alpha' })
      if (!attempts++) return responseError(409, 'taken')
      created = true
      return Response.json(alpha, { status: 201 })
    },
  })
  await open('/overview')
  await type('Project name', 'Alpha')
  await type('Slug', 'alpha')
  await click('Create project')
  expect(container.textContent).toContain('HTTP 409')
  expect(input('Slug').value).toBe('alpha')
  await click('Create project')
  expect(window.location.search).toBe('?project_id=' + alpha.id)
  expect(container.textContent).toContain('No environments')
})

it.each([204, 410, 404])('waits for decline and reconciles the invitation list (%i)', async (status) => {
  const pending = deferred<Response>()
  let removed = false
  const fetcher = mockGateway({
    ...signedInRoutes,
    'GET /invitations': () => Response.json({ items: removed ? [] : [invite] }),
    ['POST /invitations/' + invite.id + '/decline']: () => pending.promise,
  })
  await open('/overview')
  await click('Decline')
  expect(button('Decline').disabled).toBe(true)
  expect(container.textContent).toContain('Alpha')
  removed = true
  await act(() => pending.resolve(status === 204 ? new Response(null, { status }) : responseError(status, 'gone')))
  expect(container.textContent).toContain('No pending invitations')
  if (status !== 204) expect(container.textContent).toContain('HTTP ' + status)
  expect(fetcher.mock.calls.filter(([url]) => url === prefix + '/invitations')).toHaveLength(2)
})

const incident = {
  id: '085f6793-ff54-4bfc-b79c-391dbbb68259', project_id: alpha.id, environment_id: prod.id,
  title: 'Checkout failure', description: null, service_ids: [], severity: 'high', status: 'open',
  detected_at: createdAt, created_at: createdAt, updated_at: createdAt, resolved_at: null, source: 'manual', version: 3,
}
const scope = '?project_id=' + alpha.id + '&environment_id=' + prod.id
const detailPath = '/incidents/' + incident.id
const incidentsRoutes = {
  ...projectRoutes,
  ['GET ' + detailPath]: () => Response.json(incident),
  ['GET /projects/' + alpha.id + '/services?page=1&per_page=20&environment_id=' + prod.id]: () => page([]),
}

it('keeps real recent incidents available when the catalog fails and opens a scoped detail', async () => {
  mockGateway({
    ...incidentsRoutes,
    ['GET /overview' + scope]: () => responseError(503, 'catalog'),
    ['GET /incidents' + scope + '&limit=5']: () => Response.json({ items: [incident], next_cursor: null }),
  })
  await open('/overview' + scope)
  expect(container.textContent).toContain('HTTP 503')
  const link = container.querySelector<HTMLAnchorElement>('main a[href^="/incidents/"]')!
  expect(link.textContent).toContain(incident.title)
  expect(link.getAttribute('href')).toBe(detailPath + scope)
  await act(() => link.click())
  expect(container.textContent).toContain(incident.id)
  expect(container.textContent).not.toContain('Edit incident')
  await reload()
  expect(container.textContent).toContain(incident.title)
})

it('rejects an incident response from another environment', async () => {
  mockGateway({ ...incidentsRoutes, ['GET ' + detailPath]: () => Response.json({ ...incident, environment_id: beta.id }) })
  await open(detailPath + scope)
  expect(container.textContent).toContain('unexpected response')
  expect(container.textContent).not.toContain(incident.title)
})

it('resets the cursor on search and drops late rows', async () => {
  const late = deferred<Response>()
  const fetcher = mockGateway({
    ...incidentsRoutes,
    ['GET /incidents' + scope + '&limit=20']: () => Response.json({ items: [incident], next_cursor: 'a+b' }),
    ['GET /incidents' + scope + '&limit=20&cursor=a%2Bb']: () => late.promise,
    ['GET /incidents' + scope + '&search=zero&limit=20']: () => Response.json({ items: [], next_cursor: null }),
  })
  await open('/incidents' + scope)
  await click('Load more')
  expect(button('Load more').disabled).toBe(true)
  await type('Search', 'zero')
  await click('Apply filters')
  expect(fetcher.mock.calls.find(([url]) => String(url).includes('cursor='))?.[1]?.signal?.aborted).toBe(true)
  await act(() => late.resolve(Response.json({ items: [incident], next_cursor: null })))
  expect(container.textContent).toContain('No matching incidents')
  expect(container.textContent).not.toContain(incident.title)
})

it('opens a manual incident, reconciles stale edits and resubmits only on explicit save', async () => {
  let version = 3
  let title = incident.title
  const fetcher = mockGateway({
    ...incidentsRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () =>
      Response.json({ role: 'custom', permissions: ['project.read', 'incident.manage'], acl_version: 3 }),
    ['GET /incidents' + scope + '&limit=20']: () => Response.json({ items: [], next_cursor: null }),
    'POST /incidents': (init) => {
      expect(requestJson(init)).toMatchObject({ title, project_id: alpha.id, environment_id: prod.id, service_ids: [] })
      return Response.json(incident, { status: 201 })
    },
    ['GET ' + detailPath]: () => Response.json({ ...incident, title, version }),
    ['PATCH ' + detailPath]: (init) => {
      expect(new Headers(init.headers).get('If-Match')).toBe(String(version))
      expect(requestJson(init)).toMatchObject({ title: 'Draft' })
      if (version++ === 3) {
        title = 'Server revision'
        return responseError(412, 'stale')
      }
      title = 'Draft'
      return Response.json({ ...incident, title, version })
    },
  })
  await open('/incidents' + scope)
  await click('New incident')
  await type('Title', title)
  await click('Create incident')
  expect(location.pathname).toBe(detailPath)
  await click('Edit incident')
  await type('Title', 'Draft')
  await click('Save changes')
  expect(input('Title').value).toBe('Draft')
  expect(container.textContent).toContain('Server revision')
  expect(container.textContent).toContain('HTTP 412')
  expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1)
  await click('Save changes')
  expect(container.querySelector('h1')?.textContent).toBe('Draft')
})

it('replaces full history on access loss and loads alerts independently', async () => {
  let full = true
  const row = { id: beta.id, incident_id: incident.id, occurred_at: createdAt, event_type: 'incident.created',
    description: 'Private detail', title: 'Diagnostic title', service_ids: [], source: {}, causality: 'observed', investigation_id: null }
  const fetcher = mockGateway({
    ...incidentsRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () => Response.json({
      role: 'custom', permissions: full ? ['project.read', 'report.read'] : ['project.read'], acl_version: full ? 1 : 2,
    }),
    ['GET ' + detailPath + '/timeline?limit=20']: () => Response.json({
      items: [full ? row : { ...row, title: 'Инцидент создан', description: '' }], next_cursor: null,
    }),
    ['GET ' + detailPath + '/alerts?limit=20']: () => Response.json({ items: [], next_cursor: null }),
  })
  await open(detailPath + scope + '&tab=timeline')
  expect(container.textContent).toContain('Private detail')
  expect(fetcher.mock.calls.some(([url]) => String(url).includes('/alerts'))).toBe(false)
  full = false
  await act(() => window.dispatchEvent(new Event('focus')))
  expect(container.textContent).not.toContain('Private detail')
  expect(container.textContent).toContain('Инцидент создан')
  await click('Alerts')
  expect(container.textContent).toContain('No alerts')
})

it('blocks incident actions while a forbidden response is rechecking permissions', async () => {
  const wait = deferred<Response>()
  let checking = false
  const acl = () => Response.json({ role: 'custom', permissions: ['project.read', 'incident.manage'], acl_version: 1 })
  mockGateway({
    ...incidentsRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () => checking ? wait.promise : acl(),
    ['GET ' + detailPath + '/alerts?limit=20']: () => { checking = true; return responseError(403, 'denied') },
  })
  await open(detailPath + scope)
  await click('Alerts')
  expect(button('Edit incident').matches(':disabled')).toBe(true)
  await act(() => wait.resolve(acl()))
  expect(button('Edit incident').matches(':disabled')).toBe(false)
})

it('retains the editor on a background check with unchanged access', async () => {
  mockGateway({
    ...incidentsRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () =>
      Response.json({ role: 'custom', permissions: ['project.read', 'incident.manage'], acl_version: 1 }),
  })
  await open(detailPath + scope)
  await click('Edit incident')
  await type('Title', 'Work in progress')
  await act(() => window.dispatchEvent(new Event('focus')))
  expect(input('Title').value).toBe('Work in progress')
})

it.each([403, 404])('shows detail denial without a mutation or a request loop (%i)', async (status) => {
  const fetcher = mockGateway({ ...incidentsRoutes, ['GET ' + detailPath]: () => responseError(status, 'denied') })
  await open(detailPath + scope)
  expect(container.textContent).toContain('HTTP ' + status)
  expect(container.textContent).not.toContain('Edit incident')
  expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith('/my-permissions'))).toHaveLength(status === 403 ? 2 : 1)
  expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith(detailPath))).toHaveLength(1)
})

const attempt = {
  id: '085f6793-ff54-4bfc-b79c-391dbbb68260', project_id: alpha.id, environment_id: prod.id,
  incident_id: incident.id, status: 'running', created_at: createdAt, started_at: createdAt, finished_at: null,
  attempt: 1, parent_investigation_id: null, current_step: 2, tool_calls_count: 7, cancel_requested: false,
  budget: { max_steps: 20, max_tool_calls: 40, timeout_seconds: 1200 }, failure_code: null, failure_message: null,
}
const attemptsPath = detailPath + '/investigations'
const liveLink = detailPath + scope + '&tab=live'
const runPath = '/investigations/' + attempt.id
const runRoutes = {
  ...incidentsRoutes,
  ['GET /projects/' + alpha.id + '/my-permissions']: () =>
    Response.json({ role: 'custom', permissions: ['project.read', 'investigation.run'], acl_version: 2 }),
  ['GET ' + attemptsPath]: () => Response.json({ items: [attempt], next_cursor: null }),
  ['GET ' + runPath]: () => Response.json(attempt),
}

it('guards double Start, reconciles and repeats an uncertain intent with identical key and body', async () => {
  const wait = deferred<Response>()
  const keys: string[] = []
  const fetcher = mockGateway({
    ...runRoutes,
    ['GET ' + attemptsPath]: () => Response.json({ items: keys.length > 1 ? [attempt] : [], next_cursor: null }),
    ['POST ' + attemptsPath]: (init) => {
      expect(requestJson(init)).toEqual({ context_note: 'Check deployment' })
      keys.push(new Headers(init.headers).get('Idempotency-Key') ?? '')
      return keys.length === 1 ? wait.promise : Response.json({ ...attempt, status: 'pending' }, { status: 202 })
    },
  })
  await open(liveLink)
  await type('Context note', 'Check deployment')
  await act(() => { button('Start investigation').click(); button('Start investigation').click() })
  expect(keys).toHaveLength(1)
  await act(() => wait.resolve(responseError(502, 'lost')))
  expect(fetcher.mock.calls.filter(([url, init]) => url === prefix + attemptsPath && init?.method === 'GET')).toHaveLength(2)
  await click('Repeat request')
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBe(keys[0])
  expect(location.search).toContain('run=' + attempt.id)
})

it.each(['start', 'retry'])('allows cancellation after REST recovers a lost %s response', async (action) => {
  const retry = action === 'retry'
  const first = { ...attempt, id: beta.id, status: 'completed', finished_at: createdAt }
  const child = retry ? { ...attempt, attempt: 2, parent_investigation_id: first.id } : attempt
  const history = retry ? [first] : []
  let accepted = false
  const cancel = vi.fn(() => Response.json({ investigation_id: attempt.id, status: 'running' }, { status: 202 }))
  mockGateway({
    ...runRoutes,
    ['GET ' + attemptsPath]: () => Response.json({ items: accepted ? [child, ...history] : history, next_cursor: null }),
    ['GET /investigations/' + first.id]: () => Response.json(first),
    ['GET ' + runPath]: () => Response.json(child),
    ['POST ' + (retry ? '/investigations/' + first.id + '/retry' : attemptsPath)]: () => {
      accepted = true
      return responseError(502, 'lost')
    },
    ['POST ' + runPath + '/cancel']: cancel,
  })
  await open(liveLink)
  await click(retry ? 'Retry investigation' : 'Start investigation')
  await click('Refresh attempts')
  expect(location.search).toContain('run=' + child.id)
  expect(container.textContent).not.toContain('Repeat request')
  await click('Cancel investigation')
  expect(cancel).toHaveBeenCalledOnce()
  expect(container.textContent).toContain('Cancellation requested')
})

it('keeps cancellation pending until REST confirms completion and stops polling', async () => {
  let terminal = false
  const fetcher = mockGateway({
    ...runRoutes,
    ['GET ' + runPath]: () => Response.json(terminal ? { ...attempt, status: 'canceled', finished_at: createdAt } : attempt),
    ['POST ' + runPath + '/cancel']: () => Response.json({ investigation_id: attempt.id, status: 'running' }, { status: 202 }),
  })
  await open(liveLink + '&run=' + attempt.id)
  await click('Cancel investigation')
  expect(container.textContent).toContain('Cancellation requested')
  terminal = true
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(container.textContent).toContain('canceled')
  expect(container.textContent).not.toContain('Cancel investigation')
  const count = fetcher.mock.calls.length
  await act(() => vi.advanceTimersByTimeAsync(15000))
  expect(fetcher).toHaveBeenCalledTimes(count)
})

it('polls an active attempt beyond five minutes without a socket and recovers from temporary errors', async () => {
  let unavailable = false
  let terminal = false
  const read = vi.fn(() => unavailable ? responseError(503, 'unavailable') :
    Response.json(terminal ? { ...attempt, status: 'canceled', finished_at: createdAt } : attempt))
  mockGateway({ ...runRoutes, ['GET ' + runPath]: read })
  await open(liveLink + '&run=' + attempt.id)
  for (let poll = 0; poll < 61; poll++) {
    await act(() => vi.advanceTimersByTimeAsync(5000))
  }
  expect(read).toHaveBeenCalledTimes(62)
  unavailable = true
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(container.textContent).toContain('HTTP 503')
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(read).toHaveBeenCalledTimes(64)
  unavailable = false
  terminal = true
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(container.textContent).toContain('canceled')
  await act(() => vi.advanceTimersByTimeAsync(15000))
  expect(read).toHaveBeenCalledTimes(65)
})

it('opens a retry and allows returning to the completed parent', async () => {
  const first = { ...attempt, status: 'completed', finished_at: createdAt }
  const child = { ...attempt, id: beta.id, attempt: 2, parent_investigation_id: first.id }
  let retried = false
  mockGateway({
    ...runRoutes,
    ['GET ' + attemptsPath]: () => Response.json({ items: retried ? [child, first] : [first], next_cursor: null }),
    ['GET ' + runPath]: () => Response.json(first),
    ['GET /investigations/' + child.id]: () => Response.json(child),
    ['POST ' + runPath + '/retry']: (init) => {
      expect(new Headers(init.headers).get('Idempotency-Key')).toBeTruthy()
      expect(init.body).toBeUndefined()
      retried = true
      return Response.json(child, { status: 202 })
    },
  })
  await open(liveLink + '&run=' + first.id)
  await click('Retry investigation')
  expect(location.search).toContain('run=' + child.id)
  await act(() => container.querySelectorAll<HTMLButtonElement>('.run-select')[1].click())
  expect(location.search).toContain('run=' + first.id)
  expect(container.textContent).toContain('completed')
})

it('shows unknown run states without actions for a read-only account', async () => {
  const unknown = { ...attempt, status: 'future_state' }
  mockGateway({
    ...incidentsRoutes,
    ['GET /investigations?project_id=' + alpha.id + '&limit=20']: () =>
      Response.json({ items: [unknown], next_cursor: null }),
    ['GET ' + runPath]: () => Response.json(unknown),
  })
  await open('/investigations' + scope + '&run=' + attempt.id)
  expect(container.textContent).toContain('Unknown status')
  expect(container.textContent).not.toMatch(/Cancel investigation|Retry investigation|Start investigation/)
})

it('reconciles a cancellation racing with a terminal run and never cancels twice', async () => {
  let finished = false
  const fetcher = mockGateway({
    ...runRoutes,
    ['GET ' + runPath]: () => Response.json(finished ? { ...attempt, status: 'completed', finished_at: createdAt } : attempt),
    ['POST ' + runPath + '/cancel']: () => {
      finished = true
      return Response.json({ investigation_id: attempt.id, status: 'completed' }, { status: 202 })
    },
  })
  await open(liveLink + '&run=' + attempt.id)
  await click('Cancel investigation')
  expect(container.textContent).toContain('completed')
  expect(container.textContent).not.toContain('Cancellation requested')
  expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
})

it('rejects a run from a different incident on a deep link', async () => {
  mockGateway({ ...runRoutes, ['GET ' + runPath]: () => Response.json({ ...attempt, incident_id: alpha.id }) })
  await open(liveLink + '&run=' + attempt.id)
  expect(container.textContent).toContain('Attempt unavailable')
  expect(container.textContent).not.toContain('Cancel investigation')
})

it('does not request the selected run twice when the project list arrives later', async () => {
  const wait = deferred<Response>()
  const fetcher = mockGateway({
    ...runRoutes,
    ['GET /investigations?project_id=' + alpha.id + '&limit=20']: () => wait.promise,
  })
  await open('/investigations' + scope + '&run=' + attempt.id)
  await act(() => wait.resolve(Response.json({ items: [attempt], next_cursor: null })))
  expect(fetcher.mock.calls.filter(([url]) => url === prefix + runPath)).toHaveLength(1)
})

it('renders replay before ack, fills a gap and clears history and subscriptions after revocation', async () => {
  class Socket {
    static all: Socket[] = []
    readyState = 1
    send = vi.fn()
    close = vi.fn()
    onopen?: () => void
    onmessage?: (event: { data: string }) => void
    constructor(readonly url: string) { Socket.all.push(this) }
  }
  vi.stubGlobal('WebSocket', Socket)
  let full = true
  const detail = vi.fn(() => Response.json(incident))
  const event = (sequence: number) => ({
    event_id: attempt.id.slice(0, -1) + sequence, investigation_id: attempt.id, incident_id: incident.id,
    schema_version: '1.0', occurred_at: createdAt, sequence, type: 'tool.completed', data: { tool_name: 'check-' + sequence },
  })
  mockGateway({
    ...runRoutes,
    ['GET ' + detailPath]: detail,
    ['GET ' + detailPath + '/timeline?limit=20']: () => Response.json({ items: [], next_cursor: null }),
    ['GET /projects/' + alpha.id + '/my-permissions']: () => Response.json({
      role: 'custom', permissions: full ? ['project.read', 'report.read'] : ['project.read'], acl_version: full ? 1 : 2,
    }),
    ['GET ' + runPath + '/events?after_sequence=0&limit=100']: () => Response.json({ items: [], next_cursor: null }),
    ['GET ' + runPath + '/events?after_sequence=1&limit=100']: () =>
      Response.json({ items: [event(2), event(3)], next_cursor: null }),
  })
  await open(liveLink + '&run=' + attempt.id)
  expect(Socket.all).toHaveLength(1)
  const socket = Socket.all[0]
  expect(socket.url).toBe('ws://' + location.host + '/ws/v1/events')
  await act(() => socket.onopen?.())
  expect(socket.send).toHaveBeenCalledTimes(2)
  const late = socket.onmessage!
  await act(() => {
    late({ data: '{' })
    for (const n of [1, 3, 1]) late({ data: JSON.stringify(event(n)) })
  })
  expect(container.textContent).toMatch(/check-1.*check-2.*check-3/)
  const terminal = JSON.stringify({ ...event(4), type: 'investigation.completed' })
  await act(() => { late({ data: terminal }); late({ data: terminal }) })
  expect(detail).toHaveBeenCalledTimes(2)
  full = false
  await act(() => window.dispatchEvent(new Event('focus')))
  expect(socket.close).toHaveBeenCalledTimes(1)
  await act(() => late({ data: JSON.stringify(event(4)) }))
  expect(container.textContent).not.toContain('check-')
})

it('periodically reconciles the registry without a socket disconnect', async () => {
  const read = vi.fn(() => Response.json({ items: [incident], next_cursor: null }))
  mockGateway({ ...incidentsRoutes, ['GET /incidents' + scope + '&limit=20']: read })
  await open('/incidents' + scope)
  await act(() => vi.advanceTimersByTimeAsync(60000))
  expect(read.mock.calls.length).toBeGreaterThan(1)
})

const rcaLink = detailPath + scope + '&tab=rca&run=' + attempt.id
const evidence = ['payments/api/router.py', 'payments/services/payment.py', 'payments/db/repository.py',
  'payments/config/database.py', 'Pool timeouts'].map((title, index) => ({
  id: attempt.id.slice(0, -1) + (index + 1), investigation_id: attempt.id, title, summary: 'Observed ' + title,
  source: { source_type: index === 4 ? 'loki' : 'github', source_id: title, url: 'javascript:alert(1)', observed_at: createdAt },
  excerpt: '<script>unsafe</script>', service_ids: [], hypothesis_ids: [], collected_at: createdAt, confidence_note: null,
}))
const report = {
  id: beta.id, incident_id: incident.id, investigation_id: attempt.id, outcome: 'completed',
  summary: 'Database timeout of 0.25 ms instead of 250 ms', root_cause: 'Wrong unit conversion',
  symptoms: ['Pool timeout'], root_cause_service_ids: [], causal_chain: [], hypothesis_ids: [], timeline_entry_ids: [],
  evidence_ids: [evidence[3].id, evidence[4].id], confidence: 'high', remediation: ['Divide by 1000'],
  prevention: [], limitations: [], generated_at: createdAt,
}
function reportRoutes(status = 'completed', rights = ['report.read', 'review.write', 'incident.manage']) {
  return {
    ...runRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () =>
      Response.json({ role: 'custom', permissions: ['project.read', ...rights], acl_version: 3 }),
    ['GET ' + runPath]: () => Response.json({ ...attempt, status, finished_at: createdAt }),
    ['GET ' + runPath + '/report']: () => Response.json(report),
    ['GET ' + runPath + '/evidence?limit=20']: () => Response.json({
      items: status === 'completed' ? evidence : evidence.filter((_, n) => n !== 3), next_cursor: null,
    }),
    ['GET ' + detailPath + '/reviews?limit=20']: () => Response.json({ items: [], next_cursor: null }),
  }
}

it('keeps REST reports and evidence available when the socket closes with 4403', async () => {
  let close: (() => void) | undefined
  class Socket {
    onclose?: (event: { code: number }) => void
    close() {}
    constructor() { close = () => this.onclose?.({ code: 4403 }) }
  }
  vi.stubGlobal('WebSocket', Socket)
  const readAcl = vi.fn(() => Response.json({
    role: 'custom', permissions: ['project.read', 'report.read'], acl_version: 1,
  }))
  mockGateway({ ...reportRoutes(), ['GET /projects/' + alpha.id + '/my-permissions']: readAcl })
  await open(rcaLink)
  expect(container.textContent).toContain(report.root_cause)
  expect(close).toBeDefined()
  await act(() => close?.())
  expect(readAcl).toHaveBeenCalledTimes(2)
  expect(container.textContent).toContain(report.root_cause)
  await click('Evidence')
  expect(container.textContent).toContain(evidence[0].title)
})

it('waits for delayed RCA and opens the exact source as escaped text', async () => {
  let reads = 0
  mockGateway({
    ...reportRoutes(),
    ['GET ' + runPath + '/report']: () => ++reads === 1 ? responseError(404, 'saving') : Response.json(report),
    ['GET /evidence/' + evidence[3].id]: () => Response.json(evidence[3]),
  })
  await open(rcaLink)
  expect(container.textContent).toContain('Waiting for report')
  await act(() => vi.advanceTimersByTimeAsync(499))
  expect(reads).toBe(1)
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(container.textContent).toContain(report.root_cause)
  const link = container.querySelector<HTMLAnchorElement>('a[href*="evidence=' + evidence[3].id + '"]')!
  await act(() => link.click())
  expect(container.textContent).toContain('payments/config/database.py')
  expect(container.textContent).toContain('Pool timeouts')
  expect(container.textContent).toContain('<script>unsafe</script>')
  expect(container.querySelector('script,a[href^="javascript:"]')).toBeNull()
})

it('preserves partial evidence and gaps for an inconclusive report', async () => {
  mockGateway({
    ...reportRoutes('inconclusive'),
    ['GET ' + runPath + '/report']: () => Response.json({ ...report, outcome: 'inconclusive', summary: 'Missing file',
      root_cause: null, confidence: 'low', evidence_ids: [evidence[1].id], limitations: ['Configuration file unavailable'] }),
  })
  await open(rcaLink)
  expect(container.textContent).toContain('Configuration file unavailable')
  expect(container.textContent).not.toContain(report.root_cause)
  await click('Evidence')
  expect(container.textContent).toContain('payments/services/payment.py')
  expect(container.textContent).not.toContain('payments/config/database.py')
})

it.each(['failed', 'canceled', 'timed_out'])('bounds missing report reads on %s and keeps Review available', async (status) => {
  const read = vi.fn(() => responseError(404, 'absent'))
  mockGateway({
    ...reportRoutes(status),
    ['GET ' + runPath + '/report']: read,
    ['GET /evidence/' + evidence[4].id]: () => Response.json(evidence[4]),
  })
  await open(rcaLink)
  await act(() => vi.advanceTimersByTimeAsync(10000))
  expect(read).toHaveBeenCalledTimes(4)
  expect(container.textContent).toContain('No report')
  expect(container.textContent).toContain('Submit review')
  await click('Evidence')
  expect(container.textContent).toContain('payments/db/repository.py')
  expect(container.textContent).toContain('Pool timeouts')
  expect(container.textContent).not.toContain('payments/config/database.py')
  const link = container.querySelector<HTMLAnchorElement>('a[href*="evidence=' + evidence[4].id + '"]')!
  await act(() => link.click())
  expect(container.querySelector('pre')?.textContent).toBe(evidence[4].excerpt)
  expect(container.querySelector('script,a[href^="javascript:"]')).toBeNull()
  expect(container.textContent).not.toContain(report.root_cause)
})

it.each(['confirmed', 'rejected', 'corrected'])('submits a %s review independently of report.read', async (decision) => {
  const fetcher = mockGateway({
    ...reportRoutes('completed', ['review.write']),
    ['POST ' + detailPath + '/reviews']: (init) => {
      const expected = { decision, comment: 'Checked', investigation_id: attempt.id,
        ...(decision === 'corrected' ? { corrected_root_cause: 'Bad timeout' } : {}) }
      expect(requestJson(init)).toEqual(expected)
      expect(new Headers(init.headers).get('idempotency-key')).toBeTruthy()
      return Response.json({ ...expected, id: beta.id, incident_id: incident.id, reviewer_id: userId,
        created_at: createdAt, corrected_root_cause: decision === 'corrected' ? 'Bad timeout' : null }, { status: 201 })
    },
  })
  await open(rcaLink)
  const select = container.querySelector<HTMLSelectElement>('main select[name=decision]')!
  await act(() => { select.value = decision; select.dispatchEvent(new Event('change', { bubbles: true })) })
  await type('Review comment', 'Checked')
  if (decision === 'corrected') await type('Corrected root cause', 'Bad timeout')
  await click('Submit review')
  expect(container.textContent).toContain('Review saved')
  expect(fetcher.mock.calls.some(([url, init]) => init?.method === 'GET' && /report|reviews|evidence/.test(String(url)))).toBe(false)
})

it('requires separate status mutations to resolve and reopen an incident', async () => {
  let status = 'open'
  const keys = new Set<string>()
  mockGateway({
    ...reportRoutes(),
    ['GET ' + detailPath]: () => Response.json({ ...incident, status }),
    ['PATCH ' + detailPath + '/status']: (init) => {
      status = status === 'open' ? 'resolved' : 'open'
      expect(requestJson(init)).toEqual({ status })
      keys.add(new Headers(init.headers).get('idempotency-key')!)
      return Response.json({ ...incident, status })
    },
  })
  await open(detailPath + scope)
  await click('Resolve')
  await click('Reopen')
  expect(keys.size).toBe(2)
  expect(status).toBe('open')
})

it('keeps the review draft on conflict and repeats only the same uncertain intent', async () => {
  const keys: string[] = []
  const bodies: unknown[] = []
  mockGateway({
    ...reportRoutes(),
    ['POST ' + detailPath + '/reviews']: (init) => {
      keys.push(new Headers(init.headers).get('idempotency-key') ?? '')
      bodies.push(requestJson(init))
      if (keys.length === 1) return responseError(503, 'uncertain')
      if (keys.length === 2) return responseError(409, 'conflict')
      return Response.json({ ...JSON.parse(String(init.body)), id: beta.id, incident_id: incident.id,
        reviewer_id: userId, created_at: createdAt, corrected_root_cause: null }, { status: 201 })
    },
  })
  await open(rcaLink)
  await type('Review comment', 'Checked')
  await click('Submit review')
  await click('Submit review')
  expect(keys[0]).toBeTruthy()
  expect(keys[0]).toBe(keys[1])
  expect(bodies[0]).toEqual(bodies[1])
  expect(container.textContent).toContain('HTTP 409')
  expect(input('Review comment').value).toBe('Checked')
  await type('Review comment', 'New decision')
  await click('Submit review')
  expect(keys[2]).not.toBe(keys[1])
  expect(container.textContent).toContain('Review saved')
  expect(container.textContent).toContain(report.root_cause)
  expect(container.textContent).toContain('Resolve')
})

it('rejects a foreign evidence response and incompatible completed report', async () => {
  mockGateway({
    ...reportRoutes(),
    ['GET ' + runPath + '/report']: () => Response.json({ ...report, root_cause: null }),
    ['GET /evidence/' + beta.id]: () => Response.json({ ...evidence[0], id: beta.id,
      investigation_id: alpha.id, excerpt: 'Wrong investigation' }),
  })
  await open(rcaLink)
  expect(container.textContent).toContain('unexpected response')
  window.history.replaceState(null, '', rcaLink.replace('tab=rca', 'tab=evidence') + '&evidence=' + beta.id)
  await reload()
  expect(container.textContent).toContain('Evidence unavailable')
  expect(container.textContent).not.toContain('Wrong investigation')
})

it('does not retry forbidden RCA or display stale data after losing report.read', async () => {
  let read = true
  const reportGet = vi.fn(() => responseError(403, 'denied'))
  mockGateway({
    ...reportRoutes(),
    ['GET ' + runPath + '/report']: reportGet,
    ['GET ' + detailPath + '/timeline?limit=20']: () => Response.json({ items: [], next_cursor: null }),
    ['GET /projects/' + alpha.id + '/my-permissions']: () => Response.json({
      role: 'custom', permissions: read ? ['project.read', 'report.read', 'review.write'] : ['project.read', 'review.write'],
      acl_version: read ? 1 : 2,
    }),
  })
  await open(rcaLink)
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(reportGet).toHaveBeenCalledOnce()
  read = false
  await act(() => window.dispatchEvent(new Event('focus')))
  expect(container.textContent).not.toContain('Evidence')
  expect(container.textContent).toContain('Technical timeline')
  await click('RCA report')
  expect(container.textContent).toContain('Submit review')
  expect(reportGet).toHaveBeenCalledOnce()
})

it('links a hypothesis to its evidence and shows a missing reference safely', async () => {
  mockGateway({
    ...reportRoutes(),
    ['GET ' + runPath + '/hypotheses']: () => Response.json({ items: [{
      id: beta.id, investigation_id: attempt.id, title: 'Unit mismatch', explanation: 'Check the conversion',
      status: 'supported', confidence: 'high', evidence_ids: [alpha.id], updated_at: createdAt,
    }], next_cursor: null }),
    ['GET /evidence/' + alpha.id]: () => responseError(404, 'missing'),
  })
  await open(rcaLink.replace('tab=rca', 'tab=hypotheses'))
  expect(container.textContent).toContain('Unit mismatch')
  await act(() => container.querySelector<HTMLAnchorElement>('a[href*="evidence=' + alpha.id + '"]')!.click())
  expect(container.textContent).toContain('HTTP 404')
  expect(container.textContent).toContain(evidence[0].title)
})

it('uses the returned status immediately without waiting for a second detail request', async () => {
  mockGateway({
    ...reportRoutes(),
    ['PATCH ' + detailPath + '/status']: () => Response.json({ ...incident, status: 'resolved', version: 4 }),
  })
  await open(detailPath + scope)
  await click('Resolve')
  expect(container.textContent).toContain('Reopen')
  expect(container.textContent).toContain('Version 4')
})

it('opens the first technical timeline page when a visible RCA loses read access', async () => {
  let full = true
  const timeline = vi.fn(() => Response.json({ items: [], next_cursor: null }))
  mockGateway({
    ...reportRoutes(),
    ['GET /projects/' + alpha.id + '/my-permissions']: () => Response.json({
      role: 'custom', permissions: full ? ['project.read', 'report.read'] : ['project.read'], acl_version: full ? 1 : 2,
    }),
    ['GET ' + detailPath + '/timeline?limit=20']: timeline,
  })
  await open(rcaLink + '&evidence=' + evidence[0].id)
  expect(container.textContent).toContain(report.root_cause)
  full = false
  await act(() => window.dispatchEvent(new Event('focus')))
  expect(container.textContent).not.toContain(report.root_cause)
  expect(timeline).toHaveBeenCalledOnce()
  expect(container.textContent).toContain('Technical timeline')
  expect(location.search).toBe(scope + '&tab=timeline')
})

it('blocks edits while rechecking permissions after a denied status mutation', async () => {
  const wait = deferred<Response>()
  let checking = false
  const acl = () => Response.json({ role: 'custom', permissions: ['project.read', 'incident.manage'], acl_version: 1 })
  mockGateway({
    ...incidentsRoutes,
    ['GET /projects/' + alpha.id + '/my-permissions']: () => checking ? wait.promise : acl(),
    ['PATCH ' + detailPath + '/status']: () => { checking = true; return responseError(403, 'denied') },
  })
  await open(detailPath + scope)
  await click('Resolve')
  expect(button('Edit incident').matches(':disabled')).toBe(true)
  await act(() => wait.resolve(acl()))
  expect(button('Edit incident').matches(':disabled')).toBe(false)
})
