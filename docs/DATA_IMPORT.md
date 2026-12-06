# Data import (private)

`npm run import-data` (`scripts/import-data.ts`) reads the instructor's files in `Resources/` and writes only to
`private/`. Both folders are git-ignored and checked by `npm run check:publish`. The importer validates the project
root with `fileURLToPath`, opens every source read-only, and never renames, moves or overwrites a source file.

## Sources and exactly what is taken

| Source | Read | Taken | Never taken |
|---|---|---|---|
| `Take-Home Exam.xlsm` (sheets MKTG1101, MKTG2241) | cell values via ExcelJS — **VBA macros are never executed** | class, first name, last name (audience roster) | every other column |
| `★2026-Fall_GradeSheet_MKTG2241.xlsx` (sheets MKTG2241-01/-02) | header row 3 checked: `Group`, `First Name`, `Last Name` | section (from sheet name), group (col C), first (col G), last (col H) | grades, exam scores, attendance grades, assignment scores, student IDs, e-mail, major, any other column |
| Blackboard `*_groupmembers.csv` (both sections) | parsed in memory | group code → number, first, last — for cross-checking only | usernames, IDs, e-mail |
| `Group Presentation Schedule.txt` | text | section, day, order, group number, short client label | — |
| Group submissions (`MKTG2241-0X/Group N (…)`, PDF/PPTX) | text only (pdf.js, zip reader) | client name, category, a factual one-line description; member names as *supporting* evidence | images, contact details |

## Outputs (all in `private/`, all git-ignored)

| File | Contents |
|---|---|
| `roster.json` | `{id, course, first, last, group, status}` for each student — nothing else |
| `id_map.json` | stable random UUID per student (so re-running the import keeps the same ids) |
| `confirmed_aliases.json` | instructor-confirmed name aliases (input; contains real names, so it is private) |
| `seed_production.sql` | courses, groups, students, members, clients, sessions (**all `closed`**), session groups |
| `roster_audit.csv`, `group_membership_audit.csv`, `group_membership_summary.csv` | per-student and per-group validation |
| `blackboard_crosscheck.csv`, `slide_crosscheck.csv`, `name_aliases.csv` | cross-source evidence |
| `session_schedule_audit.csv`, `client_information_audit.csv` | schedule and client checks |
| `unresolved_information.md` | open questions for the instructor |

The console prints counts only — never names.

## Results of the current import (counts only)

- Audience roster: MKTG 1101 28 · MKTG 2241-01 28 · MKTG 2241-02 30 — 86 students.
- Grade-sheet membership: 2241-01 28 · 2241-02 30. Status: 56 verified across sources, 2 reconciled by name
  (1 instructor-confirmed alias, 1 identical full name split differently between first and last). 0 conflicts.
- Group sizes 2241-01: G1 4, G2 4, G3 5, G4 5, G6 5, G7 5. 2241-02: G1–G5 4 each, G6 3, G7 3, G8 4.
- 14 scheduled groups: tue-01 3, tue-02 4, fri-01 3, fri-02 4.

## Re-running

The import is idempotent: ids come from `private/id_map.json`. To add a confirmed alias, add an entry to
`private/confirmed_aliases.json` — never to source code.
