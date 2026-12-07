import { useCallback, useEffect, useMemo, useState } from 'react'
import { backend, demoBackend } from '../backend/index.ts'
import { IS_DEMO } from '../config.ts'
import type { InstructorData, RawStatus } from '../lib/types.ts'
import { derive, analyzeSession, buildPublicAwards, qualityFlags, AWARDS } from '../lib/analytics.ts'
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
      <p className="muted">Means of valid submitted evaluations. Missing evaluations are never counted as zero; extreme ratings are not removed. Groups are compared only within their own session. These are not grades.</p>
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

function RankTable({ title, rows, label }: { title: string; rows: ReturnType<typeof analyzeSession>['ranking']; label: (g: string) => string }) {
  return <div className="table-wrap"><h4>{title}</h4><table className="data">
    <thead><tr><th>Group</th><th>Eligible ballots</th><th>Mean normalized score</th><th>1st-place votes</th><th>1st-place %</th><th>Mean raw rank</th><th>Rank</th></tr></thead>
    <tbody>{[...rows].sort((a, b) => (a.finalRank ?? 99) - (b.finalRank ?? 99)).map((r) => <tr key={r.groupId}><th scope="row">{label(r.groupId)}</th><td>{r.eligibleBallots}</td><td>{f2(r.meanNormalized)}</td><td>{r.firstPlace}</td><td>{f1(r.firstPct)}</td><td>{f2(r.meanRawRank)}</td><td>{r.finalRank ?? '—'}{r.tied && <span className="flag"> TIE</span>}</td></tr>)}</tbody>
  </table></div>
}

function Rankings({ d }: { d: InstructorData }) {
  const dv = useMemo(() => derive(d), [d])
  const [sid, setSid] = useState(d.sessions[0].id)
  const a = analyzeSession(dv, sid)
  const label = (gid: string) => { const g = dv.group(gid)!; return `G${g.number} ${g.client}` }
  return (
    <div>
      <SessionPicker d={d} value={sid} onChange={setSid} />
      <p className="muted">Primary method: normalized Borda, (m − r)/(m − 1) × 100, averaged over ballots on which the group was eligible. Own-group exclusions are not last-place votes; single-group ballots are ignored. This corrects for ballot length but not for peer-group or audience-composition bias. Exact ties are flagged, never broken by group number.</p>
      <RankTable title="All ballots (primary)" rows={a.ranking} label={label} />
      <RankTable title="Guests only" rows={a.rankingGuests} label={label} />
      <RankTable title="Presenting section only" rows={a.rankingPresenting} label={label} />
      <RankTable title="Full-length ballots only" rows={a.rankingFull} label={label} />
    </div>
  )
}

function Awards({ d, act }: { d: InstructorData; act: Act }) {
  const dv = useMemo(() => derive(d), [d])
  const analyses = useMemo(() => d.sessions.map((s) => analyzeSession(dv, s.id)), [d, dv])
  const latest = [...d.snapshots].reverse().find((s) => !s.revokedAt)
  const released = !!latest && Date.parse(d.serverNow) >= Date.parse(d.settings.revealAt)
  const [chosen, setChosen] = useState<Record<string, Record<string, string>>>(() => {
    const c: Record<string, Record<string, string>> = {}
    for (const a of analyses) { c[a.sessionId] = {}; for (const p of a.awards) if (p.winners.length === 1) c[a.sessionId][p.key] = p.winners[0] }
    return c
  })
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState('')
  const [preview, setPreview] = useState(false)
  const ra = utcToEasternParts(d.settings.revealAt)
  const [rev, setRev] = useState(ra)
  const overrides = analyses.flatMap((a) => a.awards.filter((p) => chosen[a.sessionId]?.[p.key] && !(p.winners.length === 1 && p.winners[0] === chosen[a.sessionId][p.key])).map((p) => `${a.sessionId}:${p.key}`))
  const missingReasons = overrides.filter((k) => !reasons[k]?.trim())
  const approve = () => {
    if (missingReasons.length) { alert('Please give a reason for every override or tie resolution.'); return }
    const pub = buildPublicAwards(d, chosen)
    const details = { proposals: analyses.map((a) => ({ session: a.sessionId, awards: a.awards })), overrides: Object.fromEntries(overrides.map((k) => [k, reasons[k]])) }
    if (confirm('Approve this award snapshot? It is published automatically at the reveal time (unless you revoke it before then).')) void act(async () => (await backend()).approveAwards(pub, details, notes), 'Award snapshot approved.')
  }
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
      {analyses.map((a) => (
        <div key={a.sessionId} className="table-wrap">
          <h3>{d.sessions.find((s) => s.id === a.sessionId)!.label}</h3>
          <table className="data"><thead><tr><th>Award</th><th>Basis</th><th>Proposed</th><th>Score</th><th>Flags</th><th>Winner to approve</th><th>Override reason</th></tr></thead>
            <tbody>{a.awards.map((p) => {
              const meta = AWARDS.find((x) => x.key === p.key)!
              const k = `${a.sessionId}:${p.key}`
              const label = (gid: string) => { const g = dv.group(gid)!; return `G${g.number} ${g.client}` }
              return <tr key={p.key}>
                <th scope="row">{meta.title}</th><td className="fine">{meta.basis}</td>
                <td>{p.winners.length ? p.winners.map(label).join(' = ') : '—'}</td><td>{f2(p.value)}</td>
                <td>{p.flags.map((f) => <div key={f} className="flag">⚠ {f}</div>)}</td>
                <td><select value={chosen[a.sessionId]?.[p.key] ?? ''} disabled={released} onChange={(e) => setChosen({ ...chosen, [a.sessionId]: { ...chosen[a.sessionId], [p.key]: e.target.value } })}>
                  <option value="">— none —</option>{a.groups.map((g) => <option key={g.id} value={g.id}>{label(g.id)}</option>)}</select></td>
                <td>{overrides.includes(k) ? <input aria-label={`Reason for ${meta.title}`} value={reasons[k] ?? ''} onChange={(e) => setReasons({ ...reasons, [k]: e.target.value })} placeholder="Required" /> : ''}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
      ))}
      {!released && <div className="card">
        <label>Notes for the record<textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <button type="button" className="btn gold" onClick={approve}>Approve award snapshot</button>
        <p className="fine">Only winners (award, group number, client, building) become public — no scores, ballots or attendance. The snapshot is frozen once approved; results are not recalculated afterwards.</p>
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
