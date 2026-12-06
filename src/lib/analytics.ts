/** Turns raw instructor data into the tables used by the dashboard and the exports (single source of truth). */
import type { InstructorData, InstGroup, PublicAwards } from './types.ts'
import { categoryScores, overallScore, groupScores, rankingResults, proposeAwards, participation, qualityFlags, AWARDS, type EvalRecord, type Ballot, type ProposedAward } from './scoring.ts'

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
  awards: ProposedAward[]
}
export function analyzeSession(dv: Derived, sessionId: string): SessionAnalysis {
  const groups = dv.groupsOf(sessionId), ids = groups.map((g) => g.id)
  const ev = dv.evals.filter((e) => e.sessionId === sessionId), bl = dv.ballots.filter((b) => b.sessionId === sessionId)
  return {
    sessionId, groups,
    scores: groupScores(ev, ids), guestScores: groupScores(ev, ids, 'guests'), presentingScores: groupScores(ev, ids, 'presenting'),
    ranking: rankingResults(bl, ids), rankingGuests: rankingResults(bl, ids, 'guests'), rankingPresenting: rankingResults(bl, ids, 'presenting'), rankingFull: rankingResults(bl, ids, 'full'),
    awards: proposeAwards(ids, ev, bl),
  }
}

export { categoryScores, overallScore, qualityFlags, AWARDS }

/** Build the minimal public payload (winners only — no scores, no ballots) from chosen winners per session/award. */
export function buildPublicAwards(d: InstructorData, chosen: Record<string, Record<string, string>>): PublicAwards {
  return {
    sessions: d.sessions.map((s) => ({
      id: s.id, label: s.label, courseCode: s.courseCode,
      awards: AWARDS.filter((a) => chosen[s.id]?.[a.key]).map((a) => {
        const g = d.groups.find((x) => x.id === chosen[s.id][a.key])!
        return { key: a.key, title: a.title, groupNumber: g.number, groupId: g.id, client: g.client, style: g.style }
      }),
    })),
  }
}
