import { createContext, useContext } from 'react'
import type { Data, Profile } from './types'

export type AppState = { data: Data; me: Profile; refresh: () => Promise<void> }

export const AppContext = createContext<AppState | null>(null)
export function useApp() {
  const app = useContext(AppContext)
  if (!app) throw new Error('useApp fuera de AppContext')
  return app
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Algo ha fallado. Inténtalo otra vez')
