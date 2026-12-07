import type { AwardKey, AwardScope } from './scoring.ts'

export type EffStatus = 'upcoming' | 'open' | 'paused' | 'closed'
export type RawStatus = 'closed' | 'open' | 'paused' | 'scheduled'
export const COURSES = [
  { code: 'MKTG 1101', label: 'MKTG 1101 — Principles of Marketing' },
  { code: 'MKTG 2241-01', label: 'MKTG 2241-01 — Digital Marketing' },
  { code: 'MKTG 2241-02', label: 'MKTG 2241-02 — Digital Marketing' },
] as const

export interface PublicSession {
  id: string; courseCode: string; day: string; label: string; status: EffStatus; groupCount: number
  opensAt: string | null; closesAt: string | null; blocked: boolean; resultsAvailable: boolean; serverNow: string
}
export interface VillageGroup {
  id: string; courseCode: string; number: number; order: number; client: string; category: string; description: string
  style: string; logo: string | null
}
export interface Village { session: { id: string; courseCode: string; day: string; label: string; status: EffStatus; blocked: boolean }; groups: VillageGroup[] }
export interface StudentName { id: string; first: string; last: string }

export type EntryResult =
  | { ok: true; status: EffStatus; isGuest: boolean; ownGroupId: string | null; eligible: string[]; completed: string[]; rankingDone: boolean; rankingException: boolean }
  | { ok: false; error: string }
export interface SubmitResult { ok: boolean; error?: string; result?: 'created' | 'updated'; submittedAt?: string; updatedAt?: string }

/** One published award. Winners only: no scores. groupId/groupNumber are null only for a category the instructor withheld. */
export interface PublicAward {
  key: AwardKey; scope?: AwardScope; title: string; groupNumber: number | null; groupId: string | null; client: string; style: string
  /** the winning group's class section and presentation day (group numbers repeat across sections) */
  courseCode?: string; day?: string; withheld?: boolean
}
/** version 2 (Mission 05): sessions[].awards holds that session's People's Choice Award; grand holds the three Grand Awards. */
export interface PublicAwards { version?: 2; sessions: { id: string; label: string; courseCode: string; day?: string; awards: PublicAward[] }[]; grand?: PublicAward[] }
export interface RevealState { state: 'countdown' | 'preparing' | 'released'; revealAt: string; serverNow: string; awards?: PublicAwards }

// ---- instructor-only data
export interface InstSession { id: string; courseCode: string; day: string; label: string; rawStatus: RawStatus; status: EffStatus; opensAt: string | null; closesAt: string | null; blockedReason: string | null }
export interface InstGroup extends VillageGroup { sessionId: string }
export interface InstStudent { id: string; course: string; first: string; last: string; groupId: string | null }
export interface InstAttendance { sessionId: string; studentId: string; firstEntryAt: string; lastActivityAt: string; visitCount: number }
export interface InstEvaluation { id: string; sessionId: string; groupId: string; studentId: string; ratings: number[]; seconds: number | null; submittedAt: string; updatedAt: string; editCount: number }
export interface InstBallot { id: string; sessionId: string; studentId: string; order: string[]; eligibleCount: number; usedException: boolean; submittedAt: string; updatedAt: string }
export interface InstSnapshot { id: string; approvedAt: string; revokedAt: string | null; publicPayload: PublicAwards; details: unknown; notes: string }
export interface InstAudit { at: string; kind: string; sessionId: string | null; studentId: string | null; groupId: string | null; detail: Record<string, unknown> }
export interface InstructorData {
  sessions: InstSession[]; groups: InstGroup[]; students: InstStudent[]; attendance: InstAttendance[]
  evaluations: InstEvaluation[]; ballots: InstBallot[]; exceptions: { sessionId: string; studentId: string; reason: string }[]
  snapshots: InstSnapshot[]; audit: InstAudit[]; settings: { revealAt: string; rapidSeconds: number }; serverNow: string
}

export interface Backend {
  mode: 'demo' | 'live'
  getSessions(): Promise<PublicSession[]>
  getVillage(sessionId: string): Promise<Village>
  listStudents(course: string): Promise<StudentName[]>
  enter(sessionId: string, studentId: string): Promise<EntryResult>
  submitEvaluation(sessionId: string, studentId: string, groupId: string, ratings: number[], token: string, seconds: number | null): Promise<SubmitResult>
  submitRanking(sessionId: string, studentId: string, order: string[], token: string): Promise<SubmitResult>
  getReveal(): Promise<RevealState>
  // instructor
  signIn(email: string, password: string): Promise<{ ok: boolean; error?: string }>
  signOut(): Promise<void>
  isInstructor(): Promise<boolean>
  /** Instructor preview: the real village content of ANY session, read with instructor authorization (live: RLS). */
  loadPreviewVillage(sessionId: string): Promise<Village>
  loadInstructorData(): Promise<InstructorData>
  /** Live mode: the server refuses open/pause/schedule outside the presentation date unless override (with a reason) is given. */
  setSessionStatus(id: string, status: RawStatus, opensAt?: string | null, closesAt?: string | null, override?: { reason: string }): Promise<void>
  setSessionBlock(id: string, reason: string): Promise<void>
  grantRankingException(sessionId: string, studentId: string, reason: string): Promise<void>
  setRevealAt(iso: string): Promise<void>
  approveAwards(pub: PublicAwards, details: unknown, notes: string): Promise<void>
  revokeAwards(): Promise<void>
}

export const ERROR_TEXT: Record<string, string> = {
  session_upcoming: 'This festival has not opened yet.',
  session_closed: 'This festival is closed.',
  session_paused: 'The instructor has paused this festival for a moment. Your answers are saved — try again shortly.',
  session_blocked: 'This festival is waiting for the instructor to confirm the team lists.',
  self_evaluation: 'You cannot evaluate your own group.',
  self_ranking: 'You cannot rank your own group.',
  already_submitted: 'An evaluation for this group was already submitted under this name from another device or browser.',
  evaluations_incomplete: 'Please finish evaluating every eligible group before ranking.',
  invalid_ballot: 'Each eligible group must be placed exactly once.',
  need_ten_ratings: 'Please answer all ten questions.',
  rating_out_of_range: 'Every answer must be between 1 and 100.',
  rate_limited: 'Too many submissions in a short time. Please wait a little and try again.',
  unknown_student: 'That name was not found. Please choose your name again.',
  unknown_session: 'That festival was not found.',
  group_not_in_session: 'That group is not presenting in this festival.',
  network: 'Could not reach the server. Your answers are saved on this device — please try again.',
}
export const errorText = (e?: string) => (e && ERROR_TEXT[e]) || `Something went wrong (${e ?? 'unknown'}). Your answers are saved on this device.`
