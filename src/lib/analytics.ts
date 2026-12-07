/** Turns raw instructor data into the tables used by the dashboard and the exports (single source of truth). */
import type { InstructorData, InstGroup, PublicAward, PublicAwards } from './types.ts'
import { categoryScores, overallScore, groupScores, rankingResults, proposePeoplesChoice, analyzeGrand, participation, qualityFlags, AWARDS, PEOPLES_CHOICE, GRAND_AWARDS, awardCategoryCount,
  type EvalRecord, type Ballot, type ProposedAward, type GrandAnalysis, type AwardMeta } from './scoring.ts'

export interface Derived {
  evals: EvalRecord[]; ballots: Ballot[]
  studentName: (id: string) => string; student: (id: string) => InstructorData['students'][number] | undefined
  groupsOf: (sessionId: string) => InstGroup[]; group: (id: string) => InstGroup | undefined
  attendanceRows: AttendanceRow[]
}
export interface AttendanceRow {
  sessionId: string; sessionLabel: string; studentId: string; first: string; last: string; course: string; isGuest: boolean
  firstEntryAt: string; lastActivityAt: string; eligible: number; completed: number; ranked: boolean; status: string; visits: number
}

export function derive(d: InstructorData): Derived {
  const stu = new Map(d.students.map((s) => [s.id, s]))
  const sessCourse = new Map(d.sessions.map((s) => [s.id, s.courseCode]))
  const isGuest = (sessionId: string, studentId: string) => stu.get(studentId)?.course !== sessCourse.get(sessionId)
  const evals: EvalRecord[] = d.evaluations.map((e) => ({ sessionId: e.sessionId, groupId: e.groupId, studentId: e.studentId, evaluatorCourse: stu.get(e.studentId)?.course ?? '',
    isGuest: isGuest(e.sessionId, e.studentId), ratings: e.ratings, submittedAt: e.submittedAt, updatedAt: e.updatedAt, seconds: e.seconds }))
  const ballots: Ballot[] = d.ballots.map((b) => ({ sessionId: b.sessionId, studentId: b.studentId, evaluatorCourse: stu.get(b.studentId)?.course ?? '', isGuest: isGuest(b.sessionId, b.studentId),
    order: b.order, submittedAt: b.submittedAt, usedException: b.usedException }))
  const groupsOf = (sid: string) => d.groups.filter((g) => g.sessionId === sid).sort((a, b) => a.order - b.order)
  const attendanceRows: AttendanceRow[] = d.attendance.map((a) => {
    const s = stu.get(a.studentId)
    const eligible = groupsOf(a.sessionId).filter((g) => g.id !== s?.groupId).length
    const completed = d.evaluations.filter((e) => e.sessionId === a.sessionId && e.studentId === a.studentId).length
    const ranked = d.ballots.some((b) => b.sessionId === a.sessionId && b.studentId === a.studentId)
    return { sessionId: a.sessionId, sessionLabel: d.sessions.find((x) => x.id === a.sessionId)?.label ?? a.sessionId, studentId: a.studentId, first: s?.first ?? '?', last: s?.last ?? '?',
      course: s?.course ?? '?', isGuest: isGuest(a.sessionId, a.studentId), firstEntryAt: a.firstEntryAt, lastActivityAt: a.lastActivityAt, eligible, completed, ranked,
      status: participation(eligible, completed, ranked), visits: a.visitCount }
  }).sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.last.localeCompare(b.last))
  return {
    evals, ballots, attendanceRows, groupsOf,
    group: (id) => d.groups.find((g) => g.id === id),
    student: (id) => stu.get(id),
    studentName: (id) => { const s = stu.get(id); return s ? `${s.first} ${s.last}` : id },
  }
}

export interface SessionAnalysis {
  sessionId: string; groups: InstGroup[]
  scores: ReturnType<typeof groupScores>; guestScores: ReturnType<typeof groupScores>; presentingScores: ReturnType<typeof groupScores>
  ranking: ReturnType<typeof rankingResults>; rankingGuests: ReturnType<typeof rankingResults>; rankingPresenting: ReturnType<typeof rankingResults>; rankingFull: ReturnType<typeof rankingResults>
  /** this session's People's Choice proposal (its own ballots and groups only) */
  peoplesChoice: ProposedAward
}
export function analyzeSession(dv: Derived, sessionId: string): SessionAnalysis {
  const groups = dv.groupsOf(sessionId), ids = groups.map((g) => g.id)
  const ev = dv.evals.filter((e) => e.sessionId === sessionId), bl = dv.ballots.filter((b) => b.sessionId === sessionId)
  return {
    sessionId, groups,
    scores: groupScores(ev, ids), guestScores: groupScores(ev, ids, 'guests'), presentingScores: groupScores(ev, ids, 'presenting'),
    ranking: rankingResults(bl, ids), rankingGuests: rankingResults(bl, ids, 'guests'), rankingPresenting: rankingResults(bl, ids, 'presenting'), rankingFull: rankingResults(bl, ids, 'full'),
    peoplesChoice: proposePeoplesChoice(sessionId, ids, bl, (gid) => shortLabel(groups.find((g) => g.id === gid))),
  }
}

const WEEKDAY = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
export const dayName = (day: string) => (day ? WEEKDAY(day) : '')
const shortLabel = (g: InstGroup | undefined) => (g ? `G${g.number} ${g.client}` : '?')
/** Unambiguous across sections: "MKTG 2241-01 · Tuesday · G4 Client". */
export const fullGroupLabel = (d: InstructorData, g: InstGroup | undefined) => {
  if (!g) return '?'
  const s = d.sessions.find((x) => x.id === g.sessionId)
  return `${g.courseCode} · ${dayName(s?.day ?? '')} · G${g.number} ${g.client}`
}

/** Sessions whose data cannot yet be final. The Grand Awards are provisional while any session is listed here. */
export function incompleteSessions(d: InstructorData): { sessionId: string; label: string; reason: string }[] {
  return d.sessions.flatMap((s) => {
    const n = d.evaluations.filter((e) => e.sessionId === s.id).length
    const reason = s.status === 'open' || s.status === 'paused' ? 'still open' : s.status === 'upcoming' ? 'not yet held' : n === 0 ? 'closed with no evaluations recorded' : null
    return reason ? [{ sessionId: s.id, label: s.label, reason }] : []
  })
}

/** The festival-wide Grand Award analysis: every presenting group of every session (14 in production). */
export function analyzeFestival(dv: Derived, d: InstructorData): GrandAnalysis {
  const entries = d.sessions.flatMap((s) => dv.groupsOf(s.id).map((g) => ({ groupId: g.id, sessionId: s.id })))
  return analyzeGrand(entries, dv.evals, { incompleteSessions: incompleteSessions(d).map((x) => `${x.label} (${x.reason})`), label: (gid) => fullGroupLabel(d, dv.group(gid)) })
}

/** All seven award proposals in ceremony order: four People's Choice (one per session), then the three Grand Awards. */
export function proposeAllAwards(dv: Derived, d: InstructorData): { meta: AwardMeta; proposal: ProposedAward; slot: string }[] {
  const pcs = d.sessions.map((s) => ({ meta: PEOPLES_CHOICE, proposal: analyzeSession(dv, s.id).peoplesChoice, slot: awardSlot(PEOPLES_CHOICE.key, s.id) }))
  const grand = analyzeFestival(dv, d).awards.map((p) => ({ meta: GRAND_AWARDS.find((a) => a.key === p.key)!, proposal: p, slot: awardSlot(p.key, null) }))
  return [...pcs, ...grand]
}
/** Stable id of one award category: "peoples_choice@tue-01" or "festival@campaign_of_season". */
export const awardSlot = (key: string, sessionId: string | null) => (sessionId ? `${key}@${sessionId}` : `festival@${key}`)
export const WITHHELD = '__withheld__'

export { categoryScores, overallScore, qualityFlags, AWARDS, PEOPLES_CHOICE, GRAND_AWARDS, awardCategoryCount }

/**
 * Build the minimal public payload (winners only — no scores, ballots or flags). chosen: slot → group id or WITHHELD.
 * Every one of the seven categories is present; a withheld category is published as withheld (never silently omitted).
 */
export function buildPublicAwards(d: InstructorData, chosen: Record<string, string>): PublicAwards {
  const pub = (meta: AwardMeta, slot: string): PublicAward => {
    const g = chosen[slot] && chosen[slot] !== WITHHELD ? d.groups.find((x) => x.id === chosen[slot]) : undefined
    const day = g ? d.sessions.find((s) => s.id === g.sessionId)?.day ?? '' : ''
    return g ? { key: meta.key, scope: meta.scope, title: meta.title, groupNumber: g.number, groupId: g.id, client: g.client, style: g.style, courseCode: g.courseCode, day }
      : { key: meta.key, scope: meta.scope, title: meta.title, groupNumber: null, groupId: null, client: '', style: '', courseCode: '', day: '', withheld: true }
  }
  return {
    version: 2,
    sessions: d.sessions.map((s) => ({ id: s.id, label: s.label, courseCode: s.courseCode, day: s.day, awards: [pub(PEOPLES_CHOICE, awardSlot(PEOPLES_CHOICE.key, s.id))] })),
    grand: GRAND_AWARDS.map((a) => pub(a, awardSlot(a.key, null))),
  }
}
