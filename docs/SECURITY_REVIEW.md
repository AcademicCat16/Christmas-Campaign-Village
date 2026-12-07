# Security review

## Threat model

Classroom use: ~90 students on a shared campus network, identity by honor system. The realistic risks are a
student submitting as someone else, a student overwriting another's answers, scripted spam, peeking at results
before the reveal, and leaking the roster or keys. Not in scope: defending against a determined attacker with
the instructor's password.

## Controls

| Risk | Control | Verified by |
|---|---|---|
| Reading raw data with the public key | RLS on every table; `anon`/`authenticated` have no table grants; instructor reads need `is_instructor()` (signed-in, not anonymous, listed by `user_id`) | db test “anonymous and non-instructor users cannot read raw data…” |
| Calling instructor functions | every `instr_*` function starts with `_require_instructor()`; internal helpers revoked from `public`, `anon`, `authenticated` | same test |
| Invalid answers | server validates ten integers 1–100, session status, student, group eligibility | db tests “invalid ratings…”, “closed, paused, upcoming…” |
| Evaluating one's own group | `_eligible_groups` excludes the student's group; composite ids prevent cross-section confusion | db test “self-evaluation is rejected…”, browser test |
| Overwriting someone else's answers | revisions require the same browser's edit token (server stores SHA-256 only) | db test “duplicate from another browser…” |
| Ranking without evaluating | `submit_ranking` checks completed evaluations or a recorded instructor exception | db tests on ranking |
| Spam / scripts | per-student rate limit (`max_writes_per_hour`, 120), advisory locks, unique constraints | db tests “rate limit…”, “concurrency: 50 simultaneous students…” |
| Early disclosure of awards | `get_award_reveal()` checks approval **and** database `now() >= reveal_at`; public bundle contains no results; locks after release | db test “awards: never disclosed before reveal…”, browser test |
| Tampering with results after release | approve/revoke/set-reveal return `already_released` after the reveal | db test |
| SQL injection | only parameterized RPC calls; functions use typed parameters and fixed `search_path` | code review |
| XSS | React escapes all text; no `dangerouslySetInnerHTML` with data | code review |
| Spreadsheet formula injection in exports | text cells starting with `= + - @ tab CR` are prefixed with `'` | unit test |
| Secret leakage | only the publishable key is ever used in the browser; `.env*` ignored; publish check scans for secret keys and non-anon JWTs | `check:publish` |
| Instructor credentials | Supabase e-mail + password; password set by the instructor in the dashboard; never in code, docs, chat or localStorage (Supabase keeps only its session token) | review |
| Audit trail | `audit_events` records entries, submissions, rejections and every instructor action | db test “instructor session controls are audited” |

## Residual risks (accepted or for the instructor)

- **Honor-system identity:** anyone in the room can choose another student's name the first time. Mitigations:
  the edit token prevents overwriting an existing submission; attendance and quality flags are visible; the
  instructor can follow up. Real authentication for students was out of scope by design.
- **Public name list while a session is open** (first + last name of the classes taking part).
- **Supabase sign-ups:** disable public e-mail sign-ups in the dashboard (Stage 2 of DEPLOYMENT.md). Even if
  enabled, a new account is not an instructor without an `instructors` row.
- **Rate limit is per student, not per IP**, so one person could spread writes over many names; each would still
  be limited and audited.
- `npm audit --omit=dev` (Dec 6, 2026): 7 moderate advisories, all transitive dependencies of ExcelJS (`glob`,
  `uuid` and their parents). The affected code paths (file-system globbing; `uuid` v3/v5/v6 with a caller buffer)
  are not used when ExcelJS writes a workbook in the instructor's browser, and the only offered fix is a breaking
  downgrade. ExcelJS loads only in the instructor dashboard. Review again before going live.

## Mission 03 production review (Dec 7, 2026)

Verified against the **production** project (read-only queries and anonymous requests with the publishable key):

| Check | Result |
|---|---|
| RLS on every public table | 16 / 16 tables, one `instructor_read` select policy each |
| Table privileges for `anon` / `authenticated` | no anon privileges; authenticated has SELECT only (filtered by RLS) and no write privileges |
| Anonymous REST reads of students, evaluations, attendance, sessions, settings, audit, awards, instructors | all `42501 permission denied` |
| Anonymous insert into `evaluations` | `permission denied` |
| Functions callable by `anon` | exactly the 9 student/public RPCs; `instr_*` need sign-in **and** an `instructors` row; helpers callable by nobody |
| SECURITY DEFINER functions | all pin `search_path` (`public`, or `public, extensions` for hashing) |
| Roster while all sessions are closed | `list_course_students` returns `[]` |
| Award reveal before Dec 11 23:00 UTC | `countdown`, no winner data |
| Wrong instructor password | `invalid_credentials` |
| Anonymous auth users | disabled; 0 anonymous users; phone auth off |
| `supabase db lint` | 2 cosmetic warnings (unused loop-variable declaration in two functions); no errors |
| Live build | publishable key only, no source maps, no service-role text (`scripts/check-live-env.mjs`); no student names (`check:publish`) |

New server rules (migration `20261207000001`): sessions open/pause/schedule only on their own ET date; audited
override with a reason; sessions left open close at midnight; ballot writes count toward the per-student rate limit.

These checks reduce risk; they do not guarantee security. The honor-system identity and the public name list
during open sessions remain as described above. Public sign-up: see KNOWN_LIMITATIONS.md item 1.

## Mission 04 — instructor preview (Dec 7, 2026)

| Threat | Control | Verified by |
|---|---|---|
| Student opens `#/preview/...` directly | page asks the server (`instr_whoami` → `is_instructor()`); denied page, no village | e2e "preview: refused without instructor sign-in" |
| Student edits localStorage / sessionStorage / flags | preview data comes only from RLS-protected tables; storage grants nothing | e2e (storage tampering), db test "anonymous visitors and signed-in non-instructors cannot read preview data" |
| Preview used to submit into a closed session | preview backend has no network writes; the server still refuses closed sessions for every caller, including the instructor account | unit "never uses the network"; db test "previewing changes nothing…" |
| Preview answers leaking into a real student session | separate namespace (`ccv:preview:`) in separate, tab-scoped storage (sessionStorage); student keys untouched; reset removes only preview keys | unit "isolation…"; e2e checks |
| Rehearsal winners published | rehearsal builds a local, fictional result; never calls approve / reveal functions | e2e "Winners Reveal rehearsal publishes nothing" |

No database migration was needed. Public sign-up: confirmed **disabled** in the authoritative auth configuration.
