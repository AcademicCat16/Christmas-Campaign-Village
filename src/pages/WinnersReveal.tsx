import { useEffect, useState } from 'react'
import { backend } from '../backend/index.ts'
import type { PublicAward, PublicAwards, RevealState } from '../lib/types.ts'
import { countdownParts, formatET } from '../lib/time.ts'
import { getPrefs } from '../lib/identity.ts'
import { Celebration } from '../components/Modal.tsx'
import { MiniHouse } from '../components/MiniHouse.tsx'
import { Defs, GreatTree } from '../village/Scenery.tsx'
import { WrappedPresent, PAPERS } from '../components/Presents.tsx'
import { Snow } from '../village/Snow.tsx'

/**
 * The seven award categories (Mission 05). Titles only — winners come from the server after release.
 * 1–4: one People's Choice Award per presentation session. 5–7: the three festival-wide Grand Awards.
 */
export const PEOPLES_CHOICE_SLOTS = [
  { day: 'Tuesday', course: 'MKTG 2241-01' }, { day: 'Tuesday', course: 'MKTG 2241-02' },
  { day: 'Friday', course: 'MKTG 2241-01' }, { day: 'Friday', course: 'MKTG 2241-02' },
]
export const GRAND_TITLES = ['Creative Excellence Award', 'Business Impact Award', 'Campaign of the Season']
export const FESTIVAL_GROUP_COUNT = 14
const GRAND_KEYS = ['creative_excellence', 'business_impact', 'campaign_of_season'] as const
const PC_PAPER = [PAPERS[0], PAPERS[1], PAPERS[2], PAPERS[5]]
const GRAND_PAPER = [PAPERS[7], PAPERS[6], PAPERS[4]]
/** present sizes: People's Choice, Grand, and Campaign of the Season (largest) */
const SIZE = { pc: { w: 112, h: 86, box: '-80 -170 160 180' }, grand: { w: 140, h: 106, box: '-100 -205 200 215' }, top: { w: 168, h: 126, box: '-118 -240 236 250' } }
const MESSAGES: Record<string, string> = {
  peoples_choice: 'Congratulations! The audience in your presentation session picked your campaign as their favorite.',
  creative_excellence: 'Congratulations! The most creative, attention-grabbing campaign across both Digital Marketing classes.',
  business_impact: 'Congratulations! The audience saw your campaign as especially practical, with strong potential to help your client succeed.',
  campaign_of_season: 'Congratulations! The highest overall audience evaluation of all presenting groups — the top evaluation-based honor of the showcase.',
}
const dayOf = (iso?: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) : '')

function AwardGift({ k, a, caption, paper, size, opened, opening, reduced, onOpen, extra = '' }: {
  k: string; a: PublicAward; caption: string; paper: typeof PAPERS[number]; size: typeof SIZE.pc; opened: boolean; opening: string | null; reduced: boolean; onOpen: (k: string) => void; extra?: string
}) {
  return (
    <div className={`award-gift${extra}${opened ? ' open' : ''}${opening === k ? ' opening' : ''}${reduced ? ' reduced' : ''}`}>
      {!opened ? (
        <button type="button" className="unwrap" onClick={() => onOpen(k)} disabled={opening !== null} aria-label={`Open the ${a.title}: ${caption}`}>
          <svg viewBox={size.box} aria-hidden="true"><WrappedPresent w={size.w} h={size.h} paper={paper} /></svg>
          <span className="award-name">{a.title}</span>
          <span className="award-caption">{caption}</span>
          <span className="tap">{opening === k ? 'Opening…' : 'Tap to reveal'}</span>
        </button>
      ) : a.withheld || !a.groupId ? (
        <div className="award-card" role="status">
          <p className="award-name">{a.title}</p>
          <p className="award-caption">{caption}</p>
          <p className="award-msg">This award was not presented this season.</p>
        </div>
      ) : (
        <div className="award-card" role="status">
          {!reduced && <Celebration reduced={reduced} />}
          <p className="award-name">{a.title}</p>
          <p className="award-caption">{caption}</p>
          <MiniHouse style={a.style} size={120} />
          <p className="award-winner">Group {a.groupNumber}</p>
          <p className="award-client">{a.client}</p>
          {a.courseCode && <p className="award-origin">{a.courseCode}{a.day ? ` · ${dayOf(a.day)}` : ''}</p>}
          <p className="award-msg">{MESSAGES[a.key]}</p>
        </div>
      )}
    </div>
  )
}

/** The awards ceremony. Shown to the public only when the SERVER says awards are released. */
export function AwardsCeremony({ awards, preview = false }: { awards: PublicAwards; preview?: boolean }) {
  const reduced = getPrefs().reducedMotion
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const [opening, setOpening] = useState<string | null>(null)
  const unwrap = (k: string) => {
    if (reduced) { setOpened((o) => ({ ...o, [k]: true })); return }
    setOpening(k)
    setTimeout(() => { setOpened((o) => ({ ...o, [k]: true })); setOpening(null) }, 750)
  }
  // Section 1: each session's People's Choice. Section 2: the three Grand Awards in ceremony order.
  const pcs = awards.sessions.map((s) => ({ s, a: s.awards.find((x) => x.key === 'peoples_choice') })).filter((x): x is { s: typeof x.s; a: PublicAward } => !!x.a)
  const grand = GRAND_KEYS.map((k) => awards.grand?.find((a) => a.key === k)).filter((a): a is PublicAward => !!a)
  const common = { opening, reduced, onOpen: unwrap }
  return (
    <section className="ceremony" aria-label={`Award presents: ${pcs.length + grand.length} awards`}>
      {preview && <p className="notice gold">Private instructor preview — students cannot see this until the reveal time and your approval.</p>}
      <section className="award-section" aria-labelledby="pc-head">
        <h2 id="pc-head" className="award-section-title">People’s Choice Awards</h2>
        <p className="award-section-lead">Four audience-selected winners — one from each presentation session, chosen by that session’s ranking ballots.</p>
        <div className="award-grid pc">
          {pcs.map(({ s, a }, i) => {
            const caption = `${s.day ? dayOf(s.day) : s.label.split(' ')[0]} — ${s.courseCode}`
            return <AwardGift key={s.id} k={`pc:${s.id}`} a={a} caption={caption} paper={PC_PAPER[i % 4]} size={SIZE.pc} opened={!!opened[`pc:${s.id}`]} {...common} />
          })}
        </div>
      </section>
      {grand.length > 0 && <section className="award-section grand-section" aria-labelledby="grand-head">
        <h2 id="grand-head" className="award-section-title">The Grand Awards</h2>
        <p className="award-section-lead">Outstanding campaigns across BOTH Digital Marketing classes and ALL {FESTIVAL_GROUP_COUNT} presenting groups, from Tuesday and Friday.</p>
        <div className="award-grid grand">
          {grand.map((a, i) => {
            const top = a.key === 'campaign_of_season'
            return <AwardGift key={a.key} k={`grand:${a.key}`} a={a} caption={top ? 'The top evaluation-based honor' : 'Across all 14 groups'} paper={GRAND_PAPER[i]} size={top ? SIZE.top : SIZE.grand}
              opened={!!opened[`grand:${a.key}`]} extra={top ? ' grand top' : ' grand'} {...common} />
          })}
        </div>
      </section>}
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
          <h2 className="award-section-title">People’s Choice Awards</h2>
          <p className="award-section-lead">One for each presentation session, chosen by that session’s audience ranking.</p>
          <ul className="sealed-awards pc" aria-label="Sealed People's Choice Awards">
            {PEOPLES_CHOICE_SLOTS.map((x, i) => (
              <li key={`${x.day}${x.course}`} className="sealed-award">
                <svg viewBox={SIZE.pc.box} aria-hidden="true"><WrappedPresent w={SIZE.pc.w} h={SIZE.pc.h} paper={PC_PAPER[i]} seal /></svg>
                <span className="award-name">People’s Choice</span>
                <span className="award-caption">{x.day} — {x.course}</span>
                <span className="sealed-note"><span aria-hidden="true">🔒 </span>Sealed until the reveal</span>
              </li>
            ))}
          </ul>
          <h2 className="award-section-title">The Grand Awards</h2>
          <p className="award-section-lead">Across both Digital Marketing classes and all {FESTIVAL_GROUP_COUNT} presenting groups.</p>
          <ul className="sealed-awards grand" aria-label="Sealed Grand Awards">
            {GRAND_TITLES.map((t, i) => {
              const sz = i === 2 ? SIZE.top : SIZE.grand
              return (
                <li key={t} className={`sealed-award grand${i === 2 ? ' top' : ''}`}>
                  <svg viewBox={sz.box} aria-hidden="true"><WrappedPresent w={sz.w} h={sz.h} paper={GRAND_PAPER[i]} seal /></svg>
                  <span className="award-name">{t}</span>
                  <span className="sealed-note"><span aria-hidden="true">🔒 </span>Sealed until the reveal</span>
                </li>
              )
            })}
          </ul>
          <p className="muted center">Seven awards in all: four People’s Choice Awards and three Grand Awards, unwrapped together. Winners are released by the instructor from the server after {st ? formatET(st.revealAt) : 'the reveal time'} — nothing about them is stored in this page. The awards are recognition honors only.</p>
        </div>
      )}
      {st?.state === 'released' && st.awards && <AwardsCeremony awards={st.awards} />}
    </div>
  )
}
