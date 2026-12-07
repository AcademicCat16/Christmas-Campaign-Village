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
| reveal time, countdown, “the elves are preparing” | per session: award title, winning group (composite id), client, building style |
| **no** winner, group, score or ranking anywhere in JS, JSON, HTML, API responses or browser storage | still no scores, evaluator names or ballots |

The public site bundle is static and contains no results at all; results exist only in the database. The approved
snapshot stores only the public payload. Scores stay instructor-only.

## Ceremony

`#/awards` shows a countdown with four sealed award presents, then the four awards per session. Each award is revealed on click (or all at once),
with confetti unless reduced motion is on. The instructor can preview the same ceremony privately from the
dashboard before the reveal.

## Locks

After the reveal time, `instr_approve_awards`, `instr_revoke_awards` and `instr_set_reveal_at` return
`already_released`, so published results cannot be silently changed.

## Tests

`tests/db/village.test.ts` — “awards disclosure”: before approval nothing; approved but before the reveal nothing;
approved and after the reveal winners only; revoked nothing. The browser test “award reveal” checks the public page before and after approval and the reveal time.
