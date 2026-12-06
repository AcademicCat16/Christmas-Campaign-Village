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
