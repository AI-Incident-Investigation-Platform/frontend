import { afterEach, describe, expect, it, vi } from 'vitest'
import viteConfig from '../../vite.config'
import { parseAppMode } from './appMode'

afterEach(() => vi.unstubAllEnvs())

const development = { command: 'serve', mode: 'development' } as const

async function config(args = development) {
  if (typeof viteConfig !== 'function') throw new Error('Expected an environment-aware Vite configuration')
  return viteConfig(args)
}

describe('data source configuration', () => {
  it('defaults to demo and accepts the two explicit modes', () => {
    expect(parseAppMode(undefined)).toBe('demo')
    expect(parseAppMode('demo')).toBe('demo')
    expect(parseAppMode('backend')).toBe('backend')
    expect(() => parseAppMode('backned')).toThrow('VITE_APP_MODE')
    expect(() => parseAppMode('')).toThrow('VITE_APP_MODE')
  })

  it('applies the gateway only to the backend dev server and preserves WebSocket Origin', async () => {
    vi.stubEnv('AIIP_DEV_GATEWAY', 'https://gateway.example.test')
    vi.stubEnv('VITE_APP_MODE', 'demo')
    expect((await config()).server?.proxy).toBeUndefined()
    vi.stubEnv('VITE_APP_MODE', 'backend')
    expect((await config()).server?.proxy).toEqual({
      '/api/v1': { target: 'https://gateway.example.test', changeOrigin: true },
      '/ws/v1': { target: 'https://gateway.example.test', changeOrigin: true, ws: true },
    })
  })

  it('requires an HTTP(S) gateway origin for backend dev', async () => {
    vi.stubEnv('VITE_APP_MODE', 'backend')
    vi.stubEnv('AIIP_DEV_GATEWAY', undefined)
    await expect(config()).rejects.toThrow('AIIP_DEV_GATEWAY')
    vi.stubEnv('AIIP_DEV_GATEWAY', 'https://gateway.example.test/path')
    await expect(config()).rejects.toThrow('AIIP_DEV_GATEWAY')
  })
})
