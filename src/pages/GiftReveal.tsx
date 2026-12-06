import { useEffect, useState } from 'react'
import { backend } from '../backend/index.ts'
import type { PublicAwards, RevealState } from '../lib/types.ts'
import { countdownParts, formatET } from '../lib/time.ts'
import { getPrefs } from '../lib/identity.ts'
import { Celebration } from '../components/Modal.tsx'
import { MiniHouse } from '../components/MiniHouse.tsx'
import { Defs, GreatTree, Present } from '../village/Scenery.tsx'
import { Snow } from '../village/Snow.tsx'

const BOX = [['#b3263a', '#f2cf6b'], ['#1f4d36', '#c9a44c'], ['#13223f', '#e8eef8'], ['#6e1b2b', '#f2cf6b']]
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
            <div key={k} className={`award-gift${open ? ' open' : ''}${reduced ? ' reduced' : ''}`}>
              {!open ? (
                <button type="button" className="unwrap" onClick={() => setOpened((o) => ({ ...o, [k]: true }))} aria-label={`Unwrap the ${a.title}`}>
                  <svg viewBox="-80 -150 160 160" aria-hidden="true"><Present x={0} y={0} w={130} h={100} color={BOX[i % 4][0]} ribbon={BOX[i % 4][1]} /></svg>
                  <span className="award-name">{a.title}</span>
                  <span className="tap">Tap to unwrap</span>
                </button>
              ) : (
                <div className="award-card" role="status">
                  {!reduced && <Celebration reduced={reduced} text="" />}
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

export function GiftReveal() {
  const [st, setSt] = useState<RevealState | null>(null)
  const [skew, setSkew] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [err, setErr] = useState('')
  const reduced = getPrefs().reducedMotion
  useEffect(() => {
    let alive = true
    const load = () => backend().then((b) => b.getReveal()).then((r) => { if (!alive) return; setSt(r); setSkew(Date.parse(r.serverNow) - Date.now()) }).catch(() => alive && setErr('Could not reach the North Pole. Please refresh.'))
    load()
    const poll = setInterval(load, 60000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { alive = false; clearInterval(poll); clearInterval(tick) }
  }, [])
  // when the decorative countdown hits zero, ask the server again (the server decides)
  const remaining = st ? Date.parse(st.revealAt) - (now + skew) : 0
  useEffect(() => {
    if (st?.state === 'countdown' && remaining <= 0) { const t = setTimeout(() => backend().then((b) => b.getReveal()).then(setSt), 1500); return () => clearTimeout(t) }
  }, [st, remaining])
  const c = countdownParts(remaining)
  return (
    <div className="reveal-page">
      <Snow running={!reduced} density={80} />
      <header className="reveal-head">
        <a href="#/" className="btn ghost small">← Village entrances</a>
        <h1 className="title">The Christmas Gift Reveal</h1>
        <p className="subtitle">{st ? formatET(st.revealAt) : 'Friday, December 11 · 6:00 PM ET'}</p>
      </header>
      {err && <p className="error" role="alert">{err}</p>}
      {!st && !err && <p className="loading">Wrapping the presents…</p>}
      {st && st.state !== 'released' && (
        <div className="reveal-wait">
          <svg viewBox="300 280 1000 560" className="reveal-tree" aria-hidden="true"><Defs /><GreatTree x={800} y={760} onActivate={() => {}} done={false} ready={false} /></svg>
          {st.state === 'countdown' ? (
            <div className="countdown" aria-label={`Awards are revealed in ${c.days} days, ${c.hours} hours, ${c.minutes} minutes`}>
              {(['days', 'hours', 'minutes', 'seconds'] as const).map((k) => <div key={k} className="cd-box"><span className="cd-num">{String(c[k]).padStart(2, '0')}</span><span className="cd-lab">{k}</span></div>)}
            </div>
          ) : <p className="preparing" role="status">The gifts are being prepared.<br />Please check back soon!</p>}
          <div className="locked-gifts" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <svg key={i} viewBox="-80 -150 160 160"><Present x={0} y={0} w={120 - i * 12} h={90 - i * 9} color={BOX[i][0]} ribbon={BOX[i][1]} /><text x={0} y={-40} textAnchor="middle" fontSize="28">🔒</text></svg>)}
          </div>
          <p className="muted center">Four award presents for each of the four presentation sessions are waiting under the tree.</p>
        </div>
      )}
      {st?.state === 'released' && st.awards && <AwardsCeremony awards={st.awards} />}
    </div>
  )
}
