import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bordaScore, categoryScores, overallScore, rankingResults, groupScores, proposePeoplesChoice, analyzeGrand, stats, qualityFlags, participation, topWithTies, type Ballot, type EvalRecord } from '../../src/lib/scoring.ts'
import { isComplete, answeredCount, QUESTIONS, CATEGORIES } from '../../src/lib/questions.ts'
import { easternToUtc, dateInET, DEFAULT_REVEAL_UTC, utcToEasternParts } from '../../src/lib/time.ts'

const close = (a: number | null, b: number, eps = 1e-9) => assert.ok(a !== null && Math.abs(a - b) < eps, `${a} ≈ ${b}`)

test('questionnaire: ten questions in five categories, zero means unanswered', () => {
  assert.equal(QUESTIONS.length, 10); assert.equal(CATEGORIES.length, 5)
  assert.deepEqual(QUESTIONS.map((q) => q.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.equal(answeredCount([0, 0, 5, 100, 0, 0, 0, 0, 0, 1]), 3)
  assert.equal(isComplete([50, 50, 50, 50, 50, 50, 50, 50, 50, 0]), false)
  assert.equal(isComplete([1, 100, 50, 50, 50, 50, 50, 50, 50, 50]), true)
  assert.equal(isComplete([1.5, 100, 50, 50, 50, 50, 50, 50, 50, 50]), false)
})

test('category and overall scores use equal weights', () => {
  const r = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
  assert.deepEqual(categoryScores(r), [15, 35, 55, 75, 95])
  assert.equal(overallScore(r), 55)
  assert.throws(() => categoryScores([0, ...r.slice(1)]))
})

test('normalized Borda scores for 4, 3, 2 and 1 eligible groups', () => {
  close(bordaScore(4, 1), 100); close(bordaScore(4, 2), 66.66666666666667); close(bordaScore(4, 3), 33.333333333333336); close(bordaScore(4, 4), 0)
  close(bordaScore(3, 1), 100); close(bordaScore(3, 2), 50); close(bordaScore(3, 3), 0)
  close(bordaScore(2, 1), 100); close(bordaScore(2, 2), 0)
  assert.equal(bordaScore(1, 1), null)
  assert.throws(() => bordaScore(3, 4))
})

const B = (order: string[], isGuest = false): Ballot => ({ sessionId: 's', studentId: Math.random().toString(), evaluatorCourse: isGuest ? 'MKTG 1101' : 'MKTG 2241-02', isGuest, order, submittedAt: '' })

test('ranking: own-group exclusions are not treated as last place; single-group ballots ignored', () => {
  const groups = ['A', 'B', 'C', 'D']
  const ballots = [B(['A', 'B', 'C', 'D'], true), B(['B', 'C', 'D']) /* member of A */, B(['A', 'C', 'D']) /* member of B */, B(['A'])]
  const r = rankingResults(ballots, groups)
  const a = r.find((x) => x.groupId === 'A')!, b = r.find((x) => x.groupId === 'B')!
  assert.equal(a.eligibleBallots, 2, 'A was not on the ballot of its own member; single-group ballot ignored')
  close(a.meanNormalized, 100); close(b.meanNormalized, (66.66666666666667 + 100) / 2)
  assert.equal(a.firstPlace, 2); close(a.firstPct, 100)
  assert.equal(a.finalRank, 1); assert.equal(b.finalRank, 2)
  close(a.meanRawRank, 1)
  const guestsOnly = rankingResults(ballots, groups, 'guests')
  assert.equal(guestsOnly.find((x) => x.groupId === 'C')!.eligibleBallots, 1)
  const full = rankingResults(ballots, groups, 'full')
  assert.equal(full.find((x) => x.groupId === 'B')!.eligibleBallots, 1, 'full-ballot-only keeps only 4-group ballots')
})

test('ties are flagged and share a rank; never broken by group number', () => {
  const r = rankingResults([B(['A', 'B']), B(['B', 'A'])], ['A', 'B'])
  assert.equal(r[0].finalRank, 1); assert.equal(r[1].finalRank, 1); assert.equal(r[0].tied, true)
  const award = proposePeoplesChoice('s', ['A', 'B'], [B(['A', 'B']), B(['B', 'A'])])
  assert.deepEqual(award.winners, ['A', 'B'])
  assert.ok(award.flags.some((f) => /tie/i.test(f)))
})

const E = (groupId: string, ratings: number[], isGuest = false, seconds: number | null = 90): EvalRecord => ({ sessionId: 's', groupId, studentId: Math.random().toString(), evaluatorCourse: '', isGuest, ratings, submittedAt: '', updatedAt: '', seconds })
const R = (v: number) => Array(10).fill(v)

test('group statistics: mean, sample SD, median, min, max; guests vs presenting section', () => {
  const evals = [E('A', R(60)), E('A', R(80)), E('A', R(100), true), E('B', R(40))]
  const [a, b, c] = groupScores(evals, ['A', 'B', 'C'])
  assert.equal(a.n, 3); close(a.overall.mean, 80); close(a.overall.sd, 20); assert.equal(a.overall.median, 80); assert.equal(a.overall.min, 60); assert.equal(a.overall.max, 100)
  assert.equal(b.n, 1); assert.equal(b.overall.sd, null)
  assert.equal(c.n, 0); assert.equal(c.overall.mean, null, 'missing evaluations are not zero')
  close(groupScores(evals, ['A'], 'guests')[0].overall.mean, 100)
  close(groupScores(evals, ['A'], 'presenting')[0].overall.mean, 70)
  assert.deepEqual(stats([1, 2, 3, 4]).median, 2.5)
})

test('awards: category leaders, multiple awards allowed, low-n and missing flags', () => {
  const creative = [90, 90, 50, 50, 10, 10, 50, 50, 50, 50], business = [10, 10, 50, 50, 95, 95, 50, 50, 50, 50]
  const evals = [E('A', creative), E('B', business), E('B', business)]
  const grand = analyzeGrand(['A', 'B', 'C'].map((groupId) => ({ groupId, sessionId: 's' })), evals)
  const by = Object.fromEntries(grand.awards.map((a) => [a.key, a]))
  assert.deepEqual(by.creative_excellence.winners, ['A'])
  assert.deepEqual(by.business_impact.winners, ['B'])
  assert.deepEqual(proposePeoplesChoice('s', ['A', 'B', 'C'], [B(['A', 'B', 'C']), B(['A', 'C', 'B'])]).winners, ['A'])
  assert.ok(by.campaign_of_season.flags.some((f: string) => /Missing evaluations.*C/.test(f)))
  assert.ok(by.campaign_of_season.flags.some((f: string) => /small evaluator count/i.test(f)))
  assert.deepEqual(analyzeGrand([{ groupId: 'A', sessionId: 's' }], []).awards[0].winners, [])
  assert.equal(topWithTies([], () => 1).value, null)
})

test('quality flags: rapid, straight-lining, extreme; never removes data', () => {
  const evals = [E('A', R(50), false, 5), E('A', [...R(60).slice(1), 61]), E('A', [...R(60).slice(1), 62]), E('A', [...R(60).slice(1), 63]), E('A', [...R(1).slice(1), 2])]
  const f = qualityFlags(evals)
  assert.ok(f.some((x) => x.kind === 'rapid')); assert.ok(f.some((x) => x.kind === 'straightline')); assert.ok(f.some((x) => x.kind === 'extreme'))
})

test('participation status', () => {
  assert.equal(participation(3, 0, false), 'Entered only')
  assert.equal(participation(3, 2, false), 'Partially completed')
  assert.equal(participation(3, 3, false), 'Partially completed')
  assert.equal(participation(3, 3, true), 'Fully completed')
})

test('timezone: reveal is Fri Dec 11 2026 6 PM Eastern = 23:00 UTC', () => {
  assert.equal(easternToUtc('2026-12-11', '18:00'), new Date(DEFAULT_REVEAL_UTC).toISOString())
  assert.equal(easternToUtc('2026-07-04', '12:00'), '2026-07-04T16:00:00.000Z', 'EDT')
  assert.equal(dateInET(new Date('2026-12-09T03:30:00Z')), '2026-12-08', 'late Tuesday evening ET is still Tuesday')
  assert.deepEqual(utcToEasternParts(DEFAULT_REVEAL_UTC), { date: '2026-12-11', time: '18:00' })
})
