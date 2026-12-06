# Deployment

## Where things live

| Piece | Location |
|---|---|
| Code | https://github.com/AcademicCat16/Christmas-Campaign-Village (branch `main`) |
| Public site | https://academiccat16.github.io/Christmas-Campaign-Village/ (GitHub Pages via Actions) |
| Database | existing Supabase project `qffihkwkkyyznvdarmhq` (https://qffihkwkkyyznvdarmhq.supabase.co) |

No other repository or Supabase project is used. The earlier *Share your thoughts* project and its repository,
database and site are not touched.

## Stage 1 — DEMO (current)

Every push to `main` runs `.github/workflows/deploy.yml`: typecheck, lint, unit tests, database tests (embedded
PostgreSQL), build, publish-safety check (`--require-dist`), browser tests in Chrome, then deploy `dist/` to Pages.
The build has no Supabase settings, so the site is in DEMO mode: fictional students and businesses, data kept in
each visitor's own browser, a “DEMO MODE” banner on every page.

One-time repository setting: **Settings → Pages → Source: GitHub Actions**.

## Stage 2 — database (REQUIRES INSTRUCTOR APPROVAL)

Nothing has been applied to the Supabase project. Steps, in order, each only after approval:

1. **Inspect the remote database first** (read-only): list existing tables/functions in `public`
   (`select table_name from information_schema.tables where table_schema = 'public'`). If any table name in the
   migration already exists with other data, stop and decide — the migration uses `create table if not exists`
   and must not be applied over unrelated tables.
2. Apply `supabase/migrations/20261206000001_village.sql` in the Supabase SQL editor (or `supabase db push` from a
   linked CLI). It creates tables, RLS policies and functions; it deletes nothing.
3. Generate the seed on the instructor's machine: `npm run import-data` → `private/seed_production.sql` (git-ignored).
   Review it, then run it in the SQL editor. All four sessions are seeded **closed**.
4. Create the instructor account and link it (see [INSTRUCTOR_GUIDE.md](INSTRUCTOR_GUIDE.md)). The password is set
   by the instructor in the Supabase dashboard — never sent in chat, never stored in this repository.
5. Supabase → Authentication → Providers → Email: keep e-mail + password; disable public sign-ups so nobody can
   create accounts (instructor access additionally requires the `instructors` row).

## Stage 3 — live switch (REQUIRES INSTRUCTOR APPROVAL)

1. Repository → Settings → Secrets and variables → Actions → **Variables** (not secrets — these values are public
   by design): `VITE_APP_MODE=live`, `VITE_SUPABASE_URL=https://qffihkwkkyyznvdarmhq.supabase.co`,
   `VITE_SUPABASE_ANON_KEY=<publishable/anon key>`. Never the service-role or secret key.
2. Add to the build step in `deploy.yml`:
   ```yaml
   env:
     VITE_APP_MODE: ${{ vars.VITE_APP_MODE }}
     VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}
     VITE_SUPABASE_ANON_KEY: ${{ vars.VITE_SUPABASE_ANON_KEY }}
   ```
   and run the browser tests against a demo build in a separate step (they rely on demo data).
3. Push; confirm the banner is gone and the entrances list the four real sessions as **closed**.
4. Open each session from the dashboard only when its presentations begin.

## Rollback

Remove the three variables (or set `VITE_APP_MODE=demo`) and re-run the workflow: the site returns to demo mode.
Database data is untouched by this.

## Local preview

```powershell
npm run build
npm run preview        # http://localhost:4410/Christmas-Campaign-Village/
```
