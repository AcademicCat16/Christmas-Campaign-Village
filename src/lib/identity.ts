/** Per-browser identity, edit tokens and drafts (convenience only — the server is the record of truth). */
import { MODE } from '../config.ts'

export interface Identity { studentId: string; first: string; last: string; course: string; confirmedAt: string }
export interface Draft { ratings: number[]; startedAt: number }

/**
 * A namespaced key-value store. Students use `ccv:<mode>:…` in localStorage. The instructor preview uses
 * `ccv:preview:…` in sessionStorage, so simulated answers can never be read by — or leak into — a real student session.
 */
export function makeStore(ns: string, storage: () => Storage) {
  const k = (...p: string[]) => `ccv:${ns}:${p.join(':')}`
  const get = <T,>(key: string): T | null => { try { const v = storage().getItem(key); return v ? (JSON.parse(v) as T) : null } catch { return null } }
  const set = (key: string, v: unknown) => { try { storage().setItem(key, JSON.stringify(v)) } catch { /* storage full or blocked */ } }
  const del = (key: string) => { try { storage().removeItem(key) } catch { /* blocked */ } }
  return {
    namespace: ns,
    getIdentity: (sessionId: string) => get<Identity>(k('identity', sessionId)),
    setIdentity: (sessionId: string, id: Identity) => set(k('identity', sessionId), id),
    clearIdentity: (sessionId: string) => del(k('identity', sessionId)),
    /** The secret that lets THIS browser revise its own submissions while a session is open. */
    editToken(sessionId: string, studentId: string): string {
      const key = k('token', sessionId, studentId)
      let t = get<string>(key)
      if (!t) { t = randomToken(); set(key, t) }
      return t
    },
    getDraft: (s: string, st: string, g: string) => get<Draft>(k('draft', s, st, g)),
    saveDraft: (s: string, st: string, g: string, d: Draft) => set(k('draft', s, st, g), d),
    clearDraft: (s: string, st: string, g: string) => del(k('draft', s, st, g)),
    /** Copy of what this browser submitted, used to pre-fill a revision. */
    getSubmitted: (s: string, st: string, g: string) => get<number[]>(k('submitted', s, st, g)),
    saveSubmitted: (s: string, st: string, g: string, r: number[]) => set(k('submitted', s, st, g), r),
    getSubmittedRanking: (s: string, st: string) => get<string[]>(k('ranking', s, st)),
    saveSubmittedRanking: (s: string, st: string, order: string[]) => set(k('ranking', s, st), order),
    /** Remove every key of this namespace that belongs to one session (identity, drafts, copies, tokens). */
    clearSession(sessionId: string) {
      try {
        const st = storage(), prefix = `ccv:${ns}:`, keys: string[] = []
        for (let i = 0; i < st.length; i++) { const key = st.key(i); if (key?.startsWith(prefix) && key.split(':').slice(3).includes(sessionId)) keys.push(key) }
        keys.forEach((key) => st.removeItem(key))
      } catch { /* blocked */ }
    },
  }
}
export type Store = ReturnType<typeof makeStore>

function randomToken(): string {
  const a = new Uint8Array(24); crypto.getRandomValues(a)
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The real student store. */
export const studentStore = makeStore(MODE, () => localStorage)
/** The instructor preview store: separate namespace AND separate (tab-scoped) storage. */
export const previewStore = makeStore('preview', () => sessionStorage)

export const { getIdentity, setIdentity, clearIdentity, editToken, getDraft, saveDraft, clearDraft, getSubmitted, saveSubmitted,
  getSubmittedRanking, saveSubmittedRanking } = studentStore

// Display preferences (graphics, motion) are shared: they are not submissions.
export type Graphics = 'auto' | 'high' | 'low'
export interface Prefs { reducedMotion: boolean; paused: boolean; listView: boolean; music: boolean; graphics: Graphics }
const prefsKey = `ccv:${MODE}:prefs`
export const getPrefs = (): Prefs => {
  let saved: Partial<Prefs> = {}
  try { saved = JSON.parse(localStorage.getItem(prefsKey) ?? '{}') as Partial<Prefs> } catch { /* ignore */ }
  return { reducedMotion: matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, paused: false, listView: false, music: false, graphics: 'auto', ...saved }
}
export const savePrefs = (p: Prefs) => { try { localStorage.setItem(prefsKey, JSON.stringify(p)) } catch { /* ignore */ } }
