/**
 * DEMO backend: the same rules as the Supabase functions, run in this browser with fictional data stored in
 * localStorage. Session timing uses the device clock (demo only — live mode uses server time).
 */
import type { Backend, EffStatus, EntryResult, InstructorData, PublicAwards, RawStatus, RevealState, SubmitResult, Village } from '../lib/types.ts'
import { DEMO_GROUPS, DEMO_SESSIONS, DEMO_STUDENTS, SCENARIO_DAY, type DemoScenario } from './demoData.ts'
import { DEFAULT_REVEAL_UTC } from '../lib/time.ts'
import { isComplete } from '../lib/questions.ts'

interface DemoDb {
  version: 2
  scenario: DemoScenario
  sessions: Record<string, { rawStatus: RawStatus; opensAt: string | null; closesAt: string | null; blockedReason: string | null }>
  attendance: { sessionId: string; studentId: string; firstEntryAt: string; lastActivityAt: string; visitCount: number }[]
  evaluations: { id: string; sessionId: string; groupId: string; studentId: string; ratings: number[]; token: string; seconds: number | null; submittedAt: string; updatedAt: string; editCount: number }[]
  ballots: { id: string; sessionId: string; studentId: string; order: string[]; token: string; eligibleCount: number; usedException: boolean; submittedAt: string; updatedAt: string; editCount: number }[]
  exceptions: { sessionId: string; studentId: string; reason: string }[]
  snapshots: { id: string; approvedAt: string; revokedAt: string | null; publicPayload: PublicAwards; details: unknown; notes: string }[]
  audit: { at: string; kind: string; sessionId: string | null; studentId: string | null; groupId: string | null; detail: Record<string, unknown> }[]
  revealAt: string
  instructor: boolean
}
const KEY = 'ccv:demo:db'
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)
const nowIso = () => new Date().toISOString()

function seeded(): DemoDb {
  const db: DemoDb = {
    version: 2, scenario: 'tuesday', attendance: [], evaluations: [], ballots: [], exceptions: [], snapshots: [], audit: [], revealAt: DEFAULT_REVEAL_UTC, instructor: false,
    sessions: Object.fromEntries(DEMO_SESSIONS.map((s) => [s.id, { rawStatus: s.rawStatus, opensAt: null, closesAt: null, blockedReason: null }])),
  }
  // Sample responses from about half of the fictional audience in the two Tuesday villages (so analytics have data).
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (const sessionId of ['tue-01', 'tue-02']) {
    const groups = DEMO_GROUPS.filter((g) => g.sessionId === sessionId)
    const course = DEMO_SESSIONS.find((s) => s.id === sessionId)!.courseCode
    const quality = Object.fromEntries(groups.map((g) => [g.id, 55 + rnd() * 35]))
    const visitors = DEMO_STUDENTS.filter((s, i) => i % 2 === 1 && (s.course === course || s.course === 'MKTG 1101'))
    for (const st of visitors) {
      const at = new Date(Date.now() - (60 + rnd() * 50) * 60000).toISOString()
      db.attendance.push({ sessionId, studentId: st.id, firstEntryAt: at, lastActivityAt: at, visitCount: 1 })
      const elig = groups.filter((g) => g.id !== st.groupId)
      const done = rnd() < 0.85 ? elig : elig.slice(0, 1)
      for (const g of done) {
        const ratings = Array.from({ length: 10 }, () => Math.max(1, Math.min(100, Math.round(quality[g.id] + (rnd() - 0.5) * 40))))
        db.evaluations.push({ id: uid(), sessionId, groupId: g.id, studentId: st.id, ratings, token: 'seed', seconds: Math.round(20 + rnd() * 120), submittedAt: at, updatedAt: at, editCount: 0 })
      }
      if (done.length === elig.length && elig.length > 1 && rnd() < 0.9) {
        const order = [...elig].sort((a, b) => quality[b.id] + (rnd() - 0.5) * 30 - quality[a.id]).map((g) => g.id)
        db.ballots.push({ id: uid(), sessionId, studentId: st.id, order, token: 'seed', eligibleCount: elig.length, usedException: false, submittedAt: at, updatedAt: at, editCount: 0 })
      }
    }
  }
  return db
}

export class DemoBackend implements Backend {
  mode = 'demo' as const
  private db: DemoDb
  constructor() {
    let db: DemoDb | null
    try { db = JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { db = null }
    this.db = db && db.version === 2 ? db : seeded()
    this.save()
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.db)) } catch { /* ignore */ } }
  reset() { this.db = seeded(); this.save() }
  clearResponses() { this.db = { ...seeded(), scenario: this.db.scenario, sessions: this.db.sessions, attendance: [], evaluations: [], ballots: [] }; this.save() }
  private delay<T>(v: T, ms = 220): Promise<T> { return new Promise((r) => setTimeout(() => r(structuredClone(v)), ms)) }

  private status(id: string): EffStatus {
    const s = this.db.sessions[id], meta = DEMO_SESSIONS.find((x) => x.id === id)!
    if (s.rawStatus === 'open') return 'open'
    if (s.rawStatus === 'paused') return 'paused'
    const now = Date.now()
    if (s.rawStatus === 'scheduled') return now < Date.parse(s.opensAt!) ? 'upcoming' : now < Date.parse(s.closesAt!) ? 'open' : 'closed'
    // closed sessions: before their day they are 'upcoming' (locked), afterwards 'closed'. The demo's "today" is the scenario day.
    return SCENARIO_DAY[this.db.scenario] < meta.day ? 'upcoming' : 'closed'
  }
  get scenario(): DemoScenario { return this.db.scenario }
  /** Instructor demo control: pretend it is Tuesday (Tuesday open, Friday locked) or Friday (Tuesday closed, Friday open). */
  setScenario(s: DemoScenario) {
    this.db.scenario = s
    for (const m of DEMO_SESSIONS) {
      const open = SCENARIO_DAY[s] === m.day
      this.db.sessions[m.id] = { ...this.db.sessions[m.id], rawStatus: open ? 'open' : 'closed', opensAt: null, closesAt: null }
    }
    this.audit('demo_scenario', null, null, null, { scenario: s }); this.save()
  }
  private released() { return Date.now() >= Date.parse(this.db.revealAt) && this.db.snapshots.some((s) => !s.revokedAt) }
  private audit(kind: string, sessionId: string | null, studentId: string | null, groupId: string | null, detail: Record<string, unknown> = {}) {
    this.db.audit.push({ at: nowIso(), kind, sessionId, studentId, groupId, detail })
  }
  private eligible(sessionId: string, studentId: string) {
    const own = DEMO_STUDENTS.find((s) => s.id === studentId)?.groupId
    return DEMO_GROUPS.filter((g) => g.sessionId === sessionId && g.id !== own).sort((a, b) => a.order - b.order).map((g) => g.id)
  }
  private touch(sessionId: string, studentId: string, visit: boolean) {
    const a = this.db.attendance.find((x) => x.sessionId === sessionId && x.studentId === studentId)
    if (a) { a.lastActivityAt = nowIso(); if (visit) a.visitCount++ }
    else this.db.attendance.push({ sessionId, studentId, firstEntryAt: nowIso(), lastActivityAt: nowIso(), visitCount: 1 })
  }

  async getSessions() {
    return this.delay(DEMO_SESSIONS.map((s) => ({ id: s.id, courseCode: s.courseCode, day: s.day, label: s.label, status: this.status(s.id),
      groupCount: DEMO_GROUPS.filter((g) => g.sessionId === s.id).length, opensAt: this.db.sessions[s.id].opensAt, closesAt: this.db.sessions[s.id].closesAt,
      blocked: !!this.db.sessions[s.id].blockedReason, resultsAvailable: this.released(), serverNow: nowIso() })), 120)
  }
  async getVillage(sessionId: string): Promise<Village> {
    const s = DEMO_SESSIONS.find((x) => x.id === sessionId)
    if (!s) throw new Error('unknown_session')
    return this.delay({ session: { id: s.id, courseCode: s.courseCode, day: s.day, label: s.label, status: this.status(s.id), blocked: !!this.db.sessions[s.id].blockedReason },
      groups: DEMO_GROUPS.filter((g) => g.sessionId === sessionId).sort((a, b) => a.order - b.order).map(({ sessionId: _s, ...g }) => g) }, 150)
  }
  async listStudents(course: string) {
    return this.delay(DEMO_STUDENTS.filter((s) => s.course === course).map((s) => ({ id: s.id, first: s.first, last: s.last }))
      .sort((a, b) => a.last.localeCompare(b.last) || a.first.localeCompare(b.first)), 120)
  }
  async enter(sessionId: string, studentId: string): Promise<EntryResult> {
    const meta = DEMO_SESSIONS.find((x) => x.id === sessionId)
    if (!meta) return { ok: false, error: 'unknown_session' }
    const st = this.status(sessionId)
    if (st !== 'open' && st !== 'paused') return { ok: false, error: `session_${st}` }
    if (this.db.sessions[sessionId].blockedReason) return { ok: false, error: 'session_blocked' }
    const stu = DEMO_STUDENTS.find((s) => s.id === studentId)
    if (!stu) return { ok: false, error: 'unknown_student' }
    this.touch(sessionId, studentId, true); this.save()
    const ownInSession = DEMO_GROUPS.some((g) => g.sessionId === sessionId && g.id === stu.groupId)
    return this.delay({ ok: true, status: st, isGuest: stu.course !== meta.courseCode, ownGroupId: ownInSession ? stu.groupId : null,
      eligible: this.eligible(sessionId, studentId),
      completed: this.db.evaluations.filter((e) => e.sessionId === sessionId && e.studentId === studentId).map((e) => e.groupId),
      rankingDone: this.db.ballots.some((b) => b.sessionId === sessionId && b.studentId === studentId),
      rankingException: this.db.exceptions.some((x) => x.sessionId === sessionId && x.studentId === studentId) })
  }
  async submitEvaluation(sessionId: string, studentId: string, groupId: string, ratings: number[], token: string, seconds: number | null): Promise<SubmitResult> {
    const fail = (error: string) => { this.audit('evaluation_rejected', sessionId, studentId, groupId, { error }); this.save(); return this.delay({ ok: false, error }) }
    if (!DEMO_SESSIONS.some((s) => s.id === sessionId)) return this.delay({ ok: false, error: 'unknown_session' })
    const st = this.status(sessionId)
    if (st !== 'open') return fail(`session_${st}`)
    if (this.db.sessions[sessionId].blockedReason) return fail('session_blocked')
    const stu = DEMO_STUDENTS.find((s) => s.id === studentId)
    if (!stu) return this.delay({ ok: false, error: 'unknown_student' })
    if (!DEMO_GROUPS.some((g) => g.sessionId === sessionId && g.id === groupId)) return fail('group_not_in_session')
    if (stu.groupId === groupId) return fail('self_evaluation')
    if (ratings.length !== 10) return fail('need_ten_ratings')
    if (!isComplete(ratings)) return fail('rating_out_of_range')
    this.touch(sessionId, studentId, false)
    const ex = this.db.evaluations.find((e) => e.sessionId === sessionId && e.studentId === studentId && e.groupId === groupId)
    if (!ex) {
      const at = nowIso()
      this.db.evaluations.push({ id: uid(), sessionId, groupId, studentId, ratings: [...ratings], token, seconds, submittedAt: at, updatedAt: at, editCount: 0 })
      this.audit('evaluation_created', sessionId, studentId, groupId, { seconds }); this.save()
      return this.delay({ ok: true, result: 'created', submittedAt: at, updatedAt: at }, 450)
    }
    if (ex.token !== token) { this.audit('evaluation_duplicate', sessionId, studentId, groupId); this.save(); return this.delay({ ok: false, error: 'already_submitted' }) }
    ex.ratings = [...ratings]; ex.updatedAt = nowIso(); ex.editCount++
    this.audit('evaluation_updated', sessionId, studentId, groupId); this.save()
    return this.delay({ ok: true, result: 'updated', submittedAt: ex.submittedAt, updatedAt: ex.updatedAt }, 450)
  }
  async submitRanking(sessionId: string, studentId: string, order: string[], token: string): Promise<SubmitResult> {
    const fail = (error: string) => { this.audit('ballot_rejected', sessionId, studentId, null, { error }); this.save(); return this.delay({ ok: false, error }) }
    const st = this.status(sessionId)
    if (st !== 'open') return fail(`session_${st}`)
    const stu = DEMO_STUDENTS.find((s) => s.id === studentId)
    if (!stu) return this.delay({ ok: false, error: 'unknown_student' })
    const elig = this.eligible(sessionId, studentId)
    if (stu.groupId && order.includes(stu.groupId)) return fail('self_ranking')
    if (order.length !== elig.length || new Set(order).size !== elig.length || !order.every((g) => elig.includes(g))) return fail('invalid_ballot')
    const missing = elig.filter((g) => !this.db.evaluations.some((e) => e.sessionId === sessionId && e.studentId === studentId && e.groupId === g)).length
    const exc = this.db.exceptions.some((x) => x.sessionId === sessionId && x.studentId === studentId)
    if (missing && !exc) return fail('evaluations_incomplete')
    this.touch(sessionId, studentId, false)
    const ex = this.db.ballots.find((b) => b.sessionId === sessionId && b.studentId === studentId)
    const at = nowIso()
    if (!ex) {
      this.db.ballots.push({ id: uid(), sessionId, studentId, order: [...order], token, eligibleCount: elig.length, usedException: missing > 0, submittedAt: at, updatedAt: at, editCount: 0 })
      this.audit('ballot_created', sessionId, studentId, null); this.save()
      return this.delay({ ok: true, result: 'created', submittedAt: at, updatedAt: at }, 450)
    }
    if (ex.token !== token) { this.audit('ballot_duplicate', sessionId, studentId, null); this.save(); return this.delay({ ok: false, error: 'already_submitted' }) }
    ex.order = [...order]; ex.updatedAt = at; ex.editCount++
    this.audit('ballot_updated', sessionId, studentId, null); this.save()
    return this.delay({ ok: true, result: 'updated', submittedAt: ex.submittedAt, updatedAt: at }, 450)
  }
  async getReveal(): Promise<RevealState> {
    const base = { revealAt: this.db.revealAt, serverNow: nowIso() }
    if (Date.now() < Date.parse(this.db.revealAt)) return this.delay({ state: 'countdown', ...base }, 120)
    const snap = [...this.db.snapshots].reverse().find((s) => !s.revokedAt)
    return this.delay(snap ? { state: 'released', ...base, awards: snap.publicPayload } : { state: 'preparing', ...base }, 120)
  }

  // ---- instructor (demo: no password; clearly labeled)
  async signIn() { this.db.instructor = true; this.save(); return { ok: true } }
  async signOut() { this.db.instructor = false; this.save() }
  async isInstructor() { return this.db.instructor }
  async loadPreviewVillage(sessionId: string) {
    if (!this.db.instructor) throw new Error('not_instructor')
    return this.getVillage(sessionId)
  }
  async loadInstructorData(): Promise<InstructorData> {
    return this.delay({
      sessions: DEMO_SESSIONS.map((s) => ({ id: s.id, courseCode: s.courseCode, day: s.day, label: s.label, rawStatus: this.db.sessions[s.id].rawStatus,
        status: this.status(s.id), opensAt: this.db.sessions[s.id].opensAt, closesAt: this.db.sessions[s.id].closesAt, blockedReason: this.db.sessions[s.id].blockedReason })),
      groups: DEMO_GROUPS.map((g) => ({ ...g })),
      students: DEMO_STUDENTS.map((s) => ({ ...s })),
      attendance: this.db.attendance, evaluations: this.db.evaluations.map(({ token: _t, ...e }) => e),
      ballots: this.db.ballots.map(({ token: _t, editCount: _e, ...b }) => b), exceptions: this.db.exceptions,
      snapshots: this.db.snapshots, audit: this.db.audit, settings: { revealAt: this.db.revealAt, rapidSeconds: 25 }, serverNow: nowIso(),
    }, 200)
  }
  async setSessionStatus(id: string, status: RawStatus, opensAt: string | null = null, closesAt: string | null = null) {
    const s = this.db.sessions[id]
    this.audit('session_status', id, null, null, { from: s.rawStatus, to: status, opensAt, closesAt })
    s.rawStatus = status
    if (status === 'scheduled') { s.opensAt = opensAt; s.closesAt = closesAt }
    this.save()
  }
  async setSessionBlock(id: string, reason: string) { this.db.sessions[id].blockedReason = reason.trim() || null; this.audit('session_block', id, null, null, { reason }); this.save() }
  async grantRankingException(sessionId: string, studentId: string, reason: string) {
    this.db.exceptions = this.db.exceptions.filter((x) => !(x.sessionId === sessionId && x.studentId === studentId))
    this.db.exceptions.push({ sessionId, studentId, reason }); this.audit('ranking_exception', sessionId, studentId, null, { reason }); this.save()
  }
  async setRevealAt(iso: string) {
    if (this.released()) throw new Error('already_released')
    this.db.revealAt = iso; this.audit('reveal_at', null, null, null, { revealAt: iso }); this.save()
  }
  async approveAwards(pub: PublicAwards, details: unknown, notes: string) {
    if (this.released()) throw new Error('already_released')
    for (const s of this.db.snapshots) s.revokedAt ??= nowIso()
    this.db.snapshots.push({ id: uid(), approvedAt: nowIso(), revokedAt: null, publicPayload: pub, details, notes })
    this.audit('awards_approved', null, null, null, { notes }); this.save()
  }
  async revokeAwards() {
    if (this.released()) throw new Error('already_released')
    for (const s of this.db.snapshots) s.revokedAt ??= nowIso()
    this.audit('awards_revoked', null, null, null); this.save()
  }
}
