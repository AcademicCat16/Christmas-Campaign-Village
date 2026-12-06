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

## Awards (per session)

| Award | Basis |
|---|---|
| People's Choice Award | highest mean normalized ranking score |
| Creative Excellence Award | highest mean **Creative Impact** score (Q1–Q2) |
| Business Impact Award | highest mean **Real-World Potential** score (Q5–Q6) |
| Campaign of the Season | highest mean overall evaluation score (Q1–Q10) |

The dashboard *proposes* winners; nothing is awarded until the instructor approves. Proposals carry flags:

- exact tie — instructor decision needed;
- no evaluations for a group, or fewer than 5 evaluators for a group;
- fewer than 5 comparative ballots (People's Choice);
- insufficient data — no winner proposed.

Choosing a winner other than the proposal requires a written reason, saved with the approval snapshot and
exported in `08_Awards`.

## Data-quality signals (never automatic exclusions)

- **Rapid**: all ten answers in under `settings.rapid_seconds` (default 25 s).
- **Straight-line**: all ten answers identical.
- **Extreme**: overall score more than 40 points from the group's mean.

## Participation status (extra credit)

- *Fully completed*: every eligible group evaluated and the ranking submitted.
- *Partially completed*: some evaluations or the ranking missing.
- *Entered only*: entered the session but submitted nothing.
