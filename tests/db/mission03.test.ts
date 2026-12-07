/**
 * Mission 03 production-rule tests (embedded Postgres, synthetic data, movable test clock).
 * Presentation-date enforcement, audited overrides, reveal timing, direct-request attacks and the DB → ranking path.
 */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { TestDb, anon, runAs, errorOf, instructorClaims, otherUserClaims, S, guest, TEN, token, type PgClient } from './harness.ts'
import { rankingResults, type Ballot } from '../../src/lib/scoring.ts'

const db = new TestDb()
let c: PgClient
before(async () => { await db.start(); c = await db.connect() }, { timeout: 180000 })
after(async () => { await db.stop() })
beforeEach(async () => { await db.reset() })

type J = Record<string, unknown>
const MON = '2026-12-07T17:00:00Z', TUE = '2026-12-08T17:00:00Z', WED = '2026-12-09T17:00:00Z', FRI = '2026-12-11T17:00:00Z'
const instr = (sql: string, p: unknown[] = []) => runAs<J>(c, 'authenticated', instructorClaims(), sql, p)
const setStatus = (id: string, status: string, extra = '') => instr(`select instr_set_session_status('${id}','${status}'${extra}) r`)
const statuses = async () => Object.fromEntries((await anon<{ id: string; status: string }>(c, `select id, status from get_public_sessions()`)).map((r) => [r.id, r.status]))
const enter = async (session: string, student: string) => (await anon<{ r: J }>(c, `select enter_session($1,$2) r`, [session, student]))[0].r
const evalSubmit = async (session: string, student: string, group: string, ratings: unknown = TEN, tok = 'browser-token-aaaaaaaaaaaa') =>
  (await anon<{ r: J }>(c, `select submit_evaluation($1,$2,$3,$4::int[],$5,30) r`, [session, student, group, ratings, tok]))[0].r
const rank = async (session: string, student: string, order: string[], tok = 'browser-token-aaaaaaaaaaaa') =>
  (await anon<{ r: J }>(c, `select submit_ranking($1,$2,$3::text[],$4) r`, [session, student, order, tok]))[0].r
const count = async (sql: string, p: unknown[] = []) => Number((await c.query<{ n: string }>(sql, p)).rows[0].n)

test('all sessions are closed by default; Friday sessions read "upcoming" before Friday', async () => {
  await db.setClock(MON)
  assert.deepEqual(await statuses(), { 'tue-01': 'upcoming', 'tue-02': 'upcoming', 'fri-01': 'upcoming', 'fri-02': 'upcoming' })
  await db.setClock(TUE)
  assert.deepEqual(await statuses(), { 'tue-01': 'closed', 'tue-02': 'closed', 'fri-01': 'upcoming', 'fri-02': 'upcoming' })
})

test('ordinary controls open a session only on its own presentation date (America/New_York)', async () => {
  await db.setClock(MON)
  assert.match(await errorOf(setStatus('tue-01', 'open')), /wrong_presentation_date/, 'Tuesday session cannot open on Monday')
  await db.setClock(TUE)
  await setStatus('tue-01', 'open')
  await setStatus('tue-02', 'paused')
  assert.match(await errorOf(setStatus('fri-01', 'open')), /wrong_presentation_date/, 'Friday session cannot open on Tuesday')
  assert.match(await errorOf(setStatus('fri-02', 'paused')), /wrong_presentation_date/)
  assert.deepEqual(await statuses(), { 'tue-01': 'open', 'tue-02': 'paused', 'fri-01': 'upcoming', 'fri-02': 'upcoming' })
  // Eastern date, not UTC: 11:30 PM ET Tuesday is already Wednesday in UTC but still Tuesday for the rule.
  await db.setClock('2026-12-09T04:30:00Z')
  assert.equal((await statuses())['tue-01'], 'open')
  await db.setClock('2026-12-09T05:00:01Z') // 12:00:01 AM ET Wednesday
  assert.equal((await statuses())['tue-01'], 'closed', 'a Tuesday session left open closes itself at midnight ET')
})

test('a Tuesday session left open stays closed on Friday and rejects every student action', async () => {
  await setStatus('tue-01', 'open')
  await db.setClock(FRI)
  assert.equal((await statuses())['tue-01'], 'closed')
  const f = S('MKTG 2241-01', '2241-01-g1')
  assert.equal((await enter('tue-01', f.id)).error, 'session_closed')
  assert.equal((await evalSubmit('tue-01', f.id, '2241-01-g4')).error, 'session_closed')
  assert.equal((await rank('tue-01', f.id, ['2241-01-g4', '2241-01-g3', '2241-01-g6'])).error, 'session_closed')
  assert.match(await errorOf(setStatus('tue-01', 'open')), /wrong_presentation_date/, 'and cannot be reopened on Friday')
  await setStatus('fri-01', 'open')
  assert.deepEqual(await statuses(), { 'tue-01': 'closed', 'tue-02': 'closed', 'fri-01': 'open', 'fri-02': 'closed' })
  assert.equal(await count(`select count(*) n from evaluations`), 0)
})

test('exceptional override: needs the explicit flag AND a reason, lasts one ET day, and is audited', async () => {
  await db.setClock(WED)
  assert.match(await errorOf(setStatus('tue-02', 'open', `, null, null, true`)), /override_reason_required/)
  assert.match(await errorOf(setStatus('tue-02', 'open', `, null, null, true, '  '`)), /override_reason_required/)
  await setStatus('tue-02', 'open', `, null, null, true, 'Snow day: presentations moved to Wednesday'`)
  assert.equal((await statuses())['tue-02'], 'open')
  const a = (await c.query<{ detail: J }>(`select detail from audit_events where kind='session_override'`)).rows
  assert.equal(a.length, 1)
  assert.equal(a[0].detail.reason, 'Snow day: presentations moved to Wednesday')
  assert.equal(a[0].detail.override_date, '2026-12-09')
  await db.setClock('2026-12-10T17:00:00Z')
  assert.equal((await statuses())['tue-02'], 'closed', 'the override does not carry into the next day')
  // closing clears the override
  await db.setClock(WED)
  await setStatus('tue-02', 'closed')
  assert.equal((await c.query<{ override_date: string | null }>(`select override_date from sessions where id='tue-02'`)).rows[0].override_date, null)
})

test('scheduled windows must fall on the presentation date; the dashboard can schedule ahead of time', async () => {
  await db.setClock(MON)
  // Monday: schedule Tuesday 9:30–10:45 AM ET in advance (allowed: the window is on the presentation date)
  await setStatus('tue-01', 'scheduled', `, '2026-12-08T14:30:00Z', '2026-12-08T15:45:00Z'`)
  assert.equal((await statuses())['tue-01'], 'upcoming')
  await db.setClock('2026-12-08T14:29:59Z'); assert.equal((await statuses())['tue-01'], 'upcoming')
  await db.setClock('2026-12-08T14:30:00Z'); assert.equal((await statuses())['tue-01'], 'open')
  await db.setClock('2026-12-08T15:45:00Z'); assert.equal((await statuses())['tue-01'], 'closed')
  await db.setClock(MON)
  assert.match(await errorOf(setStatus('tue-02', 'scheduled', `, '2026-12-11T14:30:00Z', '2026-12-11T15:45:00Z'`)), /wrong_presentation_date/, 'Tuesday session on Friday')
  assert.match(await errorOf(setStatus('tue-02', 'scheduled', `, '2026-12-09T04:00:00Z', '2026-12-09T06:00:00Z'`)), /schedule_spans_dates/)
  assert.match(await errorOf(setStatus('tue-02', 'scheduled', `, '2026-12-08T15:00:00Z', '2026-12-08T14:00:00Z'`)), /bad_schedule/)
  assert.match(await errorOf(setStatus('tue-02', 'scheduled', `, '2026-12-01T15:00:00Z', '2026-12-01T16:00:00Z'`)), /schedule_in_past/)
})

test('only instructors can change sessions; anonymous callers cannot reach the clock or helpers', async () => {
  assert.match(await errorOf(anon(c, `select instr_set_session_status('tue-01','open')`)), /permission denied/)
  assert.match(await errorOf(anon(c, `select instr_set_session_status('tue-01','open',null,null,true,'hack attempt')`)), /permission denied/)
  assert.match(await errorOf(runAs(c, 'authenticated', otherUserClaims(), `select instr_set_session_status('tue-01','open')`)), /not_instructor/)
  for (const fn of ['_clock()', '_today_et()', '_awards_released()']) assert.match(await errorOf(anon(c, `select ${fn}`)), /permission denied/, fn)
  assert.match(await errorOf(anon(c, `select * from sessions`)), /permission denied/)
  assert.match(await errorOf(anon(c, `update sessions set status='open'`)), /permission denied/)
  assert.equal((await runAs(c, 'authenticated', otherUserClaims(), `select * from sessions`)).length, 0)
})

test('roster names are served only while a session is enterable on its own date', async () => {
  await db.setStatus('tue-01', 'open') // left open in the table…
  await db.setClock(MON)
  assert.equal((await anon(c, `select * from list_course_students('MKTG 2241-01')`)).length, 0, '…but not exposed on Monday')
  await db.setClock(TUE)
  assert.ok((await anon(c, `select * from list_course_students('MKTG 2241-01')`)).length > 0)
  await db.setClock(WED)
  assert.equal((await anon(c, `select * from list_course_students('MKTG 2241-01')`)).length, 0, 'nor on Wednesday')
})

test('direct requests: section-qualified self-evaluation, wrong session, non-integers and junk are refused', async () => {
  await setStatus('tue-01', 'open'); await setStatus('tue-02', 'open')
  const b4 = S('MKTG 2241-02', '2241-02-g4'), a4 = S('MKTG 2241-01', '2241-01-g4')
  assert.equal((await evalSubmit('tue-02', b4.id, '2241-02-g4')).error, 'self_evaluation')
  assert.equal((await evalSubmit('tue-01', b4.id, '2241-01-g4')).ok, true, '2241-02 G4 may evaluate 2241-01 G4 (different group)')
  assert.equal((await evalSubmit('tue-01', a4.id, '2241-01-g4')).error, 'self_evaluation')
  assert.equal((await rank('tue-02', b4.id, ['2241-02-g4', '2241-02-g1', '2241-02-g2', '2241-02-g5'])).error, 'self_ranking')
  const g = guest(3)
  assert.equal((await evalSubmit('tue-01', g.id, '2241-02-g1')).error, 'group_not_in_session', 'group of another session')
  assert.equal((await evalSubmit('fri-01', g.id, '2241-01-g1')).error, 'session_upcoming')
  assert.match(await errorOf(evalSubmit('tue-01', g.id, '2241-01-g3', ['50.5', ...TEN.slice(1).map(String)])), /invalid input syntax for type integer/)
  assert.match(await errorOf(evalSubmit('tue-01', g.id, '2241-01-g3', ['abc', ...TEN.slice(1).map(String)])), /invalid input syntax/)
  assert.equal((await evalSubmit('tue-01', g.id, '2241-01-g3', [...TEN.slice(0, 9), 0])).error, 'rating_out_of_range', '0 means unanswered')
  assert.equal((await evalSubmit('tue-01', g.id, '2241-01-g3', [...TEN.slice(0, 9), -5])).error, 'rating_out_of_range')
  assert.equal((await evalSubmit('tue-01', g.id, '2241-01-g3', [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]])).ok, false, '2-D array')
  assert.equal((await evalSubmit('tue-01', g.id, "2241-01-g3'; drop table evaluations; --")).error, 'group_not_in_session')
  assert.equal(await count(`select count(*) n from evaluations where student_id=$1`, [g.id]), 0)
  assert.equal(await count(`select count(*) n from evaluations`), 1)
})

test('guests: home class ≠ presenting class; repeat visits update one attendance row', async () => {
  await setStatus('tue-02', 'open')
  const a1 = S('MKTG 2241-01', '2241-01-g1'), b5 = S('MKTG 2241-02', '2241-02-g5'), g = guest(4)
  assert.equal((await enter('tue-02', a1.id)).is_guest, true)
  assert.equal((await enter('tue-02', g.id)).is_guest, true)
  const own = await enter('tue-02', b5.id)
  assert.equal(own.is_guest, false); assert.equal(own.own_group_id, '2241-02-g5')
  await enter('tue-02', g.id); await enter('tue-02', g.id)
  const row = (await c.query<{ visit_count: number; first_entry_at: Date; last_activity_at: Date }>(`select * from attendance where student_id=$1`, [g.id])).rows
  assert.equal(row.length, 1); assert.equal(row[0].visit_count, 3)
  assert.equal(await count(`select count(distinct student_id) n from attendance where session_id='tue-02'`), 3)
})

test('ranking write limit also applies to ballots', async () => {
  await setStatus('tue-01', 'open')
  const g = guest(5), tok = token()
  for (const grp of ['2241-01-g4', '2241-01-g3', '2241-01-g6']) await evalSubmit('tue-01', g.id, grp, TEN, tok)
  await c.query(`update settings set max_writes_per_hour = 4`)
  assert.equal((await rank('tue-01', g.id, ['2241-01-g4', '2241-01-g3', '2241-01-g6'], tok)).ok, true)
  assert.equal((await rank('tue-01', g.id, ['2241-01-g3', '2241-01-g4', '2241-01-g6'], tok)).error, 'rate_limited')
})

test('database ballots (2-, 3- and 4-group) produce the same ranking as a SQL reference computation', async () => {
  await setStatus('tue-01', 'open'); await setStatus('tue-02', 'open')
  const sessions: Record<string, string[]> = { 'tue-01': ['2241-01-g4', '2241-01-g3', '2241-01-g6'], 'tue-02': ['2241-02-g4', '2241-02-g1', '2241-02-g2', '2241-02-g5'] }
  // a 2-group ballot arises when a tue-01 presenter (own group excluded from 3) ranks; a 3-group one from tue-02 presenters
  const voters = [guest(0), guest(1), guest(2), S('MKTG 2241-01', '2241-01-g4'), S('MKTG 2241-01', '2241-01-g3', 1), S('MKTG 2241-02', '2241-02-g1'), S('MKTG 2241-02', '2241-02-g5', 1), S('MKTG 2241-01', '2241-01-g7')]
  let k = 0
  for (const [sid, groups] of Object.entries(sessions)) {
    for (const v of voters) {
      const e = await enter(sid, v.id)
      const elig = e.eligible as string[]
      const tok = token()
      for (const grp of elig) assert.equal((await evalSubmit(sid, v.id, grp, TEN, tok)).ok, true)
      const order = [...elig].sort((x, y) => ((x.charCodeAt(x.length - 1) * 7 + k) % 5) - ((y.charCodeAt(y.length - 1) * 7 + k) % 5))
      k++
      assert.equal((await rank(sid, v.id, order, tok)).ok, true)
    }
    const lens = (await c.query<{ n: number }>(`select eligible_count n from ranking_ballots where session_id=$1`, [sid])).rows.map((r) => Number(r.n))
    assert.ok(lens.every((n) => n === groups.length || n === groups.length - 1))
    const ref = (await c.query<{ group_id: string; score: string; n: string; first: string }>(`
      select e.group_id, avg(100.0 * (b.eligible_count - e.rank) / (b.eligible_count - 1)) score, count(*) n, count(*) filter (where e.rank = 1) first
      from ranking_entries e join ranking_ballots b on b.id = e.ballot_id
      where e.session_id = $1 and b.eligible_count >= 2 group by e.group_id`, [sid])).rows
    const raw = (await c.query<{ student_id: string; course_code: string; order: string[] }>(`
      select b.student_id, st.course_code, array_agg(e.group_id order by e.rank) "order"
      from ranking_ballots b join ranking_entries e on e.ballot_id = b.id join students st on st.id = b.student_id
      where b.session_id = $1 group by b.student_id, st.course_code`, [sid])).rows
    const course = sid === 'tue-01' ? 'MKTG 2241-01' : 'MKTG 2241-02'
    const ballots: Ballot[] = raw.map((r) => ({ sessionId: sid, studentId: r.student_id, evaluatorCourse: r.course_code, isGuest: r.course_code !== course, order: r.order, submittedAt: '' }))
    const got = rankingResults(ballots, groups)
    for (const r of ref) {
      const g = got.find((x) => x.groupId === r.group_id)!
      assert.ok(Math.abs(g.meanNormalized! - Number(r.score)) < 1e-9, `${sid} ${r.group_id}`)
      assert.equal(g.eligibleBallots, Number(r.n)); assert.equal(g.firstPlace, Number(r.first))
    }
  }
})

test('reveal: default is Fri Dec 11 2026 6:00 PM ET; needs BOTH approval and the server time (temporary clock)', async () => {
  const reveal = async () => (await anon<{ r: J }>(c, `select get_award_reveal() r`))[0].r
  assert.equal((await c.query<{ t: string }>(`select to_char(reveal_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS') t from settings`)).rows[0].t, '2026-12-11T23:00:00')
  const payload = JSON.stringify({ sessions: [{ id: 'tue-01', awards: [{ award: 'peoples_choice', group: 4, client: 'Synthetic Winner' }] }] })
  await db.setClock('2026-12-11T22:59:59Z')
  assert.equal((await reveal()).state, 'countdown')
  await instr(`select instr_approve_awards($1::jsonb,'{}'::jsonb,'synthetic test')`, [payload])
  let r = await reveal()
  assert.equal(r.state, 'countdown', 'approved but one second early'); assert.equal(JSON.stringify(r).includes('Synthetic Winner'), false)
  const pub = await anon<J>(c, `select * from get_public_sessions()`)
  assert.equal(JSON.stringify(pub).includes('Synthetic Winner'), false)
  assert.equal(pub.every((p) => p.results_available === false), true)
  await db.setClock('2026-12-11T23:00:00Z')
  r = await reveal()
  assert.equal(r.state, 'released'); assert.equal(JSON.stringify(r).includes('Synthetic Winner'), true)
  // without approval at the reveal time: "preparing", no winners
  await db.reset(); await db.setClock('2026-12-11T23:30:00Z')
  r = await reveal()
  assert.equal(r.state, 'preparing'); assert.equal('awards' in r, false)
  // the device clock is irrelevant: the server answers from its own time
  assert.equal(typeof r.server_now, 'string')
})
