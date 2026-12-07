/**
 * PRIVATE data import. Reads the instructor's source files in Resources/ (read-only; macros are never executed —
 * workbooks are parsed as data by exceljs) and writes:
 *   private/*.csv|md   audits for the instructor
 *   private/roster.json             minimal roster (section, names, group) with generated ids
 *   private/seed_production.sql     SQL to load the validated roster/groups/sessions into Supabase (applied only after approval)
 * Nothing here is published: Resources/ and private/ are git-ignored and checked by scripts/check-publish.mjs.
 *
 * Extracted from the grade sheet: ONLY class section (worksheet name), Group (col C), First (col G), Last (col H).
 * Extracted from Blackboard: ONLY Group Code, First Name, Last Name, Group Set (user names and student ids are ignored).
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readdirSync } from 'node:fs'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import ExcelJS from 'exceljs'
import {
  tidy, parseCsv, groupNumberFromCode, parseSchedule, reconcileMembership, groupCounts, toCsv, canonicalKey, nameKey,
  normName, type Person, type Section, type MembershipRow, type Alias,
} from '../shared/importCore.ts'
import { CLIENTS, SESSIONS } from './config/clients.ts'
import { pdfPages, pptxSlides } from './lib-doctext.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
if (!existsSync(path.join(ROOT, 'package.json'))) throw new Error(`Project root not found at ${ROOT}`)
const RES = path.join(ROOT, 'Resources')
// Confirmed aliases contain real names, so they live in git-ignored private/confirmed_aliases.json (none → no merges).
const ALIAS_FILE = path.join(ROOT, 'private', 'confirmed_aliases.json')
const CONFIRMED_ALIASES: Alias[] = existsSync(ALIAS_FILE) ? JSON.parse(await readFile(ALIAS_FILE, 'utf8')).aliases : []
const PRIV = path.join(ROOT, 'private')
await mkdir(PRIV, { recursive: true })
const issues: string[] = []

const cellText = (v: ExcelJS.CellValue): string => {
  if (v && typeof v === 'object') {
    if ('text' in v) return tidy((v as { text: unknown }).text)
    if ('result' in v) return tidy((v as { result: unknown }).result)
    if ('richText' in v) return tidy((v as { richText: { text: string }[] }).richText.map((r) => r.text).join(''))
  }
  return tidy(v)
}
async function workbook(file: string) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(file) // reads cell data only; VBA is never run
  return wb
}

// ---------------------------------------------------------------- 1. audience roster (Take-Home Exam.xlsm)
interface RosterRow { course: '1101' | '2241'; section: '1101' | Section; first: string; last: string; sourceRow: number }
const roster: RosterRow[] = []
{
  const wb = await workbook(path.join(RES, 'Take-Home Exam.xlsm'))
  const s1101 = wb.getWorksheet('MKTG1101'), s2241 = wb.getWorksheet('MKTG2241')
  if (!s1101 || !s2241) throw new Error('Take-Home Exam.xlsm: expected worksheets MKTG1101 and MKTG2241')
  // Verified headers (row 1): MKTG1101 B1 = "Name" spanning B (first) + C (last); A holds a row number.
  if (cellText(s1101.getCell('B1').value) !== 'Name') throw new Error('MKTG1101!B1 is not "Name"')
  // MKTG2241: B1 = "Class", C1 = "Name" spanning C (first) + D (last).
  if (cellText(s2241.getCell('B1').value) !== 'Class' || cellText(s2241.getCell('C1').value) !== 'Name') throw new Error('MKTG2241 headers changed')
  for (let r = 2; r <= s1101.rowCount; r++) {
    const first = cellText(s1101.getCell(r, 2).value), last = cellText(s1101.getCell(r, 3).value)
    if (first && last) roster.push({ course: '1101', section: '1101', first, last, sourceRow: r })
    else if (first || last) issues.push(`MKTG1101 row ${r}: incomplete name "${first} ${last}" skipped`)
  }
  for (let r = 2; r <= s2241.rowCount; r++) {
    const cls = cellText(s2241.getCell(r, 2).value), first = cellText(s2241.getCell(r, 3).value), last = cellText(s2241.getCell(r, 4).value)
    if (!first && !last) continue
    const m = /^2241-(0[12])$/.exec(cls)
    if (!m || !first || !last) { issues.push(`MKTG2241 row ${r}: unrecognized class "${cls}" or incomplete name — skipped`); continue }
    roster.push({ course: '2241', section: m[1] as Section, first, last, sourceRow: r })
  }
}
const rosterCount = (s: string) => roster.filter((r) => r.section === s).length

// ---------------------------------------------------------------- 2. grade sheet membership (col C/G/H only)
const grade: Person[] = []
{
  const wb = await workbook(path.join(RES, '★2026-Fall_GradeSheet_MKTG2241.xlsx'))
  for (const sec of ['01', '02'] as Section[]) {
    const ws = wb.getWorksheet(`MKTG2241-${sec}`)
    if (!ws) throw new Error(`Grade sheet: worksheet MKTG2241-${sec} missing`)
    const h = [3, 7, 8].map((c) => cellText(ws.getCell(3, c).value))
    if (h.join('|') !== 'Group|First Name|Last Name') throw new Error(`Grade sheet ${ws.name} row-3 headers unexpected: ${h.join('|')}`)
    for (let r = 4; r <= ws.rowCount; r++) {
      const gRaw = cellText(ws.getCell(r, 3).value), first = cellText(ws.getCell(r, 7).value), last = cellText(ws.getCell(r, 8).value)
      if (!first && !last) continue
      const group = /^\d+$/.test(gRaw) ? Number(gRaw) : null
      if (group === null) issues.push(`Grade sheet ${ws.name} row ${r}: missing/invalid group for ${first} ${last}`)
      grade.push({ section: sec, first, last, group })
    }
  }
}

// ---------------------------------------------------------------- 3. Blackboard exports (Group Code + names only)
const blackboard: Record<Section, Person[] | null> = { '01': null, '02': null }
const blackboardFiles: string[] = []
for (const f of readdirSync(RES).filter((f) => /\.csv$/i.test(f))) {
  const m = /MKTG2241_(0[12])_\d+_(groupmembers|groups)\.csv$/i.exec(f)
  if (!m) { issues.push(`Unrecognized CSV in Resources: ${f}`); continue }
  const rows = parseCsv(await readFile(path.join(RES, f), 'utf8'))
  const hdr = rows[0].map((x) => x.trim())
  const ix = (name: string) => { const i = hdr.indexOf(name); if (i < 0) throw new Error(`${f}: no "${name}" column`); return i }
  blackboardFiles.push(`${f} (${m[2]}, ${rows.length - 1} rows)`)
  if (m[2].toLowerCase() === 'groupmembers') {
    const [gc, fn, ln] = [ix('Group Code'), ix('First Name'), ix('Last Name')]
    blackboard[m[1] as Section] = rows.slice(1).map((r) => ({ section: m[1] as Section, first: tidy(r[fn]), last: tidy(r[ln]), group: groupNumberFromCode(r[gc]) }))
  } else {
    issues.push(`${f} is a group-definitions export (no individual membership).`)
  }
}
if (!blackboard['02']) issues.push('No MKTG2241-02 groupmembers export: section 02 membership is PRIMARY_SOURCE_ONLY.')
else issues.push('Brief expected only a group-definitions CSV for MKTG2241-02, but Resources contains an individual groupmembers export (20261206162420_MKTG2241_02_202609_groupmembers.csv); it was used for independent verification of section 02.')

const membership: MembershipRow[] = []
const bbOnly: Person[] = []
for (const sec of ['01', '02'] as Section[]) {
  const r = reconcileMembership(grade.filter((g) => g.section === sec), blackboard[sec], CONFIRMED_ALIASES)
  membership.push(...r.rows); bbOnly.push(...r.blackboardOnly)
}
for (const p of bbOnly) issues.push(`Blackboard lists ${p.first} ${p.last} (2241-${p.section}, group ${p.group}) who is not on the grade sheet.`)

// ---------------------------------------------------------------- 4. schedule
const schedule = parseSchedule(await readFile(path.join(RES, 'Group Presentation Schedule.txt'), 'utf8'))

// ---------------------------------------------------------------- 5. submissions / slides
const docText = new Map<string, string>()
for (const sec of ['01', '02'] as Section[]) {
  const dir = path.join(RES, `MKTG2241-${sec}`)
  for (const f of readdirSync(dir)) {
    const g = /^Group (\d+)/.exec(f)
    if (!g) continue
    const p = path.join(dir, f)
    const head = (await readFile(p)).subarray(0, 4).toString('latin1')
    const pages = head === '%PDF' ? await pdfPages(p) : head.startsWith('PK') ? await pptxSlides(p) : []
    docText.set(`${sec}-${g[1]}`, pages.join(' \n '))
    if (!/\.(pdf|pptx)$/i.test(f)) issues.push(`Submission "MKTG2241-${sec}/${f}" has no file extension; read as ${head === '%PDF' ? 'PDF' : 'PowerPoint (zip)'}.`)
  }
}
const hasWord = (text: string, w: string) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'iu').test(text)
function slideEvidence(sec: Section, group: number | null, first: string, last: string) {
  if (group === null) return { group: '', evidence: 'NO_GROUP' }
  const t = docText.get(`${sec}-${group}`)
  if (t === undefined) return { group: '', evidence: 'NO_DOCUMENT' }
  const nt = normName(t)
  const membersOfGroup = grade.filter((g) => g.section === sec && g.group === group)
  const anyListed = membersOfGroup.some((m) => hasWord(nt, normName(m.first)) || hasWord(nt, normName(m.last)))
  if (hasWord(nt, `${normName(first)} ${normName(last)}`)) return { group: String(group), evidence: 'LISTED_FULL_NAME' }
  if (hasWord(nt, `${normName(first)} ${normName(last)[0]}`)) return { group: String(group), evidence: 'LISTED_FIRST_NAME_AND_INITIAL' }
  if (hasWord(nt, normName(first))) return { group: String(group), evidence: 'LISTED_FIRST_NAME_ONLY' }
  if (hasWord(nt, normName(last))) return { group: String(group), evidence: 'LISTED_LAST_NAME_ONLY' }
  return { group: '', evidence: anyListed ? 'NOT_LISTED_IN_DOCUMENT' : 'DOCUMENT_HAS_NO_MEMBER_LIST' }
}
// a full name appearing in ANOTHER group's document in the same section is a possible conflict
function otherGroupMentions(sec: Section, group: number | null, first: string, last: string): string[] {
  const out: string[] = []
  for (const [k, t] of docText) {
    const [s, g] = k.split('-')
    if (s !== sec || Number(g) === group) continue
    if (hasWord(normName(t), `${normName(first)} ${normName(last)}`)) out.push(`Group ${g}`)
  }
  return out
}

// ---------------------------------------------------------------- 6. roster ↔ grade sheet identity check
const aliasesUsed: string[][] = []
const gradeByKey = new Map(grade.map((g) => [canonicalKey(g.section, g.first, g.last, CONFIRMED_ALIASES), g]))
const rosterAudit: unknown[][] = []
for (const r of roster) {
  if (r.course === '1101') { rosterAudit.push(['MKTG 1101', r.first, r.last, r.sourceRow, 'n/a (not a presenter)', 'AUDIENCE_ONLY', '']); continue }
  const key = canonicalKey(r.section, r.first, r.last, CONFIRMED_ALIASES)
  const g = gradeByKey.get(key)
  const alias = g && nameKey(r.section, r.first, r.last) !== nameKey(g.section, g.first, g.last)
  if (alias && g) aliasesUsed.push([`MKTG 2241-${r.section}`, `${r.first} ${r.last}`, 'Grade sheet', `${g.first} ${g.last}`, 'roster spelling kept'])
  rosterAudit.push([`MKTG 2241-${r.section}`, r.first, r.last, r.sourceRow, g ? 'found' : 'NOT FOUND', g ? (alias ? 'NAME_ALIAS_RECONCILED' : 'MATCHED') : 'CONFLICT_REQUIRES_REVIEW',
    g ? '' : 'Roster student has no grade-sheet membership record'])
  if (!g) issues.push(`Roster student ${r.first} ${r.last} (2241-${r.section}) not found on the grade sheet.`)
}
for (const g of grade) {
  const key = canonicalKey(g.section, g.first, g.last, CONFIRMED_ALIASES)
  if (!roster.some((r) => r.section === g.section && canonicalKey(r.section, r.first, r.last, CONFIRMED_ALIASES) === key))
    issues.push(`Grade-sheet student ${g.first} ${g.last} (2241-${g.section}) is not on the Take-Home Exam roster.`)
}
// duplicate detection (same canonical key twice in one section)
for (const sec of ['1101', '01', '02']) {
  const seen = new Map<string, number>()
  for (const r of roster.filter((x) => x.section === sec)) { const k = canonicalKey(r.section, r.first, r.last, CONFIRMED_ALIASES); seen.set(k, (seen.get(k) ?? 0) + 1) }
  for (const [k, n] of seen) if (n > 1) issues.push(`Duplicate roster identity in ${sec}: ${k} ×${n}`)
}
// near-duplicate hints (same last name + first initial) — flagged, never merged
for (const sec of ['01', '02'] as Section[]) {
  const bb = blackboard[sec] ?? []
  for (const p of bb) {
    const k = canonicalKey(sec, p.first, p.last, CONFIRMED_ALIASES)
    if (gradeByKey.has(k)) continue
    const near = grade.filter((g) => g.section === sec && normName(g.last) === normName(p.last))
    if (near.length) issues.push(`Possible alias (NOT merged): Blackboard "${p.first} ${p.last}" vs grade sheet ${near.map((n) => `"${n.first} ${n.last}"`).join(', ')} in 2241-${sec}.`)
  }
}
for (const m of membership.filter((m) => m.notes.some((n) => n.startsWith('Same full name split')))) {
  aliasesUsed.push([`MKTG 2241-${m.section}`, `${m.first} ${m.last}`, 'Blackboard', m.blackboardName, `exact full-name match, different first/last split — reconciled, roster spelling kept (group ${m.finalGroup})`])
}
for (const a of CONFIRMED_ALIASES) {
  const inBB = (blackboard[a.section] ?? []).some((p) => nameKey(a.section, p.first, p.last) === nameKey(a.section, a.aliasFirst, a.aliasLast))
  aliasesUsed.push([`MKTG 2241-${a.section}`, `${a.first} ${a.last}`, 'Blackboard', `${a.aliasFirst} ${a.aliasLast}`, inBB ? `confirmed alias applied — ${a.note}` : 'alias configured but not present in Blackboard'])
}

// ---------------------------------------------------------------- 7. validation of schedule vs membership
const finalGroups = new Map<string, number>() // "01-4" → member count
for (const m of membership) if (m.finalGroup !== null) finalGroups.set(`${m.section}-${m.finalGroup}`, (finalGroups.get(`${m.section}-${m.finalGroup}`) ?? 0) + 1)
const sessionAudit: unknown[][] = []
const blockedSessions = new Map<string, string>()
const seenSched = new Set<string>()
for (const e of schedule) {
  const k = `${e.section}-${e.group}`
  const session = SESSIONS.find((s) => s.section === e.section && s.day === e.day)!
  const client = CLIENTS.find((c) => c.section === e.section && c.group === e.group)
  const problems: string[] = []
  if (!finalGroups.has(k)) problems.push('group not in validated membership')
  if (seenSched.has(k)) problems.push('group scheduled more than once')
  if (!client) problems.push('no client record')
  else if (normName(client.scheduleLabel) !== normName(e.label)) problems.push(`schedule label "${e.label}" ≠ client config "${client.scheduleLabel}"`)
  seenSched.add(k)
  sessionAudit.push([session.id, session.date, `MKTG 2241-${e.section}`, e.order, e.group, e.label, client?.name ?? '', finalGroups.get(k) ?? 0, problems.length ? 'REVIEW' : 'OK', problems.join('; ')])
  if (problems.length) issues.push(`Schedule ${session.id} Group ${e.group}: ${problems.join('; ')}`)
}
for (const k of finalGroups.keys()) if (!seenSched.has(k)) issues.push(`Validated group 2241-${k} is not on the presentation schedule.`)
for (const m of membership.filter((x) => x.status === 'CONFLICT_REQUIRES_REVIEW')) {
  for (const s of SESSIONS.filter((s) => s.section === m.section)) blockedSessions.set(s.id, `Membership conflict for ${m.first} ${m.last}`)
}

// ---------------------------------------------------------------- 8. ids (generated, stable across re-runs, private)
const idFile = path.join(PRIV, 'id_map.json')
const ids: Record<string, string> = existsSync(idFile) ? JSON.parse(await readFile(idFile, 'utf8')) : {}
const idFor = (sec: string, first: string, last: string) => (ids[canonicalKey(sec, first, last, CONFIRMED_ALIASES)] ??= randomUUID())

// ---------------------------------------------------------------- 9. write audits
const sectionLabel = (s: string) => (s === '1101' ? 'MKTG 1101' : `MKTG 2241-${s}`)
const w = (name: string, header: string[], rows: unknown[][]) => writeFile(path.join(PRIV, name), toCsv(header, rows))
await w('roster_audit.csv', ['Class', 'First name', 'Last name', 'Source row', 'Grade-sheet record', 'Status', 'Notes'], rosterAudit)
const slideRows: unknown[][] = []
await w('group_membership_audit.csv',
  ['Class section', 'First name', 'Last name', 'Grade sheet group', 'Blackboard group', 'Blackboard name', 'Slide/document group', 'Slide evidence', 'Final proposed group', 'Verification status', 'Discrepancy notes'],
  membership.map((m) => {
    const s = slideEvidence(m.section, m.gradeGroup, m.first, m.last)
    const other = otherGroupMentions(m.section, m.gradeGroup, m.first, m.last)
    const notes = [...m.notes, ...(other.length ? [`Full name also appears in ${other.join(', ')} document`] : [])]
    slideRows.push([`MKTG 2241-${m.section}`, m.first, m.last, m.gradeGroup, s.group, s.evidence, other.join('; ')])
    return [`MKTG 2241-${m.section}`, m.first, m.last, m.gradeGroup, m.blackboardGroup ?? '', m.blackboardName, s.group, s.evidence, m.finalGroup ?? '', m.status, notes.join(' | ')]
  }))
await w('slide_crosscheck.csv', ['Class section', 'First name', 'Last name', 'Grade sheet group', 'Document group', 'Evidence', 'Full name also in other group documents'], slideRows)
const summaryRows: unknown[][] = []
for (const sec of ['01', '02'] as Section[]) {
  const rows = membership.filter((m) => m.section === sec)
  const bbCounts = groupCounts((blackboard[sec] ?? []).map((p) => ({ finalGroup: p.group })))
  for (const [g, n] of groupCounts(rows)) {
    const sched = schedule.find((e) => e.section === sec && e.group === g)
    summaryRows.push([`MKTG 2241-${sec}`, g, n, bbCounts.get(g) ?? '', sched ? SESSIONS.find((s) => s.section === sec && s.day === sched.day)!.id : 'NOT SCHEDULED',
      CLIENTS.find((c) => c.section === sec && c.group === g)?.name ?? '', rows.filter((r) => r.finalGroup === g && r.status !== 'VERIFIED_ACROSS_SOURCES').length])
  }
}
await w('group_membership_summary.csv', ['Class section', 'Group', 'Members (final)', 'Members (Blackboard)', 'Session', 'Client', 'Members not VERIFIED_ACROSS_SOURCES'], summaryRows)
await w('blackboard_crosscheck.csv', ['Class section', 'First name', 'Last name', 'Grade sheet group', 'Blackboard group', 'Blackboard name', 'Result'],
  [...membership.map((m) => [`MKTG 2241-${m.section}`, m.first, m.last, m.gradeGroup, m.blackboardGroup ?? '', m.blackboardName, m.status]),
   ...bbOnly.map((p) => [`MKTG 2241-${p.section}`, p.first, p.last, '', p.group, `${p.first} ${p.last}`, 'BLACKBOARD_ONLY'])])
await w('name_aliases.csv', ['Class section', 'Roster/grade-sheet name', 'Other source', 'Name in other source', 'Resolution'], aliasesUsed)
await w('session_schedule_audit.csv', ['Session', 'Date', 'Class', 'Order', 'Group', 'Schedule label', 'Client', 'Members', 'Status', 'Problems'], sessionAudit)
await w('client_information_audit.csv', ['Class section', 'Group', 'Schedule label', 'Display name', 'Category', 'Description', 'Source', 'Override'],
  CLIENTS.map((c) => [`MKTG 2241-${c.section}`, c.group, c.scheduleLabel, c.name, c.category, c.description, c.source, c.override ?? '']))

const statusCounts = membership.reduce<Record<string, number>>((a, m) => ((a[m.status] = (a[m.status] ?? 0) + 1), a), {})
const md = [
  '# Unresolved information & discrepancies (PRIVATE — do not publish)', '',
  `Generated ${new Date().toISOString()} by scripts/import-data.ts`, '',
  '## Counts', '',
  `- Audience roster: MKTG 1101 ${rosterCount('1101')}, MKTG 2241-01 ${rosterCount('01')}, MKTG 2241-02 ${rosterCount('02')} — total ${roster.length}`,
  `- Grade sheet members: 2241-01 ${grade.filter((g) => g.section === '01').length}, 2241-02 ${grade.filter((g) => g.section === '02').length}`,
  `- Blackboard files: ${blackboardFiles.join('; ')}`,
  `- Membership status: ${Object.entries(statusCounts).map(([k, v]) => `${k} ${v}`).join(', ')}`,
  `- Scheduled groups: ${schedule.length} (${SESSIONS.map((s) => `${s.id}: ${schedule.filter((e) => e.section === s.section && e.day === s.day).length}`).join(', ')})`,
  `- Sessions blocked for production evaluation: ${blockedSessions.size ? [...blockedSessions].map(([k, v]) => `${k} (${v})`).join('; ') : 'none'}`,
  '', '## Items for instructor review', '', ...issues.map((i) => `- ${i}`),
  '', '## Other open questions', '',
  '- Presentation start/end times are not in the schedule file; sessions show the date only and are opened/closed manually.',
  '- Cosetta Pizzeria (2241-02 Group 8): no submission on file describes this client (the file on hand is for OHSELLA). Category "Pizzeria" is from the name only; please supply a one-line description if wanted.',
  '- Client logos: none are bundled; buildings use original illustrations. Add logos only with the client\'s permission.',
  '- Slide evidence is supporting only: several decks list first names or no members; nobody was removed from a group because of a deck.',
]
await writeFile(path.join(PRIV, 'unresolved_information.md'), md.join('\n') + '\n')

// ---------------------------------------------------------------- 10. private roster + production seed SQL
const groupId = (sec: string, g: number) => `2241-${sec}-g${g}`
const studentsOut = roster.map((r) => {
  const sec = r.section
  const mem = r.course === '2241' ? membership.find((m) => m.section === sec && canonicalKey(sec, m.first, m.last, CONFIRMED_ALIASES) === canonicalKey(sec, r.first, r.last, CONFIRMED_ALIASES)) : undefined
  return { id: idFor(sec, r.first, r.last), course: sectionLabel(sec), first: r.first, last: r.last,
    group: mem?.finalGroup != null ? groupId(sec, mem.finalGroup) : null, status: mem?.status ?? (r.course === '1101' ? 'AUDIENCE_ONLY' : 'NO_MEMBERSHIP') }
})
await writeFile(idFile, JSON.stringify(ids, null, 1))
await writeFile(path.join(PRIV, 'roster.json'), JSON.stringify({ generatedAt: new Date().toISOString(), students: studentsOut }, null, 1))

const q = (s: string | null | undefined) => (s == null ? 'null' : `'${s.replace(/'/g, "''")}'`)
const sql: string[] = [
  '-- PRIVATE production seed generated by scripts/import-data.ts — contains real student names. Never commit.',
  '-- Apply only after instructor review: npx supabase db query --linked -f private/seed_production.sql (or the SQL editor).',
  'begin;',
  `insert into courses (code, title) values ('MKTG 1101','Principles of Marketing'),('MKTG 2241-01','Digital Marketing'),('MKTG 2241-02','Digital Marketing') on conflict (code) do update set title = excluded.title;`,
]
for (const k of [...finalGroups.keys()].sort()) {
  const [sec, g] = k.split('-')
  sql.push(`insert into groups (id, course_code, group_number) values (${q(groupId(sec, Number(g)))}, 'MKTG 2241-${sec}', ${g}) on conflict (id) do nothing;`)
}
for (const s of studentsOut) {
  sql.push(`insert into students (id, course_code, first_name, last_name) values (${q(s.id)}, ${q(s.course)}, ${q(s.first)}, ${q(s.last)}) on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name, course_code = excluded.course_code;`)
  if (s.group) sql.push(`insert into group_members (student_id, course_code, group_id) values (${q(s.id)}, ${q(s.course)}, ${q(s.group)}) on conflict (student_id) do update set group_id = excluded.group_id;`)
}
for (const c of CLIENTS) {
  if (!finalGroups.has(`${c.section}-${c.group}`)) continue
  sql.push(`insert into clients (group_id, name, category, description, building_style) values (${q(groupId(c.section, c.group))}, ${q(c.name)}, ${q(c.category)}, ${q(c.description)}, ${q(c.style)}) on conflict (group_id) do update set name = excluded.name, category = excluded.category, description = excluded.description, building_style = excluded.building_style;`)
}
for (const s of SESSIONS) {
  const blocked = blockedSessions.get(s.id) ?? null
  sql.push(`insert into sessions (id, course_code, day, label, status, blocked_reason) values (${q(s.id)}, 'MKTG 2241-${s.section}', ${q(s.date)}, ${q(s.label)}, 'closed', ${q(blocked)}) on conflict (id) do update set day = excluded.day, label = excluded.label, blocked_reason = excluded.blocked_reason;`)
}
for (const e of schedule) {
  const s = SESSIONS.find((x) => x.section === e.section && x.day === e.day)!
  sql.push(`insert into session_groups (session_id, group_id, course_code, presentation_order) values (${q(s.id)}, ${q(groupId(e.section, e.group))}, 'MKTG 2241-${e.section}', ${e.order}) on conflict (session_id, group_id) do update set presentation_order = excluded.presentation_order;`)
}
sql.push('commit;')
await writeFile(path.join(PRIV, 'seed_production.sql'), sql.join('\n') + '\n')

// ---------------------------------------------------------------- console summary (counts only — no names, no grades)
console.log('Roster:', { '1101': rosterCount('1101'), '2241-01': rosterCount('01'), '2241-02': rosterCount('02'), total: roster.length })
for (const sec of ['01', '02'] as Section[]) console.log(`2241-${sec} groups:`, Object.fromEntries(groupCounts(membership.filter((m) => m.section === sec))))
console.log('Membership status:', statusCounts)
console.log('Schedule:', SESSIONS.map((s) => `${s.id}=[${schedule.filter((e) => e.section === s.section && e.day === s.day).map((e) => e.group).join(',')}]`).join(' '))
console.log('Blocked sessions:', blockedSessions.size)
console.log(`Issues for review: ${issues.length} (see private/unresolved_information.md)`)
