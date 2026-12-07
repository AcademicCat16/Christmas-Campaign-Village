/**
 * Mission 04 — instructor preview, database side. The live preview reads sessions, session_groups, groups and clients
 * directly (RLS). These tests run the same reads as each role and confirm that only the instructor gets rows, that
 * reading changes nothing, and that closed sessions still refuse every student write.
 */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { TestDb, anon, runAs, errorOf, instructorClaims, otherUserClaims, guest, TEN, type PgClient } from './harness.ts'

const db = new TestDb()
let c: PgClient
before(async () => { await db.start(); c = await db.connect() }, { timeout: 180000 })
after(async () => { await db.stop() })
beforeEach(async () => { await db.reset(); await db.setClock('2026-12-07T17:00:00Z') }) // Monday: every session closed/upcoming

type J = Record<string, unknown>
const PREVIEW_READS = (sid: string) => [
  [`select id, course_code, day, label from sessions where id = $1`, [sid]],
  [`select group_id, presentation_order from session_groups where session_id = $1`, [sid]],
  [`select g.id, g.course_code, g.group_number from groups g join session_groups sg on sg.group_id = g.id where sg.session_id = $1`, [sid]],
  [`select c.group_id, c.name, c.category, c.description, c.building_style, c.logo_path from clients c join session_groups sg on sg.group_id = c.group_id where sg.session_id = $1`, [sid]],
] as const
const snapshot = async () => (await c.query<J>(`select (select string_agg(id || ':' || status, ',' order by id) from sessions) s,
  (select count(*) from attendance) a, (select count(*) from evaluations) e, (select count(*) from ranking_ballots) b,
  (select count(*) from award_snapshots) w, (select reveal_at from settings) r`)).rows[0]

test('the instructor can read the real content of all four CLOSED sessions', async () => {
  const sizes: Record<string, number> = { 'tue-01': 3, 'tue-02': 4, 'fri-01': 3, 'fri-02': 4 }
  for (const [sid, n] of Object.entries(sizes)) {
    const out: J[][] = []
    for (const [q, p] of PREVIEW_READS(sid)) out.push(await runAs<J>(c, 'authenticated', instructorClaims(), q, [...p]))
    const [s, sg, g, cl] = out
    assert.equal(s.length, 1, sid); assert.equal(sg.length, n, sid); assert.equal(g.length, n, sid); assert.equal(cl.length, n, sid)
    assert.ok(cl.every((r) => typeof r.name === 'string' && (r.name as string).startsWith('Client ')), 'real client rows')
  }
  const pub = await anon<{ id: string; status: string }>(c, `select id, status from get_public_sessions()`)
  assert.ok(pub.every((p) => p.status === 'upcoming'), 'reading for preview leaves every session locked')
})

test('anonymous visitors and signed-in non-instructors cannot read preview data', async () => {
  for (const [q, p] of PREVIEW_READS('fri-01')) {
    assert.match(await errorOf(anon(c, q, [...p])), /permission denied/, q)
    assert.equal((await runAs(c, 'authenticated', otherUserClaims(), q, [...p])).length, 0, `non-instructor: ${q}`)
    assert.equal((await runAs(c, 'authenticated', { ...instructorClaims(), is_anonymous: true }, q, [...p])).length, 0, `anonymous-auth instructor id: ${q}`)
  }
  assert.equal((await anon<{ r: J }>(c, `select instr_whoami() r`))[0].r.instructor, false)
  assert.equal((await runAs<{ r: J }>(c, 'authenticated', otherUserClaims(), `select instr_whoami() r`))[0].r.instructor, false)
  assert.equal((await runAs<{ r: J }>(c, 'authenticated', instructorClaims(), `select instr_whoami() r`))[0].r.instructor, true)
})

test('previewing changes nothing, and closed sessions still refuse every student action (even for the instructor account)', async () => {
  const before = await snapshot()
  for (const sid of ['tue-01', 'tue-02', 'fri-01', 'fri-02']) for (const [q, p] of PREVIEW_READS(sid)) await runAs(c, 'authenticated', instructorClaims(), q, [...p])
  assert.deepEqual(await snapshot(), before)
  const g = guest(0)
  for (const [sid, grp] of [['tue-01', '2241-01-g4'], ['fri-02', '2241-02-g3']]) {
    for (const who of ['anon', 'instr'] as const) {
      const run = <R,>(q: string, p: unknown[]) => (who === 'anon' ? anon<R>(c, q, p) : runAs<R>(c, 'authenticated', instructorClaims(), q, p))
      assert.equal((await run<{ r: J }>(`select enter_session($1,$2) r`, [sid, g.id]))[0].r.error, 'session_upcoming')
      assert.equal((await run<{ r: J }>(`select submit_evaluation($1,$2,$3,$4::int[],'browser-token-aaaaaaaaaaaa',30) r`, [sid, g.id, grp, TEN]))[0].r.error, 'session_upcoming')
    }
  }
  assert.deepEqual({ ...(await snapshot()) }, { ...before }, 'no attendance, evaluation, ballot or award was created; reveal time unchanged')
})
