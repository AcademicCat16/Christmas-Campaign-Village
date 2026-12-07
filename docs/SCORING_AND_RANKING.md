# Scoring, ranking and awards

All calculations are pure functions in `src/lib/scoring.ts`, computed at full precision and rounded only for
display. Unit tests: `tests/unit/scoring.test.ts`.

## Evaluation scores

- **Category score** of one evaluation = mean of its two questions (Q1–Q2, Q3–Q4, Q5–Q6, Q7–Q8, Q9–Q10).
- **Overall score** of one evaluation = mean of all ten answers.
- **Group statistics** = mean, sample standard deviation (n−1), median, min, max and n over that group's evaluations.
- Filters: all evaluators · presenting section only (same section as the session) · guests only.

## Ranking (normalized Borda)

Each ballot ranks the groups that student was eligible to rank (all presenting groups except their own), 1 = best.
Because ballots can differ in length (presenters skip their own group), each rank is normalized:

```
normalized score = (m − r) / (m − 1) × 100        m = groups on that ballot, r = rank given (1 = best)
```

1st place is always 100 and last place is always 0, whatever the ballot length. Ballots with only one group
(m = 1) carry no comparison and are excluded. For each group the dashboard shows eligible ballots, first-place
votes and share, mean normalized score, mean raw rank, final position and a tie flag. Final positions use the mean
normalized score; values equal within 1e−9 are reported as an **exact tie** and share a position.
Ballot filters: all · presenting section · guests · full-length ballots only.

## Prerequisite for ranking

The ranking ceremony opens only after the student has evaluated **every** eligible group in that session. The
server checks this again in `submit_ranking`. The instructor can grant an individual exception (recorded and
exported as “Used instructor exception”).

## Awards — exactly seven categories (Mission 05)

**Session level — four People's Choice Awards** (Tuesday 2241-01, Tuesday 2241-02, Friday 2241-01, Friday 2241-02).
Each uses only the ranking ballots submitted in that session, and only the groups presenting in that session are
eligible. Score: normalized Borda, (m − r)/(m − 1) × 100, averaged over the valid ballots on which the group was
eligible; the highest mean is the proposed winner. Ranking scores are never combined across sessions. Eligible
ballot counts, first-place votes and percentages, guest-only, presenting-section-only and full-ballot-only results
and tie detection are unchanged.

**Festival level — three Grand Awards**, one competition of all 14 presenting groups (six MKTG 2241-01, eight
MKTG 2241-02; Tuesday and Friday together):

| Grand Award | Group-level criterion |
|---|---|
| Creative Excellence Award | highest mean **Creative Impact** = (Q1 + Q2) / 2 |
| Business Impact Award | highest mean **Real-World Potential** = (Q5 + Q6) / 2 — the audience's view of practicality and potential to help the client; *not* evidence of actual causal business impact |
| Campaign of the Season | highest mean overall evaluation score = mean of Q1–Q10 (the top evaluation-based honor) |

Each group's mean uses its valid submitted evaluations only. Scores are never summed across evaluators (a larger
audience is no advantage), missing evaluations are never zero (a group with none cannot win and is flagged),
ratings are never trimmed, and there is no standardization by session or other statistical adjustment. Groups are
identified by section-qualified ids (`2241-01-g4` ≠ `2241-02-g4`), so repeated group numbers never merge. A group
may win several awards, including People's Choice and Grand Awards; there is no cap and no redistribution.

**Comparability.** The Grand Awards compare groups evaluated by different audiences. The common questionnaire
supports the comparison but does not guarantee identical rating standards across sessions. The dashboard therefore
shows, per session, the number of evaluations, the guest share and the mean overall rating, and flags:

- missing evaluations and very small evaluator counts (< 5);
- incomplete sessions (still open, not yet held, or closed with no evaluations);
- exact ties (never broken by group number);
- audience-composition differences (guest share differs by ≥ 25 percentage points between sessions);
- possible rating-tendency differences (session mean overall rating differs by ≥ 10 points).

These flags inform the instructor's review; they never change a score or remove a group.

**Approval.** The dashboard only *proposes*. All seven categories need an instructor decision — a winner, or "No
award" with a reason (published as not presented, never silently omitted). A choice that differs from a unique
proposal (an override or tie resolution) needs a written reason. Approving before all four sessions have concluded
needs a recorded reason too. Reasons are saved in the snapshot and exported in `08_Awards`.

## Data-quality signals (never automatic exclusions)

- **Rapid**: all ten answers in under `settings.rapid_seconds` (default 25 s).
- **Straight-line**: all ten answers identical.
- **Extreme**: overall score more than 40 points from the group's mean.

## Participation status (extra credit)

- *Fully completed*: every eligible group evaluated and the ranking submitted.
- *Partially completed*: some evaluations or the ranking missing.
- *Entered only*: entered the session but submitted nothing.
