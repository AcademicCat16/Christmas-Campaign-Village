# Known limitations and open questions

## Open items (Mission 03, Dec 7 2026)

1. **Public sign-up — resolved (Mission 04).** The project's authoritative auth configuration (Management API, read
   with `supabase config pull --dry-run`) has `enable_signup = false`. The public `/auth/v1/settings` field
   `disable_signup` kept reporting `false`; it is not the dashboard setting. A self-registered account would have
   no access anyway (no `instructors` row; tested).
2. **Live instructor sign-in** was confirmed by the instructor personally (Mission 04 brief).
3. **Session times** are not in the schedule file: open/close by hand, or schedule ahead on the dashboard.
4. **Cosetta Pizzeria (2241-02 Group 8):** description is "Pizzeria" by instructor override; the submission on file
   describes another business.
5. **Client logos:** none bundled (permission not established). Buildings are original illustrations.
6. **Email magic links** remain technically available in Supabase's email provider (they cannot be switched off
   separately from email+password). The app never offers or uses them.
7. **Real-device testing** (Chromebooks, phones, Safari) was not done by Claude; see TEST_REPORT.md.

## Instructor preview (Mission 04)

- Preview answers are simulated in the browser tab; they are not included in dashboards or exports.
- Client names and descriptions of every session were already returned by the public `get_session_village`
  function (no student data); preview itself reads them through instructor-only RLS reads.
- Preview in the live site could not be clicked through by Claude (it requires the instructor's password); it was
  tested end-to-end on the demo build and its live data reads were tested in the database suite.

## Design limits

- **Honor-system identity.** A student can choose someone else's name the first time; the edit token stops them
  from overwriting an existing submission, and everything is audited. See SECURITY_REVIEW.md.
- **Public name list** of the classes in a session while it is open (needed for the Festival Pass).
- **Demo data is per browser.** Two people looking at the demo do not see each other's actions.
- **CI cannot run the real-data checks:** `Resources/` and `private/` never leave the instructor's machine, so CI
  runs the pattern checks only; run `npm run check:publish` locally before every push.
- **Browser coverage:** automated tests run in Chrome (desktop and a 375×812 mobile viewport). Safari and Firefox
  were not tested automatically.
- **No offline mode.** A dropped connection shows an error; drafts remain in the browser and can be resubmitted.
- **Bundle size:** the Excel library (~930 kB, ~256 kB gzipped) loads only when the instructor exports.
- **Accessibility** has been built in (keyboard paths, focus trap, labels, reduced motion, list view) and checked
  by automated keyboard tests, but not audited with a screen reader.

## Mission 05 — award structure (Dec 7, 2026)

- **Grand Awards compare different audiences.** Each Grand Award compares all 14 groups, but each group was rated
  only by the audience of its own session. The common questionnaire supports the comparison; it does not guarantee
  identical rating standards. Scores are deliberately **not** standardized (no approved method); the dashboard flags
  audience-composition (≥ 25-point guest-share gap) and rating-tendency (≥ 10-point gap in session means)
  differences for the instructor's judgment.
- **Small groups of evaluators.** A group with few evaluators can top a Grand Award on a high mean; groups under 5
  evaluators are flagged, never excluded automatically.
- **Approval timing is a judgment call.** The dashboard asks for a recorded reason to approve before all four
  sessions have concluded; it does not hard-block it (for example, if a session is cancelled). Approve on Friday
  after the last session and before 6 PM ET.
- **Server shape check is lenient (pre-existing).** `instr_approve_awards` refuses a non-object payload or a
  non-array `sessions`, but a payload with no `sessions` key passes (NULL comparison). Only the instructor can call
  it and the dashboard always builds the full seven-award payload, so this has no security effect. Making the server
  require exactly seven categories would need a small migration; it was not required and not applied.
- **Award count in public text.** The sealed page names the four sessions and "all 14 presenting groups" as fixed
  text (they match production); the released ceremony is driven entirely by the approved payload.
