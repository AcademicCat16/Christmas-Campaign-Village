/**
 * Scoring, ranking and award calculations (pure, full precision). Used by the instructor dashboard, the exports
 * and the unit tests. Nothing here converts scores into grades.
 */
import { CATEGORIES, isComplete } from './questions.ts'

export interface EvalRecord {
  sessionId: string; groupId: string; studentId: string; evaluatorCourse: string; isGuest: boolean
  ratings: number[]; submittedAt: string; updatedAt: string; seconds: number | null
}
export interface Ballot {
  sessionId: string; studentId: string; evaluatorCourse: string; isGuest: boolean
  order: string[]; submittedAt: string; usedException?: boolean
}
export interface Stats { n: number; mean: number | null; sd: number | null; median: number | null; min: number | null; max: number | null }

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
export function stats(xs: number[]): Stats {
  if (!xs.length) return { n: 0, mean: null, sd: null, median: null, min: null, max: null }
  const m = mean(xs)!
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length / 2
  const median = s.length % 2 ? s[Math.floor(mid)] : (s[mid - 1] + s[mid]) / 2
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)) : null
  return { n: xs.length, mean: m, sd, median, min: s[0], max: s[s.length - 1] }
}

/** Category scores: mean of each category's two questions (equal weights). */
export function categoryScores(r: number[]): number[] {
  if (!isComplete(r)) throw new Error('categoryScores: need ten ratings 1–100')
  return CATEGORIES.map((_, i) => (r[2 * i] + r[2 * i + 1]) / 2)
}
export const overallScore = (r: number[]) => { if (!isComplete(r)) throw new Error('overallScore: incomplete'); return mean(r)! }

export type AudienceFilter = 'all' | 'guests' | 'presenting'
/** "presenting" = evaluators from the session's own class section (excludes guests). */
export const audienceMatch = (f: AudienceFilter, isGuest: boolean) => f === 'all' || (f === 'guests' ? isGuest : !isGuest)

export interface GroupScore {
  groupId: string; n: number; qMeans: (number | null)[]; catMeans: (number | null)[]; overall: Stats
}
export function groupScores(evals: EvalRecord[], groupIds: string[], filter: AudienceFilter = 'all'): GroupScore[] {
  return groupIds.map((g) => {
    const es = evals.filter((e) => e.groupId === g && audienceMatch(filter, e.isGuest) && isComplete(e.ratings))
    return {
      groupId: g, n: es.length,
      qMeans: Array.from({ length: 10 }, (_, q) => mean(es.map((e) => e.ratings[q]))),
      catMeans: CATEGORIES.map((_, c) => mean(es.map((e) => categoryScores(e.ratings)[c]))),
      overall: stats(es.map((e) => overallScore(e.ratings))),
    }
  })
}

/** Normalized Borda: (m − r)/(m − 1) × 100. Null for single-group ballots (no comparative information). */
export function bordaScore(m: number, r: number): number | null {
  if (!Number.isInteger(m) || !Number.isInteger(r) || r < 1 || r > m) throw new Error(`bordaScore: bad m=${m} r=${r}`)
  return m < 2 ? null : ((m - r) / (m - 1)) * 100
}

export interface RankingRow {
  groupId: string; eligibleBallots: number; firstPlace: number; firstPct: number | null
  meanNormalized: number | null; meanRawRank: number | null; finalRank: number | null; tied: boolean
}
export type BallotFilter = AudienceFilter | 'full'
const EPS = 1e-9
export function rankingResults(ballots: Ballot[], groupIds: string[], filter: BallotFilter = 'all'): RankingRow[] {
  const maxLen = Math.max(0, ...ballots.map((b) => b.order.length))
  const use = ballots.filter((b) => b.order.length >= 2 && (filter === 'full' ? b.order.length === maxLen : audienceMatch(filter, b.isGuest)))
  const rows: RankingRow[] = groupIds.map((g) => {
    const on = use.filter((b) => b.order.includes(g))
    const scores = on.map((b) => bordaScore(b.order.length, b.order.indexOf(g) + 1)!)
    const first = on.filter((b) => b.order[0] === g).length
    return { groupId: g, eligibleBallots: on.length, firstPlace: first, firstPct: on.length ? (first / on.length) * 100 : null,
      meanNormalized: mean(scores), meanRawRank: mean(on.map((b) => b.order.indexOf(g) + 1)), finalRank: null, tied: false }
  })
  const scored = rows.filter((r) => r.meanNormalized !== null).sort((a, b) => b.meanNormalized! - a.meanNormalized!)
  scored.forEach((r) => {
    const better = scored.filter((o) => o.meanNormalized! > r.meanNormalized! + EPS).length
    r.finalRank = better + 1
    r.tied = scored.some((o) => o !== r && Math.abs(o.meanNormalized! - r.meanNormalized!) <= EPS)
  })
  return rows
}

/** Groups sharing the top value (exact, within floating-point epsilon). Empty when no values. */
export function topWithTies<T>(items: T[], value: (t: T) => number | null): { winners: T[]; value: number | null } {
  const vals = items.map(value).filter((v): v is number => v !== null)
  if (!vals.length) return { winners: [], value: null }
  const best = Math.max(...vals)
  return { winners: items.filter((t) => { const v = value(t); return v !== null && Math.abs(v - best) <= EPS }), value: best }
}

// ---------------------------------------------------------------- Awards (Mission 05: exactly seven categories)
// SESSION scope: one People's Choice Award per presentation session (four sessions → four awards), from that session's
// ranking ballots only. FESTIVAL scope: three Grand Awards, each comparing ALL presenting groups of both classes and
// both days (14 groups) on a group-level evaluation mean. No other award exists.
export type AwardKey = 'peoples_choice' | 'creative_excellence' | 'business_impact' | 'campaign_of_season'
export type GrandKey = Exclude<AwardKey, 'peoples_choice'>
export type AwardScope = 'SESSION' | 'FESTIVAL'
export interface AwardMeta { key: AwardKey; scope: AwardScope; title: string; basis: string; blurb: string }
export const PEOPLES_CHOICE: AwardMeta = { key: 'peoples_choice', scope: 'SESSION', title: "People's Choice Award", basis: 'Highest mean normalized Borda ranking score among the groups presenting in this session', blurb: 'The audience’s favorite campaign of this presentation session.' }
export const GRAND_AWARDS: (AwardMeta & { key: GrandKey })[] = [
  { key: 'creative_excellence', scope: 'FESTIVAL', title: 'Creative Excellence Award', basis: 'Highest group mean Creative Impact score, (Q1 + Q2) / 2, among all presenting groups', blurb: 'For outstanding campaign creativity and attention-generating content.' },
  { key: 'business_impact', scope: 'FESTIVAL', title: 'Business Impact Award', basis: 'Highest group mean Real-World Potential score, (Q5 + Q6) / 2, among all presenting groups', blurb: 'For a campaign the audience saw as especially practical, with strong potential to help its client succeed.' },
  { key: 'campaign_of_season', scope: 'FESTIVAL', title: 'Campaign of the Season', basis: 'Highest group mean overall evaluation score (mean of Q1–Q10) among all presenting groups', blurb: 'The strongest overall campaign on the audience evaluation — the top evaluation-based honor of the showcase.' },
]
export const AWARDS: AwardMeta[] = [PEOPLES_CHOICE, ...GRAND_AWARDS]
/** Award categories in the ceremony: one People's Choice per session plus the three Grand Awards (4 + 3 = 7). */
export const awardCategoryCount = (sessionCount: number) => sessionCount + GRAND_AWARDS.length

export interface ProposedAward {
  key: AwardKey; scope: AwardScope; sessionId: string | null
  winners: string[]; value: number | null; /** ballots (People's Choice) or evaluators (Grand) behind the proposed winner */ count: number | null; flags: string[]
}
export const LOW_N = 5
/** guest-share gap between sessions (percentage points) and session-mean gap (rating points) that trigger a review flag */
export const COMPOSITION_GAP = 25
export const TENDENCY_GAP = 10
type Label = (groupId: string) => string
const tieFlag = (ids: string[], label: Label) => `Exact tie between ${ids.map(label).join(' and ')} — instructor decision needed (never broken by group number)`

/** People's Choice for ONE session: only that session's ballots, only that session's groups. */
export function proposePeoplesChoice(sessionId: string, groupIds: string[], ballots: Ballot[], label: Label = (g) => g): ProposedAward {
  const own = ballots.filter((b) => b.sessionId === sessionId)
  const rk = rankingResults(own, groupIds)
  const pick = topWithTies(rk, (r) => r.meanNormalized)
  const flags: string[] = []
  const used = own.filter((b) => b.order.length >= 2).length
  if (used === 0) flags.push('No comparative ranking ballots for this session — no winner can be proposed')
  else if (used < LOW_N) flags.push(`Only ${used} comparative ballot(s)`)
  const none = rk.filter((r) => r.eligibleBallots === 0).map((r) => label(r.groupId))
  if (used > 0 && none.length) flags.push(`No eligible ballots for ${none.join(', ')}`)
  if (pick.winners.length > 1) flags.push(tieFlag(pick.winners.map((w) => w.groupId), label))
  const single = pick.winners.length === 1 ? pick.winners[0] : null
  return { key: 'peoples_choice', scope: 'SESSION', sessionId, winners: pick.winners.map((w) => w.groupId), value: pick.value, count: single?.eligibleBallots ?? null, flags }
}

export interface GrandEntry { groupId: string; sessionId: string }
export interface GrandRow extends GroupScore {
  sessionId: string; creative: number | null; realWorld: number | null
  guests: { n: number; mean: number | null }; presenting: { n: number; mean: number | null }
}
export const GRAND_VALUE: Record<GrandKey, (r: GrandRow) => number | null> = {
  creative_excellence: (r) => r.creative, business_impact: (r) => r.realWorld, campaign_of_season: (r) => r.overall.mean,
}
export interface SessionTendency { sessionId: string; n: number; guestShare: number | null; meanOverall: number | null }
export interface GrandAnalysis { rows: GrandRow[]; awards: ProposedAward[]; flags: string[]; sessions: SessionTendency[] }

/**
 * Grand Awards over every presenting group (entries = one per group with the session it presented in). Each group is
 * keyed by its unique id (e.g. 2241-01-g4 ≠ 2241-02-g4), so repeated group numbers across sections never merge.
 * Group means use valid evaluations only; missing evaluations are never zero; no standardization or trimming.
 */
export function analyzeGrand(entries: GrandEntry[], evals: EvalRecord[], opts: { incompleteSessions?: string[]; label?: Label } = {}): GrandAnalysis {
  const label = opts.label ?? ((g: string) => g)
  const rows: GrandRow[] = entries.map(({ groupId, sessionId }) => {
    const es = evals.filter((e) => e.groupId === groupId && e.sessionId === sessionId)
    const all = groupScores(es, [groupId])[0], gu = groupScores(es, [groupId], 'guests')[0], pr = groupScores(es, [groupId], 'presenting')[0]
    return { ...all, sessionId, creative: all.catMeans[0], realWorld: all.catMeans[2], guests: { n: gu.n, mean: gu.overall.mean }, presenting: { n: pr.n, mean: pr.overall.mean } }
  })
  const sessionIds = [...new Set(entries.map((e) => e.sessionId))]
  const sessions: SessionTendency[] = sessionIds.map((sid) => {
    const groupIds = new Set(entries.filter((e) => e.sessionId === sid).map((e) => e.groupId))
    const es = evals.filter((e) => e.sessionId === sid && groupIds.has(e.groupId) && isComplete(e.ratings))
    return { sessionId: sid, n: es.length, guestShare: es.length ? (es.filter((e) => e.isGuest).length / es.length) * 100 : null, meanOverall: mean(es.map((e) => overallScore(e.ratings))) }
  })
  const flags: string[] = []
  for (const s of opts.incompleteSessions ?? []) flags.push(`Incomplete presentation session: ${s}`)
  const missing = rows.filter((r) => r.n === 0).map((r) => label(r.groupId))
  if (missing.length) flags.push(`Missing evaluations (not counted as zero; cannot win): ${missing.join(', ')}`)
  const lowN = rows.filter((r) => r.n > 0 && r.n < LOW_N).map((r) => `${label(r.groupId)} (n=${r.n})`)
  if (lowN.length) flags.push(`Very small evaluator count: ${lowN.join(', ')}`)
  const shares = sessions.filter((s) => s.guestShare !== null)
  if (shares.length > 1) {
    const lo = shares.reduce((a, b) => (b.guestShare! < a.guestShare! ? b : a)), hi = shares.reduce((a, b) => (b.guestShare! > a.guestShare! ? b : a))
    if (hi.guestShare! - lo.guestShare! >= COMPOSITION_GAP) flags.push(`Audience composition differs: guest share of evaluations ranges from ${lo.guestShare!.toFixed(0)}% (${lo.sessionId}) to ${hi.guestShare!.toFixed(0)}% (${hi.sessionId})`)
  }
  const means = sessions.filter((s) => s.meanOverall !== null)
  if (means.length > 1) {
    const lo = means.reduce((a, b) => (b.meanOverall! < a.meanOverall! ? b : a)), hi = means.reduce((a, b) => (b.meanOverall! > a.meanOverall! ? b : a))
    if (hi.meanOverall! - lo.meanOverall! >= TENDENCY_GAP) flags.push(`Possible rating-tendency difference: session mean overall rating ranges from ${lo.meanOverall!.toFixed(1)} (${lo.sessionId}) to ${hi.meanOverall!.toFixed(1)} (${hi.sessionId}); scores are not standardized`)
  }
  const awards: ProposedAward[] = GRAND_AWARDS.map((a) => {
    const pick = topWithTies(rows, GRAND_VALUE[a.key])
    const f = [...flags]
    if (pick.winners.length > 1) f.push(tieFlag(pick.winners.map((w) => w.groupId), label))
    if (!pick.winners.length) f.push('Insufficient data — no winner can be proposed')
    return { key: a.key, scope: 'FESTIVAL', sessionId: null, winners: pick.winners.map((w) => w.groupId), value: pick.value, count: pick.winners.length === 1 ? pick.winners[0].n : null, flags: f }
  })
  return { rows, awards, flags, sessions }
}

/** Data-quality signals (never auto-invalidating). */
export interface QualityFlag { kind: 'rapid' | 'straightline' | 'extreme'; sessionId: string; studentId: string; groupId: string; detail: string }
export function qualityFlags(evals: EvalRecord[], rapidSeconds = 25): QualityFlag[] {
  const out: QualityFlag[] = []
  for (const e of evals) {
    if (e.seconds !== null && e.seconds < rapidSeconds) out.push({ kind: 'rapid', sessionId: e.sessionId, studentId: e.studentId, groupId: e.groupId, detail: `${e.seconds}s to answer all ten` })
    if (e.ratings.every((r) => r === e.ratings[0])) out.push({ kind: 'straightline', sessionId: e.sessionId, studentId: e.studentId, groupId: e.groupId, detail: `all ten answers = ${e.ratings[0]}` })
  }
  // extreme: an evaluator whose overall score is > 40 points from the group mean
  const byGroup = new Map<string, EvalRecord[]>()
  for (const e of evals) byGroup.set(`${e.sessionId}|${e.groupId}`, [...(byGroup.get(`${e.sessionId}|${e.groupId}`) ?? []), e])
  for (const es of byGroup.values()) {
    if (es.length < 4) continue
    const m = mean(es.map((e) => overallScore(e.ratings)))!
    for (const e of es) { const d = overallScore(e.ratings) - m; if (Math.abs(d) > 40) out.push({ kind: 'extreme', sessionId: e.sessionId, studentId: e.studentId, groupId: e.groupId, detail: `overall ${overallScore(e.ratings).toFixed(1)} vs group mean ${m.toFixed(1)}` }) }
  }
  return out
}

export type ParticipationStatus = 'Entered only' | 'Partially completed' | 'Fully completed'
export function participation(eligible: number, completed: number, ranked: boolean): ParticipationStatus {
  if (completed === 0 && !ranked) return 'Entered only'
  if (completed >= eligible && (ranked || eligible < 1)) return 'Fully completed'
  return 'Partially completed'
}
