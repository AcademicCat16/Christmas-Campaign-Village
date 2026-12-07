/**
 * Cross-check of rankingResults() against an independent reference implementation on synthetic ballots.
 * The reference works in exact rational arithmetic (numerator/denominator, no floating point until the end) and is
 * written without any code from src/lib/scoring.ts, so a shared bug cannot hide in both.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rankingResults, type Ballot } from '../../src/lib/scoring.ts'

// ---- reference -------------------------------------------------------------------------------------------------
type Frac = [number, number] // numerator, denominator (denominator > 0)
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
const norm = ([n, d]: Frac): Frac => { const g = gcd(n, d) || 1; return [n / g, d / g] }
const add = (a: Frac, b: Frac): Frac => norm([a[0] * b[1] + b[0] * a[1], a[1] * b[1]])
const cmp = (a: Frac, b: Frac) => a[0] * b[1] - b[0] * a[1]

interface RefRow { group: string; n: number; first: number; mean: Frac | null; rank: number | null; tied: boolean }
function reference(ballots: { order: string[]; guest: boolean }[], groups: string[], view: 'all' | 'guests' | 'presenting' | 'full'): RefRow[] {
  const longest = ballots.reduce((m, b) => Math.max(m, b.order.length), 0)
  const kept = ballots.filter((b) => {
    if (b.order.length < 2) return false // a one-group ballot carries no comparison
    if (view === 'guests') return b.guest
    if (view === 'presenting') return !b.guest
    if (view === 'full') return b.order.length === longest
    return true
  })
  const rows: RefRow[] = groups.map((g) => {
    let sum: Frac = [0, 1]; let n = 0; let first = 0
    for (const b of kept) {
      const pos = b.order.indexOf(g)
      if (pos < 0) continue // not eligible on this ballot (own group): skipped, never counted as last
      const m = b.order.length, r = pos + 1
      sum = add(sum, [100 * (m - r), m - 1]); n++
      if (r === 1) first++
    }
    return { group: g, n, first, mean: n ? norm([sum[0], sum[1] * n]) : null, rank: null, tied: false }
  })
  for (const r of rows) {
    if (!r.mean) continue
    r.rank = 1 + rows.filter((o) => o.mean && cmp(o.mean, r.mean!) > 0).length
    r.tied = rows.some((o) => o !== r && o.mean && cmp(o.mean, r.mean!) === 0)
  }
  return rows
}

// ---- synthetic data --------------------------------------------------------------------------------------------
function rng(seed: number) { return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) }
function shuffle<T>(xs: T[], r: () => number) { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

function syntheticSession(groups: string[], voters: number, seed: number) {
  const r = rng(seed)
  return Array.from({ length: voters }, (_, i) => {
    const guest = r() < 0.4
    const own = guest ? null : groups[Math.floor(r() * groups.length)] // presenters never rank their own group
    return { order: shuffle(groups.filter((g) => g !== own), r), guest, id: `s${i}` }
  })
}

const VIEWS = ['all', 'guests', 'presenting', 'full'] as const
for (const size of [2, 3, 4]) {
  test(`ranking matches the reference implementation for ${size}-group sessions (all four views, 200 random sessions)`, () => {
    const groups = Array.from({ length: size }, (_, i) => `2241-02-g${i + 1}`)
    for (let seed = 1; seed <= 200; seed++) {
      const raw = syntheticSession(groups, 3 + (seed % 25), seed * 7919 + size)
      const ballots: Ballot[] = raw.map((b) => ({ sessionId: 'x', studentId: b.id, evaluatorCourse: b.guest ? 'MKTG 1101' : 'MKTG 2241-02', isGuest: b.guest, order: b.order, submittedAt: '' }))
      for (const view of VIEWS) {
        const got = rankingResults(ballots, groups, view)
        const want = reference(raw, groups, view)
        for (const w of want) {
          const g = got.find((x) => x.groupId === w.group)!
          const ctx = `size ${size} seed ${seed} view ${view} group ${w.group}`
          assert.equal(g.eligibleBallots, w.n, ctx)
          assert.equal(g.firstPlace, w.first, ctx)
          if (w.mean === null) { assert.equal(g.meanNormalized, null, ctx); assert.equal(g.finalRank, null, ctx); continue }
          assert.ok(Math.abs(g.meanNormalized! - w.mean[0] / w.mean[1]) < 1e-9, `${ctx}: ${g.meanNormalized} vs ${w.mean[0] / w.mean[1]}`)
          assert.ok(Math.abs(g.firstPct! - (100 * w.first) / w.n) < 1e-9, ctx)
          assert.equal(g.finalRank, w.rank, ctx)
          assert.equal(g.tied, w.tied, ctx)
        }
      }
    }
  })
}

test('hand-checked example: 4-group session with one presenter ballot of 3 and a single-group ballot', () => {
  const G = ['a', 'b', 'c', 'd']
  const mk = (order: string[], isGuest: boolean, id: string): Ballot => ({ sessionId: 'x', studentId: id, evaluatorCourse: '', isGuest, order, submittedAt: '' })
  const rows = rankingResults([mk(['a', 'b', 'c', 'd'], true, '1'), mk(['b', 'c', 'd'], false, '2'), mk(['c'], false, '3')], G)
  const by = Object.fromEntries(rows.map((r) => [r.groupId, r]))
  // a: only on ballot 1 at rank 1 of 4 → 100. Ballot 2 excluded a (own group): NOT a zero.
  assert.equal(by.a.meanNormalized, 100); assert.equal(by.a.eligibleBallots, 1)
  // b: (2/3·100 + 100)/2 = 83.33…; c: (1/3·100 + 50)/2 = 41.67; d: (0 + 0)/2 = 0. Ballot 3 (one group) ignored.
  assert.ok(Math.abs(by.b.meanNormalized! - 250 / 3) < 1e-9)
  assert.ok(Math.abs(by.c.meanNormalized! - 125 / 3) < 1e-9)
  assert.equal(by.d.meanNormalized, 0)
  assert.equal(by.c.eligibleBallots, 2)
  assert.deepEqual([by.a.finalRank, by.b.finalRank, by.c.finalRank, by.d.finalRank], [1, 2, 3, 4])
})
