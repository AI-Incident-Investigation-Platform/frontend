export type AppMode = 'demo' | 'backend'

export function parseAppMode(value: string | undefined): AppMode {
  if (value === undefined || value === 'demo') return 'demo'
  if (value === 'backend') return 'backend'
  throw new Error('VITE_APP_MODE must be demo or backend.')
}
