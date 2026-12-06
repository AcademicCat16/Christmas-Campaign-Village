import { useEffect, useState } from 'react'
import { backend } from '../backend/index.ts'
import type { PublicSession, EffStatus } from '../lib/types.ts'
import { formatDateET, formatET } from '../lib/time.ts'
import { go } from '../App.tsx'
import { Evergreen } from '../village/Scenery.tsx'

const STATUS: Record<EffStatus | 'results', { label: string; cls: string }> = {
  upcoming: { label: 'Upcoming', cls: 'upcoming' }, open: { label: 'Open', cls: 'open' }, paused: { label: 'Paused', cls: 'paused' },
  closed: { label: 'Closed', cls: 'closed' }, results: { label: 'Results Available', cls: 'results' },
}

function Arch({ tone }: { tone: string }) {
  return (
    <svg viewBox="0 0 220 120" className="arch" aria-hidden="true">
      <path d="M14,118 V60 Q110,-14 206,60 V118 H186 V66 Q110,8 34,66 V118 Z" fill={tone} />
      <path d="M14,60 Q110,-14 206,60" stroke="#f2cf6b" strokeWidth="3" fill="none" />
      <path d="M22,62 Q110,-4 198,62" stroke="#1f6b3a" strokeWidth="9" fill="none" strokeLinecap="round" />
      {Array.from({ length: 13 }, (_, i) => { const t = i / 12, x = 22 + 176 * t, y = 62 - 132 * t * (1 - t); return <circle key={i} cx={x} cy={y} r="3.2" fill={['#ff4d4d', '#ffd34d', '#5db8ff', '#4dd17a'][i % 4]} className={`bulb b${i % 3}`} /> })}
      <g transform="translate(110,14)"><circle r="12" fill="none" stroke="#1f6b3a" strokeWidth="6" /><circle cy="12" r="3" fill="#b3263a" /></g>
      <path d="M10,58 Q110,-22 210,58 L212,62 Q110,-16 8,62 Z" fill="#fbfdff" />
    </svg>
  )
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
  const tones = ['#6e1b2b', '#1f4d36', '#13223f', '#8a5a35']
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
          <a href="#/awards" className="btn gold">Christmas Gift Reveal</a>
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
              <article key={s.id} className={`entrance ${st.cls}`} aria-labelledby={`e-${s.id}`}>
                <Arch tone={tones[i % 4]} />
                <div className="entrance-body">
                  <span className={`status-badge ${st.cls}`}>{!enterable && <span aria-hidden="true">🔒 </span>}{st.label}</span>
                  <h3 id={`e-${s.id}`}>{s.day === '2026-12-08' ? 'Tuesday' : 'Friday'} — {s.courseCode}</h3>
                  <p className="entrance-date">{formatDateET(s.day)}</p>
                  <p className="entrance-meta">{s.opensAt && s.closesAt ? `${formatET(s.opensAt)} – ${formatET(s.closesAt)}` : 'During class'} · {s.groupCount} presenting groups</p>
                  {s.blocked && <p className="entrance-note">Waiting for the instructor to confirm team lists.</p>}
                  {enterable
                    ? <button type="button" className="btn primary" onClick={() => go(`#/village/${s.id}`)} aria-label={`Enter village: ${s.label}`}>Enter Village</button>
                    : <button type="button" className="btn" disabled aria-label={`${s.label} is ${st.label.toLowerCase()}`}>{s.status === 'upcoming' ? 'Opens on presentation day' : st.label}</button>}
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
