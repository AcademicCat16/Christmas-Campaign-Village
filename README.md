# Christmas Campaign Village

*A Celebration of Creativity, Strategy & Marketing* — the peer-evaluation and awards site for the MKTG 2241 final
campaign presentations (Tuesday Dec 8 and Friday Dec 11, 2026, sections 01 and 02).

Students enter a session, choose their name on a **Festival Pass**, walk an animated 2.5D Christmas village with one
building per presenting group, rate each campaign on ten 1–100 sliders, and then rank the campaigns by placing them
on presents of different sizes under the great tree. The instructor watches attendance and results live, exports
an Excel workbook, approves the seven awards (four session People's Choice Awards and three Grand Awards), and the **Winners Reveal** opens automatically on
**Friday, December 11, 2026 at 6:00 PM Eastern** (23:00 UTC). The server enforces that time.

> **Current status: DEMO.** The public site runs in demo mode with fictional students and businesses only.
> The real roster, the database migration and the live switch all wait for the instructor's approval. See
> [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- Public demo: https://academiccat16.github.io/Christmas-Campaign-Village/
- Instructor area (demo): `#/instructor` → “Enter demo dashboard”

## Quick start

```powershell
npm ci
npm run dev            # http://localhost:5173/Christmas-Campaign-Village/
```

| Command | What it does |
|---|---|
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm test` | Unit tests: scoring, ranking, time zones, import rules (+ real-data extraction on the instructor's machine) |
| `npm run test:db` | Database tests against a local embedded PostgreSQL 17 (RLS, RPC rules, 50-student concurrency) |
| `npm run build` | Production build into `dist/` (demo unless live settings are provided) |
| `npm run test:e2e` | Browser tests in installed Chrome; screenshots in `tests/output/` |
| `npm run check:publish` | Publish-safety scan of git history, tracked files and `dist/` |
| `npm run import-data` | PRIVATE: reads `Resources/` and writes audits and the production seed into `private/` |

## Layout

```
src/            React app (village, modals, ranking, reveal, instructor dashboard, demo + live backends)
shared/         pure import helpers used by the importer and tests
scripts/        import-data.ts (private), check-publish.mjs, client configuration
supabase/       migration: tables, row-level security, RPCs
tests/          unit, db (embedded Postgres), e2e (Playwright + Chrome)
docs/           everything below
Resources/      the instructor's source files: git-ignored, read-only, never published
private/        generated audits, roster and seed: git-ignored, never published
```

## Documentation

[Project overview](docs/PROJECT_OVERVIEW.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Data import](docs/DATA_IMPORT.md) · [Group membership validation](docs/GROUP_MEMBERSHIP_VALIDATION.md) ·
[Questionnaire](docs/QUESTIONNAIRE.md) · [Scoring & ranking](docs/SCORING_AND_RANKING.md) ·
[Instructor guide](docs/INSTRUCTOR_GUIDE.md) · [Student guide](docs/STUDENT_GUIDE.md) ·
[Award reveal](docs/AWARD_REVEAL.md) · [Deployment](docs/DEPLOYMENT.md) ·
[Privacy review](docs/PRIVACY_REVIEW.md) · [Security review](docs/SECURITY_REVIEW.md) ·
[Test report](docs/TEST_REPORT.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) ·
[Final report](FINAL_REPORT.md)

## Privacy in one paragraph

Only class section, first name, last name and group number are taken from the grade sheet. Grades, exam and
attendance scores, university IDs, e-mail addresses and majors are never extracted, stored or shown. Students get
random internal IDs. The source files stay in `Resources/` (git-ignored, opened read-only, macros never run), and
`npm run check:publish` blocks any commit or build that contains a real name, e-mail, ID, secret key or private path.
