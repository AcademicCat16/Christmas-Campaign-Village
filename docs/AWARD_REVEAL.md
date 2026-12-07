# Award reveal

**Default reveal: Friday, December 11, 2026, 6:00 PM Eastern (EST) = 2026-12-11T23:00:00Z.**
Stored in `settings.reveal_at`; the instructor may change it before the reveal (entered in Eastern Time and
converted with the America/New_York rules, tested across the DST boundary).

## What decides when winners become visible

Winners are returned by the server only when **both** are true:

1. an approved, non-revoked award snapshot exists, and
2. the database clock `now()` is at or after `settings.reveal_at`.

This is checked inside `get_award_reveal()` in PostgreSQL. The browser's clock is irrelevant: changing the
computer's time only changes the countdown, not what the server sends.

## What is public, and when

| Before the reveal | After the reveal |
|---|---|
| reveal time, countdown, “the elves are preparing” | seven awards: each session's People's Choice and the three Grand Awards — award title, winning class section, presentation day, group number, client, building style |
| **no** winner, group, score or ranking anywhere in JS, JSON, HTML, API responses or browser storage | still no scores, evaluator names or ballots |

The public site bundle is static and contains no results at all; results exist only in the database. The approved
snapshot stores only the public payload. Scores stay instructor-only.

## Ceremony

`#/awards` shows a countdown with **seven** sealed award presents in two sections, then the same layout with the
winners:

1. **People's Choice Awards** — four presents labeled Tuesday — MKTG 2241-01, Tuesday — MKTG 2241-02,
   Friday — MKTG 2241-01, Friday — MKTG 2241-02 (the audience-selected session winners).
2. **The Grand Awards** — three larger presents: Creative Excellence Award, Business Impact Award and, largest
   and glowing, Campaign of the Season. The page explains that they span both classes and all 14 presenting groups.

Each present is unwrapped on click, with confetti unless reduced motion is on. Grand Award cards show the winner's
class section and day, because group numbers repeat across sections. The awards are described as recognition
honors only. All seven are released together. The instructor can preview the approved ceremony privately from the
dashboard, and rehearse it with fictional winners in Instructor Preview.

The public payload (version 2) is `{ version: 2, sessions: [ { …, awards: [People's Choice] } ×4 ], grand: [ ×3 ] }`.
It is built in the instructor's browser and stored by the unchanged `instr_approve_awards`; no migration was needed.

## Locks

After the reveal time, `instr_approve_awards`, `instr_revoke_awards` and `instr_set_reveal_at` return
`already_released`, so published results cannot be silently changed.

## Tests

`tests/db/village.test.ts` — “awards disclosure”: before approval nothing; approved but before the reveal nothing;
approved and after the reveal winners only; revoked nothing. `tests/db/mission05.test.ts` approves a synthetic seven-award
snapshot and checks it stays sealed until 6:00 PM ET Friday and is then released whole. The browser tests check the
seven sealed presents, the two-section ceremony and the public page before and after approval and the reveal time.
