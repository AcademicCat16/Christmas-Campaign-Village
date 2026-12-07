# Test report

Run on the instructor's Windows machine, Sunday December 6, 2026 (Node 24.15, Chrome via Playwright). The same
suites (except the real-data extraction test and the private needle checks) run in GitHub Actions on every push.

## Summary

| Suite | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | clean |
| Lint | `npm run lint` | clean |
| Unit (scoring, ranking, time zones, import rules) | `npm test` | **17 / 17 passed** |
| Real data extraction (instructor machine only) | part of `npm test` | passed — counts in DATA_IMPORT.md |
| Database (embedded PostgreSQL 17, migration applied fresh) | `npm run test:db` | **15 / 15 passed** |
| Browser (Chrome, desktop + 375×812 mobile) | `npm run test:e2e` | **9 / 9 passed**, 24 screenshots |
| Publish safety (history, tracked files, `dist/`) | `npm run check:publish -- --require-dist` | passed; detector verified with planted names |

## Unit tests (`tests/unit/`)

- Questionnaire: ten questions in five categories; 0 = unanswered; only integers 1–100 valid.
- Equal-weight category and overall scores.
- Normalized Borda for ballots of 4, 3, 2 and 1 groups; own-group exclusions are not treated as last place;
  single-group ballots ignored.
- Ties flagged and sharing a rank, never broken by group number.
- Group statistics (mean, sample SD, median, min, max); guest vs presenting filters.
- Award proposals: category leaders, one group may win several awards, low-n and missing-group flags.
- Quality flags (rapid, straight-line, extreme) never remove data. Participation statuses.
- Time zone: reveal = Fri Dec 11 2026 6 PM Eastern = 23:00 UTC; Eastern ↔ UTC conversion.
- Import: name normalization, CSV parsing (quotes, commas, BOM), schedule parsing keeps sections apart, membership
  reconciliation (verified / alias / split name / conflict / missing; **no fuzzy merge**), client configuration
  (Cosetta override, 14 groups, no 2241-01 Group 5), formula-safe CSV cells.
- Real extraction: roster 28 / 28 / 30 = 86, only the six minimal fields, exact group sizes, alias reconciled into
  one record, 14 scheduled groups, seed contains Cosetta Pizzeria and closed sessions.

## Database tests (`tests/db/village.test.ts`)

Valid evaluation stored once with attendance · invalid ratings rejected · self-evaluation rejected while the same
number in the other section is allowed · duplicate from another browser rejected, same browser revises and keeps
the original timestamp · closed/paused/upcoming/wrong-session/unknown inputs rejected · scheduled sessions follow
server time · ranking requires all evaluations, rejects self-ranking and malformed ballots · instructor exception ·
anonymous and non-instructor users cannot read tables or call instructor functions · name list limited to
id/first/last for one class while a session is enterable · instructor actions audited · awards never disclosed
before the reveal or without approval, revocable only before release · rate limit · schema blocks cross-section
membership and double scheduling.

## Multi-user / performance

The concurrency test runs **50 simultaneous students** (separate connections), each submitting evaluations and a
ballot, with deliberate double-submits and duplicate “second tab” submissions. Result: no lost and no duplicated
rows; completed in ~0.35 s on the local embedded database. This measures database logic under contention, not
network latency or Supabase plan limits. No load test was run against the production Supabase project (not
authorized; it is not set up yet).

Front-end bundle (gzipped): app JS ~112 kB + CSS ~16 kB, plus fonts. The Supabase client (~58 kB) loads only in
live mode, and the Excel library (~256 kB) only when the instructor exports.

## Browser tests (`tests/e2e/run.mjs`)

1. Home: title and four entrances with statuses; upcoming session locked.
2. Festival Pass → guest welcome → village with four houses → evaluation with sliders → submit → wreath →
   refresh persistence.
3. Self-evaluation: own house view-only; same group number in the other section evaluable.
4. Ranking: locked until evaluations are done; rank with dropdowns; review; submit.
5. Keyboard: tab to a house, open with Enter, Escape closes.
6. List view and reduced motion support every function.
7. Mobile 375×812: pass, village, evaluation modal fit the screen.
8. Instructor dashboard: sessions, attendance, analytics, rankings, data quality; Excel export downloaded and
   re-opened (nine sheets in order, numeric ratings, real date cells); awards approved; public page shows only a
   countdown and no winner before the reveal; private preview; reveal moved into the past → public gifts unwrap.
9. Student guide renders all eight steps.

## Visual inspection

The pages were rendered in Chrome and the screenshots in `tests/output/e2e-chrome/` were reviewed (home, village
desktop and mobile, evaluation modal, ranking ceremony, dashboard tabs, countdown, gift reveal). Fixes made during
review: overlapping buildings and sled hill, snow drift covering façades, sign text size, toolbar clipping.
Not tested: Safari, Firefox, screen readers.

## Mission 03 additions (Dec 7, 2026)

| Suite | Result |
|---|---|
| Unit | **24 / 24** (new: rankingResults vs an independent exact-arithmetic reference, 600 random 2-, 3- and 4-group sessions × 4 views; hand-checked example) |
| Database | **28 / 28** locally (27 in CI; the private-seed test is skipped there). New: presentation-date rules (incl. midnight ET), audited override, scheduling, roster exposure by date, direct-request attacks (section-qualified self-evaluation, wrong session, non-integer / 0 / negative / 2-D ratings, injection text), guest attendance, ballot rate limit, DB ballots vs SQL Borda reference, reveal at 22:59:59 vs 23:00:00 UTC with a temporary test clock, private seed loaded twice and reconciled |
| Concurrency | 50 simultaneous synthetic students with double-submits and duplicate tabs (embedded Postgres): no loss, no duplicates |
| Browser | 17 / 17 on the demo build (CI) |
| Live build (local preview against production, read-only) | real sessions, no demo banner, all four entrances locked, locked direct navigation, sealed reveal with server countdown, email + password form; requests only to the site and Supabase |
| Production checks | see SECURITY_REVIEW.md, Mission 03 |

Not done, by design: no write tests against production (no test identities were approved), no production load
test, no real-device testing. Mobile, low graphics, reduced motion, software GL, WebGL fallback and list view are
covered by the browser suite in **simulated** Chrome environments, not on real hardware.

## Mission 04 additions (Dec 7, 2026)

| Suite | Result |
|---|---|
| Unit | **30 / 30** (new: preview backend rules for guest and presenter, self-evaluation / self-ranking, ten 1–100 integers, ballots feed the real ranking code, storage isolation and reset, no network use) |
| Database | **31 / 31** locally (new: instructor reads all four closed sessions; anonymous, non-instructor and anonymous-auth callers get nothing; previewing changes no session, attendance, evaluation, ballot, award or reveal time; closed sessions still refuse students and the instructor account) |
| Browser | see FINAL_REPORT / MISSION_04_REPORT for the run (new: preview refused without sign-in and with storage tampering; presenter walk-through of a locked village with self-restrictions, ranking, reset and exit; guest walk-through; no contamination of a real student session; Winners Reveal rehearsal publishes nothing) |

## Mission 05 additions (Dec 7, 2026)

| Suite | Result |
|---|---|
| Unit | **42 / 42** (new `tests/unit/awards.test.ts`, 12 tests: exactly 4 SESSION + 3 FESTIVAL = 7 categories, no class-level or session-level Grand Award; public payload has one People's Choice per session and three Grand Awards, winners only; People's Choice uses only its own session's ballots and groups; Borda values unchanged; own-group exclusion is not last place; missing ballots and ties flagged; all 14 groups eligible, 6 + 8, Tuesday and Friday together; repeated group numbers kept apart; Creative / Business / Overall formulas; means not sums with unequal counts; missing ≠ zero; cross-section ties flagged, not broken; one group may win four awards; incomplete-session, audience-composition and rating-tendency flags; exports: seven `08_Awards` rows and a 14-row `10_Grand_Award_Leaderboard`) |
| Database | **34 / 34** locally (new `tests/db/mission05.test.ts`: the database holds 4 sessions and 14 groups, 6 + 8; a synthetic seven-award snapshot passes the unchanged approval function, stays sealed through every public path until 6:00 PM ET Friday, is released whole and then locked; reveal time unchanged; only the instructor can approve) |
| Browser | see MISSION_05_REPORT (updated: seven sealed presents in two sections with Campaign of the Season largest; four People's Choice leaderboards and the 14-row Grand Award leaderboard with sort and diagnostic filters that do not change proposals; seven approval rows with the incomplete-session reason; ten-sheet workbook; seven-present ceremony; fictional seven-award rehearsal) |
