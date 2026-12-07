/**
 * Session locking in the DEMO backend (the live database enforces the same rules in SQL; see tests/db).
 * Default scenario: both Tuesday villages open, both Friday villages locked. A locked village must refuse entry,
 * evaluations and rankings when called directly — not only hide its button.
 */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size },
} as Storage

const { DemoBackend } = await import('../../src/backend/demoBackend.ts')
const { DEMO_STUDENTS, DEMO_GROUPS } = await import('../../src/backend/demoData.ts')
const RATINGS = [50, 50, 50, 50, 50, 50, 50, 50, 50, 50]
const guest = DEMO_STUDENTS.find((s) => s.course === 'MKTG 1101')!
const groupIn = (sid: string) => DEMO_GROUPS.find((g) => g.sessionId === sid)!.id

beforeEach(() => store.clear())

test('default scenario: Tuesday villages open, Friday villages locked (upcoming)', async () => {
  const b = new DemoBackend()
  const st = Object.fromEntries((await b.getSessions()).map((s) => [s.id, s.status]))
  assert.deepEqual(st, { 'tue-01': 'open', 'tue-02': 'open', 'fri-01': 'upcoming', 'fri-02': 'upcoming' })
  assert.equal(b.scenario, 'tuesday')
})

test('a locked Friday village rejects entry, evaluations and rankings called directly', async () => {
  const b = new DemoBackend()
  const before = JSON.parse(store.get('ccv:demo:db')!)
  for (const sid of ['fri-01', 'fri-02']) {
    assert.deepEqual(await b.enter(sid, guest.id), { ok: false, error: 'session_upcoming' })
    const ev = await b.submitEvaluation(sid, guest.id, groupIn(sid), RATINGS, 'tok', 30)
    assert.equal(ev.ok, false); assert.equal(!ev.ok && ev.error, 'session_upcoming')
    const rk = await b.submitRanking(sid, guest.id, DEMO_GROUPS.filter((g) => g.sessionId === sid).map((g) => g.id), 'tok')
    assert.equal(rk.ok, false); assert.equal(!rk.ok && rk.error, 'session_upcoming')
  }
  const data = JSON.parse(store.get('ccv:demo:db')!)
  assert.equal(data.evaluations.length, before.evaluations.length, 'no evaluation was stored')
  assert.equal(data.ballots.length, before.ballots.length, 'no ballot was stored')
  assert.ok(data.audit.some((a: { kind: string }) => a.kind === 'evaluation_rejected'), 'the rejection is audited')
})

test('instructor Friday scenario opens Friday and closes Tuesday; Tuesday then rejects submissions', async () => {
  const b = new DemoBackend()
  b.setScenario('friday')
  const st = Object.fromEntries((await b.getSessions()).map((s) => [s.id, s.status]))
  assert.deepEqual(st, { 'tue-01': 'closed', 'tue-02': 'closed', 'fri-01': 'open', 'fri-02': 'open' })
  assert.equal((await b.enter('fri-01', guest.id)).ok, true)
  assert.equal((await b.submitEvaluation('fri-01', guest.id, groupIn('fri-01'), RATINGS, 'tok', 30)).ok, true)
  const tue = await b.submitEvaluation('tue-01', guest.id, groupIn('tue-01'), RATINGS, 'tok2', 30)
  assert.equal(!tue.ok && tue.error, 'session_closed')
  // the scenario survives a reload and switching back restores the default
  assert.equal(new DemoBackend().scenario, 'friday')
  b.setScenario('tuesday')
  const back = Object.fromEntries((await b.getSessions()).map((s) => [s.id, s.status]))
  assert.deepEqual(back, { 'tue-01': 'open', 'tue-02': 'open', 'fri-01': 'upcoming', 'fri-02': 'upcoming' })
})
