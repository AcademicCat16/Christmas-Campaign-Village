/** Database tests for the live-mode SQL (embedded Postgres 17 + Supabase stand-ins, synthetic data). */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { TestDb, anon, runAs, errorOf, instructorClaims, otherUserClaims, S, guest, TEN, token, type PgClient } from './harness.ts'

const db = new TestDb()
let c: PgClient
before(async () => { await db.start(); c = await db.connect() }, { timeout: 180000 })
after(async () => { await db.stop() })
beforeEach(async () => { await db.reset() })

type J = Record<string, unknown>
const enter = async (session: string, student: string) => (await anon<{ r: J }>(c, `select enter_session($1,$2) r`, [session, student]))[0].r
const evalSubmit = async (session: string, student: string, group: string, ratings: unknown = TEN, tok = 'browser-token-aaaaaaaaaaaa') =>
  (await anon<{ r: J }>(c, `select submit_evaluation($1,$2,$3,$4::int[],$5,30) r`, [session, student, group, ratings, tok]))[0].r
const rank = async (session: string, student: string, order: string[], tok = 'browser-token-aaaaaaaaaaaa') =>
  (await anon<{ r: J }>(c, `select submit_ranking($1,$2,$3::text[],$4) r`, [session, student, order, tok]))[0].r
const count = async (sql: string, p: unknown[] = []) => Number((await c.query<{ n: string }>(sql, p)).rows[0].n)

const G01 = S('MKTG 2241-01', '2241-01-g4') // presents Tuesday 01
const F01 = S('MKTG 2241-01', '2241-01-g1') // presents Friday 01

test('valid evaluation is stored once and the student is recorded as attending', async () => {
  await db.setStatus('tue-01', 'open')
  const e = await enter('tue-01', F01.id)
  assert.equal(e.ok, true)
  assert.equal(e.is_guest, false)
  assert.equal(e.own_group_id, null, 'Friday presenter has no own group on Tuesday')
  assert.deepEqual(e.eligible, ['2241-01-g4', '2241-01-g3', '2241-01-g6'])
  const r = await evalSubmit('tue-01', F01.id, '2241-01-g4')
  assert.equal(r.ok, true); assert.equal(r.result, 'created')
  assert.equal(await count(`select count(*) n from evaluations`), 1)
  assert.equal(await count(`select count(*) n from attendance where session_id='tue-01'`), 1)
})

test('invalid ratings are rejected (0, 101, nine answers, null, fractional input coerced? no — out of range)', async () => {
  await db.setStatus('tue-01', 'open')
  for (const bad of [[0, ...TEN.slice(1)], [101, ...TEN.slice(1)], TEN.slice(1), [null, ...TEN.slice(1)], [...TEN, 50]]) {
    const r = await evalSubmit('tue-01', F01.id, '2241-01-g4', bad)
    assert.equal(r.ok, false, JSON.stringify(bad))
  }
  assert.equal(await count(`select count(*) n from evaluations`), 0)
})

test('self-evaluation is rejected; the same group number in the other section is allowed', async () => {
  await db.setStatus('tue-01', 'open'); await db.setStatus('tue-02', 'open')
  const own = await evalSubmit('tue-01', G01.id, '2241-01-g4')
  assert.deepEqual(own, { ok: false, error: 'self_evaluation' })
  assert.equal(await count(`select count(*) n from audit_events where kind='evaluation_rejected' and detail->>'error'='self_evaluation'`), 1)
  const e = await enter('tue-02', G01.id)
  assert.equal(e.is_guest, true, 'a 2241-01 student visiting 2241-02 is a guest')
  assert.ok((e.eligible as string[]).includes('2241-02-g4'), 'group 4 of the OTHER section stays eligible')
  assert.equal((await evalSubmit('tue-02', G01.id, '2241-02-g4')).ok, true)
  const own01 = await enter('tue-01', G01.id)
  assert.equal(own01.own_group_id, '2241-01-g4')
  assert.deepEqual(own01.eligible, ['2241-01-g3', '2241-01-g6'])
})

test('duplicate from another browser is rejected; same browser revises and keeps the original timestamp', async () => {
  await db.setStatus('tue-01', 'open')
  const first = await evalSubmit('tue-01', F01.id, '2241-01-g3', TEN, 'browser-A-xxxxxxxxxxxxxxxx')
  assert.equal(first.result, 'created')
  const other = await evalSubmit('tue-01', F01.id, '2241-01-g3', TEN, 'browser-B-xxxxxxxxxxxxxxxx')
  assert.deepEqual(other, { ok: false, error: 'already_submitted' })
  const rev = await evalSubmit('tue-01', F01.id, '2241-01-g3', TEN.map(() => 77), 'browser-A-xxxxxxxxxxxxxxxx')
  assert.equal(rev.result, 'updated')
  assert.equal(rev.submitted_at, first.submitted_at)
  const row = (await c.query<{ q1: number; edit_count: number }>(`select q1, edit_count from evaluations`)).rows[0]
  assert.equal(row.q1, 77); assert.equal(row.edit_count, 1)
  assert.equal(await count(`select count(*) n from evaluations`), 1)
})

test('closed, paused, upcoming, wrong-session and unknown inputs are rejected', async () => {
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g4')).ok, false, 'closed by default')
  await db.setStatus('tue-01', 'paused')
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g4')).error, 'session_paused')
  await db.setStatus('tue-01', 'open')
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g1')).error, 'group_not_in_session', 'Friday group in Tuesday session')
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-02-g4')).error, 'group_not_in_session', 'other section group')
  assert.equal((await evalSubmit('nope', F01.id, '2241-01-g4')).error, 'unknown_session')
  assert.equal((await evalSubmit('tue-01', '00000000-0000-4000-8000-999999999999', '2241-01-g4')).error, 'unknown_student')
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g4', TEN, 'short')).error, 'bad_token')
  // after closing, edits are refused too
  await evalSubmit('tue-01', F01.id, '2241-01-g4')
  await db.setStatus('tue-01', 'closed')
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g4')).ok, false)
})

test('scheduled sessions open and close by server time', async () => {
  await c.query(`update sessions set status='scheduled', opens_at=_clock()-interval '1 minute', closes_at=_clock()+interval '1 hour' where id='tue-01'`)
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g4')).ok, true)
  await c.query(`update sessions set opens_at=_clock()+interval '1 hour', closes_at=_clock()+interval '2 hour' where id='tue-01'`)
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g3')).error, 'session_upcoming')
})

test('ranking requires all eligible evaluations, rejects self-ranking and malformed ballots', async () => {
  await db.setStatus('tue-01', 'open')
  const g = guest(0)
  await enter('tue-01', g.id)
  assert.equal((await rank('tue-01', g.id, ['2241-01-g4', '2241-01-g3', '2241-01-g6'])).error, 'evaluations_incomplete')
  for (const grp of ['2241-01-g4', '2241-01-g3', '2241-01-g6']) await evalSubmit('tue-01', g.id, grp)
  assert.equal((await rank('tue-01', g.id, ['2241-01-g4', '2241-01-g3'])).error, 'invalid_ballot', 'missing group')
  assert.equal((await rank('tue-01', g.id, ['2241-01-g4', '2241-01-g4', '2241-01-g6'])).error, 'invalid_ballot', 'duplicate')
  assert.equal((await rank('tue-01', g.id, ['2241-01-g4', '2241-01-g3', '2241-01-g6', '2241-01-g1'])).error, 'invalid_ballot', 'extra')
  const ok = await rank('tue-01', g.id, ['2241-01-g6', '2241-01-g4', '2241-01-g3'])
  assert.equal(ok.ok, true)
  const rows = (await c.query<{ group_id: string; rank: number }>(`select group_id, rank from ranking_entries order by rank`)).rows
  assert.deepEqual(rows.map((r) => r.group_id), ['2241-01-g6', '2241-01-g4', '2241-01-g3'])
  // presenter: own group must be excluded
  await enter('tue-01', G01.id)
  for (const grp of ['2241-01-g3', '2241-01-g6']) await evalSubmit('tue-01', G01.id, grp)
  assert.equal((await rank('tue-01', G01.id, ['2241-01-g4', '2241-01-g3', '2241-01-g6'])).error, 'self_ranking')
  assert.equal((await rank('tue-01', G01.id, ['2241-01-g3', '2241-01-g6'])).ok, true)
  assert.equal(Number((await c.query<{ eligible_count: number }>(`select eligible_count from ranking_ballots where student_id=$1`, [G01.id])).rows[0].eligible_count), 2)
})

test('instructor partial-attendance exception lets a student rank without every evaluation', async () => {
  await db.setStatus('tue-02', 'open')
  const g = guest(1)
  await enter('tue-02', g.id)
  const order = ['2241-02-g4', '2241-02-g1', '2241-02-g2', '2241-02-g5']
  assert.equal((await rank('tue-02', g.id, order)).error, 'evaluations_incomplete')
  await runAs(c, 'authenticated', instructorClaims(), `select instr_grant_ranking_exception('tue-02',$1,'left early')`, [g.id])
  const r = await rank('tue-02', g.id, order)
  assert.equal(r.ok, true)
  assert.equal((await c.query<{ used_exception: boolean }>(`select used_exception from ranking_ballots`)).rows[0].used_exception, true)
})

test('anonymous and non-instructor users cannot read raw data or call instructor functions', async () => {
  await db.setStatus('tue-01', 'open')
  await evalSubmit('tue-01', F01.id, '2241-01-g4')
  for (const t of ['evaluations', 'ranking_ballots', 'attendance', 'students', 'group_members', 'award_snapshots', 'audit_events']) {
    assert.match(await errorOf(anon(c, `select * from ${t}`)), /permission denied/, t)
    const rows = await runAs(c, 'authenticated', otherUserClaims(), `select * from ${t}`)
    assert.equal(rows.length, 0, `${t} hidden from a signed-in non-instructor`)
  }
  assert.match(await errorOf(anon(c, `select instr_set_session_status('tue-01','open')`)), /permission denied/)
  assert.match(await errorOf(runAs(c, 'authenticated', otherUserClaims(), `select instr_set_session_status('tue-01','open')`)), /not_instructor/)
  assert.match(await errorOf(runAs(c, 'authenticated', { ...instructorClaims(), is_anonymous: true }, `select instr_revoke_awards()`)), /not_instructor/)
  assert.match(await errorOf(anon(c, `insert into evaluations (session_id) values ('tue-01')`)), /permission denied/)
  assert.match(await errorOf(anon(c, `select _eligible_groups('tue-01', $1)`, [F01.id])), /permission denied/)
  const inst = await runAs(c, 'authenticated', instructorClaims(), `select count(*)::int n from evaluations`)
  assert.equal(inst[0].n, 1, 'instructor reads raw evaluations')
})

test('name list exposes only id/first/last for one class, and only while a session is enterable', async () => {
  assert.equal((await anon(c, `select * from list_course_students('MKTG 1101')`)).length, 0)
  await db.setStatus('tue-01', 'open')
  const rows = await anon<J>(c, `select * from list_course_students('MKTG 1101')`)
  assert.equal(rows.length, 6)
  assert.deepEqual(Object.keys(rows[0]).sort(), ['first_name', 'id', 'last_name'])
})

test('instructor session controls are audited', async () => {
  await runAs(c, 'authenticated', instructorClaims(), `select instr_set_session_status('tue-02','open')`)
  assert.equal((await c.query<{ status: string }>(`select status from sessions where id='tue-02'`)).rows[0].status, 'open')
  assert.equal(await count(`select count(*) n from audit_events where kind='session_status'`), 1)
  const pub = await anon<{ id: string; status: string }>(c, `select id, status from get_public_sessions()`)
  assert.equal(pub.find((p) => p.id === 'tue-02')?.status, 'open')
})

test('awards: never disclosed before reveal time, never without approval, revocable only before release', async () => {
  const reveal = async () => (await anon<{ r: J }>(c, `select get_award_reveal() r`))[0].r
  const payload = JSON.stringify({ sessions: [{ id: 'tue-01', awards: [{ award: 'peoples_choice', group: 4, client: 'Secret Winner' }] }] })
  // future reveal + approval → countdown, no winners
  await c.query(`update settings set reveal_at = _clock() + interval '1 day'`)
  await runAs(c, 'authenticated', instructorClaims(), `select instr_approve_awards($1::jsonb, '{}'::jsonb, 'ok')`, [payload])
  let r = await reveal()
  assert.equal(r.state, 'countdown'); assert.equal(JSON.stringify(r).includes('Secret Winner'), false)
  assert.match(await errorOf(anon(c, `select * from award_snapshots`)), /permission denied/)
  // revoke before release, then time passes without approval → preparing
  await runAs(c, 'authenticated', instructorClaims(), `select instr_revoke_awards()`)
  await c.query(`update settings set reveal_at = _clock() - interval '1 minute'`)
  r = await reveal()
  assert.equal(r.state, 'preparing'); assert.equal(JSON.stringify(r).includes('Secret Winner'), false)
  // approve after reveal time → released
  await c.query(`update settings set reveal_at = _clock() + interval '1 day'`)
  await runAs(c, 'authenticated', instructorClaims(), `select instr_approve_awards($1::jsonb, '{}'::jsonb, 'ok')`, [payload])
  await c.query(`update settings set reveal_at = _clock() - interval '1 minute'`)
  r = await reveal()
  assert.equal(r.state, 'released'); assert.equal(JSON.stringify(r).includes('Secret Winner'), true)
  // once released: cannot revoke, re-approve or move the reveal time
  assert.match(await errorOf(runAs(c, 'authenticated', instructorClaims(), `select instr_revoke_awards()`)), /already_released/)
  assert.match(await errorOf(runAs(c, 'authenticated', instructorClaims(), `select instr_set_reveal_at('2026-12-20T23:00:00Z')`)), /already_released/)
  const sessions = await anon<{ results_available: boolean }>(c, `select results_available from get_public_sessions()`)
  assert.equal(sessions[0].results_available, true)
  // non-instructors can never approve
  assert.match(await errorOf(runAs(c, 'authenticated', otherUserClaims(), `select instr_approve_awards($1::jsonb,'{}'::jsonb,'')`, [payload])), /not_instructor/)
})

test('concurrency: 50 simultaneous students, double-submits and multi-tab duplicates lose nothing and duplicate nothing', async () => {
  await db.setStatus('tue-02', 'open')
  await c.query(`insert into students (id, course_code, first_name, last_name)
    select ('00000000-0000-4000-9000-' || lpad(i::text, 12, '0'))::uuid, 'MKTG 1101', 'Load' || i, 'Tester' from generate_series(1, 50) i`)
  const ids = Array.from({ length: 50 }, (_, i) => `00000000-0000-4000-9000-${String(i + 1).padStart(12, '0')}`)
  const groups = ['2241-02-g4', '2241-02-g1', '2241-02-g2', '2241-02-g5']
  const clients = await Promise.all(Array.from({ length: 25 }, () => db.connect()))
  const t0 = Date.now()
  await Promise.all(ids.map(async (id, i) => {
    const cl = clients[i % clients.length]
    const tok = token()
    await anon(cl, `select enter_session('tue-02',$1)`, [id])
    for (const g of groups) {
      const ratings = TEN.map((v) => Math.max(1, (v + i) % 101))
      // each student double-clicks: two concurrent identical submissions from the same browser
      const [a, b] = await Promise.all([
        anon<{ r: J }>(cl, `select submit_evaluation('tue-02',$1,$2,$3::int[],$4,40) r`, [id, g, ratings, tok]),
        anon<{ r: J }>(clients[(i + 7) % clients.length], `select submit_evaluation('tue-02',$1,$2,$3::int[],$4,40) r`, [id, g, ratings, tok]),
      ])
      assert.equal(a[0].r.ok, true); assert.equal(b[0].r.ok, true)
      // a second tab with a different token is refused
      const dup = await anon<{ r: J }>(cl, `select submit_evaluation('tue-02',$1,$2,$3::int[],$4,40) r`, [id, g, ratings, token()])
      assert.equal(dup[0].r.error, 'already_submitted')
    }
    const order = [...groups].sort(() => (i % 2 ? 1 : -1))
    const rr = await anon<{ r: J }>(cl, `select submit_ranking('tue-02',$1,$2::text[],$3) r`, [id, order, tok])
    assert.equal(rr[0].r.ok, true)
  }))
  const ms = Date.now() - t0
  assert.equal(await count(`select count(*) n from evaluations where session_id='tue-02'`), 200)
  assert.equal(await count(`select count(*) n from ranking_ballots where session_id='tue-02'`), 50)
  assert.equal(await count(`select count(*) n from ranking_entries where session_id='tue-02'`), 200)
  assert.equal(await count(`select count(*) n from attendance where session_id='tue-02'`), 50)
  console.log(`  50 students × (4 evaluations ×2 concurrent + 1 duplicate tab + ballot) in ${ms} ms`)
  assert.ok(ms < 60000)
})

test('rate limit stops runaway scripted writes without affecting normal use', async () => {
  await db.setStatus('tue-01', 'open')
  await c.query(`update settings set max_writes_per_hour = 3`)
  const tok = token()
  for (let i = 0; i < 3; i++) assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g4', TEN, tok)).ok, true)
  assert.equal((await evalSubmit('tue-01', F01.id, '2241-01-g3', TEN, tok)).error, 'rate_limited')
  // another student on the same campus network is unaffected (limits are per student, not per IP)
  assert.equal((await evalSubmit('tue-01', guest(2).id, '2241-01-g4', TEN, token())).ok, true)
})

test('schema prevents cross-section membership and double-scheduling', async () => {
  const s01 = S('MKTG 2241-01', '2241-01-g1')
  assert.match(await errorOf(c.query(`update group_members set group_id='2241-02-g1' where student_id=$1`, [s01.id])), /foreign key/)
  assert.match(await errorOf(c.query(`insert into session_groups values ('fri-01','2241-01-g4','MKTG 2241-01',9)`)), /duplicate key/)
  await c.query('begin')
  await c.query(`delete from session_groups where group_id='2241-02-g8'`)
  const err = await errorOf(c.query(`insert into session_groups values ('tue-01','2241-02-g8','MKTG 2241-02',9)`))
  await c.query('rollback')
  assert.match(err, /foreign key/, 'a 2241-02 group cannot be placed in a 2241-01 session')
})
