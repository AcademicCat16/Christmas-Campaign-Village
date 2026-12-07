/**
 * Instructor preview: the simulated backend mirrors the server's rules, never touches the network, and keeps its
 * state apart from real student state.
 */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const mkStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } } as Storage
}
const local = mkStorage(), session = mkStorage()
Object.assign(globalThis, { localStorage: local, sessionStorage: session })
// any network use would throw
const realFetch = globalThis.fetch
globalThis.fetch = (() => { throw new Error('network used') }) as typeof fetch

const { PreviewBackend, PREVIEW_GUEST, presenterId, previewStateKey } = await import('../../src/backend/previewBackend.ts')
const { previewStore, studentStore } = await import('../../src/lib/identity.ts')
const { rankingResults } = await import('../../src/lib/scoring.ts')
import type { Village } from '../../src/lib/types.ts'

const VILLAGE: Village = {
  session: { id: 'fri-02', courseCode: 'MKTG 2241-02', day: '2026-12-11', label: 'Friday · MKTG 2241-02', status: 'closed', blocked: false },
  groups: ['g3', 'g6', 'g7', 'g8'].map((g, i) => ({ id: `2241-02-${g}`, courseCode: 'MKTG 2241-02', number: Number(g.slice(1)), order: i + 1, client: `Client ${g}`,
    category: 'c', description: 'd', style: 'cafe', logo: null })),
}
const TEN = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
beforeEach(() => { local.clear(); session.clear() })

test('preview copy is open, real session object is untouched', async () => {
  const b = new PreviewBackend(VILLAGE)
  assert.equal((await b.getVillage('fri-02')).session.status, 'open')
  assert.equal(VILLAGE.session.status, 'closed')
  await assert.rejects(b.getVillage('tue-01'))
  assert.deepEqual(await b.listStudents(), [], 'preview never lists students')
})

test('guest: may evaluate every group; ranking needs all evaluations and every group exactly once', async () => {
  const b = new PreviewBackend(VILLAGE)
  const e = await b.enter('fri-02', PREVIEW_GUEST)
  assert.ok(e.ok); assert.equal(e.ok && e.isGuest, true); assert.equal(e.ok && e.eligible.length, 4)
  const ids = VILLAGE.groups.map((g) => g.id)
  assert.equal((await b.submitRanking('fri-02', PREVIEW_GUEST, ids)).error, 'evaluations_incomplete')
  assert.equal((await b.submitEvaluation('fri-02', PREVIEW_GUEST, ids[0], [0, ...TEN.slice(1)])).error, 'rating_out_of_range', '0 = unanswered')
  assert.equal((await b.submitEvaluation('fri-02', PREVIEW_GUEST, ids[0], TEN.slice(1))).error, 'need_ten_ratings')
  assert.equal((await b.submitEvaluation('fri-02', PREVIEW_GUEST, ids[0], [50.5, ...TEN.slice(1)])).error, 'rating_out_of_range')
  assert.equal((await b.submitEvaluation('fri-02', PREVIEW_GUEST, '2241-01-g1', TEN)).error, 'group_not_in_session')
  for (const g of ids) assert.equal((await b.submitEvaluation('fri-02', PREVIEW_GUEST, g, TEN)).result, 'created')
  assert.equal((await b.submitEvaluation('fri-02', PREVIEW_GUEST, ids[0], TEN)).result, 'updated')
  assert.equal((await b.submitRanking('fri-02', PREVIEW_GUEST, ids.slice(1))).error, 'invalid_ballot')
  assert.equal((await b.submitRanking('fri-02', PREVIEW_GUEST, [ids[0], ids[0], ids[1], ids[2]])).error, 'invalid_ballot')
  assert.equal((await b.submitRanking('fri-02', PREVIEW_GUEST, [...ids].reverse())).ok, true)
  const after = await b.enter('fri-02', PREVIEW_GUEST)
  assert.equal(after.ok && after.rankingDone, true); assert.equal(after.ok && after.completed.length, 4)
})

test('presenter: own group excluded — self-evaluation and self-ranking are refused', async () => {
  const b = new PreviewBackend(VILLAGE)
  const me = presenterId('2241-02-g6')
  const e = await b.enter('fri-02', me)
  assert.ok(e.ok); assert.equal(e.ok && e.ownGroupId, '2241-02-g6'); assert.equal(e.ok && e.isGuest, false)
  assert.deepEqual(e.ok && e.eligible, ['2241-02-g3', '2241-02-g7', '2241-02-g8'])
  assert.equal((await b.submitEvaluation('fri-02', me, '2241-02-g6', TEN)).error, 'self_evaluation')
  for (const g of ['2241-02-g3', '2241-02-g7', '2241-02-g8']) assert.equal((await b.submitEvaluation('fri-02', me, g, TEN)).ok, true)
  assert.equal((await b.submitRanking('fri-02', me, ['2241-02-g6', '2241-02-g3', '2241-02-g7', '2241-02-g8'])).error, 'self_ranking')
  assert.equal((await b.submitRanking('fri-02', me, ['2241-02-g8', '2241-02-g3', '2241-02-g7'])).ok, true)
  // a presenter for a group that is not in this session, or a real student id, is unknown here
  assert.equal((await b.enter('fri-02', presenterId('2241-01-g1'))).ok, false)
  assert.equal((await b.enter('fri-02', '00000000-0000-4000-8000-000000000001')).ok, false)
})

test('simulated ballots feed the real ranking code (3-group presenter ballot + 4-group guest ballot)', async () => {
  const b = new PreviewBackend(VILLAGE)
  const ids = VILLAGE.groups.map((g) => g.id), me = presenterId(ids[0])
  for (const g of ids) await b.submitEvaluation('fri-02', PREVIEW_GUEST, g, TEN)
  for (const g of ids.slice(1)) await b.submitEvaluation('fri-02', me, g, TEN)
  await b.submitRanking('fri-02', PREVIEW_GUEST, ids)
  await b.submitRanking('fri-02', me, ids.slice(1))
  const st = JSON.parse(session.getItem(previewStateKey('fri-02'))!)
  const ballots = Object.entries(st.ballots as Record<string, { order: string[] }>).map(([sid, v]) => ({ sessionId: 'fri-02', studentId: sid, evaluatorCourse: '', isGuest: sid === PREVIEW_GUEST, order: v.order, submittedAt: '' }))
  const rows = rankingResults(ballots, ids)
  assert.equal(rows.find((r) => r.groupId === ids[0])!.eligibleBallots, 1, 'own-group exclusion is not a zero')
  assert.ok(Math.abs(rows.find((r) => r.groupId === ids[1])!.meanNormalized! - 250 / 3) < 1e-9)
})

test('isolation: preview state is in sessionStorage under ccv:preview:, student state is untouched; reset clears only preview', async () => {
  const b = new PreviewBackend(VILLAGE)
  studentStore.setIdentity('fri-02', { studentId: 'real-id', first: 'R', last: 'S', course: 'MKTG 2241-02', confirmedAt: '' })
  studentStore.saveSubmitted('fri-02', 'real-id', '2241-02-g3', TEN)
  previewStore.setIdentity('fri-02', { studentId: PREVIEW_GUEST, first: 'Preview', last: 'Guest', course: 'x', confirmedAt: '' })
  previewStore.saveSubmitted('fri-02', PREVIEW_GUEST, '2241-02-g3', TEN)
  previewStore.saveDraft('fri-02', PREVIEW_GUEST, '2241-02-g7', { ratings: TEN, startedAt: 0 })
  await b.submitEvaluation('fri-02', PREVIEW_GUEST, '2241-02-g3', TEN)
  const localKeys = [...Array(local.length).keys()].map((i) => local.key(i)!)
  const sessionKeys = [...Array(session.length).keys()].map((i) => session.key(i)!)
  assert.ok(localKeys.every((k) => !k.startsWith('ccv:preview')), 'nothing preview-related in localStorage')
  assert.ok(sessionKeys.every((k) => k.startsWith('ccv:preview:')), 'everything in sessionStorage is preview-namespaced')
  assert.equal(previewStore.getIdentity('fri-02')?.studentId, PREVIEW_GUEST)
  assert.equal(studentStore.getIdentity('fri-02')?.studentId, 'real-id', 'stores do not see each other')
  assert.equal(studentStore.getSubmitted('fri-02', PREVIEW_GUEST, '2241-02-g3'), null)
  b.reset(); previewStore.clearSession('fri-02')
  assert.equal(session.length, 0, 'reset removed every preview key for the session')
  assert.equal(studentStore.getSubmitted('fri-02', 'real-id', '2241-02-g3')?.length, 10, 'real student copy survives the reset')
})

test('the preview backend never uses the network', async () => {
  const b = new PreviewBackend(VILLAGE)
  await b.enter('fri-02', PREVIEW_GUEST)
  await b.submitEvaluation('fri-02', PREVIEW_GUEST, VILLAGE.groups[0].id, TEN)
  await b.submitRanking('fri-02', PREVIEW_GUEST, VILLAGE.groups.map((g) => g.id))
  assert.ok(true)
  globalThis.fetch = realFetch
})
