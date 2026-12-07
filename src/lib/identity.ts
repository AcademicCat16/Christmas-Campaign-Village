/** Per-browser identity, edit tokens and drafts (convenience only — the server is the record of truth). */
import { MODE } from '../config.ts'

export interface Identity { studentId: string; first: string; last: string; course: string; confirmedAt: string }
const k = (...p: string[]) => `ccv:${MODE}:${p.join(':')}`
const get = <T,>(key: string): T | null => { try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : null } catch { return null } }
const set = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage full or blocked */ } }

export const getIdentity = (sessionId: string) => get<Identity>(k('identity', sessionId))
export const setIdentity = (sessionId: string, id: Identity) => set(k('identity', sessionId), id)
export const clearIdentity = (sessionId: string) => localStorage.removeItem(k('identity', sessionId))

function randomToken(): string {
  const a = new Uint8Array(24); crypto.getRandomValues(a)
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}
/** The secret that lets THIS browser revise its own submissions while a session is open. */
export function editToken(sessionId: string, studentId: string): string {
  const key = k('token', sessionId, studentId)
  let t = get<string>(key)
  if (!t) { t = randomToken(); set(key, t) }
  return t
}

export interface Draft { ratings: number[]; startedAt: number }
export const getDraft = (s: string, st: string, g: string) => get<Draft>(k('draft', s, st, g))
export const saveDraft = (s: string, st: string, g: string, d: Draft) => set(k('draft', s, st, g), d)
export const clearDraft = (s: string, st: string, g: string) => localStorage.removeItem(k('draft', s, st, g))
/** Copy of what this browser submitted, used to pre-fill a revision. */
export const getSubmitted = (s: string, st: string, g: string) => get<number[]>(k('submitted', s, st, g))
export const saveSubmitted = (s: string, st: string, g: string, r: number[]) => set(k('submitted', s, st, g), r)
export const getSubmittedRanking = (s: string, st: string) => get<string[]>(k('ranking', s, st))
export const saveSubmittedRanking = (s: string, st: string, order: string[]) => set(k('ranking', s, st), order)

export type Graphics = 'auto' | 'high' | 'low'
export interface Prefs { reducedMotion: boolean; paused: boolean; listView: boolean; music: boolean; graphics: Graphics }
export const getPrefs = (): Prefs => ({ reducedMotion: matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, paused: false, listView: false, music: false, graphics: 'auto', ...(get<Partial<Prefs>>(k('prefs')) ?? {}) })
export const savePrefs = (p: Prefs) => set(k('prefs'), p)
