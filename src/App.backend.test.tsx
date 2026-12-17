// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { readOverviewFixture } from './mocks/overview'
import { OverviewPage } from './pages/overview/OverviewPage'
import { createAuthApi } from './services/auth/authApi'
import { createHttpClient } from './services/http/client'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  window.history.replaceState(null, '', '/overview')
})

afterEach(async () => {
  await act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function render() {
  await act(() => root.render(<BrowserRouter><App /></BrowserRouter>))
}

describe('application data source', () => {
  it('uses the same Overview to present a demo result and a backend error', async () => {
    await act(() => root.render(<BrowserRouter>
      <OverviewPage source={{ mode: 'demo', read: readOverviewFixture }} />
    </BrowserRouter>))
    const page = container.querySelector('.overview-page')
    expect(page?.textContent).toContain('INC-1042')

    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 502 }))
    const auth = createAuthApi(createHttpClient(fetcher))
    await act(() => root.render(<BrowserRouter>
      <OverviewPage source={{ mode: 'backend', auth }} />
    </BrowserRouter>))
    expect(container.querySelector('.overview-page')).toBe(page)
    expect(page?.querySelector('[role=alert]')?.textContent).toContain('HTTP 502')
    expect(page?.textContent).not.toContain('INC-1042')
  })

  it('shows demo fixtures in the shared shell with no API traffic', async () => {
    vi.stubEnv('VITE_APP_MODE', 'demo')
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    await render()
    expect(container.querySelector('.app-shell')).not.toBeNull()
    expect(container.textContent).toContain('Demo sign-in')
    expect(container.textContent).toContain('INC-1042')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('checks the backend session and renders a decoded success without demo data or personal details', async () => {
    vi.stubEnv('VITE_APP_MODE', 'backend')
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      id: '085f6793-ff54-4bfc-b79c-391dbbb68251', email: 'analyst@example.test', created_at: '2026-12-15T12:00:00Z',
    }))
    vi.stubGlobal('fetch', fetcher)
    await render()
    expect(fetcher).toHaveBeenCalledWith('/api/v1/auth/me', expect.objectContaining({ method: 'GET', credentials: 'include' }))
    expect(container.querySelector('.app-shell')).not.toBeNull()
    expect(container.textContent).toContain('Backend')
    expect(container.textContent).toContain('Session verified')
    expect(container.textContent).not.toMatch(/INC-1042|Demo sign-in|analyst@example.test/)
  })

  it('renders the backend error and request ID without substituting demo content', async () => {
    vi.stubEnv('VITE_APP_MODE', 'backend')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>upstream details</html>', {
      status: 502, headers: { 'X-Request-ID': 'mock-502' },
    })))
    await render()
    expect(container.querySelector('[role=alert]')?.textContent).toContain('HTTP 502')
    expect(container.querySelector('[role=alert]')?.textContent).toContain('mock-502')
    expect(container.textContent).not.toMatch(/INC-1042|upstream details|Demo sign-in/)
  })

  it('keeps an incompatible auth payload separate from a successful session', async () => {
    vi.stubEnv('VITE_APP_MODE', 'backend')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ id: 'wrong', username: 'different' })))
    await render()
    expect(container.querySelector('[role=alert]')?.textContent).toContain('unexpected response')
    expect(container.textContent).not.toMatch(/Session verified|INC-1042/)
  })
})
