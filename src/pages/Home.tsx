import { useEffect, useState } from 'react'
import { backend } from '../backend/index.ts'
import type { PublicSession, EffStatus } from '../lib/types.ts'
import { formatDateET, formatET } from '../lib/time.ts'
import { go } from '../App.tsx'
import { Evergreen } from '../village/Scenery.tsx'
import { Gate } from '../components/Gates.tsx'

const STATUS: Record<EffStatus | 'results', { label: string; cls: string }> = {
  upcoming: { label: 'Locked', cls: 'upcoming' }, open: { label: 'Open', cls: 'open' }, paused: { label: 'Paused', cls: 'paused' },
  closed: { label: 'Closed', cls: 'closed' }, results: { label: 'Results Available', cls: 'results' },
}

/** e.g. "Friday, Dec 11" for a YYYY-MM-DD presentation day */
function opensOn(day: string) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" })
}

export function Home() {
  const [sessions, setSessions] = useState<PublicSession[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let alive = true
    const load = () => backend().then((b) => b.getSessions()).then((s) => alive && setSessions(s)).catch(() => alive && setErr('Could not load the festival schedule. Please refresh.'))
    load()
    const t = setInterval(load, 30000)
    return () => { alive = false; clearInterval(t) }
  }, [])
  return (
    <div className="home">
      <header className="hero">
        <div className="hero-trees" aria-hidden="true">
          <svg viewBox="0 0 300 140"><Evergreen x={40} y={135} s={1.1} lights /><Evergreen x={110} y={138} s={0.8} /><Evergreen x={250} y={136} s={1.05} lights /></svg>
        </div>
        <p className="kicker">Fairfield University · Digital Marketing Final Presentations</p>
        <h1 className="title">Christmas Campaign Village</h1>
        <p className="subtitle">A Celebration of Creativity, Strategy &amp; Marketing</p>
        <nav className="hero-nav" aria-label="Main">
          <a href="#/guide" className="btn ghost">Student Guide</a>
          <a href="#/awards" className="btn gold">Winners Reveal</a>
        </nav>
      </header>
      <section aria-labelledby="entrances-h">
        <h2 id="entrances-h" className="section-title">Choose today’s festival entrance</h2>
        {err && <p className="error" role="alert">{err}</p>}
        {!sessions && !err && <p className="loading">Lighting the lanterns…</p>}
        <div className="entrances">
          {sessions?.map((s, i) => {
            const st = s.resultsAvailable && s.status === 'closed' ? STATUS.results : STATUS[s.status]
            const enterable = (s.status === 'open' || s.status === 'paused') && !s.blocked
            return (
              <article key={s.id} className={`entrance ${st.cls}${enterable ? "" : " locked"}`} aria-labelledby={`e-${s.id}`}>
                <div className="gate-frame">
                  <Gate design={i} />
                  {!enterable && <div className="gate-lock" aria-hidden="true"><span className="gate-lock-icon">🔒</span><span className="gate-lock-text">{s.status === "upcoming" ? `Opens ${opensOn(s.day)}` : st.label}</span></div>}
                </div>
                <div className="entrance-body">
                  <span className={`status-badge ${st.cls}`}>{!enterable && <span aria-hidden="true">🔒 </span>}{st.label}</span>
                  <h3 id={`e-${s.id}`}><span className="e-day">{s.day === '2026-12-08' ? 'Tuesday' : 'Friday'}<span className="sr-only"> — </span></span><span className="e-course">{s.courseCode}</span></h3>
                  <p className="entrance-date">{formatDateET(s.day)}</p>
                  <p className="entrance-meta">{s.opensAt && s.closesAt ? `${formatET(s.opensAt)} – ${formatET(s.closesAt)}` : 'During class'} · {s.groupCount} presenting groups</p>
                  {s.blocked && <p className="entrance-note">Waiting for the instructor to confirm team lists.</p>}
                  {enterable
                    ? <button type="button" className="btn primary" onClick={() => go(`#/village/${s.id}`)} aria-label={`Enter village: ${s.label}`}>Enter Village</button>
                    : <button type="button" className="btn" disabled aria-label={s.status === 'upcoming' ? `${s.label} is locked. Opens ${opensOn(s.day)}.` : `${s.label} is ${st.label.toLowerCase()}`}><span aria-hidden="true">🔒 </span>{s.status === 'upcoming' ? `Opens ${opensOn(s.day)}` : st.label}</button>}
                </div>
              </article>
            )
          })}
        </div>
      </section>
      <footer className="home-foot">
        <p>Honor system: choose only your own name and evaluate only presentations you attended.</p>
        <a href="#/instructor" className="quiet-link">Instructor</a>
      </footer>
    </div>
  )
}
