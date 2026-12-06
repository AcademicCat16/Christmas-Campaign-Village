# Known limitations and open questions

## Waiting for the instructor

1. **Database not applied.** The migration and seed are ready but nothing has been written to Supabase. The
   remote database must be inspected first (see DEPLOYMENT.md, Stage 2).
2. **Live switch not made.** The public site is DEMO only.
3. **Instructor account** must be created by the instructor in the Supabase dashboard.
4. **Session times:** the schedule file has dates but no start/end times, so sessions are opened and closed by hand
   from the dashboard (scheduled opening by time is supported by the database if times are provided).
5. **Cosetta Pizzeria (2241-02 Group 8):** client set by instructor override. The submission file on hand describes
   a different business (OHSELLA), so the building shows a generic pizzeria and a placeholder description —
   please supply a one-line description.
6. **Client logos:** none bundled (permission not established). Buildings are original illustrations.
7. **Slide-deck evidence** is supporting only; some decks list first names only or no members.
8. Section 02's Blackboard export was an individual group-members file rather than the group-definitions file the
   brief mentioned; it was used as the independent check for section 02.
9. One 2241-01 submission (Group 2) has no file extension; it was read as a PowerPoint file.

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
