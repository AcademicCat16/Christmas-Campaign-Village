# Mission 02 — Visual overhaul and interaction refinement

The public site stayed in **DEMO mode** for the whole mission: fictional students and businesses only. No production
database migration was applied, no real evaluation session was opened, and no real data was imported. The Thanksgiving
project was not touched. Questions, scoring formulas (including the Borda ranking) and privacy checks are unchanged.

Rollback point: git tag **`mission-01-rollback`** (pushed to GitHub). `git checkout mission-01-rollback` restores
the site as it was before this mission.

Screenshots are written locally to `tests/output/` (git-ignored). The e2e suite regenerates them with
`npm run build && npm run test:e2e`; `tests/output/mission02/` holds the full QA set listed below.

## 1. Implemented

| # | Requirement | What was done | Evidence (tests/output/mission02/) |
|---|---|---|---|
| 1 | Rollback checkpoint | Tag `mission-01-rollback` created and pushed before any change | — |
| 2 | Terminology | "Christmas Gift Reveal" → **Winners Reveal** (page, route title, buttons, docs, README). New wording: *Audience Choice Voting · Award Reveal*, *Discover the Winners*, *The results are being finalized.* No gift or prize wording; an e2e test scans the pages for it | `03-winners-reveal-sealed.png` |
| 3 | Default demo scenario | Both Tuesday villages open; both Friday villages **locked**: grayed gate art, large lock, "Opens Friday, Dec 11", disabled button with an accessible "locked" label | `01-home.png`, `home-*.png` |
| 4 | Instructor Friday scenario | Private dashboard card "Demo scenario" → Tuesday / Friday buttons. Friday closes Tuesday and opens Friday; the choice persists and is audited | `22-home-friday-scenario.png` |
| 5 | Server-side locking | A locked village refuses direct navigation (`#/village/fri-01` shows a lock screen, no Festival Pass) **and** refuses entry, evaluations and rankings called directly (unit tests; the live SQL functions already enforce this, see `tests/db`) | `02-locked-direct-navigation.png`, `locked-village-direct.png` |
| 6 | Home page | Title typography kept. The single arch was replaced by four distinct illustrated gates (stone arch with wreath and lanterns; wrought-iron gate with evergreen pillars; timber lychgate; brick pillars with lamp globes and ribbon). All gates have garlands, warm light and falling snow (paused for reduced motion). Headings no longer break awkwardly: day and course code sit on separate lines and the hero text is balanced | `home-desktop/laptop/tablet/phone.png` |
| 7 | Confirmation modal | Rebuilt as six regions in normal flow (heading, illustration, group/client, description, confirmation, return button). No absolutely positioned text. Tested at desktop, laptop, tablet, phone and 200 % text. The demo version says plainly that **nothing was sent to a server** | `09-confirmation-*.png` |
| 8 | 3-D village | Three.js (lazy-loaded chunk). 14 distinct procedural buildings, one per client category (café, cycling studio, tea cottage, bakery, boutique, market barn, Victorian gift shop, Georgian clinic, brick grocer, clapboard inn, Tudor kitchen, alpine chalet, stepped-gable record shop, Italian pizzeria with oven). Cosetta Pizzeria (MKTG 2241-02 G8) uses the pizzeria and is described only as "Pizzeria". Reference images were used for mood only; no image was copied, and all textures are drawn in code | `village-*-default.png`, `*-zoom.png` |
| 9 | Wider world | Central tree on a plaza; cobbled paths; skating pond; hills; instanced swaying forest; lamps; benches; fences; sledding hill; background cottages and a chapel; wooden diorama base | `village-*-rot*.png` |
| 10 | 360° camera | True orbit (OrbitControls): toolbar rotate ±45°, mouse/touch drag, scroll/pinch zoom, pan (right-drag, two fingers, toolbar), reset, fit, fullscreen, arrow and +/- keys. Polar limits 18°–76°; the camera never goes below ground. Labels always face the camera and no longer overlap (nearer labels keep their place; others lift or slide aside) | `10-camera-rotated-45.png`, `11-camera-rotated-180.png` |
| 11 | Animation | Snow at three depths, chimney smoke, twinkling lights, sledders, walkers with dogs, skaters, carolers, snowman, Santa's sleigh and reindeer, swaying evergreens. Paused while any dialog is open, in list view and when the tab is hidden. Off under reduced motion. No audio | `05-village-3d.png` |
| 12 | Lighting | Moonlit hemisphere and sun, warm door and lamp lights, glowing windows, tone mapping. The scene is bright enough to read | all village shots |
| 13 | Interaction | Hover/focus glow and halo; a short "welcome" camera move before the dialog opens; a done wreath plus check sprite; the student's own group is marked "Your team" and stays view-only. Clicking either the label or the building geometry works after rotation | `08-completed-building.png`, `12-three-group-village-done.png` |
| 14 | Tree and ranking | The tree opens the ranking. Presents are now tartan, striped or dotted paper with satin ribbons, bows and shading. Drag-and-drop, tap-to-place and the Rank menus all still work. Scoring is unchanged | `13-ranking-modal.png`, `14-ranking-filled.png` |
| 15 | Winners Reveal page | Before release: countdown plus four sealed presents (wax seals) labelled People's Choice, Creative Excellence, Business Impact and Campaign of the Season. No winner data is in the page; it comes from the server only after instructor approval **and** the reveal time (Fri Dec 11 2026, 6 PM ET). After release: each present opens with a lid-off animation (instant under reduced motion) | `reveal-sealed-*.png`, `31-…`, `32-…`, `33-winners-reveal-open.png` |
| 16 | Performance and fallback | Instancing (forest, ornaments, lights); geometry merged per material; low-graphics setting (HD/LO toggle, auto-drop when frames exceed 36 ms); list view; render on demand when idle. If WebGL is missing or the context is lost, the existing 2-D village loads automatically with every feature | `16-low-graphics.png`, `20-webgl-fallback.png`, `21-list-view.png` |
| 17 | Tests and deployment | See below | `performance.json` |

### Tests (all passing)

* `npm run typecheck`, `npm run lint`: clean.
* `npm test`: 20 unit tests. New file `tests/unit/locking.test.ts`: the default scenario; a locked Friday village rejecting entry, evaluations and rankings called directly (nothing stored, rejection audited); and the instructor's Friday scenario.
* `npm run test:db`: 15 SQL tests, including the live-database rejection of upcoming and closed sessions.
* `npm run test:e2e`: 17 browser tests, including the new ones for:
  * Tuesday/Friday locking and locked direct navigation;
  * Winners Reveal wording;
  * the six-region confirmation layout (five viewport/text sizes);
  * camera rotation, drag, zoom, pan, reset and fit;
  * house and tree selection after rotation (label and 3-D geometry);
  * keyboard;
  * mobile touch;
  * the WebGL fallback, low graphics and reduced motion;
  * list-view evaluation and submission;
  * the Friday scenario across all four villages;
  * **no production data touched**: the run fails if any request leaves the local demo server.
* `npm run check:publish`: no private material in the repository history, the tracked files or the built site.

### Measurements (1440×900, Chrome, RTX-class GPU, `vite preview` on localhost)

| Metric | High | Low |
|---|---|---|
| Scene build time | 0.35–1.3 s | 0.34–0.65 s |
| Frame rate | 75 fps (display-capped), 13.3 ms | 75 fps |
| Draw calls / triangles | 710–890 / 360–410 k | 410–445 / 170–180 k |
| JS heap after load | 33–65 MB | 39–60 MB |

* Navigation to a ready 3-D village with a cold cache took about 1.0 s on localhost and about 1.4 s on simulated 4G.
* Download sizes, gzipped: app 114 kB; 3-D chunk 179 kB, loaded only when a village opens; CSS 17 kB; fonts about 23–64 kB each.
* The Excel library (249 kB) loads only for the instructor export.
* Full numbers are in `tests/output/mission02/performance.json`.

## 2. Proposed, not implemented

* Render the small 2-D `MiniHouse` thumbnails in modals and ranking cards from the 3-D models, so they match exactly.
* Merge the figures (people, animals) into fewer draw calls. On high quality they account for most of the ~800 calls. Older laptops already drop to Low automatically.
* Measure on a real low-end Chromebook and on a phone. The figures above come from one fast desktop GPU; headless phone emulation does not throttle the GPU.
* Optional preset camera tours ("visit each house").
