import { useCallback, useEffect, useMemo, useState } from 'react'
import { backend, demoBackend } from '../backend/index.ts'
import { IS_DEMO } from '../config.ts'
import type { InstructorData, RawStatus } from '../lib/types.ts'
import { derive, analyzeSession, analyzeFestival, proposeAllAwards, incompleteSessions, fullGroupLabel, dayName, buildPublicAwards, qualityFlags, awardCategoryCount, WITHHELD } from '../lib/analytics.ts'
import { GRAND_VALUE, LOW_N, type GrandAnalysis, type GrandKey, type ProposedAward } from '../lib/scoring.ts'
import { formatET, easternToUtc, utcToEasternParts } from '../lib/time.ts'
import { CATEGORIES } from '../lib/questions.ts'
import { BarChart, Radar, Heatmap, Histogram, Composition, Progress } from '../components/Charts.tsx'
import { AwardsCeremony } from './WinnersReveal.tsx'
import { buildSheets, buildWorkbook, sheetToCsv, download } from '../lib/exportXlsx.ts'

const TABS = [['A', 'Sessions'], ['B', 'Attendance & Extra Credit'], ['C', 'Group Performance'], ['D', 'Visual Analytics'], ['E', 'Ranking Results'], ['F', 'Awards'], ['G', 'Data Quality'], ['H', 'Export Center']] as const
type Tab = typeof TABS[number][0]
const f1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(1))
const f2 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(2))

export function Instructor() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  useEffect(() => { backend().then((b) => b.isInstructor()).then(setAuthed).catch(() => setAuthed(false)) }, [])
  if (authed === null) return <div className="page-msg"><p className="loading">Checking instructor access…</p></div>
  if (!authed) return <SignIn onOk={() => setAuthed(true)} />
  return <Dashboard onSignOut={async () => { await (await backend()).signOut(); setAuthed(false) }} />
}

function SignIn({ onOk }: { onOk: () => void }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    const r = await (await backend()).signIn(email, pw)
    setBusy(false)
    if (r.ok) onOk(); else setErr(r.error ?? 'Sign-in failed.')
  }
  return (
    <div className="signin">
      <a href="#/" className="btn ghost small">← Village entrances</a>
      <h1 className="title small">Instructor Control Center</h1>
      {IS_DEMO ? (
        <div className="card">
          <p><strong>Demo mode.</strong> The demo dashboard uses fictional data and needs no password.</p>
          <button type="button" className="btn primary" onClick={async () => { await (await backend()).signIn('', ''); onOk() }}>Enter the demo dashboard</button>
        </div>
      ) : (
        <form className="card" onSubmit={submit}>
          <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="fine">Email-and-password sign-in through Supabase. Only accounts listed as instructors can see results.</p>
        </form>
      )}
    </div>
  )
}

function Dashboard({ onSignOut }: { onSignOut: () => void }) {
  const [data, setData] = useState<InstructorData | null>(null)
  const [tab, setTab] = useState<Tab>('A')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const load = useCallback(async () => {
    try { setData(await (await backend()).loadInstructorData()); setErr('') } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }, [])
  useEffect(() => { void load(); const t = setInterval(() => { if (!document.hidden) void load() }, 30000); return () => clearInterval(t) }, [load])
  const act = async (fn: () => Promise<void>, ok: string) => {
    try { await fn(); setMsg(ok); await load() } catch (e) { setMsg(`Failed: ${e instanceof Error ? e.message : String(e)}`) }
  }
  if (err && !data) return <div className="page-msg"><p className="error">{err}</p></div>
  if (!data) return <div className="page-msg"><p className="loading">Gathering the reports…</p></div>
  return (
    <div className="dash">
      <header className="dash-head">
        <div><h1>Instructor Control Center</h1><p className="muted">Server time {formatET(data.serverNow)} · {IS_DEMO ? 'DEMO data (fictional)' : 'Live data'}</p></div>
        <div className="row">
          <button type="button" className="btn small" onClick={() => void load()}>Refresh</button>
          {IS_DEMO && <button type="button" className="btn small" onClick={() => { if (confirm('Reset all demo data to the starting sample?')) { demoBackend()?.reset(); void load() } }}>Reset demo</button>}
          {IS_DEMO && <button type="button" className="btn small" onClick={() => { if (confirm('Remove all demo responses (empty village)?')) { demoBackend()?.clearResponses(); void load() } }}>Clear demo responses</button>}
          <button type="button" className="btn small" onClick={onSignOut}>Sign out</button>
        </div>
      </header>
      <nav className="dash-tabs" role="tablist" aria-label="Dashboard sections">
        {TABS.map(([k, t]) => <button key={k} role="tab" type="button" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span className="tab-key">{k}</span> {t}</button>)}
      </nav>
      {msg && <p className="notice" role="status">{msg} <button type="button" className="link" onClick={() => setMsg('')}>dismiss</button></p>}
      <section className="dash-body" role="tabpanel">
        {tab === 'A' && <Sessions d={data} act={act} />}
        {tab === 'B' && <Attendance d={data} act={act} />}
        {tab === 'C' && <Performance d={data} />}
        {tab === 'D' && <Analytics d={data} />}
        {tab === 'E' && <Rankings d={data} />}
        {tab === 'F' && <Awards d={data} act={act} />}
        {tab === 'G' && <Quality d={data} />}
        {tab === 'H' && <Exports d={data} />}
      </section>
    </div>
  )
}

type Act = (fn: () => Promise<void>, ok: string) => Promise<void>

function Sessions({ d, act }: { d: InstructorData; act: Act }) {
  const [sched, setSched] = useState<Record<string, { date: string; open: string; close: string }>>({})
  // The live server only allows open / pause / schedule on the session's own presentation date (Eastern). Anything else
  // needs an explicit, reasoned override that the server records in the audit log.
  const change = async (id: string, status: RawStatus, word: string, opensAt: string | null = null, closesAt: string | null = null) => {
    const s = d.sessions.find((x) => x.id === id)!, b = await backend()
    try { await b.setSessionStatus(id, status, opensAt, closesAt) } catch (e) {
      if (!(e instanceof Error) || !/wrong_presentation_date/.test(e.message)) throw e
      if (!confirm(`${s.label} is scheduled for ${s.day}. Ordinary controls cannot ${word.toLowerCase()} it on another date.

Use an EXCEPTIONAL OVERRIDE? It applies to that one day only and is recorded in the audit log.`))
        throw new Error('Not changed: a session can only be opened on its presentation date.', { cause: e })
      const reason = (prompt('Reason for the override (recorded in the audit log):') ?? '').trim()
      if (reason.length < 5) throw new Error('Not changed: an override needs a reason of at least 5 characters.', { cause: e })
      await b.setSessionStatus(id, status, opensAt, closesAt, { reason })
    }
  }
  const set = (id: string, status: RawStatus, word: string) => { if (confirm(`${word} "${d.sessions.find((s) => s.id === id)!.label}"?`)) void act(() => change(id, status, word), `${word}: done.`) }
  return (
    <div>
      {IS_DEMO && demoBackend() && (
        <div className="card demo-scenario">
          <p><strong>Demo scenario (private demo control).</strong> Currently: <strong>{demoBackend()!.scenario === 'friday' ? 'Friday' : 'Tuesday'}</strong>.
            Tuesday opens both Tuesday villages and locks both Friday villages; Friday closes the Tuesday villages and opens the Friday ones.
            In live mode, availability comes only from the server clock and your session settings.</p>
          <div className="row">
            <button type="button" className="btn small" aria-pressed={demoBackend()!.scenario === 'tuesday'} onClick={() => void act(async () => demoBackend()!.setScenario('tuesday'), 'Demo scenario: Tuesday.')}>Tuesday scenario</button>
            <button type="button" className="btn small" aria-pressed={demoBackend()!.scenario === 'friday'} onClick={() => void act(async () => demoBackend()!.setScenario('friday'), 'Demo scenario: Friday.')}>Friday scenario</button>
          </div>
        </div>
      )}
      <p className="muted">Default: every session stays <strong>closed</strong> until you open it. “Upcoming” is a closed session before its date. Times are Eastern.{!IS_DEMO && <> A session can be opened, paused or scheduled only on its own presentation date; left open, it closes itself at midnight.</>}</p>
      <div className="table-wrap"><table className="data">
        <thead><tr><th>Session</th><th>Date</th><th>Status</th><th>Presenting groups</th><th>Participants</th><th>Evaluations</th><th>Ballots</th><th>Controls</th></tr></thead>
        <tbody>{d.sessions.map((s) => {
          const g = d.groups.filter((x) => x.sessionId === s.id).sort((a, b) => a.order - b.order)
          const sc = sched[s.id] ?? { date: s.day, open: s.opensAt ? utcToEasternParts(s.opensAt).time : '09:00', close: s.closesAt ? utcToEasternParts(s.closesAt).time : '17:00' }
          return (
            <tr key={s.id}>
              <th scope="row">{s.label}{s.blockedReason && <div className="flag">Blocked: {s.blockedReason}</div>}</th>
              <td>{s.day}{s.rawStatus === 'scheduled' && s.opensAt && s.closesAt && <div className="fine">{formatET(s.opensAt)} → {formatET(s.closesAt)}</div>}</td>
              <td><span className={`status-badge ${s.status}`}>{s.status}</span><div className="fine">setting: {s.rawStatus}</div></td>
              <td>{g.map((x) => <div key={x.id}>G{x.number} {x.client}</div>)}</td>
              <td>{new Set(d.attendance.filter((a) => a.sessionId === s.id).map((a) => a.studentId)).size}</td>
              <td>{d.evaluations.filter((e) => e.sessionId === s.id).length}</td>
              <td>{d.ballots.filter((b) => b.sessionId === s.id).length}</td>
              <td className="controls">
                <button type="button" className="btn small primary" onClick={() => set(s.id, 'open', s.rawStatus === 'closed' && d.evaluations.some((e) => e.sessionId === s.id) ? 'Reopen' : 'Open')}>{d.evaluations.some((e) => e.sessionId === s.id) && s.rawStatus === 'closed' ? 'Reopen' : 'Open'}</button>
                <button type="button" className="btn small" onClick={() => set(s.id, 'paused', 'Pause')}>Pause</button>
                <button type="button" className="btn small" onClick={() => set(s.id, 'closed', 'Close')}>Close</button>
                <a className="btn small preview-btn" href={`#/preview/village/${s.id}`} aria-label={`Preview Village: ${s.label} (does not open the session)`}><span aria-hidden="true">👁 </span>Preview Village</a>
                <details><summary>Schedule…</summary>
                  <label>Date<input type="date" value={sc.date} onChange={(e) => setSched({ ...sched, [s.id]: { ...sc, date: e.target.value } })} /></label>
                  <label>Opens (ET)<input type="time" value={sc.open} onChange={(e) => setSched({ ...sched, [s.id]: { ...sc, open: e.target.value } })} /></label>
                  <label>Closes (ET)<input type="time" value={sc.close} onChange={(e) => setSched({ ...sched, [s.id]: { ...sc, close: e.target.value } })} /></label>
                  <button type="button" className="btn small" onClick={() => { const o = easternToUtc(sc.date, sc.open), c = easternToUtc(sc.date, sc.close); if (c <= o) { alert('Closing time must be after opening time.'); return } if (confirm(`Schedule ${s.label}: ${formatET(o)} → ${formatET(c)}?`)) void act(() => change(s.id, 'scheduled', 'Schedule', o, c), 'Schedule saved.') }}>Save schedule</button>
                </details>
                <details><summary>Block / unblock…</summary>
                  <BlockForm current={s.blockedReason ?? ''} onSave={(r) => void act(async () => (await backend()).setSessionBlock(s.id, r), r ? 'Session blocked.' : 'Session unblocked.')} />
                </details>
              </td>
            </tr>
          )
        })}</tbody>
      </table></div>
    </div>
  )
}
function BlockForm({ current, onSave }: { current: string; onSave: (r: string) => void }) {
  const [r, setR] = useState(current)
  return <div><label>Reason (empty = unblock)<input value={r} onChange={(e) => setR(e.target.value)} /></label><button type="button" className="btn small" onClick={() => onSave(r)}>Save</button></div>
}

function Attendance({ d, act }: { d: InstructorData; act: Act }) {
  const dv = useMemo(() => derive(d), [d])
  const [f, setF] = useState({ course: '', session: '', guest: '', status: '' })
  const rows = dv.attendanceRows.filter((a) => (!f.course || a.course === f.course) && (!f.session || a.sessionId === f.session) && (!f.guest || (f.guest === 'yes') === a.isGuest) && (!f.status || a.status === f.status))
  return (
    <div>
      <p className="muted">One row per student per visited session (repeat visits are not double-counted). Extra credit is <strong>never</strong> assigned automatically. Honor system: a name selection does not prove identity or attendance.</p>
      <div className="filters">
        <select aria-label="Filter by class" value={f.course} onChange={(e) => setF({ ...f, course: e.target.value })}><option value="">All classes</option>{['MKTG 1101', 'MKTG 2241-01', 'MKTG 2241-02'].map((c) => <option key={c}>{c}</option>)}</select>
        <select aria-label="Filter by session" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })}><option value="">All sessions</option>{d.sessions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        <select aria-label="Filter by guest status" value={f.guest} onChange={(e) => setF({ ...f, guest: e.target.value })}><option value="">Guests and presenters</option><option value="yes">Guests only</option><option value="no">Presenting section only</option></select>
        <select aria-label="Filter by completion" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Any completion</option>{['Entered only', 'Partially completed', 'Fully completed'].map((s) => <option key={s}>{s}</option>)}</select>
        <span className="muted">{rows.length} rows</span>
      </div>
      <div className="table-wrap"><table className="data">
        <thead><tr><th>Student</th><th>Home class</th><th>Visited session</th><th>Guest</th><th>Entry</th><th>Eligible</th><th>Completed</th><th>Ranking</th><th>Status</th><th>Exception</th></tr></thead>
        <tbody>{rows.map((a) => {
          const exc = d.exceptions.some((x) => x.sessionId === a.sessionId && x.studentId === a.studentId)
          return <tr key={`${a.sessionId}-${a.studentId}`}>
            <th scope="row">{a.first} {a.last}</th><td>{a.course}</td><td>{a.sessionLabel}</td><td>{a.isGuest ? 'Guest' : '—'}</td><td>{formatET(a.firstEntryAt)}</td>
            <td>{a.eligible}</td><td>{a.completed}</td><td>{a.ranked ? '✓' : '—'}</td><td>{a.status}</td>
            <td>{exc ? 'Granted' : !a.ranked && a.completed < a.eligible ? <button type="button" className="btn small" onClick={() => { const r = prompt(`Allow ${a.first} ${a.last} to rank without evaluating every group? Reason:`, 'Partial attendance'); if (r !== null) void act(async () => (await backend()).grantRankingException(a.sessionId, a.studentId, r), 'Exception granted.') }}>Allow ranking</button> : ''}</td>
          </tr>
        })}</tbody>
      </table></div>
    </div>
  )
}

function SessionPicker({ d, value, onChange }: { d: InstructorData; value: string; onChange: (v: string) => void }) {
  return <label className="picker">Session <select value={value} onChange={(e) => onChange(e.target.value)}>{d.sessions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
}

function Performance({ d }: { d: InstructorData }) {
  const dv = useMemo(() => derive(d), [d])
  return (
    <div>
      <p className="muted">Means of valid submitted evaluations. Missing evaluations are never counted as zero; extreme ratings are not removed. People’s Choice compares groups within one session; the three Grand Awards compare all presenting groups across both classes (section E). These are not grades.</p>
      {d.sessions.map((s) => {
        const a = analyzeSession(dv, s.id)
        return <div key={s.id} className="table-wrap"><h3>{s.label}</h3><table className="data">
          <thead><tr><th>Group / client</th><th>n</th><th>Overall</th>{CATEGORIES.map((c) => <th key={c.key}>{c.title}</th>)}<th>SD</th><th>Median</th><th>Guests only (n)</th><th>Presenting section only (n)</th></tr></thead>
          <tbody>{a.scores.map((g, i) => { const gg = a.groups[i]; return <tr key={g.groupId}><th scope="row">G{gg.number} {gg.client}</th><td>{g.n}</td><td><strong>{f1(g.overall.mean)}</strong></td>{g.catMeans.map((c, k) => <td key={k}>{f1(c)}</td>)}<td>{f1(g.overall.sd)}</td><td>{f1(g.overall.median)}</td><td>{f1(a.guestScores[i].overall.mean)} ({a.guestScores[i].n})</td><td>{f1(a.presentingScores[i].overall.mean)} ({a.presentingScores[i].n})</td></tr> })}</tbody>
        </table></div>
      })}
    </div>
  )
}

function Analytics({ d }: { d: InstructorData }) {
  const dv = useMemo(() => derive(d), [d])
  const [sid, setSid] = useState(d.sessions[0].id)
  const a = analyzeSession(dv, sid)
  const label = (gid: string) => { const g = dv.group(gid)!; return `G${g.number} ${g.client}` }
  const att = dv.attendanceRows.filter((x) => x.sessionId === sid)
  return (
    <div>
      <SessionPicker d={d} value={sid} onChange={setSid} />
      <div className="chart-grid">
        <BarChart title="Overall evaluation score (mean, 1–100)" rows={a.scores.map((g) => ({ label: label(g.groupId), value: g.overall.mean, n: g.n }))} />
        <Radar title="Category means (1–100)" axes={CATEGORIES.map((c) => c.title.split(' ')[0])} series={a.scores.map((g) => ({ name: label(g.groupId), values: g.catMeans }))} />
        <Heatmap title="Question-level means" cols={Array.from({ length: 10 }, (_, i) => `Q${i + 1}`)} rows={a.scores.map((g) => ({ label: label(g.groupId), values: g.qMeans, n: g.n }))} />
        <Histogram title="Rating distribution, all questions" values={dv.evals.filter((e) => e.sessionId === sid).flatMap((e) => e.ratings)} />
        <Composition title="Evaluator composition per group" rows={a.groups.map((g) => ({ label: label(g.id), a: dv.evals.filter((e) => e.sessionId === sid && e.groupId === g.id && !e.isGuest).length, b: dv.evals.filter((e) => e.sessionId === sid && e.groupId === g.id && e.isGuest).length }))} />
        <figure className="chart"><figcaption>Completion progress ({att.length} participants)</figcaption>
          <Progress label="Fully completed" done={att.filter((x) => x.status === 'Fully completed').length} total={att.length} />
          <Progress label="Partially completed" done={att.filter((x) => x.status === 'Partially completed').length} total={att.length} />
          <Progress label="Entered only" done={att.filter((x) => x.status === 'Entered only').length} total={att.length} />
          <Progress label="Ranking submitted" done={att.filter((x) => x.ranked).length} total={att.length} />
        </figure>
        <BarChart title="Mean normalized ranking score (0–100)" rows={a.ranking.map((r) => ({ label: label(r.groupId), value: r.meanNormalized, n: r.eligibleBallots, note: r.tied ? 'tie' : undefined }))} />
        <BarChart title="First-place votes" max={Math.max(1, ...a.ranking.map((r) => r.firstPlace))} rows={a.ranking.map((r) => ({ label: label(r.groupId), value: r.firstPlace, n: r.eligibleBallots }))} />
      </div>
      <p className="fine">Hover any bar or cell for exact values. Tables with the same numbers are in sections C and E and in the exports.</p>
    </div>
  )
}

function RankTable({ title, rows, label, winners = [] }: { title: string; rows: ReturnType<typeof analyzeSession>['ranking']; label: (g: string) => string; winners?: string[] }) {
  return <div className="table-wrap"><h4>{title}</h4><table className="data">
    <thead><tr><th>Group</th><th>Eligible ballots</th><th>Mean normalized score</th><th>1st-place votes</th><th>1st-place %</th><th>Mean raw rank</th><th>Rank</th></tr></thead>
    <tbody>{[...rows].sort((a, b) => (a.finalRank ?? 99) - (b.finalRank ?? 99)).map((r) => <tr key={r.groupId} className={winners.includes(r.groupId) ? 'winner-row' : ''}><th scope="row">{winners.includes(r.groupId) && <span className="win-star" aria-label="proposed winner">★ </span>}{label(r.groupId)}</th><td>{r.eligibleBallots}</td><td>{f2(r.meanNormalized)}</td><td>{r.firstPlace}</td><td>{f1(r.firstPct)}</td><td>{f2(r.meanRawRank)}</td><td>{r.finalRank ?? '—'}{r.tied && <span className="flag"> TIE</span>}</td></tr>)}</tbody>
  </table></div>
}

function Flags({ flags }: { flags: string[] }) {
  return flags.length ? <ul className="flag-list">{flags.map((f) => <li key={f} className="flag">⚠ {f}</li>)}</ul> : null
}

function Rankings({ d }: { d: InstructorData }) {
  const dv = useMemo(() => derive(d), [d])
  const analyses = useMemo(() => d.sessions.map((s) => analyzeSession(dv, s.id)), [d, dv])
  const fest = useMemo(() => analyzeFestival(dv, d), [d, dv])
  const label = (gid: string) => { const g = dv.group(gid)!; return `G${g.number} ${g.client}` }
  return (
    <div>
      <h3 className="section-head">Section A · People’s Choice — four session leaderboards</h3>
      <p className="muted">Each session is ranked only by the ballots submitted in that session, and only its presenting groups are eligible; scores are never combined across sessions. Method: normalized Borda, (m − r)/(m − 1) × 100, averaged over ballots on which the group was eligible. Own-group exclusions are not last-place votes; single-group ballots are ignored. Exact ties are flagged, never broken by group number.</p>
      {analyses.map((a) => {
        const s = d.sessions.find((x) => x.id === a.sessionId)!, pc = a.peoplesChoice
        return (
          <section key={a.sessionId} className="card pc-board" aria-label={`People's Choice leaderboard: ${s.label}`}>
            <h4>{dayName(s.day)} · {s.courseCode} — People’s Choice</h4>
            <p><strong>Proposed winner:</strong> {pc.winners.length === 1 ? <>{label(pc.winners[0])} · score {f2(pc.value)} · {pc.count} eligible ballot(s)</> : pc.winners.length ? <span className="flag">TIE: {pc.winners.map(label).join(' = ')}</span> : '— none yet'}</p>
            <Flags flags={pc.flags} />
            <RankTable title="All ballots (primary)" rows={a.ranking} label={label} winners={pc.winners} />
            <details><summary>Guest-only, presenting-section-only and full-ballot-only results</summary>
              <RankTable title="Guests only" rows={a.rankingGuests} label={label} />
              <RankTable title="Presenting section only" rows={a.rankingPresenting} label={label} />
              <RankTable title="Full-length ballots only" rows={a.rankingFull} label={label} />
            </details>
          </section>
        )
      })}
      <h3 className="section-head">Section B · Grand Award leaderboard — all {fest.rows.length} presenting groups</h3>
      <GrandBoard d={d} dv={dv} fest={fest} />
    </div>
  )
}

const GRAND_SHORT: Record<GrandKey, string> = { creative_excellence: 'Creative Excellence', business_impact: 'Business Impact', campaign_of_season: 'Campaign of the Season' }
function GrandBoard({ d, dv, fest }: { d: InstructorData; dv: ReturnType<typeof derive>; fest: GrandAnalysis }) {
  const [sortKey, setSortKey] = useState<GrandKey>('campaign_of_season')
  const [course, setCourse] = useState('all'), [sess, setSess] = useState('all')
  const courses = [...new Set(d.sessions.map((s) => s.courseCode))]
  const badges = (gid: string) => fest.awards.filter((a) => a.winners.includes(gid)).map((a) => GRAND_SHORT[a.key as GrandKey] + (a.winners.length > 1 ? ' (tie)' : ''))
  const shown = fest.rows.filter((r) => (course === 'all' || dv.group(r.groupId)?.courseCode === course) && (sess === 'all' || r.sessionId === sess))
  const val = GRAND_VALUE[sortKey]
  const sorted = [...shown].sort((a, b) => (val(b) ?? -1) - (val(a) ?? -1))
  return (
    <div>
      <p className="muted">One competition across both Digital Marketing classes and both presentation days. Group means use valid submitted evaluations only (missing evaluations are never zero, no ratings are trimmed, no session standardization). The common questionnaire supports comparison, but different sessions had different audiences, so identical rating standards across sessions are not guaranteed — review the flags and session table below before approving.</p>
      <ul className="grand-proposals">{fest.awards.map((a) => <li key={a.key}><strong>{GRAND_SHORT[a.key as GrandKey]}:</strong> {a.winners.length ? a.winners.map((w) => fullGroupLabel(d, dv.group(w))).join(' = ') : '— none yet'} {a.value !== null && <span className="muted">({f2(a.value)})</span>}{a.winners.length > 1 && <span className="flag"> TIE</span>}</li>)}</ul>
      <Flags flags={fest.flags} />
      <div className="row grand-controls">
        <span role="group" aria-label="Sort by award criterion" className="row">Sort by:
          {(Object.keys(GRAND_SHORT) as GrandKey[]).map((k) => <button key={k} type="button" className={`btn small${sortKey === k ? ' primary' : ''}`} aria-pressed={sortKey === k} onClick={() => setSortKey(k)}>{k === 'creative_excellence' ? 'Creative Impact' : k === 'business_impact' ? 'Real-World Potential' : 'Overall'}</button>)}
        </span>
        <label className="picker">Class <select value={course} onChange={(e) => setCourse(e.target.value)}><option value="all">Both classes</option>{courses.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="picker">Session <select value={sess} onChange={(e) => setSess(e.target.value)}><option value="all">All sessions</option>{d.sessions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      </div>
      <p className="fine" role="status">Showing {sorted.length} of {fest.rows.length} groups. Filters are for diagnosis only — the Grand Award proposals above always compare all {fest.rows.length} groups.</p>
      <div className="table-wrap"><table className="data grand-board">
        <thead><tr><th>Class</th><th>Day</th><th>Group</th><th>Client</th><th>Evaluators</th><th>Creative Impact</th><th>Real-World Potential</th><th>Overall</th>
          {CATEGORIES.map((c, i) => (i === 0 || i === 2 ? null : <th key={c.key}>{c.title}</th>))}<th>SD</th><th>Median</th><th>Guests only (n)</th><th>Presenting section only (n)</th><th>Proposed awards</th></tr></thead>
        <tbody>{sorted.map((r) => {
          const g = dv.group(r.groupId)!, s = d.sessions.find((x) => x.id === r.sessionId)!, b = badges(r.groupId)
          return <tr key={r.groupId} className={b.length ? 'winner-row' : r.n === 0 ? 'warn' : ''}>
            <td>{g.courseCode}</td><td>{dayName(s.day)}</td><th scope="row">G{g.number}</th><td>{g.client}</td><td>{r.n}{r.n > 0 && r.n < LOW_N && <span className="flag"> low</span>}</td>
            <td className={sortKey === 'creative_excellence' ? 'sorted' : ''}>{f2(r.creative)}</td><td className={sortKey === 'business_impact' ? 'sorted' : ''}>{f2(r.realWorld)}</td><td className={sortKey === 'campaign_of_season' ? 'sorted' : ''}><strong>{f2(r.overall.mean)}</strong></td>
            {r.catMeans.map((c, i) => (i === 0 || i === 2 ? null : <td key={i}>{f1(c)}</td>))}<td>{f1(r.overall.sd)}</td><td>{f1(r.overall.median)}</td>
            <td>{f1(r.guests.mean)} ({r.guests.n})</td><td>{f1(r.presenting.mean)} ({r.presenting.n})</td><td>{b.map((x) => <span key={x} className="award-badge">★ {x}</span>)}</td>
          </tr>
        })}</tbody>
      </table></div>
      <div className="table-wrap"><h4>Audience and rating tendency by session</h4><table className="data">
        <thead><tr><th>Session</th><th>Evaluations</th><th>Guest share</th><th>Mean overall rating</th></tr></thead>
        <tbody>{fest.sessions.map((s) => <tr key={s.sessionId}><th scope="row">{d.sessions.find((x) => x.id === s.sessionId)?.label}</th><td>{s.n}</td><td>{s.guestShare === null ? '—' : `${s.guestShare.toFixed(0)}%`}</td><td>{f1(s.meanOverall)}</td></tr>)}</tbody>
      </table></div>
    </div>
  )
}

function Awards({ d, act }: { d: InstructorData; act: Act }) {
  const dv = useMemo(() => derive(d), [d])
  const all = useMemo(() => proposeAllAwards(dv, d), [d, dv])
  const incomplete = useMemo(() => incompleteSessions(d), [d])
  const fest = useMemo(() => analyzeFestival(dv, d), [d, dv])
  const latest = [...d.snapshots].reverse().find((s) => !s.revokedAt)
  const released = !!latest && Date.parse(d.serverNow) >= Date.parse(d.settings.revealAt)
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(all.filter((x) => x.proposal.winners.length === 1).map((x) => [x.slot, x.proposal.winners[0]])))
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState(''), [ack, setAck] = useState('')
  const [preview, setPreview] = useState(false)
  const ra = utcToEasternParts(d.settings.revealAt)
  const [rev, setRev] = useState(ra)
  const needsReason = (slot: string, p: ProposedAward) => !!chosen[slot] && !(p.winners.length === 1 && p.winners[0] === chosen[slot])
  const unresolved = all.filter((x) => !chosen[x.slot])
  const missingReasons = all.filter((x) => needsReason(x.slot, x.proposal) && !reasons[x.slot]?.trim())
  const titleOf = (x: typeof all[number]) => (x.meta.scope === 'SESSION' ? `${x.meta.title} — ${d.sessions.find((s) => s.id === x.proposal.sessionId)?.label}` : x.meta.title)
  const approve = () => {
    if (unresolved.length) { alert(`Every award category needs a decision (a winner, or “No award” with a reason). Unresolved:\n${unresolved.map(titleOf).join('\n')}`); return }
    if (missingReasons.length) { alert(`Please give a reason for every override, tie resolution or withheld award:\n${missingReasons.map(titleOf).join('\n')}`); return }
    if (incomplete.length && ack.trim().length < 5) { alert('Some sessions are not complete. Grand Awards would be provisional — give a reason (at least 5 characters) in the box above, or wait until all four sessions have concluded.'); return }
    const pub = buildPublicAwards(d, chosen)
    const details = {
      structure: '7 categories: 4 session People’s Choice + 3 festival Grand Awards',
      proposals: all.map((x) => ({ slot: x.slot, key: x.meta.key, scope: x.meta.scope, sessionId: x.proposal.sessionId, winners: x.proposal.winners, value: x.proposal.value, count: x.proposal.count, flags: x.proposal.flags })),
      chosen, overrides: Object.fromEntries(all.filter((x) => needsReason(x.slot, x.proposal)).map((x) => [x.slot, reasons[x.slot]])),
      incompleteSessions: incomplete, incompleteAcknowledgement: incomplete.length ? ack : null, festivalFlags: fest.flags,
    }
    if (confirm(`Approve all ${all.length} award categories? The snapshot is published automatically at ${formatET(d.settings.revealAt)} (unless you revoke it before then).`)) void act(async () => (await backend()).approveAwards(pub, details, notes), 'Award snapshot approved.')
  }
  const row = (x: typeof all[number], options: { id: string; label: string }[]) => {
    const p = x.proposal, lab = (gid: string) => fullGroupLabel(d, dv.group(gid))
    return <tr key={x.slot} className={!chosen[x.slot] ? 'warn' : ''}>
      <th scope="row">{x.meta.scope === 'SESSION' ? <>{x.meta.title}<br /><span className="fine">{d.sessions.find((s) => s.id === p.sessionId)?.label}</span></> : x.meta.title}</th>
      <td className="fine">{x.meta.basis}</td>
      <td>{p.winners.length ? p.winners.map(lab).join(' = ') : '—'}</td><td>{f2(p.value)}</td><td>{p.count ?? '—'}</td>
      <td><Flags flags={p.flags} /></td>
      <td><select aria-label={`Winner to approve: ${titleOf(x)}`} value={chosen[x.slot] ?? ''} disabled={released} onChange={(e) => setChosen({ ...chosen, [x.slot]: e.target.value })}>
        <option value="">— choose —</option>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}<option value={WITHHELD}>No award — withhold (reason required)</option></select></td>
      <td>{needsReason(x.slot, p) ? <input aria-label={`Reason for ${titleOf(x)}`} value={reasons[x.slot] ?? ''} onChange={(e) => setReasons({ ...reasons, [x.slot]: e.target.value })} placeholder="Required" /> : ''}</td>
    </tr>
  }
  const head = <thead><tr><th>Award</th><th>Basis</th><th>Proposed</th><th>Score</th><th>Ballots / evaluators</th><th>Flags</th><th>Winner to approve</th><th>Override reason</th></tr></thead>
  const pcs = all.filter((x) => x.meta.scope === 'SESSION'), grand = all.filter((x) => x.meta.scope === 'FESTIVAL')
  return (
    <div>
      <div className="card award-status">
        <p><strong>Reveal time:</strong> {formatET(d.settings.revealAt)} · <strong>Status:</strong> {released ? 'RELEASED (locked)' : latest ? `Approved ${formatET(latest.approvedAt)} — will publish at the reveal time` : 'Not approved — students will see “The results are being finalized”.'}</p>
        {!released && <div className="row">
          <label>Reveal date<input type="date" value={rev.date} onChange={(e) => setRev({ ...rev, date: e.target.value })} /></label>
          <label>Time (ET)<input type="time" value={rev.time} onChange={(e) => setRev({ ...rev, time: e.target.value })} /></label>
          <button type="button" className="btn small" onClick={() => { const iso = easternToUtc(rev.date, rev.time); if (confirm(`Set the reveal to ${formatET(iso)}?`)) void act(async () => (await backend()).setRevealAt(iso), 'Reveal time saved.') }}>Save reveal time</button>
          {latest && <button type="button" className="btn small" onClick={() => { if (confirm('Revoke the approved snapshot? Nothing will be revealed until you approve again.')) void act(async () => (await backend()).revokeAwards(), 'Approval revoked.') }}>Revoke approval</button>}
          <a className="btn small preview-btn" href="#/preview/awards"><span aria-hidden="true">👁 </span>Preview Winners Reveal (fictional rehearsal)</a>
          {latest && <button type="button" className="btn small" onClick={() => setPreview(!preview)}>{preview ? 'Hide' : 'Privately preview'} ceremony</button>}
        </div>}
      </div>
      {preview && latest && <AwardsCeremony awards={latest.publicPayload} preview />}
      <h3 className="section-head">Section C · Award approval — exactly {awardCategoryCount(d.sessions.length)} award categories</h3>
      <p className="muted">{pcs.length} session-level People’s Choice Awards (each from its own session’s ranking ballots) and {grand.length} festival-wide Grand Awards (comparing all {fest.rows.length} presenting groups of both classes). A group may win more than one award. Nothing is approved automatically.</p>
      {incomplete.length > 0 && !released && <div className="card warn-card" role="alert">
        <p><strong>Not every session has concluded.</strong> Grand Awards and the affected People’s Choice Awards would be provisional:</p>
        <ul>{incomplete.map((x) => <li key={x.sessionId}>{x.label}: {x.reason}</li>)}</ul>
        <label>Reason for approving before every session has concluded (required to approve now)<textarea value={ack} onChange={(e) => setAck(e.target.value)} /></label>
      </div>}
      <div className="table-wrap"><h4>Session-level People’s Choice Awards ({pcs.length})</h4><table className="data">{head}
        <tbody>{pcs.map((x) => row(x, dv.groupsOf(x.proposal.sessionId!).map((g) => ({ id: g.id, label: `G${g.number} ${g.client}` }))))}</tbody></table></div>
      <div className="table-wrap"><h4>Festival-wide Grand Awards ({grand.length}) — all {fest.rows.length} presenting groups</h4><table className="data">{head}
        <tbody>{grand.map((x) => row(x, d.sessions.flatMap((s) => dv.groupsOf(s.id)).map((g) => ({ id: g.id, label: fullGroupLabel(d, g) }))))}</tbody></table></div>
      {!released && <div className="card">
        <label>Notes for the record<textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <button type="button" className="btn gold" onClick={approve}>Approve award snapshot</button>
        <p className="fine">Only winners (award, class section, day, group number, client, building) become public — no scores, ballots or attendance. The snapshot is frozen once approved; results are not recalculated afterwards. Grand Award winners stay private until the reveal time even after approval.</p>
      </div>}
    </div>
  )
}

function Quality({ d }: { d: InstructorData }) {
  const dv = useMemo(() => derive(d), [d])
  const flags = qualityFlags(dv.evals, d.settings.rapidSeconds)
  const auditCount = (kind: string, err?: string) => d.audit.filter((x) => x.kind === kind && (!err || x.detail.error === err))
  const rows: [string, string, number, string][] = [
    ['Membership / roster', 'Sessions blocked for membership review', d.sessions.filter((s) => s.blockedReason).length, 'See private/unresolved_information.md for import discrepancies.'],
    ['Incomplete evaluations', 'Participants who entered but did not finish', dv.attendanceRows.filter((a) => a.status !== 'Fully completed').length, 'Partial participation is normal between presentations.'],
    ['Invalid ballots', 'Rejected ranking submissions', auditCount('ballot_rejected').length, 'Mostly “evaluations incomplete” attempts.'],
    ['Duplicate attempts', 'Second submission from another browser', auditCount('evaluation_duplicate').length + auditCount('ballot_duplicate').length, 'Possible shared names or multiple devices.'],
    ['Self-evaluation attempts', 'Blocked by the server', auditCount('evaluation_rejected', 'self_evaluation').length + auditCount('ballot_rejected', 'self_ranking').length, 'The interface hides these; attempts suggest tampering.'],
    ['Rapid submissions', `All ten answered in under ${d.settings.rapidSeconds}s`, flags.filter((f) => f.kind === 'rapid').length, 'Not invalidated automatically.'],
    ['Straight-lining', 'Same value for all ten questions', flags.filter((f) => f.kind === 'straightline').length, 'Not invalidated automatically.'],
    ['Extreme ratings', '>40 points from the group mean', flags.filter((f) => f.kind === 'extreme').length, 'Kept in all averages.'],
  ]
  return (
    <div>
      <div className="table-wrap"><table className="data"><thead><tr><th>Check</th><th>Meaning</th><th>Count</th><th>Note</th></tr></thead>
        <tbody>{rows.map(([a, b, n, c]) => <tr key={a} className={n ? 'warn' : ''}><th scope="row">{a}</th><td>{b}</td><td>{n}</td><td className="fine">{c}</td></tr>)}</tbody></table></div>
      {flags.length > 0 && <div className="table-wrap"><h4>Flagged evaluations (for review only)</h4><table className="data"><thead><tr><th>Session</th><th>Evaluator</th><th>Group</th><th>Flag</th><th>Detail</th></tr></thead>
        <tbody>{flags.map((f, i) => <tr key={i}><td>{f.sessionId}</td><td>{dv.studentName(f.studentId)}</td><td>{dv.group(f.groupId)?.client}</td><td>{f.kind}</td><td>{f.detail}</td></tr>)}</tbody></table></div>}
    </div>
  )
}

function Exports({ d }: { d: InstructorData }) {
  const sheets = useMemo(() => buildSheets(d), [d])
  const [busy, setBusy] = useState(false)
  const stamp = new Date().toISOString().slice(0, 10)
  return (
    <div>
      <p className="muted">Private downloads built in this browser from data only you can read. No grades, university IDs or e-mail addresses. Eastern Time; real Excel numbers and dates; frozen headers, filters; formula-injection protected.</p>
      <button type="button" className="btn gold" disabled={busy} onClick={async () => { setBusy(true); try { download('Christmas_Campaign_Village_Results.xlsx', await buildWorkbook(sheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') } finally { setBusy(false) } }}>
        {busy ? 'Preparing…' : 'Download Christmas_Campaign_Village_Results.xlsx'}</button>
      <ul className="csv-list">{sheets.map((s) => <li key={s.name}><button type="button" className="link" onClick={() => download(`${s.name}_${stamp}.csv`, sheetToCsv(s), 'text/csv;charset=utf-8')}>{s.name}.csv</button> <span className="fine">({s.rows.length} rows)</span></li>)}</ul>
    </div>
  )
}
