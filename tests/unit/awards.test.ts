/**
 * Mission 05 — the final award structure: exactly seven categories. Four session-level People's Choice Awards (one per
 * presentation session, from that session's ballots only) and three festival-wide Grand Awards (all 14 presenting
 * groups, both classes, both days). Synthetic data only (the fictional demo groups); nothing touches a database.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_GROUPS, DEMO_SESSIONS, DEMO_STUDENTS } from '../../src/backend/demoData.ts'
import { derive, analyzeSession, analyzeFestival, proposeAllAwards, buildPublicAwards, incompleteSessions, awardSlot, WITHHELD } from '../../src/lib/analytics.ts'
import { AWARDS, GRAND_AWARDS, PEOPLES_CHOICE, awardCategoryCount, proposePeoplesChoice, analyzeGrand, bordaScore } from '../../src/lib/scoring.ts'
import { buildSheets } from '../../src/lib/exportXlsx.ts'
import type { InstructorData, InstEvaluation, InstBallot } from '../../src/lib/types.ts'

const close = (a: number | null, b: number, eps = 1e-9) => assert.ok(a !== null && Math.abs(a - b) <= eps, `${a} ≉ ${b}`)
const R = (v: number) => Array(10).fill(v) as number[]
let n = 0
const stu = (course: string) => DEMO_STUDENTS.filter((s) => s.course === course)
const ev = (sessionId: string, groupId: string, ratings: number[], studentId?: string): InstEvaluation =>
  ({ id: `e${++n}`, sessionId, groupId, studentId: studentId ?? `x${n}`, ratings, seconds: 90, submittedAt: '2026-12-08T17:00:00Z', updatedAt: '2026-12-08T17:00:00Z', editCount: 0 })
const bal = (sessionId: string, order: string[], studentId?: string): InstBallot =>
  ({ id: `b${++n}`, sessionId, studentId: studentId ?? `y${n}`, order, eligibleCount: order.length, usedException: false, submittedAt: '2026-12-08T18:00:00Z', updatedAt: '2026-12-08T18:00:00Z' })

/** Synthetic instructor data: the 14 fictional groups in four sessions, all sessions concluded (Saturday). */
function data(evaluations: InstEvaluation[] = [], ballots: InstBallot[] = [], over: Partial<InstructorData> = {}): InstructorData {
  return {
    sessions: DEMO_SESSIONS.map((s) => ({ id: s.id, courseCode: s.courseCode, day: s.day, label: s.label, rawStatus: 'closed', status: 'closed', opensAt: null, closesAt: null, blockedReason: null })),
    groups: DEMO_GROUPS.map((g) => ({ ...g })), students: DEMO_STUDENTS.map((s) => ({ ...s })), attendance: [], evaluations, ballots, exceptions: [],
    snapshots: [], audit: [], settings: { revealAt: '2026-12-11T23:00:00Z', rapidSeconds: 25 }, serverNow: '2026-12-12T15:00:00Z', ...over,
  }
}
const ids = (sid: string) => DEMO_GROUPS.filter((g) => g.sessionId === sid).sort((a, b) => a.order - b.order).map((g) => g.id)
/** a baseline evaluation (rating 50) for every group in every session, so no group is missing */
const baseline = () => DEMO_SESSIONS.flatMap((s) => ids(s.id).flatMap((g) => [ev(s.id, g, R(50)), ev(s.id, g, R(50))]))

// ------------------------------------------------------------------------------------------------ structure
test('structure: exactly four session People’s Choice Awards + three festival Grand Awards = seven categories', () => {
  assert.equal(PEOPLES_CHOICE.scope, 'SESSION')
  assert.deepEqual(GRAND_AWARDS.map((a) => [a.key, a.scope]), [['creative_excellence', 'FESTIVAL'], ['business_impact', 'FESTIVAL'], ['campaign_of_season', 'FESTIVAL']])
  assert.equal(AWARDS.length, 4, 'four kinds of award')
  assert.equal(awardCategoryCount(4), 7)
  const d = data(baseline()), all = proposeAllAwards(derive(d), d)
  assert.equal(all.length, 7)
  const session = all.filter((x) => x.meta.scope === 'SESSION'), festival = all.filter((x) => x.meta.scope === 'FESTIVAL')
  assert.equal(session.length, 4); assert.equal(festival.length, 3)
  assert.ok(session.every((x) => x.meta.key === 'peoples_choice'), 'the only session-level award is People’s Choice')
  assert.deepEqual(session.map((x) => x.proposal.sessionId), ['tue-01', 'tue-02', 'fri-01', 'fri-02'])
  assert.ok(festival.every((x) => x.proposal.sessionId === null), 'no session-level Creative Excellence / Business Impact / Campaign of the Season')
  assert.equal(new Set(all.map((x) => x.slot)).size, 7, 'seven distinct categories')
  assert.ok(!all.some((x) => /class|section/i.test(x.slot)), 'no class-level awards')
})

test('public payload: one People’s Choice per session, three Grand Awards, seven total; winners only, no scores', () => {
  const d = data(baseline())
  const chosen = Object.fromEntries(proposeAllAwards(derive(d), d).map((x) => [x.slot, x.meta.scope === 'SESSION' ? ids(x.proposal.sessionId!)[0] : '2241-02-g4']))
  const pub = buildPublicAwards(d, chosen)
  assert.equal(pub.version, 2)
  assert.equal(pub.sessions.length, 4)
  assert.ok(pub.sessions.every((s) => s.awards.length === 1 && s.awards[0].key === 'peoples_choice'))
  assert.deepEqual(pub.grand!.map((a) => a.key), ['creative_excellence', 'business_impact', 'campaign_of_season'])
  assert.equal(pub.sessions.reduce((k, s) => k + s.awards.length, 0) + pub.grand!.length, 7)
  assert.ok(pub.grand!.every((a) => a.groupId === '2241-02-g4' && a.courseCode === 'MKTG 2241-02' && a.day === '2026-12-08'), 'a group may win several awards; section + day travel with the winner')
  assert.ok(!/mean|score|ballot|student|rating/i.test(JSON.stringify(pub)), 'no scores, ballots or student data in the public payload')
  // a deliberately withheld category is still present (never silently omitted)
  const w = buildPublicAwards(d, { ...chosen, [awardSlot('business_impact', null)]: WITHHELD })
  assert.equal(w.grand!.length, 3); assert.equal(w.grand![1].withheld, true); assert.equal(w.grand![1].groupId, null)
})

// ------------------------------------------------------------------------------------------------ People's Choice
test('People’s Choice: only that session’s ballots and groups; never combined across sessions', () => {
  const [a, b, c] = ids('tue-01'), [p, q, r, s] = ids('tue-02')
  const ballots = [bal('tue-01', [a, b, c]), bal('tue-01', [a, c, b]), bal('tue-01', [b, a, c]),
    // tue-02 ballots that love p — and a stray ballot tagged tue-01 groups under another session must not count
    bal('tue-02', [p, q, r, s]), bal('tue-02', [p, r, q, s]), bal('tue-02', [q, p, s, r]), bal('fri-01', [c, b, a])]
  const d = data(baseline(), ballots), dv = derive(d)
  const t1 = analyzeSession(dv, 'tue-01'), t2 = analyzeSession(dv, 'tue-02')
  assert.deepEqual(t1.peoplesChoice.winners, [a]); assert.deepEqual(t2.peoplesChoice.winners, [p])
  assert.equal(t1.ranking.find((x) => x.groupId === a)!.eligibleBallots, 3, 'the fri-01 ballot is not counted for tue-01')
  close(t1.peoplesChoice.value, (100 + 100 + 50) / 3)
  assert.equal(t1.peoplesChoice.count, 3)
  assert.ok(t2.ranking.every((x) => ids('tue-02').includes(x.groupId)), 'only groups presenting in the session are eligible')
  // normalized Borda unchanged: (m − r)/(m − 1) × 100
  assert.equal(bordaScore(4, 1), 100); close(bordaScore(4, 2)!, 200 / 3); close(bordaScore(4, 3)!, 100 / 3); assert.equal(bordaScore(4, 4), 0); assert.equal(bordaScore(1, 1), null)
  // a presenter's ballot that excludes their own group p (3 of 4) is scored on m = 3 and is NOT a last-place vote for p:
  // p is averaged over the one ballot on which it was eligible (100), q over both ((100 + 66.7) / 2)
  const own = proposePeoplesChoice('tue-02', [p, q, r, s], [bal('tue-02', [q, r, s]), bal('tue-02', [p, q, r, s])].map((x) => ({ ...x, evaluatorCourse: '', isGuest: false })))
  assert.deepEqual(own.winners, [p]); assert.equal(own.count, 1)
})

test('People’s Choice: missing ballots and exact ties are flagged for the instructor, never auto-resolved', () => {
  const d = data(baseline(), [bal('tue-01', [ids('tue-01')[0], ids('tue-01')[1], ids('tue-01')[2]]), bal('tue-01', [ids('tue-01')[1], ids('tue-01')[0], ids('tue-01')[2]])])
  const dv = derive(d)
  const tie = analyzeSession(dv, 'tue-01').peoplesChoice
  assert.equal(tie.winners.length, 2); assert.equal(tie.count, null)
  assert.ok(tie.flags.some((f) => /Exact tie.*never broken by group number/.test(f)))
  const none = analyzeSession(dv, 'fri-02').peoplesChoice
  assert.deepEqual(none.winners, []); assert.ok(none.flags.some((f) => /No comparative ranking ballots/.test(f)))
})

// ------------------------------------------------------------------------------------------------ Grand Awards
test('Grand Awards: all 14 groups (6 from 2241-01, 8 from 2241-02, Tuesday and Friday), repeated numbers kept apart', () => {
  const d = data(baseline()), dv = derive(d), fest = analyzeFestival(dv, d)
  assert.equal(fest.rows.length, 14)
  const course = (gid: string) => dv.group(gid)!.courseCode
  assert.equal(fest.rows.filter((r) => course(r.groupId) === 'MKTG 2241-01').length, 6)
  assert.equal(fest.rows.filter((r) => course(r.groupId) === 'MKTG 2241-02').length, 8)
  assert.deepEqual([...new Set(fest.rows.map((r) => r.sessionId))], ['tue-01', 'tue-02', 'fri-01', 'fri-02'])
  assert.equal(new Set(fest.rows.map((r) => r.groupId)).size, 14, 'unique ids')
  const g4 = fest.rows.filter((r) => dv.group(r.groupId)!.number === 4)
  assert.equal(g4.length, 2, 'Group 4 of each section is a separate entry'); assert.ok(g4.every((r) => r.n === 2))
})

test('Grand Awards: Creative = (Q1+Q2)/2, Business = (Q5+Q6)/2, Overall = mean Q1–Q10; Tuesday vs Friday compared directly', () => {
  const creativeStar = [95, 85, 40, 40, 40, 40, 40, 40, 40, 40] // creative 90, business 40, overall 50
  const businessStar = [40, 40, 50, 50, 99, 91, 50, 50, 50, 50] // creative 40, business 95, overall 57
  const allRound = R(70) // overall 70
  const tueG = ids('tue-01')[1], friG = ids('fri-02')[2], fri1 = ids('fri-01')[0]
  const evs = [...baseline(), ev('tue-01', tueG, creativeStar), ev('tue-01', tueG, creativeStar), ev('fri-02', friG, businessStar), ev('fri-01', fri1, allRound), ev('fri-01', fri1, allRound)]
  const d = data(evs), fest = analyzeFestival(derive(d), d)
  const by = Object.fromEntries(fest.awards.map((a) => [a.key, a]))
  const row = (g: string) => fest.rows.find((r) => r.groupId === g)!
  close(row(tueG).creative, (50 * 2 + 90 * 2) / 4); close(row(friG).realWorld, (50 * 2 + 95) / 3)
  close(row(fri1).overall.mean, (50 * 2 + 70 * 2) / 4)
  assert.deepEqual(by.creative_excellence.winners, [tueG], 'Tuesday group wins Creative')
  assert.deepEqual(by.business_impact.winners, [friG], 'Friday 2241-02 group wins Business Impact')
  assert.deepEqual(by.campaign_of_season.winners, [fri1], 'Friday 2241-01 group wins Campaign of the Season')
  close(by.campaign_of_season.value, 60); assert.equal(by.campaign_of_season.count, 4)
})

test('Grand Awards: group MEANS (not sums) — unequal evaluator counts do not favor bigger audiences; missing ≠ zero', () => {
  const few = ids('tue-01')[0], many = ids('tue-02')[0], none = ids('fri-02')[3]
  const evs = [...Array.from({ length: 2 }, () => ev('tue-01', few, R(90))), ...Array.from({ length: 20 }, () => ev('tue-02', many, R(80)))]
  const d = data(evs), fest = analyzeFestival(derive(d), d)
  assert.deepEqual(fest.awards.find((a) => a.key === 'campaign_of_season')!.winners, [few], 'mean 90 (n=2) beats mean 80 (n=20)')
  const r = fest.rows.find((x) => x.groupId === none)!
  assert.equal(r.n, 0); assert.equal(r.overall.mean, null, 'missing evaluations are never zero')
  assert.ok(fest.flags.some((f) => /Missing evaluations/.test(f))); assert.ok(fest.flags.some((f) => /small evaluator count/.test(f)))
})

test('Grand Awards: exact ties across sections are flagged (both listed), never broken by group number', () => {
  const a = '2241-01-g4', b = '2241-02-g4' // same group number, different sections
  const d = data([...baseline(), ev('tue-01', a, R(88)), ev('tue-02', b, R(88))])
  const cos = analyzeFestival(derive(d), d).awards.find((x) => x.key === 'campaign_of_season')!
  assert.deepEqual([...cos.winners].sort(), [a, b])
  assert.ok(cos.flags.some((f) => /Exact tie.*MKTG 2241-01.*MKTG 2241-02|Exact tie.*MKTG 2241-02.*MKTG 2241-01/.test(f)), 'labels carry the class section')
})

test('a group may win People’s Choice and all three Grand Awards', () => {
  const star = ids('fri-02')[0], others = ids('fri-02').slice(1)
  const d = data([...baseline(), ev('fri-02', star, R(99)), ev('fri-02', star, R(99))], [bal('fri-02', [star, ...others]), bal('fri-02', [star, ...others.reverse()])])
  const all = proposeAllAwards(derive(d), d)
  assert.deepEqual(all.filter((x) => x.proposal.winners[0] === star).map((x) => x.slot), [awardSlot('peoples_choice', 'fri-02'), 'festival@creative_excellence', 'festival@business_impact', 'festival@campaign_of_season'])
})

test('review flags: incomplete sessions, audience composition and rating-tendency differences', () => {
  const tue = DEMO_SESSIONS.slice(0, 2).map((s) => s.id)
  // Tuesday audiences all guests and harsh; Friday audiences from the presenting section and generous
  const guest01 = stu('MKTG 1101')[0].id, home02 = stu('MKTG 2241-02')[0].id, home01 = stu('MKTG 2241-01')[0].id
  const evs = DEMO_SESSIONS.flatMap((s) => ids(s.id).map((g) => ev(s.id, g, R(tue.includes(s.id) ? 40 : 80), tue.includes(s.id) ? guest01 : s.courseCode === 'MKTG 2241-01' ? home01 : home02)))
  const d = data(evs), fest = analyzeFestival(derive(d), d)
  assert.ok(fest.flags.some((f) => /Audience composition differs/.test(f)))
  assert.ok(fest.flags.some((f) => /rating-tendency difference/.test(f)))
  assert.equal(fest.rows.length, 14, 'flags never remove groups')
  // a session still open or not yet held → listed as incomplete, and the flag reaches every Grand Award
  const live = data(evs, [], { sessions: data().sessions.map((s) => (s.id === 'fri-02' ? { ...s, status: 'open' } : s.id === 'fri-01' ? { ...s, status: 'upcoming' } : s)) })
  assert.deepEqual(incompleteSessions(live).map((x) => [x.sessionId, x.reason]), [['fri-01', 'not yet held'], ['fri-02', 'still open']])
  assert.ok(analyzeFestival(derive(live), live).awards.every((a) => a.flags.some((f) => /Incomplete presentation session/.test(f))))
})

test('the Grand Award competition scope never depends on a subset: analyzing a filtered subset would differ, the dashboard never does', () => {
  // Display filters in the dashboard only hide rows; proposals always come from analyzeFestival over all groups.
  const evs = [...baseline(), ev('tue-01', ids('tue-01')[0], R(95)), ev('fri-02', ids('fri-02')[1], R(90))]
  const d = data(evs), full = analyzeFestival(derive(d), d)
  const onlyFriday = analyzeGrand(full.rows.filter((r) => r.sessionId.startsWith('fri')).map((r) => ({ groupId: r.groupId, sessionId: r.sessionId })), derive(d).evals)
  assert.notDeepEqual(onlyFriday.awards[2].winners, full.awards[2].winners)
  assert.deepEqual(full.awards[2].winners, [ids('tue-01')[0]])
})

// ------------------------------------------------------------------------------------------------ exports
test('exports: 08_Awards has exactly seven rows (4 SESSION + 3 FESTIVAL); 10_Grand_Award_Leaderboard has all 14 groups', () => {
  const d0 = data(baseline(), [bal('tue-01', ids('tue-01')), bal('tue-02', ids('tue-02'))])
  const all = proposeAllAwards(derive(d0), d0)
  const chosen = Object.fromEntries(all.map((x) => [x.slot, x.proposal.winners[0] ?? (x.meta.scope === 'SESSION' ? ids(x.proposal.sessionId!)[0] : '2241-01-g7')]))
  const pub = buildPublicAwards(d0, chosen)
  const d = { ...d0, snapshots: [{ id: 's1', approvedAt: '2026-12-11T22:00:00Z', revokedAt: null, publicPayload: pub, details: { overrides: { 'peoples_choice@fri-01': 'No ballots — instructor decision (synthetic)' } }, notes: '' }] }
  const sheets = buildSheets(d)
  assert.deepEqual(sheets.map((s) => s.name), ['01_Session_Summary', '02_Group_Scores', '03_Individual_Evaluations', '04_Ranking_Results', '05_Individual_Ballots', '06_Attendance', '07_Guest_Extra_Credit', '08_Awards', '09_Group_Membership', '10_Grand_Award_Leaderboard'])
  const aw = sheets.find((s) => s.name === '08_Awards')!
  assert.deepEqual(aw.header.slice(0, 3), ['Award', 'Award scope', 'Competition scope'])
  assert.ok(['Winning class section', 'Winning group presentation day', 'Winning group number', 'Client', 'Underlying score', 'Evaluator or ballot count', 'Approval status', 'Reveal time (ET)', 'Override reason'].every((h) => aw.header.includes(h)))
  assert.equal(aw.rows.length, 7)
  assert.deepEqual(aw.rows.map((r) => r[1]), ['SESSION', 'SESSION', 'SESSION', 'SESSION', 'FESTIVAL', 'FESTIVAL', 'FESTIVAL'])
  assert.ok(aw.rows.every((r) => r[aw.header.indexOf('Approval status')] === 'Approved'))
  assert.equal(aw.rows[2][aw.header.indexOf('Override reason')], 'No ballots — instructor decision (synthetic)')
  assert.match(String(aw.rows[4][2]), /All presenting groups, both classes, both days \(14\)/)
  const lb = sheets.find((s) => s.name === '10_Grand_Award_Leaderboard')!
  assert.equal(lb.rows.length, 14)
  assert.deepEqual(lb.rows.map((r) => r[0]).filter((c) => c === 'MKTG 2241-01').length, 6)
  assert.ok(['Creative Impact mean', 'Real-World Potential mean', 'Overall mean', 'Standard deviation', 'Median', 'Guests-only overall mean', 'Presenting-section-only overall mean'].every((h) => lb.header.includes(h)))
  assert.equal(sheets.find((s) => s.name === '04_Ranking_Results')!.rows.length, 14, 'all four session ranking reports kept')
})
