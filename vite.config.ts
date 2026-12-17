import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { parseAppMode } from './src/config/appMode'

function readGatewayOrigin(value: string | undefined) {
  let gateway: URL | undefined
  try {
    if (value) gateway = new URL(value)
  } catch {
    // Report the configuration key without printing the supplied address.
  }
  if (!gateway || !['http:', 'https:'].includes(gateway.protocol) || gateway.username || gateway.password
    || gateway.pathname !== '/' || gateway.search || gateway.hash) {
    throw new Error('AIIP_DEV_GATEWAY must be an HTTP(S) origin for backend dev mode.')
  }
  return gateway.origin
}

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_APP_MODE', 'AIIP_DEV_GATEWAY'])
  const appMode = parseAppMode(env.VITE_APP_MODE)
  if (command !== 'serve' || isPreview || appMode === 'demo') return { plugins: [react()] }

  const target = readGatewayOrigin(env.AIIP_DEV_GATEWAY)
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api/v1': { target, changeOrigin: true },
        '/ws/v1': { target, changeOrigin: true, ws: true },
      },
    },
  }
})
