/**
 * INSTRUCTOR PREVIEW backend. It serves one real village (loaded beforehand through instructor-only reads) and
 * SIMULATES entry, evaluations and rankings in the browser tab (sessionStorage). It has no network access at all:
 * nothing here can create attendance, evaluations or ballots in the database. The validation mirrors the server's
 * rules (ten integers 1–100, no self-evaluation, no self-ranking, every eligible group ranked once, ranking only after
 * all evaluations) so the instructor sees the same messages students would.
 */
import type { EntryResult, StudentName, SubmitResult, Village } from '../lib/types.ts'
import type { VillageBackend } from '../lib/env.ts'

export const PREVIEW_GUEST = 'preview-guest'
export const presenterId = (groupId: string) => `preview-presenter-${groupId}`
const ownGroupOf = (studentId: string) => (studentId.startsWith('preview-presenter-') ? studentId.slice('preview-presenter-'.length) : null)

interface State { evals: Record<string, Record<string, { ratings: number[]; submittedAt: string; updatedAt: string }>>; ballots: Record<string, { order: string[]; submittedAt: string; updatedAt: string }> }
export const previewStateKey = (sessionId: string) => `ccv:preview:state:${sessionId}`

export class PreviewBackend implements VillageBackend {
  readonly simulated = true
  private village: Village
  private storage: () => Storage
  constructor(village: Village, storage: () => Storage = () => sessionStorage) {
    // the preview copy is always "open" so the instructor can walk through it; the real session is untouched
    this.village = { ...village, session: { ...village.session, status: 'open', blocked: false } }
    this.storage = storage
  }
  private load(): State {
    try { return JSON.parse(this.storage().getItem(previewStateKey(this.village.session.id)) ?? '') as State } catch { return { evals: {}, ballots: {} } }
  }
  private save(s: State) { this.storage().setItem(previewStateKey(this.village.session.id), JSON.stringify(s)) }
  reset() { this.storage().removeItem(previewStateKey(this.village.session.id)) }

  private known(studentId: string) {
    if (studentId === PREVIEW_GUEST) return true
    const own = ownGroupOf(studentId)
    return !!own && this.village.groups.some((g) => g.id === own)
  }
  private eligible(studentId: string) { const own = ownGroupOf(studentId); return this.village.groups.filter((g) => g.id !== own).map((g) => g.id) }

  async getVillage(sessionId: string): Promise<Village> {
    if (sessionId !== this.village.session.id) throw new Error('unknown_session')
    return this.village
  }
  async listStudents(): Promise<StudentName[]> { return [] } // preview never lists real students
  async enter(sessionId: string, studentId: string): Promise<EntryResult> {
    if (sessionId !== this.village.session.id) return { ok: false, error: 'unknown_session' }
    if (!this.known(studentId)) return { ok: false, error: 'unknown_student' }
    const s = this.load(), own = ownGroupOf(studentId)
    return { ok: true, status: 'open', isGuest: !own, ownGroupId: own, eligible: this.eligible(studentId),
      completed: Object.keys(s.evals[studentId] ?? {}), rankingDone: !!s.ballots[studentId], rankingException: false }
  }
  async submitEvaluation(sessionId: string, studentId: string, groupId: string, ratings: number[]): Promise<SubmitResult> {
    if (sessionId !== this.village.session.id) return { ok: false, error: 'unknown_session' }
    if (!this.known(studentId)) return { ok: false, error: 'unknown_student' }
    if (!this.village.groups.some((g) => g.id === groupId)) return { ok: false, error: 'group_not_in_session' }
    if (ownGroupOf(studentId) === groupId) return { ok: false, error: 'self_evaluation' }
    if (!Array.isArray(ratings) || ratings.length !== 10) return { ok: false, error: 'need_ten_ratings' }
    if (!ratings.every((r) => Number.isInteger(r) && r >= 1 && r <= 100)) return { ok: false, error: 'rating_out_of_range' }
    const s = this.load(), now = new Date().toISOString()
    const prev = s.evals[studentId]?.[groupId]
    s.evals[studentId] = { ...(s.evals[studentId] ?? {}), [groupId]: { ratings: [...ratings], submittedAt: prev?.submittedAt ?? now, updatedAt: now } }
    this.save(s)
    return { ok: true, result: prev ? 'updated' : 'created', submittedAt: prev?.submittedAt ?? now, updatedAt: now }
  }
  async submitRanking(sessionId: string, studentId: string, order: string[]): Promise<SubmitResult> {
    if (sessionId !== this.village.session.id) return { ok: false, error: 'unknown_session' }
    if (!this.known(studentId)) return { ok: false, error: 'unknown_student' }
    const own = ownGroupOf(studentId), elig = this.eligible(studentId)
    if (!Array.isArray(order)) return { ok: false, error: 'invalid_ballot' }
    if (own && order.includes(own)) return { ok: false, error: 'self_ranking' }
    if (order.length !== elig.length || new Set(order).size !== elig.length || !order.every((g) => elig.includes(g))) return { ok: false, error: 'invalid_ballot' }
    if (elig.length === 0) return { ok: false, error: 'no_eligible_groups' }
    const s = this.load()
    if (elig.some((g) => !s.evals[studentId]?.[g])) return { ok: false, error: 'evaluations_incomplete' }
    const now = new Date().toISOString(), prev = s.ballots[studentId]
    s.ballots[studentId] = { order: [...order], submittedAt: prev?.submittedAt ?? now, updatedAt: now }
    this.save(s)
    return { ok: true, result: prev ? 'updated' : 'created', submittedAt: prev?.submittedAt ?? now, updatedAt: now }
  }
}
