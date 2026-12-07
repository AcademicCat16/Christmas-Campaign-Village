/** LIVE backend: Supabase RPCs (students, anonymous) + RLS-protected reads and RPCs (instructor, email+password). */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Backend, EntryResult, InstructorData, PublicAwards, RawStatus, RevealState, SubmitResult, Village, PublicSession, StudentName, EffStatus } from '../lib/types.ts'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config.ts'

type Row = Record<string, unknown>
const s = (v: unknown) => (v == null ? '' : String(v))
const sn = (v: unknown) => (v == null ? null : String(v))

export class LiveBackend implements Backend {
  mode = 'live' as const
  private sb: SupabaseClient
  constructor() {
    this.sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, storageKey: 'ccv-instructor-auth', autoRefreshToken: true } })
  }
  private async rpc<T>(fn: string, args: Row = {}): Promise<T> {
    const { data, error } = await this.sb.rpc(fn, args)
    if (error) throw new Error(error.message || 'network')
    return data as T
  }
  private async rpcSafe(fn: string, args: Row): Promise<SubmitResult> {
    try {
      const r = await this.rpc<Row>(fn, args)
      return { ok: !!r.ok, error: sn(r.error) ?? undefined, result: r.result as SubmitResult['result'], submittedAt: sn(r.submitted_at) ?? undefined, updatedAt: sn(r.updated_at) ?? undefined }
    } catch { return { ok: false, error: 'network' } }
  }

  async getSessions(): Promise<PublicSession[]> {
    const rows = await this.rpc<Row[]>('get_public_sessions')
    return rows.map((r) => ({ id: s(r.id), courseCode: s(r.course_code), day: s(r.day), label: s(r.label), status: s(r.status) as EffStatus,
      groupCount: Number(r.group_count), opensAt: sn(r.opens_at), closesAt: sn(r.closes_at), blocked: !!r.blocked, resultsAvailable: !!r.results_available, serverNow: s(r.server_now) }))
  }
  async getVillage(sessionId: string): Promise<Village> {
    const r = await this.rpc<{ session: Row | null; groups: Row[] }>('get_session_village', { p_session: sessionId })
    if (!r.session) throw new Error('unknown_session')
    return {
      session: { id: s(r.session.id), courseCode: s(r.session.course_code), day: s(r.session.day), label: s(r.session.label), status: s(r.session.status) as EffStatus, blocked: !!r.session.blocked },
      groups: r.groups.map((g) => ({ id: s(g.id), courseCode: s(g.course_code), number: Number(g.number), order: Number(g.order), client: s(g.client), category: s(g.category),
        description: s(g.description), style: s(g.style) || 'cafe', logo: sn(g.logo) })),
    }
  }
  async listStudents(course: string): Promise<StudentName[]> {
    const rows = await this.rpc<Row[]>('list_course_students', { p_course: course })
    return rows.map((r) => ({ id: s(r.id), first: s(r.first_name), last: s(r.last_name) }))
  }
  async enter(sessionId: string, studentId: string): Promise<EntryResult> {
    try {
      const r = await this.rpc<Row>('enter_session', { p_session: sessionId, p_student: studentId })
      if (!r.ok) return { ok: false, error: s(r.error) }
      return { ok: true, status: s(r.status) as EffStatus, isGuest: !!r.is_guest, ownGroupId: sn(r.own_group_id), eligible: (r.eligible as string[]) ?? [],
        completed: (r.completed as string[]) ?? [], rankingDone: !!r.ranking_done, rankingException: !!r.ranking_exception }
    } catch { return { ok: false, error: 'network' } }
  }
  submitEvaluation(sessionId: string, studentId: string, groupId: string, ratings: number[], token: string, seconds: number | null) {
    return this.rpcSafe('submit_evaluation', { p_session: sessionId, p_student: studentId, p_group: groupId, p_ratings: ratings, p_token: token, p_seconds: seconds })
  }
  submitRanking(sessionId: string, studentId: string, order: string[], token: string) {
    return this.rpcSafe('submit_ranking', { p_session: sessionId, p_student: studentId, p_order: order, p_token: token })
  }
  async getReveal(): Promise<RevealState> {
    const r = await this.rpc<Row>('get_award_reveal')
    return { state: s(r.state) as RevealState['state'], revealAt: s(r.reveal_at), serverNow: s(r.server_now), awards: (r.awards as PublicAwards | undefined) ?? undefined }
  }

  // ---- instructor
  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (error) return { ok: false, error: error.message }
    if (!(await this.isInstructor())) { await this.sb.auth.signOut(); return { ok: false, error: 'This account is not authorized as an instructor.' } }
    return { ok: true }
  }
  async signOut() { await this.sb.auth.signOut() }
  async isInstructor() {
    const { data } = await this.sb.auth.getSession()
    if (!data.session) return false
    try { return !!(await this.rpc<Row>('instr_whoami')).instructor } catch { return false }
  }
  /**
   * Instructor preview: read the session, its groups and clients from the RLS-protected tables. The database returns
   * rows only to a signed-in account listed in `instructors` (is_instructor()); anyone else gets an error or nothing.
   */
  async loadPreviewVillage(sessionId: string): Promise<Village> {
    if (!(await this.isInstructor())) throw new Error('not_instructor')
    const one = async (q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return (data ?? []) as Row[] }
    const [sess] = await one(this.sb.from('sessions').select('id,course_code,day,label').eq('id', sessionId))
    if (!sess) throw new Error('not_instructor')
    const sgs = await one(this.sb.from('session_groups').select('group_id,presentation_order').eq('session_id', sessionId))
    const ids = sgs.map((r) => s(r.group_id))
    const [groups, clients] = await Promise.all([one(this.sb.from('groups').select('id,course_code,group_number').in('id', ids)),
      one(this.sb.from('clients').select('group_id,name,category,description,building_style,logo_path').in('group_id', ids))])
    if (groups.length !== ids.length) throw new Error('not_instructor')
    return {
      session: { id: s(sess.id), courseCode: s(sess.course_code), day: s(sess.day), label: s(sess.label), status: 'closed', blocked: false },
      groups: sgs.map((sg) => {
        const g = groups.find((x) => x.id === sg.group_id)!, c = clients.find((x) => x.group_id === sg.group_id)
        return { id: s(g.id), courseCode: s(g.course_code), number: Number(g.group_number), order: Number(sg.presentation_order), client: s(c?.name),
          category: s(c?.category), description: s(c?.description), style: s(c?.building_style) || 'cafe', logo: sn(c?.logo_path) }
      }).sort((a, b) => a.order - b.order),
    }
  }
  private async all(table: string, cols = '*'): Promise<Row[]> {
    const out: Row[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.sb.from(table).select(cols).range(from, from + 999)
      if (error) throw new Error(`${table}: ${error.message}`)
      out.push(...((data ?? []) as unknown as Row[]))
      if (!data || data.length < 1000) return out
    }
  }
  async loadInstructorData(): Promise<InstructorData> {
    const [sessions, pub, groups, clients, sgs, students, members, att, evals, ballots, entries, exc, snaps, audit, settings, who] = await Promise.all([
      this.all('sessions'), this.getSessions(), this.all('groups'), this.all('clients'), this.all('session_groups'), this.all('students', 'id,course_code,first_name,last_name,active'),
      this.all('group_members'), this.all('attendance'), this.all('evaluations'), this.all('ranking_ballots'), this.all('ranking_entries'), this.all('ranking_exceptions'),
      this.all('award_snapshots'), this.all('audit_events'), this.all('settings'), this.rpc<Row>('instr_whoami'),
    ])
    const memberOf = new Map(members.map((m) => [s(m.student_id), s(m.group_id)]))
    return {
      sessions: sessions.map((r) => ({ id: s(r.id), courseCode: s(r.course_code), day: s(r.day), label: s(r.label), rawStatus: s(r.status) as RawStatus,
        status: pub.find((p) => p.id === r.id)?.status ?? 'closed', opensAt: sn(r.opens_at), closesAt: sn(r.closes_at), blockedReason: sn(r.blocked_reason) })),
      groups: sgs.map((sg) => {
        const g = groups.find((x) => x.id === sg.group_id)!, c = clients.find((x) => x.group_id === sg.group_id)
        return { id: s(g.id), courseCode: s(g.course_code), number: Number(g.group_number), order: Number(sg.presentation_order), sessionId: s(sg.session_id),
          client: s(c?.name), category: s(c?.category), description: s(c?.description), style: s(c?.building_style) || 'cafe', logo: sn(c?.logo_path) }
      }),
      students: students.filter((r) => r.active !== false).map((r) => ({ id: s(r.id), course: s(r.course_code), first: s(r.first_name), last: s(r.last_name), groupId: memberOf.get(s(r.id)) ?? null })),
      attendance: att.map((r) => ({ sessionId: s(r.session_id), studentId: s(r.student_id), firstEntryAt: s(r.first_entry_at), lastActivityAt: s(r.last_activity_at), visitCount: Number(r.visit_count) })),
      evaluations: evals.map((r) => ({ id: s(r.id), sessionId: s(r.session_id), groupId: s(r.group_id), studentId: s(r.student_id),
        ratings: Array.from({ length: 10 }, (_, i) => Number(r[`q${i + 1}`])), seconds: r.seconds_spent == null ? null : Number(r.seconds_spent),
        submittedAt: s(r.submitted_at), updatedAt: s(r.updated_at), editCount: Number(r.edit_count) })),
      ballots: ballots.map((b) => ({ id: s(b.id), sessionId: s(b.session_id), studentId: s(b.student_id), eligibleCount: Number(b.eligible_count), usedException: !!b.used_exception,
        submittedAt: s(b.submitted_at), updatedAt: s(b.updated_at),
        order: entries.filter((e) => e.ballot_id === b.id).sort((x, y) => Number(x.rank) - Number(y.rank)).map((e) => s(e.group_id)) })),
      exceptions: exc.map((r) => ({ sessionId: s(r.session_id), studentId: s(r.student_id), reason: s(r.reason) })),
      snapshots: snaps.map((r) => ({ id: s(r.id), approvedAt: s(r.approved_at), revokedAt: sn(r.revoked_at), publicPayload: r.public_payload as PublicAwards, details: r.details, notes: s(r.notes) }))
        .sort((a, b) => a.approvedAt.localeCompare(b.approvedAt)),
      audit: audit.map((r) => ({ at: s(r.at), kind: s(r.kind), sessionId: sn(r.session_id), studentId: sn(r.student_id), groupId: sn(r.group_id), detail: (r.detail as Record<string, unknown>) ?? {} })),
      settings: { revealAt: s(settings[0]?.reveal_at), rapidSeconds: Number(settings[0]?.rapid_seconds ?? 25) },
      serverNow: s(who.server_now),
    }
  }
  async setSessionStatus(id: string, status: RawStatus, opensAt: string | null = null, closesAt: string | null = null, override?: { reason: string }) {
    await this.rpc('instr_set_session_status', { p_session: id, p_status: status, p_opens: opensAt, p_closes: closesAt, p_override: !!override, p_reason: override?.reason ?? null })
  }
  async setSessionBlock(id: string, reason: string) { await this.rpc('instr_set_session_block', { p_session: id, p_reason: reason }) }
  async grantRankingException(sessionId: string, studentId: string, reason: string) {
    await this.rpc('instr_grant_ranking_exception', { p_session: sessionId, p_student: studentId, p_reason: reason })
  }
  async setRevealAt(iso: string) { await this.rpc('instr_set_reveal_at', { p_reveal_at: iso }) }
  async approveAwards(pub: PublicAwards, details: unknown, notes: string) { await this.rpc('instr_approve_awards', { p_public: pub, p_details: details, p_notes: notes }) }
  async revokeAwards() { await this.rpc('instr_revoke_awards') }
}
