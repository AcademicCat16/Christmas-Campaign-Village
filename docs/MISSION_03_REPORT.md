# Mission 03 — Production activation, security verification and final rehearsal

Prepared Monday, December 7, 2026. Labels: **COMPLETED** · **TESTED LOCALLY** · **TESTED IN PRODUCTION** ·
**DEPLOYED** · **PARTIALLY COMPLETED** · **BLOCKED** · **REQUIRES INSTRUCTOR APPROVAL**.
No student names appear in this repository; counts only. The Thanksgiving project was not touched. No other
repository or Supabase project was created. The approved visual design, questions, scoring, ranking method and award
categories are unchanged.

| # | Item | Status | Evidence / notes |
|---|---|---|---|
| 1 | Rollback checkpoint | COMPLETED | Annotated tag `mission-02-rollback` (approved Mission 02, commit 4f71de4) pushed; `mission-01-rollback` kept |
| 2 | Environment inspection | COMPLETED | gh authenticated (AcademicCat16); Supabase CLI 3.5 authenticated; project `qffihkwkkyyznvdarmhq` confirmed by ref and name; no secrets requested |
| 3 | Production DB preflight | TESTED IN PRODUCTION | Read-only: no app tables, 0 auth users, no migration history; only Supabase's `rls_auto_enable` trigger. Dry run listed exactly 2 migrations; scan found no destructive statements |
| 4 | Migration plan and approval | COMPLETED | Presented and approved by the instructor before any write |
| 5 | Schema applied | TESTED IN PRODUCTION | `supabase db push` (no reset, no drops of data). Migration history: 20261206000001, 20261207000001 |
| 6 | Roster import | TESTED IN PRODUCTION | First attempt rolled back entirely (generator bug: schedule rows lacked the class code; 0 rows written, verified). Fixed, tested locally twice, then imported in one transaction |
| 7 | Final reconciliation | TESTED IN PRODUCTION | 86 students (1101 28 · 2241-01 28 · 2241-02 30); 14 groups; 58 memberships with the expected sizes; 14 clients; 4 sessions all closed; 14 schedule rows in the expected order; 0 duplicate names; 0 evaluations, ballots, attendance, award snapshots, audit events |
| 8 | Name reconciliations | COMPLETED | Two confirmed reconciliations (one nickname vs. given name in 2241-01 G7, with the roster's preferred name kept; one two-word first name split differently in 2241-02 G6). 56 verified across sources + 2 alias-reconciled. Details only in `private/` |
| 9 | Client override | TESTED IN PRODUCTION | 2241-02 G8 = Cosetta Pizzeria, description "Pizzeria" |
| 10 | Imported fields | TESTED LOCALLY | Only class, first name, last name, group, generated id. `students` has no grade/ID/email columns (test) |
| 11 | Instructor authentication | PARTIALLY COMPLETED | Account created by the instructor, confirmed, linked in `instructors`. Wrong password → `invalid_credentials` (production). Personal sign-in check: **REQUIRES INSTRUCTOR** |
| 12 | Public sign-up disabled | PARTIALLY COMPLETED | Server still reported `disable_signup: false` on Dec 7 after the change; please re-check and Save. A self-registered account still has no access (tested) |
| 13 | Anonymous auth / extra auth features | TESTED IN PRODUCTION | Anonymous sign-in off; phone off; 0 anonymous users. Magic links are not used by the app |
| 14 | Student Festival Pass (honor system) | COMPLETED | Class → name → Enter; no codes or accounts. Documented that choosing a name does not prove identity |
| 15 | Roster exposure | TESTED IN PRODUCTION | `list_course_students` returns nothing unless a session is open on its own date (production: `[]` today) |
| 16 | Session date enforcement | TESTED LOCALLY; TESTED IN PRODUCTION (read paths) | New migration: open/pause/schedule only on the session's ET date; Tuesday sessions closed on Friday; midnight auto-close; audited override with reason and confirmation. Production shows all four **upcoming/closed**. No real session was opened |
| 17 | Evaluation integrity | TESTED LOCALLY | 1–100 integers only; 0, negative, >100, non-integer, 2-D, missing, wrong session, closed, self, duplicate (other browser) rejected; one row per student/group/session; same-browser revision keeps original timestamp; 50-student concurrency |
| 18 | Self-evaluation and guests | TESTED LOCALLY | Section-qualified ids (2241-01-g4 ≠ 2241-02-g4) by direct request; guest = home class ≠ presenting class; repeat visits update one attendance row |
| 19 | Ranking | TESTED LOCALLY | (m−r)/(m−1)×100; own-group exclusion not a zero; single-group ballots ignored; matches an independent exact-arithmetic reference (600 sessions × 4 views) and a SQL reference on DB ballots |
| 20 | Dashboard and export | TESTED LOCALLY | Nine sheets unchanged and covered by existing tests; instructor reads protected by RLS (production verified). Live dashboard with real data: **REQUIRES INSTRUCTOR** sign-in |
| 21 | Awards and reveal | TESTED LOCALLY; TESTED IN PRODUCTION (countdown) | Needs approval **and** server time ≥ 2026-12-11T23:00:00Z; tested at 22:59:59 / 23:00:00 with a temporary clock in an isolated DB. Production returns `countdown` with no winners. No synthetic winners published |
| 22 | Security review | TESTED IN PRODUCTION | RLS 16/16, grants, SECURITY DEFINER + search_path, anon denials, lint; see SECURITY_REVIEW.md. Not a guarantee of security |
| 23 | GitHub Actions live build | DEPLOYED | Tests on demo build; live rebuild with variable/secret; key guard; publish check on the published build |
| 24 | Live site | DEPLOYED | See FINAL_REPORT.md for the post-deploy check |
| 25 | Documentation | COMPLETED | CLASS_DAY_CHECKLIST.md (new), STUDENT_GUIDE (8 steps + rules), DEPLOYMENT, INSTRUCTOR_GUIDE, SECURITY_REVIEW, PRIVACY_REVIEW, TEST_REPORT, KNOWN_LIMITATIONS, FINAL_REPORT |

## Changes outside the approved design (functional or security reasons only)

- **Server:** session date enforcement and audited override (security: prevents opening the wrong session).
- **Dashboard:** on a refused date, an extra confirmation plus a reason prompt (no layout change).
- **Wording:** the guest welcome and guide say participation is recorded and extra credit is the instructor's
  decision (the system awards nothing automatically).
- **Data:** Cosetta Pizzeria description set to exactly "Pizzeria" as instructed.

## Not done

- Production write tests: none (no designated test identities were approved); all write testing used synthetic data
  in an isolated embedded database.
- Production load test: none, by instruction. Real-device testing: not performed by Claude.
- No session was opened and no award was approved or released.
