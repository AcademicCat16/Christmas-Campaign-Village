import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { useVillageEnv } from '../lib/env.ts'
import type { EntryResult, Village, VillageGroup } from '../lib/types.ts'
import { errorText } from '../lib/types.ts'
import { getPrefs, savePrefs, type Identity, type Prefs } from '../lib/identity.ts'
import { formatDateET } from '../lib/time.ts'
import { VillageScene } from '../village/VillageScene.tsx'
import { autoQuality, webglAvailable } from '../village3d/support.ts'

const Village3D = lazy(() => import('../village3d/Village3D.tsx'))
import { Snow } from '../village/Snow.tsx'
import { FestivalPass } from '../components/FestivalPass.tsx'
import { EvaluationModal } from '../components/EvaluationModal.tsx'
import { RankingModal } from '../components/RankingModal.tsx'
import { MiniHouse } from '../components/MiniHouse.tsx'
import { go } from '../App.tsx'
import { PreviewPass } from '../components/PreviewPass.tsx'

type Entry = Extract<EntryResult, { ok: true }>
type ModalState = { kind: 'eval'; group: VillageGroup } | { kind: 'rank' } | { kind: 'rankLocked' } | null

export function VillagePage({ sessionId }: { sessionId: string }) {
  const { backend, store: { getIdentity, setIdentity, clearIdentity, editToken }, preview } = useVillageEnv()
  const home = preview ? preview.exitHref : '#/'
  const [village, setVillage] = useState<Village | null>(null)
  const [ident, setIdent] = useState<Identity | null>(() => getIdentity(sessionId))
  const [entry, setEntry] = useState<Entry | null>(null)
  const [error, setError] = useState('')
  const [modal, setModal] = useState<ModalState>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const [prefs, setPrefsState] = useState<Prefs>(getPrefs)
  const [hidden, setHidden] = useState(document.hidden)
  const [guestNote, setGuestNote] = useState(false)
  const announce = useRef<HTMLParagraphElement>(null)
  const [gl, setGl] = useState(webglAvailable)
  const [glNote, setGlNote] = useState('')
  const setPrefs = (p: Partial<Prefs>) => setPrefsState((x) => { const n = { ...x, ...p }; savePrefs(n); return n })

  useEffect(() => { const on = () => setHidden(document.hidden); document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on) }, [])
  useEffect(() => {
    backend().then((b) => b.getVillage(sessionId)).then(setVillage).catch(() => setError('This festival could not be found.'))
  }, [sessionId, backend])

  const refreshEntry = useCallback(async (id: Identity) => {
    const b = await backend()
    const r = await b.enter(sessionId, id.studentId)
    if (!r.ok) {
      if (r.error === 'unknown_student') { clearIdentity(sessionId); setIdent(null) }
      setError(errorText(r.error)); setEntry(null); return null
    }
    setError(''); setEntry(r)
    setVillage((v) => (v ? { ...v, session: { ...v.session, status: r.status } } : v))
    return r
  }, [sessionId, backend, clearIdentity])
  useEffect(() => { if (ident) void refreshEntry(ident) }, [ident, refreshEntry])
  // keep status fresh (instructor may pause/close)
  useEffect(() => {
    if (!ident) return
    const t = setInterval(() => { if (!document.hidden && !modal) void refreshEntry(ident) }, 45000)
    return () => clearInterval(t)
  }, [ident, modal, refreshEntry])

  if (error && !village) return <div className="page-msg"><p className="error">{error}</p><a className="btn" href={home}>{preview ? 'Back to the Instructor Control Center' : 'Back to the entrances'}</a></div>
  if (!village) return <div className="page-msg"><p className="loading">Building the village…</p></div>

  const status = entry?.status ?? village.session.status
  // Locked festivals (upcoming / closed) show a lock screen even when reached by a direct link. The server is the
  // authority: enter / submit RPCs reject a locked session regardless of what the page shows.
  if ((status === 'upcoming' || status === 'closed') && !entry) return (
    <div className="page-msg locked-village">
      <div className="lock-big" aria-hidden="true">🔒</div>
      <h1>{village.session.label} is locked</h1>
      <p>{status === 'upcoming'
        ? `This village opens on ${formatDateET(village.session.day)}, during class. Please come back then.`
        : 'This village is closed. Evaluations and rankings are no longer accepted.'}</p>
      <a className="btn primary" href="#/">Back to the entrances</a>
    </div>
  )
  const canSubmit = status === 'open'
  const closedReason = status === 'paused' ? 'The instructor has paused this festival for a moment.' : status === 'open' ? undefined : 'This festival is not open for evaluations.'
  const groups = village.groups
  const eligible = new Set(entry?.eligible ?? [])
  const completed = new Set(entry?.completed ?? [])
  const stateOf = (g: VillageGroup) => (g.id === entry?.ownGroupId ? 'own' : completed.has(g.id) ? 'done' : canSubmit ? 'open' : 'locked') as 'open' | 'done' | 'own' | 'locked'
  const labelOf = (g: VillageGroup) => `Group ${g.number}, ${g.client}. ${stateOf(g) === 'own' ? 'Your team — view only.' : stateOf(g) === 'done' ? 'Evaluated.' : 'Open to evaluate.'}`
  const eligibleGroups = groups.filter((g) => eligible.has(g.id))
  const doneCount = eligibleGroups.filter((g) => completed.has(g.id)).length
  const rankReady = !!entry && (doneCount === eligibleGroups.length || entry.rankingException) && eligibleGroups.length > 0
  const animate = !prefs.reducedMotion && !prefs.paused && !hidden && !modal && !prefs.listView

  const openBuilding = (g: VillageGroup) => {
    if (!ident) return
    if (prefs.reducedMotion) { setModal({ kind: 'eval', group: g }); return }
    setOpening(g.id)
    setTimeout(() => { setOpening(null); setModal({ kind: 'eval', group: g }) }, 420)
  }
  const openTree = () => { if (!ident) return; setModal(rankReady || entry?.rankingDone ? { kind: 'rank' } : { kind: 'rankLocked' }) }

  const onPass = (p: { studentId: string; first: string; last: string; course: string }) => {
    const id: Identity = { ...p, confirmedAt: new Date().toISOString() }
    setIdentity(sessionId, id); setIdent(id)
    if (p.course !== village.session.courseCode) setGuestNote(true)
  }
  const changeStudent = () => { clearIdentity(sessionId); setIdent(null); setEntry(null); setModal(null) }

  return (
    <div className="village-page">
      <header className="village-bar">
        <a href={home} className="btn ghost small" onClick={(e) => { e.preventDefault(); go(home) }}>{preview ? '← Control Center' : '← Entrances'}</a>
        <div className="vb-title">
          <h1>{village.session.label}</h1>
          <p>{formatDateET(village.session.day)} · <span className={`status-badge ${preview ? 'preview' : status}`}>{preview ? 'Preview (real session unchanged)' : status === 'open' ? 'Open' : status === 'paused' ? 'Paused' : status === 'upcoming' ? 'Upcoming' : 'Closed'}</span></p>
        </div>
        {ident && <div className="vb-ident">
          <span className="pass-chip" title="Your Festival Pass">🎟 {ident.first} {ident.last} · {ident.course}{entry?.isGuest ? ' · Guest' : ''}</span>
          <button type="button" className="btn small" onClick={changeStudent}>Change Student</button>
        </div>}
      </header>

      {ident && entry && (
        <div className="progress-strip" aria-live="polite">
          <span><strong>{doneCount}/{eligibleGroups.length}</strong> evaluations</span>
          <span className="dots" aria-hidden="true">{eligibleGroups.map((g) => <i key={g.id} className={completed.has(g.id) ? 'on' : ''} />)}</span>
          <span>{entry.rankingDone ? '✓ Ranking submitted' : rankReady ? '🎄 Ready to rank at the tree!' : 'Ranking opens after all evaluations'}</span>
          <div className="view-toggles">
            <button type="button" className="btn small" aria-pressed={prefs.listView} onClick={() => setPrefs({ listView: !prefs.listView })}>{prefs.listView ? 'Village view' : 'List view'}</button>
            <button type="button" className="btn small" aria-pressed={prefs.paused} onClick={() => setPrefs({ paused: !prefs.paused })}>{prefs.paused ? 'Resume animation' : 'Pause animation'}</button>
            <button type="button" className="btn small" aria-pressed={prefs.reducedMotion} onClick={() => setPrefs({ reducedMotion: !prefs.reducedMotion })}>Reduced motion: {prefs.reducedMotion ? 'on' : 'off'}</button>
          </div>
        </div>
      )}
      {error && <p className="error banner" role="alert">{error}</p>}
      {guestNote && entry?.isGuest && (
        <div className="notice gold guest-note" role="status">
          <strong>Welcome, guest visitor!</strong> {preview ? 'In the real village, guest participation is recorded for the instructor. This preview records nothing.' : 'Your participation will be recorded for your instructor (possible extra credit).'}
          <button type="button" className="btn small" onClick={() => setGuestNote(false)}>OK</button>
        </div>
      )}
      <p ref={announce} className="sr-only" aria-live="polite" />

      {prefs.listView ? (
        <section className="list-view" aria-label="Presenting groups (list view)">
          <ul>
            {groups.map((g) => (
              <li key={g.id} className={`list-house state-${stateOf(g)}`}>
                <MiniHouse style={g.style} size={84} />
                <div><h2>Group {g.number} — {g.client}</h2><p className="muted">{g.category}</p>
                  <p className="list-state">{stateOf(g) === 'own' ? 'Your team (cannot evaluate)' : stateOf(g) === 'done' ? '✓ Evaluated' : canSubmit ? 'Not evaluated yet' : 'View only'}</p></div>
                <button type="button" className="btn primary" disabled={!ident} onClick={() => setModal({ kind: 'eval', group: g })}>{stateOf(g) === 'own' ? 'View' : stateOf(g) === 'done' ? 'Review' : 'Evaluate'}</button>
              </li>
            ))}
            <li className="list-house tree">
              <span className="list-tree" aria-hidden="true">🎄</span>
              <div><h2>The Christmas Tree — Choose Your Favorite Campaigns</h2><p className="muted">{entry?.rankingDone ? '✓ Ranking submitted' : rankReady ? 'Ready to rank' : 'Opens after you evaluate every eligible group'}</p></div>
              <button type="button" className="btn gold" disabled={!ident} onClick={openTree}>Rank</button>
            </li>
          </ul>
        </section>
      ) : (
        <div className="scene-holder">
          {gl ? (
            <Suspense fallback={<p className="v3d-loading" role="status">Building the village…</p>}>
              <Village3D groups={groups} stateOf={stateOf} labelOf={labelOf} onBuilding={(g) => { if (ident) setModal({ kind: 'eval', group: g }) }} onTree={openTree}
                treeDone={!!entry?.rankingDone} treeReady={rankReady} animate={animate} reduced={prefs.reducedMotion}
                quality={prefs.graphics === 'auto' ? autoQuality() : prefs.graphics} auto={prefs.graphics === 'auto'}
                onQuality={(q) => setPrefs({ graphics: q })}
                onFail={() => { setGl(false); setGlNote('3-D graphics are not available in this browser, so the simple village view is shown. Every feature still works.') }} />
            </Suspense>
          ) : (<>
            <VillageScene groups={groups} stateOf={stateOf} labelOf={labelOf} onBuilding={openBuilding} onTree={openTree}
              treeDone={!!entry?.rankingDone} treeReady={rankReady} animate={!prefs.reducedMotion} paused={!animate} openingId={opening} />
            <Snow running={animate} />
          </>)}
          {glNote && <p className="gl-note" role="status">{glNote}</p>}
          {!ident && <div className="scene-veil" aria-hidden="true" />}
        </div>
      )}

      {!ident && (preview
        ? <PreviewPass village={village} onDone={onPass} onCancel={() => go(home)} />
        : <FestivalPass sessionLabel={village.session.label} onDone={onPass} onCancel={() => go('#/')} />)}
      {ident && modal?.kind === 'eval' && (
        <EvaluationModal key={modal.group.id} group={modal.group} sessionId={sessionId} studentId={ident.studentId} reduced={prefs.reducedMotion}
          mode={modal.group.id === entry?.ownGroupId ? 'own' : eligible.has(modal.group.id) ? 'evaluate' : 'view'}
          alreadyDone={completed.has(modal.group.id)} canSubmit={canSubmit} closedReason={closedReason}
          submit={async (ratings, seconds) => (await backend()).submitEvaluation(sessionId, ident.studentId, modal.group.id, ratings, editToken(sessionId, ident.studentId), seconds)}
          onClose={() => setModal(null)}
          onSubmitted={() => { void refreshEntry(ident); if (announce.current) announce.current.textContent = `Evaluation of Group ${modal.group.number} submitted.` }} />
      )}
      {ident && modal?.kind === 'rank' && (
        <RankingModal groups={eligibleGroups} sessionId={sessionId} studentId={ident.studentId} reduced={prefs.reducedMotion} canSubmit={canSubmit && rankReady}
          alreadyDone={!!entry?.rankingDone} closedReason={closedReason}
          submit={async (order) => (await backend()).submitRanking(sessionId, ident.studentId, order, editToken(sessionId, ident.studentId))}
          onClose={() => setModal(null)} onSubmitted={() => void refreshEntry(ident)} />
      )}
      {ident && modal?.kind === 'rankLocked' && (
        <RankLocked remaining={eligibleGroups.filter((g) => !completed.has(g.id))} onClose={() => setModal(null)} />
      )}
    </div>
  )
}

function RankLocked({ remaining, onClose }: { remaining: VillageGroup[]; onClose: () => void }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Ranking not yet open">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <h2>The tree is waiting for you 🎄</h2>
        <p>Please finish evaluating every eligible group before ranking. Still to visit:</p>
        <ul className="remaining">{remaining.map((g) => <li key={g.id}>Group {g.number} — {g.client}</li>)}</ul>
        <p className="fine">Missed a presentation? Ask your instructor — they can allow you to rank anyway.</p>
        <button type="button" className="btn primary" onClick={onClose} autoFocus>Back to the village</button>
      </div>
    </div>
  )
}
