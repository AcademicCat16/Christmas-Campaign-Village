# Privacy review

## Data minimization

| Data | Collected? | Where |
|---|---|---|
| Class section, first name, last name, group number | yes | `students`, `group_members` (database); `private/` (local) |
| Random internal student id (UUID) | yes | generated; replaces any university identifier |
| Evaluations (ten 1–100 ratings), ballots, entry/activity times, seconds spent | yes, in live mode | database; instructor-only |
| Grades, exam scores, attendance grades, assignment scores | **no** | never read past the four allowed columns |
| University student IDs, usernames, e-mail addresses, majors | **no** | never extracted, stored, logged or displayed |
| IP addresses, device fingerprints, analytics, cookies for tracking | **no** | not collected by the app |

## Who can see what

| Audience | Sees |
|---|---|
| Anyone with the link | session names, dates, status; presenting groups' client names and buildings; **while a session is open**, the first and last names in the classes taking part (the Festival Pass list — `list_course_students` returns only id, first and last name); after the reveal, award winners (group + client) |
| A student | their own draft and submitted answers in their own browser |
| Instructor (signed in) | everything in the dashboard and exports |
| Nobody else | raw evaluations, ballots, attendance, quality flags, scores |

The name list is the honor-system trade-off the specification asks for. It is limited to the session's classes,
returned only while some session is enterable, and returns no group, status or other field.

## Browser storage

`localStorage` keys `ccv:{mode}:…` hold the chosen identity (id + display name), drafts, a copy of the student's
own submissions, a random edit token and display preferences. No other student's data, no scores of others, no
award results before release. **Change Student** clears the identity from that browser. In demo mode the
fictional database also lives in localStorage (`ccv:demo:db`).

## Source material

`Resources/` and `private/` are git-ignored. The importer opens files read-only and never runs macros. Generated
audits stay in `private/`. The confirmed name alias (a real name) lives in `private/confirmed_aliases.json`, not
in source code. Exports (`.xlsx`/`.csv`) are produced in the instructor's browser and are git-ignored by extension.

## Publish-safety check

`npm run check:publish` (also in CI with `--require-dist`) scans every tracked and untracked-unignored file, the
full git history (patches and messages) and every built file for: forbidden paths, source maps, secret keys and
non-anon JWTs, real student names (full name, and first + last within 60 characters of each other, including
alias spellings), real e-mail addresses and university IDs found in `Resources/` (held in memory only), and any
e-mail address in tracked files outside `example.*`. It prints only the file, line and kind of finding, never the
private value. It was verified by planting real names in a temporary file (detected, then removed).

On CI, where `Resources/` and `private/` do not exist, the name/ID/e-mail needles are skipped and the pattern
checks still run; the full check runs on the instructor's machine before every push.

## Retention

Recommended: after grades are final, export the workbook, then delete rows from `evaluations`, `ranking_*`,
`attendance` and `audit_events` (or the whole schema). The app has no automatic retention job.

## Production (Mission 03)

The production database holds, per student: a random id, class, first and last name, and group. No grades, exam
scores, university ids, e-mails or websites were imported (the `students` table has no such columns; verified by a
test). Names are fetched only through `list_course_students`, which returns nothing unless a session is open on its
own date. The live build contains no student names (publish check on the built files). Exports are made in the
instructor's browser and are never committed.
