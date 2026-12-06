/**
 * Import tests. Part 1 uses synthetic data (always runs, incl. CI). Part 2 checks the REAL private extraction and runs
 * only on the instructor's machine where Resources/ exists (it prints counts only, never names or grades).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normName, parseCsv, groupNumberFromCode, parseSchedule, reconcileMembership, groupCounts, csvCell, type Person } from '../../shared/importCore.ts'
import { CLIENTS, SESSIONS } from '../../scripts/config/clients.ts'
// Fictional names only. The real confirmed alias lives in git-ignored private/confirmed_aliases.json.
const CONFIRMED_ALIASES = [{ section: '01' as const, first: 'Holly', last: 'Evergreen', aliasFirst: 'Hollis', aliasLast: 'Evergreen', note: 'test' }]

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

test('name normalization handles case, spaces, apostrophes, hyphens and unicode punctuation', () => {
  assert.equal(normName('  O’Leary '), normName("o'leary"))
  assert.equal(normName('Smith-Jones'), normName('smith jones'.replace(' ', '')))
  assert.equal(normName('Evergreen'), 'evergreen')
  assert.equal(normName('José'), 'jose')
})

test('CSV parser and Blackboard group codes', () => {
  const rows = parseCsv('"Group Code","First Name","Last Name"\r\n"Group_gc_7","Hollis","Evergreen"\r\n"Group_gc_12","A, B","C ""D"""\r\n')
  assert.equal(rows.length, 3); assert.deepEqual(rows[2], ['Group_gc_12', 'A, B', 'C "D"'])
  assert.equal(groupNumberFromCode('Group_gc_7'), 7); assert.equal(groupNumberFromCode('Group_gc_12'), 12); assert.equal(groupNumberFromCode('Project_gc_Groups'), null)
})

test('schedule parsing keeps sections apart and preserves order', () => {
  const s = parseSchedule('Class 2241-01\n\nTuesday (extra)\nGroup 4 (A)\nGroup 3 (B)\n\nFriday\nGroup 1 (C)\n===\nClass 2241-02\nTuesday\nGroup 4 (D)\nFriday\nGroup 8 (Cosetta)')
  assert.deepEqual(s.map((e) => `${e.section}-${e.day}-${e.order}-${e.group}`), ['01-tue-1-4', '01-tue-2-3', '01-fri-1-1', '02-tue-1-4', '02-fri-1-8'])
})

const P = (section: '01' | '02', first: string, last: string, group: number | null): Person => ({ section, first, last, group })

test('membership reconciliation: verified, alias, split name, conflict, missing; groups never merged across sections', () => {
  const grade = [P('01', 'Holly', 'Evergreen', 7), P('01', 'Ann', 'Lee', 1), P('01', 'Bo', 'Kim', 2), P('02', 'Mary', 'Ann Frost', 6), P('02', 'Ann', 'Lee', 1), P('01', 'Cy', 'Dee', 3)]
  const bb01 = [P('01', 'Hollis', 'Evergreen', 7), P('01', 'Ann', 'Lee', 1), P('01', 'Bo', 'Kim', 3)]
  const r01 = reconcileMembership(grade.filter((g) => g.section === '01'), bb01, CONFIRMED_ALIASES)
  const st = Object.fromEntries(r01.rows.map((r) => [r.first, r.status]))
  assert.equal(st.Holly, 'NAME_ALIAS_RECONCILED', 'Holly/Hollis Evergreen reconciled, one record')
  assert.equal(r01.rows.filter((r) => r.last === 'Evergreen').length, 1)
  assert.equal(st.Ann, 'VERIFIED_ACROSS_SOURCES')
  assert.equal(st.Bo, 'CONFLICT_REQUIRES_REVIEW'); assert.equal(r01.rows.find((r) => r.first === 'Bo')!.finalGroup, null)
  assert.equal(st.Cy, 'CONFLICT_REQUIRES_REVIEW', 'missing from Blackboard')
  const r02 = reconcileMembership(grade.filter((g) => g.section === '02'), [P('02', 'Mary Ann', 'Frost', 6), P('02', 'Ann', 'Lee', 1)], CONFIRMED_ALIASES)
  assert.equal(r02.rows[0].status, 'NAME_ALIAS_RECONCILED', 'same full name, different first/last split')
  assert.equal(r02.rows[0].finalGroup, 6)
  const none = reconcileMembership(grade.filter((g) => g.section === '02'), null, CONFIRMED_ALIASES)
  assert.ok(none.rows.every((r) => r.status === 'PRIMARY_SOURCE_ONLY'))
  // fuzzy matching is NOT used: a different first name is never merged without a confirmed alias
  const fz = reconcileMembership([P('01', 'Hol', 'Evergreen', 7)], [P('01', 'Hollis', 'Evergreen', 7)], [])
  assert.equal(fz.rows[0].status, 'CONFLICT_REQUIRES_REVIEW'); assert.equal(fz.blackboardOnly.length, 1)
  // Group 1 in 01 and Group 1 in 02 stay separate
  assert.equal(groupCounts([...r01.rows, ...r02.rows].filter((r) => r.section === '01')).get(1), 1)
})

test('client configuration: Cosetta Pizzeria override, 14 groups, no Group 5 in 2241-01', () => {
  const g8 = CLIENTS.find((c) => c.section === '02' && c.group === 8)!
  assert.equal(g8.name, 'Cosetta Pizzeria'); assert.ok(g8.override)
  assert.equal(CLIENTS.length, 14)
  assert.equal(CLIENTS.some((c) => c.section === '01' && c.group === 5), false)
  assert.equal(SESSIONS.length, 4)
})

test('CSV cells neutralize spreadsheet formulas', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`)
  assert.equal(csvCell('+1'), "'+1"); assert.equal(csvCell('@a'), "'@a"); assert.equal(csvCell('plain'), 'plain')
})

const HAVE_RESOURCES = existsSync(path.join(ROOT, 'Resources', 'Take-Home Exam.xlsm'))
test('REAL extraction (instructor machine only): counts, groups, aliases, schedule, privacy', { skip: !HAVE_RESOURCES && 'Resources/ not present' }, async () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'import-data.ts')], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const roster = JSON.parse(await readFile(path.join(ROOT, 'private', 'roster.json'), 'utf8')) as { students: Record<string, unknown>[] }
  const by = (c: string) => roster.students.filter((s) => s.course === c)
  assert.equal(by('MKTG 1101').length, 28); assert.equal(by('MKTG 2241-01').length, 28); assert.equal(by('MKTG 2241-02').length, 30)
  assert.equal(roster.students.length, 86)
  for (const s of roster.students) assert.deepEqual(Object.keys(s).sort(), ['course', 'first', 'group', 'id', 'last', 'status'], 'only minimal fields')
  const count = (c: string) => { const m: Record<string, number> = {}; for (const s of by(c)) m[String(s.group)] = (m[String(s.group)] ?? 0) + 1; return m }
  assert.deepEqual(count('MKTG 2241-01'), { '2241-01-g1': 4, '2241-01-g2': 4, '2241-01-g3': 5, '2241-01-g4': 5, '2241-01-g6': 5, '2241-01-g7': 5 })
  assert.deepEqual(count('MKTG 2241-02'), { '2241-02-g1': 4, '2241-02-g2': 4, '2241-02-g3': 4, '2241-02-g4': 4, '2241-02-g5': 4, '2241-02-g6': 3, '2241-02-g7': 3, '2241-02-g8': 4 })
  const aliasFile = path.join(ROOT, 'private', 'confirmed_aliases.json')
  const confirmed = existsSync(aliasFile) ? (JSON.parse(await readFile(aliasFile, 'utf8')) as { aliases: { section: string; first: string; last: string }[] }).aliases : []
  assert.ok(confirmed.length >= 1, 'the instructor-confirmed alias is configured privately')
  for (const a of confirmed) {
    const same = by(`MKTG 2241-${a.section}`).filter((s) => s.last === a.last && s.first === a.first)
    assert.equal(same.length, 1, 'alias reconciled into exactly one record with the roster spelling')
  }
  assert.ok(by('MKTG 1101').every((s) => s.group === null))
  const sched = await readFile(path.join(ROOT, 'private', 'session_schedule_audit.csv'), 'utf8')
  assert.equal(sched.trim().split(/\r?\n/).length - 1, 14); assert.ok(!/REVIEW/.test(sched))
  const seed = await readFile(path.join(ROOT, 'private', 'seed_production.sql'), 'utf8')
  assert.ok(seed.includes("'Cosetta Pizzeria'"))
  assert.ok(!/@|\b00\d{6}\b/.test(seed), 'no e-mail addresses or university ids in the seed')
  assert.ok(!/\b(grade|exam|attendance score|major)\b/i.test(seed.replace(/^--.*$/gm, '')))
})
