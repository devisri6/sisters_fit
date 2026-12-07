import { createContext, useContext } from 'react'
import type { Group, Profile } from './types'

export interface AppData {
  me: Profile
  group: Group
  members: Profile[]
}

export const AppDataContext = createContext<AppData | null>(null)

export function useAppData() {
  const v = useContext(AppDataContext)
  if (!v) throw new Error('useAppData outside provider')
  return v
}
