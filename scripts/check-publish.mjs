#!/usr/bin/env node
/**
 * Publish-safety check. Run before every commit/deploy:  npm run check:publish  [-- --require-dist]
 *
 * Scans what would be published — git-tracked files, untracked-but-not-ignored files, the full git history
 * (all commits, all branches, patches and messages) and the built site in dist/ (JS, CSS, HTML, JSON, SVG, maps) —
 * for private material:
 *   • forbidden paths (Resources/, private/, spreadsheets, documents, .env, production seed, DB dumps)
 *   • source maps in the build
 *   • secret keys (Supabase secret/service-role keys, private keys)
 *   • real student names (full names from private/roster.json, when present on this machine)
 *   • real e-mail addresses and university IDs found in Resources/ (read in memory only; never written anywhere)
 *   • any e-mail address in tracked source/docs (only example.* domains are allowed)
 *
 * On a machine without Resources/ and private/ (e.g. CI) the name/ID/e-mail needle checks are skipped and reported
 * as skipped; the pattern checks still run. Exit code 1 on any finding. Findings are printed WITHOUT the matched
 * private value (only file, line and the kind of match), so the output itself is safe to share.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
if (!existsSync(path.join(ROOT, 'package.json')) || !existsSync(path.join(ROOT, 'src'))) {
  console.error(`check-publish: unexpected project root ${ROOT}`); process.exit(2)
}
const REQUIRE_DIST = process.argv.includes('--require-dist')
const findings = []
const add = (where, kind) => findings.push(`${where}: ${kind}`)
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })

// ------------------------------------------------------------------ 1. what would be published
const tracked = git('ls-files', '-z', '--cached').split('\0').filter(Boolean)
const untracked = git('ls-files', '-z', '--others', '--exclude-standard').split('\0').filter(Boolean)
const publishable = [...new Set([...tracked, ...untracked])]

const FORBIDDEN_PATH = [
  [/^Resources\//i, 'source material folder Resources/'],
  [/^private\//i, 'private/ folder'],
  [/\.(xlsx|xlsm|xls|csv|docx|pptx|pdf|dump|sql\.gz|sqlite|db)$/i, 'spreadsheet/document/database file'],
  [/(^|\/)\.env(\.|$)(?!example$)/i, 'environment file'],
  [/seed_production/i, 'production seed'],
  [/(^|\/)\.pg-test\//, 'local test database'],
]
for (const f of publishable) for (const [re, kind] of FORBIDDEN_PATH) if (re.test(f)) add(f, `forbidden path (${kind})`)

// ------------------------------------------------------------------ 2. private needles (memory only)
const needles = [] // { kind, value, re }
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pushNeedle = (kind, value, wordish = true) => {
  const v = String(value ?? '').trim()
  if (v.length < 4) return
  needles.push({ kind, re: new RegExp(wordish ? `(?<![\\p{L}\\p{N}])${esc(v).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])` : esc(v), 'iu') })
}
let needleSource = 'none (Resources/ and private/ not present: name/ID/e-mail needle checks SKIPPED)'
const addPerson = (s) => {
  pushNeedle('real student full name', `${s.first} ${s.last}`)
  // first and last name split into separate fields/literals close together (e.g. first: 'A', last: 'B')
  const f = esc(s.first.trim()).replace(/\s+/g, '\\s+'), l = esc(s.last.trim()).replace(/\s+/g, '\\s+')
  if (s.first.trim().length >= 2 && s.last.trim().length >= 3) {
    const B = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])'
    needles.push({ kind: 'real student first + last name near each other', re: new RegExp(`${B}${f}${E}[^\\n]{0,60}?${B}${l}${E}|${B}${l}${E}[^\\n]{0,60}?${B}${f}${E}`, 'iu') })
  }
}
const rosterFile = path.join(ROOT, 'private', 'roster.json')
if (existsSync(rosterFile)) {
  const roster = JSON.parse(readFileSync(rosterFile, 'utf8'))
  for (const s of roster.students) addPerson(s)
  const aliasFile = path.join(ROOT, 'private', 'confirmed_aliases.json')
  if (existsSync(aliasFile)) for (const x of JSON.parse(readFileSync(aliasFile, 'utf8')).aliases) addPerson({ first: x.aliasFirst, last: x.aliasLast })
  needleSource = `private/roster.json (${roster.students.length} names)`
}
const RES = path.join(ROOT, 'Resources')
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const ID_HEADER = /student\s*id|^\s*id\s*$|user\s*name|username|banner|stu\s*id/i
if (existsSync(RES)) {
  let emails = 0, ids = 0
  const take = (cells) => {
    for (const c of cells) {
      for (const m of String(c ?? '').match(EMAIL) ?? []) { pushNeedle('real e-mail address', m, false); emails++ }
    }
  }
  const files = readdirSync(RES)
  for (const f of files.filter((x) => /\.csv$/i.test(x))) {
    const raw = readFileSync(path.join(RES, f), 'utf8'), text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
    const rows = text.split(/\r?\n/).map((l) => l.split(',').map((c) => c.replace(/^"|"$/g, '')))
    const idCols = (rows[0] ?? []).map((h, i) => (ID_HEADER.test(h) ? i : -1)).filter((i) => i >= 0)
    for (const r of rows) { take(r); for (const i of idCols) if (r[i] && r !== rows[0]) { pushNeedle('university ID / username', r[i]); ids++ } }
  }
  const ExcelJS = (await import('exceljs')).default
  for (const f of files.filter((x) => /\.(xlsx|xlsm)$/i.test(x))) {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(path.join(RES, f)) // cell values only; macros are never executed
    wb.eachSheet((ws) => {
      const idCols = new Set()
      for (let r = 1; r <= 6; r++) ws.getRow(r).eachCell((cell, c) => { if (ID_HEADER.test(String(cell.text ?? ''))) idCols.add(c) })
      ws.eachRow((row, r) => {
        row.eachCell((cell, c) => {
          const t = String(cell.text ?? '')
          take([t])
          if (r > 1 && idCols.has(c) && /^[A-Za-z]?\d{5,10}$/.test(t.trim())) { pushNeedle('university ID / username', t.trim()); ids++ }
        })
      })
    })
  }
  needleSource += `; Resources/ (${emails} e-mail and ${ids} ID values held in memory only)`
}

// ------------------------------------------------------------------ 3. text scanners
const SECRET = [
  [/sb_secret_[A-Za-z0-9_-]{10,}/, 'Supabase secret key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key block'],
  [/SERVICE_ROLE_KEY\s*[=:]\s*['"]?ey[A-Za-z0-9_-]{20,}/i, 'service-role key assignment'],
  [/postgres(ql)?:\/\/[^:\s'"]+:[^@\s'"]{6,}@/i, 'database URL with password'],
]
function jwtRoles(text) {
  const out = []
  for (const m of text.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g) ?? []) {
    try { const p = JSON.parse(Buffer.from(m.split('.')[1], 'base64url').toString('utf8')); if (p.role && p.role !== 'anon') out.push(p.role) } catch { /* not a JWT */ }
  }
  return out
}
const ALLOWED_EMAIL = /@(example\.(com|org|edu|net)|anthropic\.com)$/i
function scanText(where, text, { emails }) {
  for (const [re, kind] of SECRET) if (re.test(text)) add(where, kind)
  for (const role of jwtRoles(text)) add(where, `JWT with role "${role}" (only the anon/publishable key may be published)`)
  if (/fairfield\.edu/i.test(text) && /[A-Za-z0-9._%+-]+@(student\.)?fairfield\.edu/i.test(text)) add(where, 'university e-mail address')
  if (emails) for (const m of text.match(EMAIL) ?? []) if (!ALLOWED_EMAIL.test(m)) add(where, 'e-mail address (only example.* domains allowed in source/docs)')
  for (const n of needles) {
    const m = n.re.exec(text)
    if (m) {
      const line = text.slice(0, m.index).split('\n').length
      add(`${where}:${line}`, n.kind)
    }
  }
}
const TEXT_EXT = /\.(m?[jt]sx?|mjs|cjs|css|html?|json|svg|md|txt|sql|toml|ya?ml|map|webmanifest|xml|gitignore)$/i

// tracked + untracked working-tree files
let scanned = 0
for (const f of publishable) {
  const full = path.join(ROOT, f)
  if (!existsSync(full) || statSync(full).size > 20 * 1024 * 1024) continue
  if (!TEXT_EXT.test(f) && !/^[^.]+$/.test(path.basename(f))) continue
  scanText(f, readFileSync(full, 'utf8'), { emails: !/package-lock\.json$/.test(f) })
  scanned++
}

// git history (every commit reachable from any ref: patches + messages)
let historyCommits
try {
  historyCommits = Number(git('rev-list', '--all', '--count').trim()) || 0
} catch { historyCommits = 0 }
if (historyCommits > 0) {
  const names = git('log', '--all', '--name-only', '--pretty=format:')
  for (const f of new Set(names.split('\n').filter(Boolean))) for (const [re, kind] of FORBIDDEN_PATH) if (re.test(f)) add(`git history: ${f}`, `forbidden path ever committed (${kind})`)
  const log = git('log', '--all', '-p', '--no-color', '--pretty=format:commit %H%n%an%n%B', '--', '.', ':(exclude)package-lock.json')
  scanText('git history', log, { emails: false })
}

// built site
const DIST = path.join(ROOT, 'dist')
let distFiles = 0
if (existsSync(DIST)) {
  const walk = (d) => readdirSync(d).flatMap((x) => { const p = path.join(d, x); return statSync(p).isDirectory() ? walk(p) : [p] })
  for (const p of walk(DIST)) {
    const rel = path.relative(ROOT, p).replaceAll('\\', '/')
    distFiles++
    if (/\.map$/i.test(p)) add(rel, 'source map in build')
    for (const [re, kind] of FORBIDDEN_PATH.slice(2, 4)) if (re.test(p)) add(rel, `forbidden file in build (${kind})`)
    if (!TEXT_EXT.test(p)) continue
    const text = readFileSync(p, 'utf8')
    if (/sourceMappingURL=/.test(text)) add(rel, 'sourceMappingURL reference')
    if (/Resources\/|private\/roster|seed_production/.test(text)) add(rel, 'reference to private path')
    scanText(rel, text, { emails: false })
  }
} else if (REQUIRE_DIST) add('dist/', 'missing — run npm run build first')

// ------------------------------------------------------------------ 4. report
console.log(`check-publish: ${scanned} working-tree files, ${historyCommits} commits, ${distFiles} build files scanned.`)
console.log(`check-publish: private needles from ${needleSource}.`)
if (findings.length) {
  console.error(`\nPUBLISH CHECK FAILED — ${findings.length} finding(s) (private values are not printed):`)
  for (const f of [...new Set(findings)]) console.error('  • ' + f)
  process.exit(1)
}
console.log('PUBLISH CHECK PASSED — no private material found.')
