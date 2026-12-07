/**
 * Database test harness: a throw-away embedded Postgres 17 with stand-ins for the Supabase pieces the migration uses
 * (roles anon/authenticated/service_role, auth.uid(), auth.jwt(), the extensions schema and Supabase's default
 * privileges). Plain Postgres — PostgREST/GoTrue are not present. Synthetic data only.
 * Adapted from the Fairfield Interactive Worlds harness (read-only reference).
 */
import { createRequire } from 'node:module'
import { spawnSync, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { readdirSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import EmbeddedPostgres from 'embedded-postgres'

export interface QueryResult<R = Record<string, unknown>> { rows: R[]; rowCount: number | null }
export interface PgClient {
  connect(): Promise<void>
  end(): Promise<void>
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResult<R>>
}
interface PgModule { Client: new (cfg: Record<string, unknown>) => PgClient }
const pg = createRequire(import.meta.url)('pg') as PgModule

// fileURLToPath (never URL.pathname) so a workspace path with spaces is not turned into "%20" folders.
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
if (!existsSync(path.join(ROOT, 'package.json')) || ROOT.includes('%20')) throw new Error(`harness: bad project root ${ROOT}`)
const MIGRATIONS = readdirSync(path.join(ROOT, 'supabase', 'migrations')).filter((f) => /^\d+_.*\.sql$/.test(f)).sort()
  .map((f) => path.join(ROOT, 'supabase', 'migrations', f))

export const SUPABASE_STANDINS = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;
grant usage on schema public to anon, authenticated, service_role;
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;
create or replace function auth.jwt() returns jsonb language sql stable as $f$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$f$;
create or replace function auth.uid() returns uuid language sql stable as $f$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$f$;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

/** Synthetic roster: 1101 ×6, 2241-01 ×12 (groups 1,2,3,4,6,7 — no group 5), 2241-02 ×12 (groups 1–8, some empty). */
export interface SeedStudent { id: string; course: string; first: string; last: string; group: string | null }
export const STUDENTS: SeedStudent[] = []
const sid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
let n = 1
for (let i = 0; i < 6; i++) STUDENTS.push({ id: sid(n++), course: 'MKTG 1101', first: `Pm${i}`, last: `O'Guest${i}`, group: null })
for (const g of [1, 2, 3, 4, 6, 7]) for (let i = 0; i < 2; i++) STUDENTS.push({ id: sid(n++), course: 'MKTG 2241-01', first: `A${g}${i}`, last: `Sec01`, group: `2241-01-g${g}` })
for (const g of [1, 2, 3, 4, 5, 6]) for (let i = 0; i < 2; i++) STUDENTS.push({ id: sid(n++), course: 'MKTG 2241-02', first: `B${g}${i}`, last: `Sec02`, group: `2241-02-g${g}` })
export const S = (course: string, group: string | null, k = 0) => STUDENTS.filter((s) => s.course === course && s.group === group)[k]
export const guest = (k = 0) => STUDENTS.filter((s) => s.course === 'MKTG 1101')[k]
export const SCHEDULE: Record<string, string[]> = {
  'tue-01': ['2241-01-g4', '2241-01-g3', '2241-01-g6'],
  'tue-02': ['2241-02-g4', '2241-02-g1', '2241-02-g2', '2241-02-g5'],
  'fri-01': ['2241-01-g1', '2241-01-g2', '2241-01-g7'],
  'fri-02': ['2241-02-g3', '2241-02-g6', '2241-02-g7', '2241-02-g8'],
}
/** Default test time: Tuesday Dec 8 2026, 12:00 ET (the Tuesday presentation day). */
export const TUESDAY_NOON = '2026-12-08T17:00:00Z'
export const INSTRUCTOR_ID = '11111111-1111-4111-8111-111111111111'

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer(); srv.unref(); srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => { const a = srv.address(); const p = typeof a === 'object' && a ? a.port : 0; srv.close(() => resolve(p)) })
  })
}

export class TestDb {
  private epg: EmbeddedPostgres | null = null
  private dir = ''
  port = 0
  admin!: PgClient
  private extra: PgClient[] = []

  async start(): Promise<void> {
    this.port = await freePort()
    this.dir = path.join(ROOT, '.pg-test', `run-${process.pid}-${Date.now()}`)
    await mkdir(path.dirname(this.dir), { recursive: true })
    this.epg = new EmbeddedPostgres({ databaseDir: this.dir, port: this.port, user: 'postgres', password: 'test-only-password', persistent: false,
      initdbFlags: ['--encoding=UTF8', '--no-locale'], onLog: () => {}, onError: (e) => { if (process.env.PG_TEST_VERBOSE) console.error(e) } })
    await this.epg.initialise()
    await this.epg.start()
    this.admin = await this.connect()
    await this.admin.query(SUPABASE_STANDINS)
    for (const f of MIGRATIONS) await this.admin.query(await readFile(f, 'utf8'))
    // Test-only clock: the migrations route every time rule through _clock(); here it can be moved. Never in production.
    await this.admin.query(`create table _test_clock (id int primary key, at timestamptz); insert into _test_clock values (1, null);
      revoke all on _test_clock from anon, authenticated;
      create or replace function _clock() returns timestamptz language sql stable set search_path = public as
        $f$ select coalesce((select at from _test_clock where id = 1), now()) $f$;`)
    await this.seed()
  }

  async connect(): Promise<PgClient> {
    const c = new pg.Client({ host: '127.0.0.1', port: this.port, user: 'postgres', password: 'test-only-password', database: 'postgres' })
    await c.connect(); this.extra.push(c); return c
  }

  private async seed(): Promise<void> {
    await this.admin.query(`insert into courses values ('MKTG 1101','Principles'),('MKTG 2241-01','Digital'),('MKTG 2241-02','Digital')`)
    for (const sec of ['01', '02']) for (let g = 1; g <= 8; g++) {
      if (sec === '01' && (g === 5 || g === 8)) continue
      await this.admin.query(`insert into groups values ($1,$2,$3)`, [`2241-${sec}-g${g}`, `MKTG 2241-${sec}`, g])
      await this.admin.query(`insert into clients (group_id, name, category, building_style) values ($1,$2,'Test','cafe')`, [`2241-${sec}-g${g}`, `Client ${sec}-${g}`])
    }
    for (const s of STUDENTS) {
      await this.admin.query(`insert into students (id, course_code, first_name, last_name) values ($1,$2,$3,$4)`, [s.id, s.course, s.first, s.last])
      if (s.group) await this.admin.query(`insert into group_members values ($1,$2,$3)`, [s.id, s.course, s.group])
    }
    for (const [id, groups] of Object.entries(SCHEDULE)) {
      const course = `MKTG 2241-${id.slice(-2)}`
      await this.admin.query(`insert into sessions (id, course_code, day, label) values ($1,$2,$3,$4)`, [id, course, id.startsWith('tue') ? '2026-12-08' : '2026-12-11', id])
      for (const [i, g] of groups.entries()) await this.admin.query(`insert into session_groups values ($1,$2,$3,$4)`, [id, g, course, i + 1])
    }
    await this.admin.query(`insert into instructors (email, user_id) values ('teacher@example.edu', $1)`, [INSTRUCTOR_ID])
  }

  async reset(): Promise<void> {
    await this.admin.query(`truncate ranking_entries, ranking_ballots, evaluations, attendance, ranking_exceptions, award_snapshots, audit_events`)
    await this.admin.query(`update sessions set status='closed', opens_at=null, closes_at=null, blocked_reason=null, override_date=null, override_reason=null, override_by=null`)
    await this.admin.query(`update settings set reveal_at='2026-12-11T23:00:00Z', max_writes_per_hour=1000`)
    await this.setClock(TUESDAY_NOON)
  }

  /** Move the server clock used by every session and reveal rule (null = real time). */
  async setClock(iso: string | null): Promise<void> {
    await this.admin.query(`update _test_clock set at = $1 where id = 1`, [iso])
  }

  async setStatus(session: string, status: string): Promise<void> {
    await this.admin.query(`update sessions set status=$2 where id=$1`, [session, status])
  }

  async stop(): Promise<void> {
    for (const c of this.extra.splice(0)) await c.end().catch(() => {})
    const epg = this.epg; this.epg = null
    if (!epg) return
    const proc = Reflect.get(epg, 'process') as ChildProcess | undefined
    let clean = false
    if (proc && proc.exitCode === null) {
      const exited = new Promise<void>((r) => proc.once('exit', () => r()))
      const pgCtl = await pgCtlPath()
      if (pgCtl) {
        const res = spawnSync(pgCtl, ['stop', '-D', this.dir, '-m', 'fast', '-w', '-t', '30'], { stdio: 'ignore' })
        if (res.status === 0) { await Promise.race([exited, new Promise((r) => setTimeout(r, 10000))]); clean = proc.exitCode !== null }
      }
    }
    if (clean) Reflect.set(epg, 'process', undefined)
    else await epg.stop()
    await rm(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
  }
}

async function pgCtlPath(): Promise<string | null> {
  try {
    const winPkg: string = '@embedded-postgres/windows-x64'
    const mod = process.platform === 'win32' ? ((await import(winPkg)) as { pg_ctl: string }) : null
    return mod ? mod.pg_ctl : null
  } catch { return null }
}

export interface Claims { sub?: string; role?: string; email?: string; is_anonymous?: boolean; [k: string]: unknown }
export const instructorClaims = (): Claims => ({ sub: INSTRUCTOR_ID, role: 'authenticated', email: 'teacher@example.edu', is_anonymous: false })
export const otherUserClaims = (): Claims => ({ sub: randomUUID(), role: 'authenticated', email: 'someone@example.edu', is_anonymous: false })

/** Run one statement as an API role with JWT claims inside its own transaction (as PostgREST does). */
export async function runAs<R = Record<string, unknown>>(client: PgClient, role: 'anon' | 'authenticated', claims: Claims | null,
  sql: string, params: unknown[] = []): Promise<R[]> {
  await client.query('begin')
  try {
    await client.query(`set local role ${role}`)
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims ?? { role })])
    const r = await client.query<R>(sql, params)
    await client.query('commit')
    return r.rows
  } catch (e) { await client.query('rollback').catch(() => {}); throw e }
}
export const anon = <R = Record<string, unknown>>(c: PgClient, sql: string, params: unknown[] = []) => runAs<R>(c, 'anon', null, sql, params)

export async function errorOf(p: Promise<unknown>): Promise<string> {
  try { await p } catch (e) { return e instanceof Error ? e.message : String(e) }
  return '(no error)'
}

export const TEN = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
export const token = () => `tok-${randomUUID()}`
