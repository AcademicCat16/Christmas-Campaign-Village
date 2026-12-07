/**
 * Where the village page gets its data and keeps its browser state. Students get the real backend and the student
 * store. The instructor preview supplies a simulated backend (no network writes) and the separate preview store.
 */
import { createContext, useContext } from 'react'
import { backend } from '../backend/index.ts'
import type { Backend } from './types.ts'
import { studentStore, type Store } from './identity.ts'

export type VillageBackend = Pick<Backend, 'getVillage' | 'enter' | 'submitEvaluation' | 'submitRanking' | 'listStudents'>
export interface VillageEnv {
  backend: () => Promise<VillageBackend>
  store: Store
  /** set only in instructor preview */
  preview: null | { exitHref: string; onReset: () => void }
}
export const STUDENT_ENV: VillageEnv = { backend, store: studentStore, preview: null }
export const VillageEnvContext = createContext<VillageEnv>(STUDENT_ENV)
export const useVillageEnv = () => useContext(VillageEnvContext)
