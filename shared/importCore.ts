/**
 * Pure helpers for the private data import (no file access): name normalization, CSV parsing,
 * Blackboard group codes, schedule parsing and membership reconciliation. Unit-tested in tests/unit/import.test.ts.
 */

export type Section = '01' | '02'
export type Course = '1101' | '2241'

/** Normalization for COMPARISON ONLY — the displayed name is always the roster's own spelling. */
export function normName(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[‘’ʼ`´]/g, "'").replace(/[‐-―]/g, '-')
    .toLowerCase().replace(/['\-.]/g, '').replace(/\s+/g, ' ').trim()
}
export const nameKey = (section: string, first: string, last: string) => `${section}|${normName(first)}|${normName(last)}`

/** Tidy a display name cell: trim, collapse inner whitespace. Keeps the instructor's capitalization. */
export const tidy = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim()

/** Minimal RFC-4180 CSV parser (quoted fields, doubled quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], field = '', q = false
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { field += '"'; i++ } else q = false }
      else field += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.some((x) => x !== '')) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((x) => x !== '')) rows.push(row)
  return rows
}

/** "Group_gc_7" → 7; anything else → null. */
export function groupNumberFromCode(code: string): number | null {
  const m = /^Group_gc_(\d+)$/i.exec(code.trim())
  return m ? Number(m[1]) : null
}

export interface ScheduleEntry { section: Section; day: 'tue' | 'fri'; order: number; group: number; label: string }

/** Parse "Group Presentation Schedule.txt": "Class 2241-0X" blocks, "Tuesday…"/"Friday…" headings, "Group N (Client)" lines. */
export function parseSchedule(text: string): ScheduleEntry[] {
  const out: ScheduleEntry[] = []
  let section: Section | null = null
  let day: 'tue' | 'fri' | null = null
  let order = 0
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const cls = /^Class\s+2241-(0[12])\b/i.exec(line)
    if (cls) { section = cls[1] as Section; day = null; continue }
    if (/^Tuesday\b/i.test(line)) { day = 'tue'; order = 0; continue }
    if (/^Friday\b/i.test(line)) { day = 'fri'; order = 0; continue }
    const g = /^Group\s+(\d+)\s*\((.+)\)\s*$/i.exec(line)
    if (g) {
      if (!section || !day) throw new Error(`Schedule line outside a class/day block: ${line}`)
      out.push({ section, day, order: ++order, group: Number(g[1]), label: g[2].trim() })
    }
  }
  return out
}

export type VerificationStatus =
  | 'VERIFIED_ACROSS_SOURCES' | 'PRIMARY_SOURCE_ONLY' | 'SUPPORTING_SOURCE_UNAVAILABLE'
  | 'NAME_ALIAS_RECONCILED' | 'CONFLICT_REQUIRES_REVIEW'

export interface Person { section: Section; first: string; last: string; group: number | null }
export interface Alias { section: Section; first: string; last: string; aliasFirst: string; aliasLast: string; note: string }

export interface MembershipRow {
  section: Section; first: string; last: string
  gradeGroup: number | null; blackboardGroup: number | null; blackboardName: string
  finalGroup: number | null; status: VerificationStatus; notes: string[]
}

/** Match key for a person, applying confirmed aliases (alias → canonical) only — never fuzzy matching. */
export function canonicalKey(section: string, first: string, last: string, aliases: Alias[]): string {
  const k = nameKey(section, first, last)
  const a = aliases.find((x) => nameKey(x.section, x.aliasFirst, x.aliasLast) === k)
  return a ? nameKey(a.section, a.first, a.last) : k
}

/**
 * Reconcile grade-sheet membership (primary) with a Blackboard groupmembers export (independent, may be absent).
 * The grade sheet group is the proposed final group unless the sources conflict, in which case finalGroup is null.
 */
export function reconcileMembership(grade: Person[], blackboard: Person[] | null, aliases: Alias[]): {
  rows: MembershipRow[]; blackboardOnly: Person[]
} {
  const bbByKey = new Map<string, Person>()
  for (const p of blackboard ?? []) bbByKey.set(canonicalKey(p.section, p.first, p.last, aliases), p)
  // Exact full-name match with a different first/last split (e.g. "Mary" + "Ann Frost" vs "Mary Ann" + "Frost").
  // Not fuzzy: the whole normalized name must be identical and unique within the section.
  const fullKey = (p: { section: string; first: string; last: string }) => `${p.section}|${normName(`${p.first} ${p.last}`)}`
  const bbByFull = new Map<string, Person[]>()
  for (const p of blackboard ?? []) bbByFull.set(fullKey(p), [...(bbByFull.get(fullKey(p)) ?? []), p])
  const used = new Set<string>()
  const rows: MembershipRow[] = grade.map((g) => {
    const key = canonicalKey(g.section, g.first, g.last, aliases)
    const notes: string[] = []
    if (blackboard === null) {
      return { section: g.section, first: g.first, last: g.last, gradeGroup: g.group, blackboardGroup: null, blackboardName: '',
        finalGroup: g.group, status: 'PRIMARY_SOURCE_ONLY', notes: ['No Blackboard groupmembers export for this section'] }
    }
    let key2 = key
    let bb = bbByKey.get(key)
    let splitNote = ''
    if (!bb) {
      const cands = bbByFull.get(fullKey(g)) ?? []
      if (cands.length === 1) {
        bb = cands[0]; key2 = canonicalKey(bb.section, bb.first, bb.last, aliases)
        splitNote = `Same full name split differently: grade sheet "${g.first} | ${g.last}", Blackboard "${bb.first} | ${bb.last}"`
      }
    }
    if (!bb) {
      return { section: g.section, first: g.first, last: g.last, gradeGroup: g.group, blackboardGroup: null, blackboardName: '',
        finalGroup: null, status: 'CONFLICT_REQUIRES_REVIEW', notes: ['Not found in the Blackboard groupmembers export'] }
    }
    used.add(key2)
    const viaAlias = nameKey(bb.section, bb.first, bb.last) !== nameKey(g.section, g.first, g.last)
    if (splitNote) notes.push(splitNote)
    else if (viaAlias) notes.push(`Blackboard lists this student as "${bb.first} ${bb.last}" (confirmed alias)`)
    if (g.group === null) notes.push('Grade sheet has no group number')
    if (bb.group !== g.group) {
      notes.push(`Group differs: grade sheet ${g.group ?? '—'}, Blackboard ${bb.group ?? '—'}`)
      return { section: g.section, first: g.first, last: g.last, gradeGroup: g.group, blackboardGroup: bb.group,
        blackboardName: `${bb.first} ${bb.last}`, finalGroup: null, status: 'CONFLICT_REQUIRES_REVIEW', notes }
    }
    return { section: g.section, first: g.first, last: g.last, gradeGroup: g.group, blackboardGroup: bb.group,
      blackboardName: `${bb.first} ${bb.last}`, finalGroup: g.group,
      status: viaAlias ? 'NAME_ALIAS_RECONCILED' : 'VERIFIED_ACROSS_SOURCES', notes }
  })
  const blackboardOnly = (blackboard ?? []).filter((p) => !used.has(canonicalKey(p.section, p.first, p.last, aliases)))
  return { rows, blackboardOnly }
}

/** Counts per group number for one section. */
export function groupCounts(rows: { finalGroup: number | null }[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const r of rows) if (r.finalGroup !== null) m.set(r.finalGroup, (m.get(r.finalGroup) ?? 0) + 1)
  return new Map([...m.entries()].sort((a, b) => a[0] - b[0]))
}

/** Escape a value for a CSV cell, neutralizing spreadsheet formulas. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (header: string[], rows: unknown[][]) =>
  [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
