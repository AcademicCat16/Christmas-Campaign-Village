# Known limitations and open questions

## Open items (Mission 03, Dec 7 2026)

1. **Public sign-up** was still reported as enabled by the server after the instructor's change (checked twice, Dec 7).
   Please re-check the toggle and press **Save**. Even while enabled, a new account cannot read data or use
   instructor functions (it has no `instructors` row); this was tested.
2. **Live instructor sign-in** must be confirmed by the instructor personally (Claude never sees the password).
3. **Session times** are not in the schedule file: open/close by hand, or schedule ahead on the dashboard.
4. **Cosetta Pizzeria (2241-02 Group 8):** description is "Pizzeria" by instructor override; the submission on file
   describes another business.
5. **Client logos:** none bundled (permission not established). Buildings are original illustrations.
6. **Email magic links** remain technically available in Supabase's email provider (they cannot be switched off
   separately from email+password). The app never offers or uses them.
7. **Real-device testing** (Chromebooks, phones, Safari) was not done by Claude; see TEST_REPORT.md.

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
