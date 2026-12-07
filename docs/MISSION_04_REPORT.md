# Mission 04 — Safe instructor preview mode

Prepared Monday, December 7, 2026. No database migration, no session opened, no schedule or reveal time changed, no
award approved, no roster or membership change, no production write of any kind. The public site stays in **Live**
mode. The Thanksgiving project was not touched. Rollback tag: **`mission-03-rollback`** (pushed before any change).

## Handoff

| Item | Status |
|---|---|
| Preview buttons | **A · Sessions**: “👁 Preview Village” beside Open / Pause / Close / Schedule for each of the four sessions. **F · Awards**: “👁 Preview Winners Reveal (fictional rehearsal)”. Clicking changes nothing on the server. |
| All four actual villages | Available while closed or locked. Content is read from the production tables (groups, clients, descriptions, logos if any, building styles, presentation order) through instructor-only RLS reads. The existing village page, 3-D renderer, animations, camera and modals are reused — no second implementation. |
| Preview identities | Synthetic: **Guest visitor** (all groups) or **Presenter, Group N** (own house view-only, own group not on the ballot). No real student is listed or impersonated. |
| Evaluation simulation | Working: ten sliders, unanswered-question check (Submit stays disabled), revisions, wreaths and progress, confirmation stating no real academic records were created. Tested. |
| Ranking simulation | Working: drag-and-drop, tap and Rank menus; same validation as the server (every eligible group once, after all evaluations, no self-ranking). Tested. |
| Banner | Gold “INSTRUCTOR PREVIEW — No real submissions are recorded.” on every preview screen, above dialogs, with **Reset Preview Progress** and **Exit Preview**. The status badge reads “Preview (real session unchanged)”. |
| Winners Reveal preview | Three rehearsal stages: sealed presents with the real countdown target; “results are being finalized”; ceremony with unwrapping and celebration using clearly **fictional** winners. Never calls approval or reveal functions. Tested. |
| Authentication and authorization | Preview requires the server to confirm the signed-in account is an instructor, and the village data itself comes only from RLS-protected reads. Tested: direct URL, storage tampering, anonymous REST reads (production: `42501` for sessions, session_groups, groups, clients), signed-in non-instructor and anonymous-auth accounts get nothing. |
| Production isolation | Preview backend has no network writes; state is in tab-scoped sessionStorage under `ccv:preview:`; student keys are untouched; reset removes only preview keys; a real student session in the same browser starts clean. Closed sessions still refuse every caller, including the instructor account. |
| Regression tests | Typecheck and lint clean. Unit **30/30**, database **31/31**, browser **20/20** locally (3 new preview walk-throughs). CI run 47775606806: build and tests passed, deployed. |
| GitHub deployment | Pushed to `main`; workflow tests the demo build, rebuilds Live, runs the key guard and publish check, deploys to Pages. Published site checked: Live mode (no demo banner), all 4 entrances locked, preview URLs show the instructor-only refusal when not signed in, Winners Reveal shows 4 sealed presents and no fictional content, only github.io and the project Supabase host contacted. |
| Production reconciliation | Before: 86 students, 14 groups, 58 memberships, 4 sessions all closed, 0 evaluations, 0 ballots, 0 attendance, 0 awards, 0 audit events, reveal 2026-12-11 23:00 UTC. After deployment: identical (86 / 14 / 58 / 4 closed / 0 / 0 / 0 / 0 / 0, reveal unchanged). No unexpected activity. |
| Public sign-up | **Disabled.** The authoritative auth configuration (`supabase config pull --dry-run`, Management API) has `enable_signup = false`. The public `/auth/v1/settings` value `disable_signup: false` was the misleading signal used in Mission 03. No sign-up was attempted and no email was sent. |

## Remaining limitations

- Claude cannot sign in as the instructor, so the live preview's data reads were verified in the database test
  suite and the live refusal paths against production; the full click-through ran on the demo build.
- Preview answers are not included in dashboards or exports (by design).
- Client names and descriptions were already public through `get_session_village`; they contain no student data.
- Auth `site_url` is still the default `http://localhost:3000`. The app does not use email links, so this has no
  effect; set it to the site address if email links are ever enabled.
