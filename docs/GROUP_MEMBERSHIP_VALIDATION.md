# Group membership validation

Group membership decides which building a student may **not** evaluate (their own) and who counts as a presenter.
It is validated before anything is seeded.

## Rules

1. **Primary source:** the grade sheet (section, group, first, last).
2. **Independent check:** each section's Blackboard group-members export.
3. **Supporting evidence only:** names printed in the group's slide deck. A deck never removes or moves a student.
4. Matching is **exact after normalization** (case, accents, spacing, punctuation). There is **no fuzzy matching**.
   Two different spellings are merged only when the pair is listed in `private/confirmed_aliases.json`.
5. One extra exact rule: if the *whole* normalized full name is identical and unique in the section but split
   differently between first and last name (e.g. “Mary” + “Ann Frost” vs “Mary Ann” + “Frost”), the records match.
6. Group numbers are compared inside a section only. Group 4 of 2241-01 and Group 4 of 2241-02 are different
   groups (`2241-01-g4`, `2241-02-g4`).

## Statuses

| Status | Meaning | Seeded? |
|---|---|---|
| `VERIFIED_ACROSS_SOURCES` | same group in grade sheet and Blackboard | yes |
| `NAME_ALIAS_RECONCILED` | confirmed alias or exact split-name match, same group | yes, roster spelling kept |
| `PRIMARY_SOURCE_ONLY` | no Blackboard export for that section | yes, flagged |
| `CONFLICT_REQUIRES_REVIEW` | different group, or missing from Blackboard | **no group** until the instructor decides |

## Current result

56 verified, 2 reconciled, 0 conflicts, 0 Blackboard-only names. Details per student are in
`private/group_membership_audit.csv`; per group in `private/group_membership_summary.csv`. The instructor
dashboard's sheet `09_Group_Membership` exports the validated membership.

## Tests

`tests/unit/import.test.ts` covers verified, alias, split-name, conflict and missing cases with fictional names,
proves that a near-miss spelling is **not** merged without a confirmed alias, and (on the instructor's machine)
re-runs the real import and checks every count above.
