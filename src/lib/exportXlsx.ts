/**
 * Instructor-only exports: Christmas_Campaign_Village_Results.xlsx (9 sheets) and per-sheet CSV.
 * Built in the instructor's browser from data only the instructor can read. No grades, no university ids, no e-mail.
 * Timestamps are written as real Excel datetimes in Eastern Time; text is protected against formula injection.
 */
import type { InstructorData } from './types.ts'
import { derive, analyzeSession, categoryScores, overallScore, AWARDS } from './analytics.ts'
import { bordaScore } from './scoring.ts'
import { TZ } from './time.ts'

export type Cell = string | number | boolean | Date | null
export interface Sheet { name: string; header: string[]; rows: Cell[][]; widths?: number[] }

/** Excel has no time zones: store the Eastern wall-clock time as a Date whose UTC fields equal ET fields. */
export function etDate(iso: string | null): Date | null {
  if (!iso) return null
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value)
  return new Date(Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')))
}
/** Neutralize spreadsheet formulas in text cells. */
export const safeText = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s)
const r4 = (v: number | null) => (v === null ? null : Math.round(v * 10000) / 10000)

export function buildSheets(d: InstructorData, approvedOverrides: Record<string, string> = {}): Sheet[] {
  const dv = derive(d)
  const sessLabel = (id: string) => d.sessions.find((s) => s.id === id)?.label ?? id
  const grp = (id: string) => dv.group(id)
  const analyses = d.sessions.map((s) => analyzeSession(dv, s.id))
  const Q = Array.from({ length: 10 }, (_, i) => `Q${i + 1}`)
  const CATS = ['Creative Impact', 'Presentation & Delivery', 'Real-World Potential', 'Slide Deck & Visuals', 'Strategy & Results']
  const latest = [...d.snapshots].reverse().find((s) => !s.revokedAt)

  const sheets: Sheet[] = [
    { name: '01_Session_Summary', header: ['Session', 'Date', 'Class', 'Group count', 'Participant count', 'Guest count', 'Evaluation count', 'Ballot count'],
      rows: d.sessions.map((s) => {
        const att = dv.attendanceRows.filter((a) => a.sessionId === s.id)
        return [s.label, s.day ? new Date(`${s.day}T00:00:00Z`) : null, s.courseCode, dv.groupsOf(s.id).length, att.length, att.filter((a) => a.isGuest).length,
          d.evaluations.filter((e) => e.sessionId === s.id).length, d.ballots.filter((b) => b.sessionId === s.id).length]
      }) },
    { name: '02_Group_Scores', header: ['Session', 'Class', 'Group', 'Client', 'Evaluator count', ...Q.map((q) => `${q} mean`), ...CATS.map((c) => `${c} mean`), 'Overall mean', 'Standard deviation', 'Median'],
      rows: analyses.flatMap((a) => a.scores.map((g) => {
        const gg = grp(g.groupId)!
        return [sessLabel(a.sessionId), gg.courseCode, gg.number, gg.client, g.n, ...g.qMeans.map(r4), ...g.catMeans.map(r4), r4(g.overall.mean), r4(g.overall.sd), r4(g.overall.median)]
      })) },
    { name: '03_Individual_Evaluations', header: ['Session', 'Evaluator class', 'First name', 'Last name', 'Guest', 'Evaluated group', 'Client', ...Q, ...CATS, 'Overall score', 'Original submission (ET)', 'Last update (ET)', 'Seconds spent'],
      rows: d.evaluations.map((e) => {
        const s = dv.student(e.studentId), g = grp(e.groupId)!
        const guest = s?.course !== d.sessions.find((x) => x.id === e.sessionId)?.courseCode
        return [sessLabel(e.sessionId), s?.course ?? '', s?.first ?? '', s?.last ?? '', guest ? 'Yes' : 'No', g.number, g.client, ...e.ratings, ...categoryScores(e.ratings).map(r4), r4(overallScore(e.ratings)),
          etDate(e.submittedAt), etDate(e.updatedAt), e.seconds]
      }) },
    { name: '04_Ranking_Results', header: ['Session', 'Group', 'Client', 'Eligible ballot count', 'First-place votes', 'First-place %', 'Mean normalized ranking score', 'Mean raw rank', 'Final ranking', 'Tie flag'],
      rows: analyses.flatMap((a) => a.ranking.map((r) => { const g = grp(r.groupId)!; return [sessLabel(a.sessionId), g.number, g.client, r.eligibleBallots, r.firstPlace, r4(r.firstPct), r4(r.meanNormalized), r4(r.meanRawRank), r.finalRank, r.tied ? 'TIE' : ''] })) },
    { name: '05_Individual_Ballots', header: ['Session', 'Evaluator class', 'Evaluator name', 'Guest', 'Ranked group', 'Client', 'Raw rank', 'Eligible group count', 'Normalized score', 'Used instructor exception', 'Submission (ET)'],
      rows: d.ballots.flatMap((b) => b.order.map((gid, i) => {
        const s = dv.student(b.studentId), g = grp(gid)!
        const guest = s?.course !== d.sessions.find((x) => x.id === b.sessionId)?.courseCode
        return [sessLabel(b.sessionId), s?.course ?? '', dv.studentName(b.studentId), guest ? 'Yes' : 'No', g.number, g.client, i + 1, b.order.length, r4(bordaScore(b.order.length, i + 1)), b.usedException ? 'Yes' : 'No', etDate(b.submittedAt)]
      })) },
    { name: '06_Attendance', header: ['Student class', 'First name', 'Last name', 'Visited session', 'Guest', 'Entry time (ET)', 'Last activity (ET)', 'Eligible evaluations', 'Completed evaluations', 'Ranking completed', 'Participation status'],
      rows: dv.attendanceRows.map((a) => [a.course, a.first, a.last, a.sessionLabel, a.isGuest ? 'Yes' : 'No', etDate(a.firstEntryAt), etDate(a.lastActivityAt), a.eligible, a.completed, a.ranked ? 'Yes' : 'No', a.status]) },
    { name: '07_Guest_Extra_Credit', header: ['Home class', 'First name', 'Last name', 'Visited session', 'Evaluations completed', 'Ranking completed', 'Participation status'],
      rows: dv.attendanceRows.filter((a) => a.isGuest).map((a) => [a.course, a.first, a.last, a.sessionLabel, a.completed, a.ranked ? 'Yes' : 'No', a.status]) },
    { name: '08_Awards', header: ['Session', 'Award', 'Winning group', 'Client', 'Underlying score', 'Approval status', 'Reveal time (ET)', 'Override reason', 'Data flags'],
      rows: analyses.flatMap((a) => AWARDS.map((aw) => {
        const prop = a.awards.find((x) => x.key === aw.key)!
        const approved = latest?.publicPayload.sessions.find((s) => s.id === a.sessionId)?.awards.find((x) => x.key === aw.key)
        const winner = approved ? grp(approved.groupId) : prop.winners.length === 1 ? grp(prop.winners[0]) : undefined
        return [sessLabel(a.sessionId), aw.title, winner?.number ?? (prop.winners.length > 1 ? `TIE: ${prop.winners.map((w) => grp(w)?.number).join(' / ')}` : ''), winner?.client ?? '',
          r4(prop.value), approved ? 'Approved' : 'Not approved', etDate(d.settings.revealAt), approvedOverrides[`${a.sessionId}:${aw.key}`] ?? '', prop.flags.join(' | ')]
      })) },
    { name: '09_Group_Membership', header: ['Class section', 'First name', 'Last name', 'Validated group number', 'Verification status'],
      rows: d.students.filter((s) => s.groupId).sort((a, b) => a.course.localeCompare(b.course) || a.last.localeCompare(b.last))
        .map((s) => [s.course, s.first, s.last, Number(s.groupId!.split('-g')[1]), 'Imported from validated roster (see private/group_membership_audit.csv)']) },
  ]
  return sheets.map((s) => ({ ...s, rows: s.rows.map((r) => r.map((c) => (typeof c === 'string' ? safeText(c) : c))) }))
}

export function sheetToCsv(s: Sheet): string {
  const cell = (c: Cell) => {
    if (c === null) return ''
    if (c instanceof Date) return c.toISOString().replace('T', ' ').slice(0, 19)
    const t = String(c)
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return '﻿' +[s.header, ...s.rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export async function buildWorkbook(sheets: Sheet[]): Promise<ArrayBuffer> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Christmas Campaign Village'
  wb.created = new Date()
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.addRow(s.header)
    for (const r of s.rows) ws.addRow(r)
    const head = ws.getRow(1)
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4D36' } }
    head.alignment = { vertical: 'middle', wrapText: true }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.header.length } }
    s.header.forEach((h, i) => {
      const col = ws.getColumn(i + 1)
      const isDate = /\(ET\)|^Date$/.test(h)
      const longest = Math.max(h.length * 0.9, ...s.rows.slice(0, 300).map((r) => (r[i] instanceof Date ? 18 : String(r[i] ?? '').length)))
      col.width = Math.min(48, Math.max(9, longest + 2))
      if (isDate) col.numFmt = h === 'Date' ? 'yyyy-mm-dd' : 'yyyy-mm-dd hh:mm:ss'
      else if (/mean|score|%|deviation|Median|Overall/i.test(h)) col.numFmt = '0.00'
    })
  }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
