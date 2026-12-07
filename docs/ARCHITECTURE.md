# Architecture

## Overview

```
Browser (GitHub Pages, static)                      Supabase (existing project, live mode only)
┌───────────────────────────────┐                   ┌──────────────────────────────────────────┐
│ React 19 + TypeScript, Vite 8 │  publishable key  │ PostgREST RPCs (SECURITY DEFINER)        │
│ hash routes                   │ ───────────────▶  │   get_public_sessions, enter_session,    │
│  #/            entrances      │                   │   submit_evaluation, submit_ranking,     │
│  #/village/:id village        │                   │   get_award_reveal, instr_* …            │
│  #/awards      winners reveal │                   │ Tables: RLS on, no anon/auth grants      │
│  #/guide       student guide  │  Supabase Auth    │ Instructor reads: RLS is_instructor()    │
│  #/instructor  dashboard      │ ◀──────────────▶  │ email + password (no magic links)        │
│ Backend interface             │                   └──────────────────────────────────────────┘
│  ├─ DemoBackend (localStorage)│
│  └─ LiveBackend (Supabase)    │
└───────────────────────────────┘
```

The app talks to one `Backend` interface (`src/lib/types.ts`). `src/config.ts` picks **demo** unless the build sets
`VITE_APP_MODE=live` together with the Supabase URL and publishable key. The demo backend (`src/backend/demoBackend.ts`)
applies the same rules as the server (eligibility, own-group block, 1–100 validation, ranking prerequisites, reveal
gating), so the demo behaves like production.

## Front end

| Area | Files |
|---|---|
| Village art | `src/village/` — isometric projection helpers (`iso.ts`), 14 building styles (`Building.tsx`), sky, ground, trees, lamps, villagers, sledders, Santa (`Scenery.tsx`), canvas snow (`Snow.tsx`), pan/zoom/pinch/fullscreen scene (`VillageScene.tsx`) |
| Modals | `src/components/` — accessible modal with focus trap, Festival Pass, festive slider, evaluation, ranking ceremony, charts |
| Pages | `src/pages/` — Home, VillagePage (scene + list view), GiftReveal, StudentGuide, Instructor |
| Logic | `src/lib/` — questions, scoring, analytics, time zones (America/New_York), Excel/CSV export, identity storage |

Animations pause with the “Pause animation” button and are off under `prefers-reduced-motion` or the in-app
“Reduced motion” toggle. A list view offers the same actions without the scene.

## Database (`supabase/migrations/20261206000001_village.sql`)

Tables: `courses`, `students`, `groups`, `group_members`, `clients`, `sessions`, `session_groups`, `settings`,
`attendance`, `evaluations`, `ranking_ballots`, `ranking_entries`, `ranking_exceptions`, `instructors`,
`award_snapshots`, `audit_events`.

- Composite foreign keys keep a member inside their own section, and a group inside its section's session.
- `evaluations` stores q1–q10 as `smallint` with `check (between 1 and 100)`; unique per (session, student, group).
- Every table has RLS on; `anon` and `authenticated` have **no** table grants. The instructor reads through the
  `instructor_read` policies (`is_instructor()` = signed-in, not anonymous, listed in `instructors` by `user_id`).
- All writes go through `SECURITY DEFINER` functions with a fixed `search_path`. Business errors come back as
  `{ok:false, error}`, so rejected attempts are still written to `audit_events`.
- Concurrency: `pg_advisory_xact_lock` per student and session; a per-student rate limit
  (`settings.max_writes_per_hour`, default 120) instead of per IP, because a classroom shares one network.
- Edit tokens: the browser keeps a random token; the server stores only its SHA-256, so revisions are accepted
  only from the browser that made the submission. A different browser gets `already_submitted` (and the attempt is
  audited), which stops one student from overwriting another student's answers by choosing their name.
- Awards: `get_award_reveal()` returns winners only when an approved, non-revoked snapshot exists **and**
  `now() >= settings.reveal_at`. Before that it returns the reveal time and nothing else.

## Build and deploy

GitHub Actions (`.github/workflows/deploy.yml`): typecheck → lint → unit → db → build → publish check → browser
tests → GitHub Pages. Source maps are off; the publish check fails the build if any map or private value appears.
