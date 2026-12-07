# Final report

## Current status — Mission 03 (Monday, December 7, 2026)

- **Site:** https://academiccat16.github.io/Christmas-Campaign-Village/ — **LIVE mode** (real sessions and clients, no
  demo banner). All four sessions **closed**; awards **unreleased** (reveal Fri Dec 11 2026, 6:00 PM ET, only after
  instructor approval).
- **Database:** schema + Mission 03 hardening applied; roster imported and reconciled (86 · 14 groups · 58 memberships ·
  4 sessions); no responses, ballots, attendance or awards yet.
- **Instructor:** the Fairfield instructor account is linked; sign-in confirmed by the instructor; public sign-up is disabled.
- **Before class:** follow [docs/CLASS_DAY_CHECKLIST.md](docs/CLASS_DAY_CHECKLIST.md).
- **Mission 04:** instructor-only Preview Village (all four sessions) and Winners Reveal rehearsal — see
  [docs/MISSION_04_REPORT.md](docs/MISSION_04_REPORT.md). Public sign-up confirmed disabled.
- **Mission 05:** final award structure — exactly **seven** categories: four session People's Choice Awards and
  three festival-wide Grand Awards (Creative Excellence, Business Impact, Campaign of the Season) across all 14
  groups. No database migration. See [docs/MISSION_05_REPORT.md](docs/MISSION_05_REPORT.md).
- Details: [docs/MISSION_03_REPORT.md](docs/MISSION_03_REPORT.md). Rollback tags: `mission-04-rollback`, `mission-03-rollback`, `mission-02-rollback`, `mission-01-rollback`.

The Mission 01 handoff below is kept for reference; where it says "demo only" or "not applied", Mission 03 supersedes it.

---

## Mission 01 handoff

Prepared Sunday, December 6, 2026. Labels: **COMPLETED** · **TESTED** · **DEPLOYED** · **PARTIALLY COMPLETED** ·
**BLOCKED** · **REQUIRES INSTRUCTOR APPROVAL**. Counts only; no student names appear in this repository.

## 1. Roster counts by class — COMPLETED, TESTED

| Class | Students |
|---|---|
| MKTG 1101 (guests) | 28 |
| MKTG 2241-01 | 28 |
| MKTG 2241-02 | 30 |
| **Total** | **86** |

Fields kept: section, first name, last name, group; random internal ids. No grades, IDs, e-mails or majors.

## 2. Group counts by class and session — COMPLETED, TESTED

| Session | Date | Groups (presentation order) |
|---|---|---|
| tue-01 · 2241-01 | Tue Dec 8 | G4 Saugatuck Sweets, G3 The Whale Tea, G6 Wendy & June — **3** |
| fri-01 · 2241-01 | Fri Dec 11 | G1 Joe Joe Coffee & Acai, G2 R1DE, G7 Candlewood Market — **3** |
| tue-02 · 2241-02 | Tue Dec 8 | G4 Reef Shack, G1 Hope & Joy, G2 NicholsMD of Fairfield, G5 Clean Slate — **4** |
| fri-02 · 2241-02 | Fri Dec 11 | G3 The Corner Market, G6 Mecha Noodle Bar, G7 Vinyl Street, G8 Cosetta Pizzeria — **4** |

2241-01: 6 groups (no Group 5, none created). 2241-02: 8 groups. 14 in total, each scheduled exactly once.

## 3. Membership counts for every group — COMPLETED, TESTED

| 2241-01 | G1 4 · G2 4 · G3 5 · G4 5 · G6 5 · G7 5 (28) |
|---|---|
| **2241-02** | **G1 4 · G2 4 · G3 4 · G4 4 · G5 4 · G6 3 · G7 3 · G8 4 (30)** |

## 4. Blackboard cross-validation — COMPLETED, TESTED

Both sections had a Blackboard group-members export, so membership is **independently verified for both
sections**: 56 verified across sources, 2 reconciled by name (see 6), 0 conflicts, 0 names only in Blackboard.
Note: for 2241-02 the file was an individual group-members export rather than the group-definitions file the
brief mentioned.

## 5. Presentation-slide cross-validation — COMPLETED (supporting evidence only)

58 students checked against their group's submission: 18 listed by full name, 4 by first name + initial,
9 by first name only, 2 by last name only, 4 not listed, 21 in documents with no member list. **0** students
appear in a different group's document. No membership was changed on slide evidence.

## 6. Name aliases and reconciliations — COMPLETED, TESTED

2 reconciliations, roster spelling kept in both: in 2241-01, 1 instructor-confirmed first-name alias (stored in
git-ignored `private/confirmed_aliases.json`); in 2241-02, 1 identical full name split differently between first
and last name. No fuzzy matching is used.

## 7. Unresolved membership discrepancies — none

0 conflicts. Nothing requires a membership decision.

## 8. Client information and overrides — COMPLETED; one item REQUIRES INSTRUCTOR APPROVAL

14 clients with category and a factual one-line description from the groups' submissions
(`private/client_information_audit.csv`). Override: **2241-02 Group 8 = Cosetta Pizzeria** (schedule says
“Cosetta”; the file on hand describes OHSELLA) — a description is still needed. No logos used.

## 9. Visual features — COMPLETED, visually inspected in Chrome

Four illuminated entrances; animated 2.5D isometric villages (night sky, moon and stars, canvas snowfall,
snow-covered ground, evergreens, lamps, fences, presents, walking villagers, a dog, sledders, Santa); 14 distinct
building styles with lit windows, twinkling lights, icicles, chimneys and hanging client signs; a great Christmas
tree as the ranking station; pan, wheel/pinch zoom, fit, reset and fullscreen; wreaths on evaluated buildings;
celebrations; present-size ranking; gift-unwrapping reveal; pause animation, reduced motion and list view;
responsive mobile layout.

## 10. Evaluation workflow — COMPLETED, TESTED

Festival Pass (class → name, guest notice), ten questions in five categories, 0 = unanswered, 1–100 valid,
review page, submit, same-browser revision, own-group block, server validation.

## 11. Ranking calculation — COMPLETED, TESTED

Normalized Borda `(m−r)/(m−1)×100`, single-group ballots excluded, exact ties flagged, audience and full-ballot
filters, prerequisite of all evaluations with instructor exceptions.

## 12. Instructor dashboard — COMPLETED, TESTED (demo); live sign-in REQUIRES INSTRUCTOR APPROVAL

Sections A–H, Excel workbook with ten named sheets (nine before Mission 05) and per-sheet CSV, award proposals with flags, approval with
override reasons, private preview, revoke, reveal-time control. Live mode needs the database and instructor
account (21).

## 13. Guest participation tracking — COMPLETED, TESTED

Guests are detected by class vs session; attendance, completed evaluations, ranking and participation status
appear in dashboard B and sheets `06_Attendance` and `07_Guest_Extra_Credit`.

## 14. Award reveal — COMPLETED, TESTED; approval REQUIRES INSTRUCTOR APPROVAL

Default Fri Dec 11, 2026, 6:00 PM ET (23:00 UTC). Server-enforced: winners only with an approved snapshot **and**
database time ≥ reveal time; locked after release.

## 15. Supabase configuration — PARTIALLY COMPLETED; BLOCKED on instructor approval

Migration (tables, RLS, RPCs) and the production seed (all sessions closed) are prepared and tested locally.
**Nothing has been applied to the Supabase project.** The project responds (HTTP 401 without a key, as expected),
but no Supabase CLI login or key is on this machine, so the required read-only inspection of the existing
database could not be done. Steps: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) Stage 2.

## 16. Security test results — TESTED

15/15 database tests: RLS and grants, instructor-only functions, validation, self-evaluation, edit tokens,
rate limit, award disclosure, audit. Publish-safety check passed on history, tracked files and build. See
[docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md).

## 17. Browser test results — TESTED

9/9 in Chrome (desktop + 375×812 mobile), 24 screenshots reviewed. Safari/Firefox not tested.

## 18. Performance test results — TESTED (locally)

50 simultaneous students with double and multi-tab submissions: no lost or duplicate rows, ~0.35 s on the local
embedded database. Not load-tested against production (not authorized; not set up). App JS ~112 kB gzipped.

## 19. GitHub deployment — see below

**DEPLOYED (demo), verified.** Pushed to `main` of AcademicCat16/Christmas-Campaign-Village (normal push to the
empty repository, no force). GitHub Pages is set to build from Actions. The first workflow run passed every gate
on GitHub's runner: typecheck, lint, unit (16 passed, 1 skipped — the real-data test, which cannot run without
`Resources/`), database 15/15, build, publish check, browser 9/9, deploy. The published URL was then fetched
(HTTP 200, DEMO banner in the bundle, no source map served) and rendered in a browser: home page and a village
displayed correctly with no console errors.

Note: GitHub warns that the v4 actions run on a deprecated Node 20 runtime; they still work. Update the action
versions when convenient.

## 20. Published URL

https://academiccat16.github.io/Christmas-Campaign-Village/ (DEMO mode)

## 21. Remaining instructor actions — REQUIRES INSTRUCTOR APPROVAL

1. Review the private audits in `private/` (especially `unresolved_information.md`).
2. Provide Cosetta Pizzeria's one-line description (or approve the placeholder).
3. Inspect the Supabase database read-only (SQL in DEPLOYMENT.md) and approve applying the migration.
4. Approve and run `private/seed_production.sql`.
5. Create your instructor account in the Supabase dashboard and link it; disable public sign-ups.
6. Approve the live switch (three repository variables).
7. During the event: open/close sessions, approve the awards before Friday 6 PM ET.

## 22. Known limitations

See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md): honor-system identity, public name list while a
session is open, demo data per browser, no Safari/Firefox or screen-reader testing, ExcelJS advisories.

## 23. Recommended next steps

1. Click through the demo (student flow on a phone, then `#/instructor`) and send feedback on look and wording.
2. Complete Stage 2 together (inspection → migration → seed → instructor account), then a private live rehearsal
   with two or three test entries that are deleted afterwards.
3. Switch to live by Monday, Dec 7, leaving all sessions closed until Tuesday's class.
4. After grades are final, export and then delete response data; close or unpublish the site.
