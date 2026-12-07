# Mission 05 — Final award structure: four session awards and three Grand Awards

Prepared Monday, December 7, 2026. This supersedes earlier Mission 05 drafts; none had been started (clean tree at
`e8525e5`). Rollback tag **`mission-04-rollback`** (pushed before any change). **No database migration.** No
session opened, no schedule or reveal time changed, no award approved, no roster, membership, client, question,
scoring or ranking-rule change, no production write. The public site stays in **Live** mode. The Thanksgiving
project was not touched.

## 1. Final seven-award structure

| # | Award | Scope | Competition |
|---|---|---|---|
| 1 | People's Choice Award — Tuesday, MKTG 2241-01 | SESSION | groups presenting in that session (3) |
| 2 | People's Choice Award — Tuesday, MKTG 2241-02 | SESSION | groups presenting in that session (4) |
| 3 | People's Choice Award — Friday, MKTG 2241-01 | SESSION | groups presenting in that session (3) |
| 4 | People's Choice Award — Friday, MKTG 2241-02 | SESSION | groups presenting in that session (4) |
| 5 | Creative Excellence Award | FESTIVAL | all 14 groups, both classes, both days |
| 6 | Business Impact Award | FESTIVAL | all 14 groups |
| 7 | Campaign of the Season | FESTIVAL | all 14 groups |

There are no class-level awards, no session-level Grand Awards, no cap per group and no redistribution. A group
may win several awards.

## 2. Session-level People's Choice calculation

Unchanged method, now explicitly scoped: each session's proposal uses only ballots submitted in that session and
only that session's groups. Normalized Borda (m − r)/(m − 1) × 100, averaged over valid ballots on which the group
was eligible; highest mean proposed. Never combined across sessions. Self-ranking rules (server), eligible ballot
counts, first-place votes and percentages, guest-only, presenting-section-only and full-ballot-only results and
tie detection are preserved. Flags: no ballots, fewer than 5 ballots, groups with no eligible ballots, exact ties.

## 3. Festival-wide Grand Award calculation

One leaderboard of all 14 groups (6 MKTG 2241-01, 8 MKTG 2241-02; Tuesday and Friday). Group-level means of valid
evaluations: Creative Impact (Q1 + Q2)/2, Real-World Potential (Q5 + Q6)/2, overall mean of Q1–Q10. Highest mean
proposed. Means, not sums; missing evaluations never zero; no trimming, no session standardization, no other
adjustment. Section-qualified ids keep Group 4 of 2241-01 and Group 4 of 2241-02 apart. Flags: missing
evaluations, < 5 evaluators, incomplete sessions, exact ties (never broken by group number), audience-composition
differences (≥ 25-point guest-share gap), possible rating-tendency differences (≥ 10-point gap in session mean
ratings). The Business Impact Award is described as perceived practicality and potential, not causal impact. The
dashboard and docs state that the common questionnaire supports comparison but does not guarantee identical
rating standards across sessions.

## 4. Instructor dashboard

- **E · Ranking Results — Section A:** four People's Choice leaderboards side by side in one view, each with its
  proposed winner highlighted and flags, plus guest-only, presenting-section-only and full-ballot-only tables.
- **E · Ranking Results — Section B:** Grand Award leaderboard (14 rows): class, day, group, client, evaluators,
  Creative Impact, Real-World Potential, overall, the other category means, SD, median, guest-only and
  presenting-section-only means; sort by each criterion; class and session filters for diagnosis, with a note that
  filters never change the competition; proposed winners badged; per-session audience and rating table.
- **F · Awards — Section C:** "exactly 7 award categories" in two tables (4 People's Choice, 3 Grand). Every
  category needs a decision: a winner or "No award" with a reason (published as not presented — never silently
  omitted). Overrides and tie resolutions need reasons. Approving before all four sessions conclude needs a recorded
  reason. Nothing approves automatically. Reasons, proposals, flags and the incomplete-session acknowledgement are
  stored in the snapshot details (instructor-only) and the audit log.
- **C · Group Performance:** wording updated (People's Choice within a session; Grand Awards across all groups).

## 5. Winners Reveal

Two sections, seven presents. *People's Choice Awards*: four presents labeled Tuesday — MKTG 2241-01, Tuesday —
MKTG 2241-02, Friday — MKTG 2241-01, Friday — MKTG 2241-02. *The Grand Awards*: three larger, gold-framed presents
(Creative Excellence, Business Impact, Campaign of the Season), with Campaign of the Season the largest and
glowing; the lead text explains they span both classes and all 14 groups. Same wrapped-present art, unwrapping
animation, confetti and reduced-motion handling. Grand Award cards show the winning section and day. Awards are
described as recognition honors only. Accessible names include the session for each People's Choice present.
Reveal time unchanged: Friday, December 11, 2026, 6:00 PM ET (2026-12-11T23:00:00Z); all seven release together,
server-side, without the instructor's computer.

## 6. Instructor Preview

The fictional rehearsal now shows the seven-award ceremony: four People's Choice and three Grand Awards, all
labeled "(fictional)", with one fictional group winning both a People's Choice and a Grand Award. It still never
approves, publishes, changes the reveal time or writes anything. The four Preview Village controls are unchanged.

## 7. Exports

- `08_Awards`: seven rows — award, scope (SESSION/FESTIVAL), competition scope, winning class section, presentation
  day, group number, client, underlying score, evaluator or ballot count, approval status, reveal time (ET),
  override reason, data flags.
- New `10_Grand_Award_Leaderboard`: all 14 groups with every statistic used for the Grand Awards.
- `04_Ranking_Results`: the four session reports kept, plus a "Proposed People's Choice" column.
- All other sheets (evaluations, group summaries, ballots, attendance, guest participation, membership) unchanged.
  No grading or extra-credit calculation changed. Exports remain instructor-only, built in the instructor's browser.

## 8. Database migration

**None required.** The public award snapshot is a JSON object built by the dashboard; the existing
`instr_approve_awards` accepts the version-2 shape (`sessions` + `grand`) and `get_award_reveal` keeps every
release restriction. Security unchanged. One pre-existing leniency was found and documented (a payload without a
`sessions` key is not refused); it is instructor-only and the dashboard always sends the full payload. An optional
hardening migration could require exactly seven categories — not applied, would need your approval.

## 9. Tests

Typecheck and lint clean. Publish check passed.

| Suite | Result |
|---|---|
| Unit | **42 / 42** — 12 new in `tests/unit/awards.test.ts` (structure 4 + 3 = 7, no class-level or session-level Grand Awards; payload; People’s Choice session scoping, Borda unchanged, own-group exclusion, missing ballots, ties; 14 groups 6 + 8, Tuesday + Friday, repeated numbers kept apart; the three formulas; unequal counts; missing ≠ zero; ties; multiple wins; review flags; filter independence; exports) |
| Database | **34 / 34** — 3 new in `tests/db/mission05.test.ts` (competition scope in the schema; seven-award snapshot sealed through every public path until Fri 6:00 PM ET, then released whole and locked; reveal time unchanged; instructor-only approval) |
| Browser | **20 / 20** — updated: seven sealed presents in two sections, Campaign of the Season largest; four People’s Choice leaderboards; 14-row Grand Award leaderboard, sorting, filters that leave proposals unchanged; seven approval rows plus the incomplete-session reason; ten-sheet workbook (7 award rows, 14 leaderboard rows); seven-present ceremony with section and day on the grand card; fictional seven-award rehearsal publishes nothing. All student evaluation and ranking flows unchanged. |

## 10. Production reconciliation

Read-only queries against project `qffihkwkkyyznvdarmhq`, before and after deployment — **identical**:

| | Students | Groups | Memberships | Sessions | Evaluations | Ballots | Attendance | Award snapshots | Audit events | Reveal |
|---|---|---|---|---|---|---|---|---|---|---|
| Before | 86 | 14 | 58 | 4 closed, no overrides | 0 | 0 | 0 | 0 | 0 | 2026-12-11 23:00 UTC |
| After | 86 | 14 | 58 | 4 closed, no overrides | 0 | 0 | 0 | 0 | 0 | 2026-12-11 23:00 UTC |

No real student activity exists yet, so nothing needed preserving.

## 11. Deployment

Commit `c9226be` pushed to `main` (no force-push). GitHub Actions run 47790033140: tests on the demo build, Live
rebuild, key guard and publish check, Pages deploy — **success**. Published site checked: Live mode (no demo
banner); all four entrances locked; Winners Reveal shows the countdown and **seven** sealed presents (four People’s
Choice labeled Tuesday/Friday × 2241-01/2241-02, then Creative Excellence, Business Impact and Campaign of the
Season) with no winner content; `#/preview/awards` refuses without instructor sign-in; only github.io and the
project’s Supabase host are contacted. Session states and schedules unchanged.

## 12. Remaining limitations

- Grand Awards compare groups rated by different audiences; scores are not standardized (by design) — review the
  flags and the per-session audience table.
- Very small evaluator counts are flagged, not excluded.
- Early approval is allowed with a recorded reason rather than hard-blocked (for a cancelled session).
- The server's payload-shape check is lenient (see 8).
- The sealed page uses fixed text for the four sessions and "14 presenting groups" (matches production).
- I cannot sign in as the instructor, so the live dashboard with real data was not clicked through; the same code
  was tested on the demo build and against an embedded copy of the schema.
