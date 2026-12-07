# Project overview

## Purpose

MKTG 2241 student groups present real-client marketing campaigns in four sessions. Classmates and guest students
(MKTG 1101 and the other 2241 section, for extra credit) evaluate every presenting group except their own, then
rank them. The results feed seven awards — one People's Choice Award per session and three Grand Awards across all 14 groups — revealed together at a scheduled time.

## Sessions

| Session id | Date | Section | Groups presenting (schedule order) |
|---|---|---|---|
| `tue-01` | Tue Dec 8, 2026 | MKTG 2241-01 | 3 groups |
| `tue-02` | Tue Dec 8, 2026 | MKTG 2241-02 | 4 groups |
| `fri-01` | Fri Dec 11, 2026 | MKTG 2241-01 | 3 groups |
| `fri-02` | Fri Dec 11, 2026 | MKTG 2241-02 | 4 groups |

14 groups in total. MKTG 2241-01 has no Group 5 and none is created. Groups are always identified by the
composite id (`2241-01-g4`, `2241-02-g4`), never by number alone. The schedule file gives no start/end times, so
sessions are opened and closed by the instructor.

## Clients

| Section | Group | Client | Building |
|---|---|---|---|
| 01 | 1 | Joe Joe Coffee & Acai | café |
| 01 | 2 | R1DE | studio |
| 01 | 3 | The Whale Tea | teahouse |
| 01 | 4 | Saugatuck Sweets | bakery |
| 01 | 6 | Wendy & June | boutique |
| 01 | 7 | Candlewood Market | market |
| 02 | 1 | Hope & Joy | Victorian shop |
| 02 | 2 | NicholsMD of Fairfield | clinic |
| 02 | 3 | The Corner Market | brick store |
| 02 | 4 | Reef Shack | inn |
| 02 | 5 | Clean Slate | Tudor |
| 02 | 6 | Mecha Noodle Bar | chalet |
| 02 | 7 | Vinyl Street | record shop |
| 02 | 8 | Cosetta Pizzeria (instructor override) | pizzeria |

Descriptions come from the groups' own submissions (see `private/client_information_audit.csv`). No client logos
are used; every building is an original illustration.

## Student flow

1. **Entrance** — choose one of the four sessions (open, upcoming, paused or closed are shown clearly).
2. **Festival Pass** — choose class, then name (honor system). Guests are told they are visiting for extra credit.
3. **Village** — one building per presenting group; the student's own group is marked and cannot be evaluated.
4. **Evaluation** — ten questions in five categories, 0–100 sliders where 0 means “not answered yet”.
5. **Ranking** — once every eligible group is evaluated, the tree sign opens the ranking ceremony.
6. **Winners Reveal** — at the reveal time, after instructor approval and server-side release, the seven awards (four People's Choice, three Grand Awards) are revealed at `#/awards`.

## Instructor flow

Sign in → dashboard sections A–H: Sessions, Attendance & Extra Credit, Group Performance, Visual Analytics,
Ranking Results, Awards, Data Quality, Export Center. Approve awards (with reasons for any override), optionally
change the reveal time, preview the ceremony privately.

## Status labels used in this project

COMPLETED · TESTED · DEPLOYED · PARTIALLY COMPLETED · BLOCKED · REQUIRES INSTRUCTOR APPROVAL — see
[FINAL_REPORT.md](../FINAL_REPORT.md).
