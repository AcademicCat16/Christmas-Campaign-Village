# Deployment

## Where things live

| Piece | Location |
|---|---|
| Code | https://github.com/AcademicCat16/Christmas-Campaign-Village (branch `main`) |
| Public site | https://academiccat16.github.io/Christmas-Campaign-Village/ (GitHub Pages via Actions) |
| Database | Supabase project `qffihkwkkyyznvdarmhq` (https://qffihkwkkyyznvdarmhq.supabase.co) |

No other repository or Supabase project is used. The *Share your thoughts* (Thanksgiving) project, its repository,
database and site are not touched.

## Current state (Mission 03, Dec 7 2026): LIVE

- **Database.** Migrations `20261206000001_village.sql` and `20261207000001_mission03_hardening.sql` were applied
  with `supabase db push` after a read-only preflight (empty project) and a dry run, with instructor approval.
  The roster seed (`private/seed_production.sql`, git-ignored) was imported in one transaction and reconciled:
  86 students (28 / 28 / 30), 14 groups, 58 memberships, 14 clients, 4 sessions (all closed), 14 schedule rows.
- **Instructor.** The instructor's Fairfield account was created by the instructor in the Supabase dashboard (auto-confirmed) and
  linked in `instructors`. Email + password only.
- **Site.** GitHub Actions repository settings:
  - variable `VITE_APP_MODE = live`
  - variable `VITE_SUPABASE_URL = https://qffihkwkkyyznvdarmhq.supabase.co`
  - secret `VITE_SUPABASE_ANON_KEY` = the **publishable** key (`sb_publishable_…`). Never a secret or service-role key.

## What every push to `main` does (`.github/workflows/deploy.yml`)

1. typecheck, lint, unit tests, database tests (embedded PostgreSQL, synthetic data);
2. demo build → publish-safety check → browser tests in Chrome (demo data; CI never talks to production);
3. if `VITE_APP_MODE` is `live`: rebuild with the Supabase settings; `scripts/check-live-env.mjs` refuses secret or
   service-role keys and source maps, and confirms the Supabase URL is in the build;
4. publish-safety check on the build that will be published → deploy to Pages.

## Changing the database later

Write a new file in `supabase/migrations/` (never edit an applied one), run `npm run test:db`, then
`npx supabase db push --remote=qffihkwkkyyznvdarmhq --dry-run` and, after review, the same without `--dry-run`.
Never run `supabase db reset` against the remote project.

## Rollback

| Goal | How |
|---|---|
| Site back to demo mode | GitHub → Settings → Secrets and variables → Actions → set `VITE_APP_MODE` to `demo`, then re-run the workflow. Database data is untouched. |
| Site back to the approved Mission 02 (demo) code | `git revert` the later commits (or redeploy tag `mission-02-rollback`). Tag `mission-01-rollback` is kept too. |
| Undo the Mission 03 session-date rules | Not recommended. A new migration would restore the old `instr_set_session_status`; no data is involved. |

## Local preview

```powershell
npm run build
npm run preview        # http://localhost:4410/Christmas-Campaign-Village/ (demo unless the VITE_ variables are set)
```
