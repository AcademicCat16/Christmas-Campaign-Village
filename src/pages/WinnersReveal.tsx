import { useEffect, useState } from 'react'
import { backend } from '../backend/index.ts'
import type { PublicAwards, RevealState } from '../lib/types.ts'
import { countdownParts, formatET } from '../lib/time.ts'
import { getPrefs } from '../lib/identity.ts'
import { Celebration } from '../components/Modal.tsx'
import { MiniHouse } from '../components/MiniHouse.tsx'
import { Defs, GreatTree } from '../village/Scenery.tsx'
import { WrappedPresent, PAPERS } from '../components/Presents.tsx'
import { Snow } from '../village/Snow.tsx'

/** the four awards, in ceremony order (titles only — winners come from the server after release) */
export const AWARD_TITLES = ['People\x27s Choice', 'Creative Excellence', 'Business Impact', 'Campaign of the Season']
const AWARD_PAPER = [PAPERS[0], PAPERS[1], PAPERS[3], PAPERS[4]]
const MESSAGES: Record<string, string> = {
  peoples_choice: 'Congratulations! Your classmates and guests picked your campaign as their favorite.',
  creative_excellence: 'Congratulations! Your ideas sparkled brightest for creativity.',
  business_impact: 'Congratulations! Your campaign shows the most real-world promise for its client.',
  campaign_of_season: 'Congratulations! The highest overall evaluation of the evening.',
}

/** The awards ceremony. Shown to the public only when the SERVER says awards are released. */
export function AwardsCeremony({ awards, preview = false }: { awards: PublicAwards; preview?: boolean }) {
  const reduced = getPrefs().reducedMotion
  const [sid, setSid] = useState(awards.sessions[0]?.id ?? '')
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const [opening, setOpening] = useState<string | null>(null)
  const unwrap = (k: string) => {
    if (reduced) { setOpened((o) => ({ ...o, [k]: true })); return }
    setOpening(k)
    setTimeout(() => { setOpened((o) => ({ ...o, [k]: true })); setOpening(null) }, 750)
  }
  const sess = awards.sessions.find((s) => s.id === sid)
  return (
    <section className="ceremony" aria-label="Award presents">
      {preview && <p className="notice gold">Private instructor preview — students cannot see this until the reveal time and your approval.</p>}
      <div className="session-tabs" role="tablist" aria-label="Choose a presentation session">
        {awards.sessions.map((s) => <button key={s.id} type="button" role="tab" aria-selected={s.id === sid} className={`btn${s.id === sid ? ' primary' : ''}`} onClick={() => setSid(s.id)}>{s.label}</button>)}
      </div>
      <div className="award-grid">
        {sess?.awards.map((a, i) => {
          const k = `${sess.id}:${a.key}`
          const open = opened[k]
          return (
            <div key={k} className={`award-gift${open ? ' open' : ''}${opening === k ? ' opening' : ''}${reduced ? ' reduced' : ''}`}>
              {!open ? (
                <button type="button" className="unwrap" onClick={() => unwrap(k)} disabled={opening !== null} aria-label={`Open the ${a.title} award`}>
                  <svg viewBox="-80 -170 160 180" aria-hidden="true"><WrappedPresent w={124} h={96} paper={AWARD_PAPER[i % 4]} /></svg>
                  <span className="award-name">{a.title}</span>
                  <span className="tap">{opening === k ? 'Opening…' : 'Tap to reveal'}</span>
                </button>
              ) : (
                <div className="award-card" role="status">
                  {!reduced && <Celebration reduced={reduced} />}
                  <p className="award-name">{a.title}</p>
                  <MiniHouse style={a.style} size={120} />
                  <p className="award-winner">Group {a.groupNumber}</p>
                  <p className="award-client">{a.client}</p>
                  <p className="award-msg">{MESSAGES[a.key]}</p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** `rehearsal`: instructor preview only — a fixed, locally built state; the server is never asked or changed. */
export function WinnersReveal({ rehearsal }: { rehearsal?: RevealState } = {}) {
  const [st, setSt] = useState<RevealState | null>(rehearsal ?? null)
  const [skew, setSkew] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [err, setErr] = useState('')
  const reduced = getPrefs().reducedMotion
  useEffect(() => {
    if (rehearsal) { const tick = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(tick) }
    let alive = true
    const load = () => backend().then((b) => b.getReveal()).then((r) => { if (!alive) return; setSt(r); setSkew(Date.parse(r.serverNow) - Date.now()) }).catch(() => alive && setErr('Could not reach the North Pole. Please refresh.'))
    load()
    const poll = setInterval(load, 60000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { alive = false; clearInterval(poll); clearInterval(tick) }
  }, [rehearsal])
  // when the decorative countdown hits zero, ask the server again (the server decides)
  const remaining = st ? Date.parse(st.revealAt) - (now + skew) : 0
  useEffect(() => {
    if (!rehearsal && st?.state === 'countdown' && remaining <= 0) { const t = setTimeout(() => backend().then((b) => b.getReveal()).then(setSt), 1500); return () => clearTimeout(t) }
  }, [st, remaining, rehearsal])
  const c = countdownParts(remaining)
  return (
    <div className="reveal-page">
      <Snow running={!reduced} density={80} />
      <header className="reveal-head">
        {!rehearsal && <a href="#/" className="btn ghost small">← Village entrances</a>}
        <p className="kicker">Audience Choice Voting · Award Reveal</p>
        <h1 className="title">Winners Reveal</h1>
        <p className="subtitle">{st?.state === 'released' ? 'Discover the Winners' : <>Discover the Winners on <time dateTime={st?.revealAt}>{st ? formatET(st.revealAt) : 'Friday, December 11 · 6:00 PM ET'}</time></>}</p>
      </header>
      {err && <p className="error" role="alert">{err}</p>}
      {!st && !err && <p className="loading">Loading the award reveal…</p>}
      {st && st.state !== 'released' && (
        <div className="reveal-wait">
          <svg viewBox="300 280 1000 560" className="reveal-tree" aria-hidden="true"><Defs /><GreatTree x={800} y={760} onActivate={() => {}} done={false} ready={false} decorative /></svg>
          {st.state === 'countdown' ? (
            <div className="countdown" aria-label={`Awards are revealed in ${c.days} days, ${c.hours} hours, ${c.minutes} minutes`}>
              {(['days', 'hours', 'minutes', 'seconds'] as const).map((k) => <div key={k} className="cd-box"><span className="cd-num">{String(c[k]).padStart(2, '0')}</span><span className="cd-lab">{k}</span></div>)}
            </div>
          ) : <p className="preparing" role="status">The results are being finalized.<br />Please check back soon!</p>}
          <ul className="sealed-awards" aria-label="Sealed awards">
            {AWARD_TITLES.map((t, i) => (
              <li key={t} className="sealed-award">
                <svg viewBox="-80 -170 160 180" aria-hidden="true"><WrappedPresent w={124 - i * 6} h={94 - i * 5} paper={AWARD_PAPER[i]} seal /></svg>
                <span className="award-name">{t}</span>
                <span className="sealed-note"><span aria-hidden="true">🔒 </span>Sealed until the reveal</span>
              </li>
            ))}
          </ul>
          <p className="muted center">Each presentation session has these four awards. Winners are released by the instructor from the server after {st ? formatET(st.revealAt) : 'the reveal time'} — nothing about them is stored in this page.</p>
        </div>
      )}
      {st?.state === 'released' && st.awards && <AwardsCeremony awards={st.awards} />}
    </div>
  )
}
