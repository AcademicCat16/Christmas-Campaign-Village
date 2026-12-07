/**
 * Mission 05 — the seven-award snapshot against the UNCHANGED server functions (embedded Postgres, synthetic data,
 * movable test clock). No migration: the version-2 payload (four session People's Choice + three Grand Awards) passes the
 * existing instr_approve_awards check and keeps every release restriction.
 */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { TestDb, anon, runAs, errorOf, instructorClaims, otherUserClaims, type PgClient } from './harness.ts'
import { buildPublicAwards, proposeAllAwards, derive } from '../../src/lib/analytics.ts'
import type { InstructorData } from '../../src/lib/types.ts'

const db = new TestDb()
let c: PgClient
before(async () => { await db.start(); c = await db.connect() }, { timeout: 180000 })
after(async () => { await db.stop() })
beforeEach(async () => { await db.reset() })

type J = Record<string, unknown>
const instr = (sql: string, p: unknown[] = []) => runAs<J>(c, 'authenticated', instructorClaims(), sql, p)
const reveal = async () => (await anon<{ r: J }>(c, `select get_award_reveal() r`))[0].r

/** The instructor's view of sessions and groups, read through RLS exactly as the dashboard does. */
async function instructorData(): Promise<InstructorData> {
  const sessions = await instr(`select id, course_code, day::text, label from sessions order by day, id`)
  const groups = await instr(`select g.id, g.course_code, g.group_number, sg.session_id, sg.presentation_order, c.name, c.building_style
    from groups g join session_groups sg on sg.group_id = g.id join clients c on c.group_id = g.id`)
  return {
    sessions: sessions.map((s) => ({ id: String(s.id), courseCode: String(s.course_code), day: String(s.day), label: String(s.label), rawStatus: 'closed', status: 'closed', opensAt: null, closesAt: null, blockedReason: null })),
    groups: groups.map((g) => ({ id: String(g.id), courseCode: String(g.course_code), number: Number(g.group_number), order: Number(g.presentation_order), sessionId: String(g.session_id),
      client: String(g.name), category: '', description: '', style: String(g.building_style), logo: null })),
    students: [], attendance: [], evaluations: [], ballots: [], exceptions: [], snapshots: [], audit: [],
    settings: { revealAt: '2026-12-11T23:00:00Z', rapidSeconds: 25 }, serverNow: '2026-12-11T22:00:00Z',
  }
}

test('the competition scope in the database: four sessions, 14 presenting groups (six 2241-01, eight 2241-02)', async () => {
  const d = await instructorData()
  assert.equal(d.sessions.length, 4)
  assert.equal(d.groups.length, 14)
  assert.equal(d.groups.filter((g) => g.courseCode === 'MKTG 2241-01').length, 6)
  assert.equal(d.groups.filter((g) => g.courseCode === 'MKTG 2241-02').length, 8)
  const all = proposeAllAwards(derive(d), d)
  assert.equal(all.length, 7)
})

test('seven-award snapshot: accepted unchanged, sealed before 6 PM ET Friday, all seven released together at the reveal', async () => {
  const d = await instructorData()
  const all = proposeAllAwards(derive(d), d)
  // synthetic choices: first group of each session for People's Choice; one 2241-02 group wins two Grand Awards
  const chosen = Object.fromEntries(all.map((x) => [x.slot, x.meta.scope === 'SESSION' ? d.groups.find((g) => g.sessionId === x.proposal.sessionId && g.order === 1)!.id : x.meta.key === 'creative_excellence' ? '2241-01-g7' : '2241-02-g5']))
  const pub = buildPublicAwards(d, chosen)
  const before = await c.query<{ t: string }>(`select reveal_at::text t from settings`)
  await db.setClock('2026-12-11T20:00:00Z') // Friday afternoon, after both Friday sessions
  await instr(`select instr_approve_awards($1::jsonb, $2::jsonb, 'synthetic Mission 05 test')`, [JSON.stringify(pub), JSON.stringify({ structure: '7' })])
  // approved, but not yet 6 PM: nothing leaks through any public path
  let r = await reveal()
  assert.equal(r.state, 'countdown'); assert.equal('awards' in r, false)
  for (const fn of ['get_public_sessions()', 'get_award_reveal()']) assert.equal(JSON.stringify(await anon(c, `select * from ${fn}`)).includes('Client 01-7'), false, fn)
  assert.match(await errorOf(anon(c, `select * from award_snapshots`)), /permission denied/)
  assert.equal((await runAs(c, 'authenticated', otherUserClaims(), `select * from award_snapshots`)).length, 0, 'signed-in non-instructor sees no snapshot')
  await db.setClock('2026-12-11T22:59:59Z')
  assert.equal((await reveal()).state, 'countdown', 'one second early')
  await db.setClock('2026-12-11T23:00:00Z')
  r = await reveal()
  assert.equal(r.state, 'released')
  const awards = r.awards as { version: number; sessions: { awards: { key: string }[] }[]; grand: { key: string; groupId: string; courseCode: string }[] }
  assert.equal(awards.version, 2)
  assert.equal(awards.sessions.length, 4)
  assert.ok(awards.sessions.every((s) => s.awards.length === 1 && s.awards[0].key === 'peoples_choice'))
  assert.deepEqual(awards.grand.map((a) => a.key), ['creative_excellence', 'business_impact', 'campaign_of_season'])
  assert.deepEqual(awards.grand.map((a) => a.groupId), ['2241-01-g7', '2241-02-g5', '2241-02-g5'], 'one group may win several awards')
  assert.equal(awards.sessions.reduce((k, s) => k + s.awards.length, 0) + awards.grand.length, 7)
  assert.equal((await c.query<{ t: string }>(`select reveal_at::text t from settings`)).rows[0].t, before.rows[0].t, 'reveal time unchanged')
  // once released the snapshot is locked
  assert.match(await errorOf(instr(`select instr_revoke_awards()`)), /already_released/)
})

test('only the instructor can approve the seven-award snapshot; malformed payloads are refused', async () => {
  const d = await instructorData()
  const pub = JSON.stringify(buildPublicAwards(d, {}))
  assert.match(await errorOf(anon(c, `select instr_approve_awards($1::jsonb,'{}'::jsonb,'')`, [pub])), /permission denied|not_instructor/)
  assert.match(await errorOf(runAs(c, 'authenticated', otherUserClaims(), `select instr_approve_awards($1::jsonb,'{}'::jsonb,'')`, [pub])), /not_instructor/)
  assert.match(await errorOf(instr(`select instr_approve_awards($1::jsonb,'{}'::jsonb,'')`, [JSON.stringify({ sessions: 'x', grand: [] })])), /bad_payload/)
  // Known, pre-existing leniency (documented in KNOWN_LIMITATIONS): a payload with NO "sessions" key is not refused,
  // because the check compares NULL. Only the instructor can call this and the dashboard always sends sessions.
  assert.equal(Number((await c.query<{ n: string }>(`select count(*) n from award_snapshots`)).rows[0].n), 0)
})
