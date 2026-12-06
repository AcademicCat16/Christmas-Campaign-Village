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
