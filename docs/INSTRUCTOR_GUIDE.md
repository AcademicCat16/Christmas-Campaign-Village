# Instructor guide

## Signing in

Open `#/instructor`. In **live** mode, sign in with the e-mail and password of your Supabase instructor account
(e-mail + password only — no magic links). Your password is never stored by this app, in GitHub or in the browser's
localStorage; Supabase keeps the session token. In **demo** mode, use **Enter the demo dashboard**.

### The instructor account

Done on Dec 7, 2026: your Fairfield account exists (auto-confirmed) and is linked as an instructor. Public sign-up
should stay **off** (Authentication → Sign In / Providers → “Allow new users to sign up” → off → Save). To add
another instructor later, repeat these steps:

1. Supabase dashboard → Authentication → Users → **Add user** → *Create new user* with your e-mail and a password
   you choose. Tick “Auto confirm user”. Do not paste this password into chat or any file.
2. Supabase dashboard → SQL editor, run (with your own e-mail):
   ```sql
   insert into instructors (email, user_id)
   select lower(email), id from auth.users where lower(email) = lower('you@example.edu')
   on conflict (email) do update set user_id = excluded.user_id;
   ```
3. Sign in at `#/instructor`. The header shows the server time; if you are not listed, the dashboard refuses access.

## Preview (rehearse without opening anything)

- **A · Sessions → 👁 Preview Village** (one per session, next to Open / Pause / Close). Opens the real village —
  actual groups, clients, descriptions and buildings — even while the session is closed or locked. It does **not**
  change the session.
- Choose a synthetic identity: **Guest visitor** (evaluates every group) or **Presenter, Group N** (own house is
  view-only, own group is left off the ballot). No real student is selected.
- Everything works as for students: 3-D village, camera, evaluation sliders, unanswered-question check, wreaths,
  the tree ranking (drag-and-drop, tap, Rank menus) and the confirmations — which say that no real academic records
  were created. Answers live only in that browser tab (sessionStorage) and never reach the server.
- The gold **INSTRUCTOR PREVIEW** banner stays on top with **Reset Preview Progress** and **Exit Preview**.
- **F · Awards → 👁 Preview Winners Reveal**: rehearse the sealed presents, the "being finalized" message and the
  unwrapping ceremony with clearly **fictional** winners. Nothing is approved or published; the real reveal time is
  unchanged.
- Preview needs your instructor sign-in; the server checks it and only then returns the village content.

## Before a session

- **A · Sessions** — every real session starts **closed**. The server allows **Open**, **Pause** and **Schedule** only on
  the session’s own presentation date (Eastern); on any other date the dashboard refuses, and an exceptional
  override needs your confirmation and a written reason (audited, valid for that day only). A session left open
  closes itself at midnight. **Schedule…** can be set in advance (e.g. Monday for Tuesday) as long as the window is
  on the presentation date. See [CLASS_DAY_CHECKLIST.md](CLASS_DAY_CHECKLIST.md). Press **Open** when the presentations begin; **Pause**
  freezes submissions (students can still look around); **Close** ends it. A closed session that already has
  responses shows **Reopen**. A *block reason* hides a session from students with your message (empty = unblock).
- Students enter at the public URL → choose the session → Festival Pass.

## During a session

- **B · Attendance & Extra Credit** — who entered, how many of their eligible evaluations they finished, whether
  they ranked, and the participation status. Guests (other classes) are marked. **Allow ranking** lets a student
  who missed a presentation rank without evaluating every group; you give a reason, and it is exported.
- **C · Group Performance** — per-group means for every question and category, SD, median, n; filter by all /
  presenting section / guests.
- **D · Visual Analytics** — overall and category charts, question heat map, rating distribution, evaluator
  composition, completion progress, ranking score and first-place votes.
- **E · Ranking Results** — normalized Borda table with ties flagged; filters for audience and full ballots.
- **G · Data Quality** — rapid, straight-line and extreme responses. These are signals for your judgment; nothing
  is removed automatically.

## Awards

**E · Ranking Results** has **Section A**, four People's Choice leaderboards (one per session, with guest-only,
presenting-section-only and full-ballot-only views), and **Section B**, the Grand Award leaderboard of all 14 groups:
class, day, group, client, evaluator count, Creative Impact, Real-World Potential and overall means, all category
means, SD, median, guest-only and presenting-section-only means. Sort by any of the three criteria; filter by class
or session for diagnosis — filters never change the 14-group competition. Review the flags and the per-session
audience table before approving: different audiences may rate differently, and scores are not standardized.

**F · Awards** (Section C) lists exactly seven categories: four session People's Choice Awards and three
festival-wide Grand Awards, each with its proposal and flags. Every category needs a decision — a winner, or "No
award" with a reason. A choice different from a unique proposal (override or tie resolution) needs a reason, and
approving before all four sessions have concluded needs a recorded reason; the best time to approve is Friday after
the last session and before 6 PM ET. **Approve award snapshot** freezes the public payload (award,
group, client, building — no scores, no names of evaluators). **Privately preview ceremony** shows it to you only.
**Revoke approval** withdraws it. The reveal time (default **Fri Dec 11, 2026, 6:00 PM ET**) can be changed here
until the reveal happens; after the reveal, approval, revocation and time changes are locked.

## Exports

**H · Export Center** downloads `Christmas_Campaign_Village_Results.xlsx` with nine sheets:
`01_Session_Summary`, `02_Group_Scores`, `03_Individual_Evaluations`, `04_Ranking_Results`,
`05_Individual_Ballots`, `06_Attendance`, `07_Guest_Extra_Credit`, `08_Awards` (seven rows: award, SESSION/FESTIVAL scope, competition scope, winning section, day, group, client, score, count, approval status, reveal time, override reason), `09_Group_Membership`, `10_Grand_Award_Leaderboard` (all 14 groups with the Grand Award statistics) — plus a CSV of
each sheet. Times are Eastern Time, headers are frozen and filterable, and text cells are protected against
spreadsheet formula injection. These files contain student names and responses: keep them private.

## Demo controls

In demo mode, **Reset demo** restores the sample data and **Clear demo responses** empties the village. Demo data
lives only in that browser.

## Operational tasks

| Task | How |
|---|---|
| **Review the roster import** | Run `npm run import-data`; open `private/roster_audit.csv` (one row per student, source and status) and `private/unresolved_information.md`. |
| **Review membership cross-validation** | `private/group_membership_audit.csv` (per student: grade-sheet group, Blackboard group, status) and `group_membership_summary.csv` (per group). See [GROUP_MEMBERSHIP_VALIDATION.md](GROUP_MEMBERSHIP_VALIDATION.md). |
| **Resolve an identity discrepancy** | If two spellings are the same person, add the pair to `private/confirmed_aliases.json` and re-run the import. Never merge by guess; the importer has no fuzzy matching. |
| **Correct a group membership** | Fix the grade sheet (the primary source) and re-run the import; or, once live, in the Supabase SQL editor: `update group_members set group_id = '2241-02-g3' where student_id = '<uuid>';` (always the composite group id). Ids stay stable through `private/id_map.json`. |
| **Update client information** | Edit `scripts/config/clients.ts` (name, category, one-line description, building style), re-run the import, and once live `update clients set description = '…' where group_id = '2241-02-g8';`. |
| **Open / close sessions** | Dashboard A · Sessions. Real sessions start closed. |
| **Review results** | Dashboard C, D, E and G. |
| **Export grading reports** | Dashboard H · Export Center (workbook + CSVs). |
| **Approve awards** | Dashboard F; reasons required for overrides. |
| **Schedule the Friday reveal** | Dashboard F · reveal time (default Fri Dec 11, 2026, 6:00 PM ET). |
| **Restrict public access after the event** | Close all four sessions (the name list then disappears from the public API). To take the site down entirely: GitHub → Settings → Pages → *Unpublish site*, or make the repository private. To keep only the reveal, leave sessions closed. Export, then delete the response tables when grades are final (see PRIVACY_REVIEW.md). |
