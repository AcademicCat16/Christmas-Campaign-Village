/**
 * INSTRUCTOR PREVIEW. Reached from the Instructor Control Center. Access is checked twice:
 *  1. the page asks the server whether the signed-in account is an instructor (live: instr_whoami → is_instructor());
 *  2. the real village content is read from RLS-protected tables, which return rows only to that instructor.
 * A student who types the URL, edits storage or flips frontend state gets neither. Everything the instructor does here
 * runs in PreviewBackend (no network writes) with the separate preview store (sessionStorage, "ccv:preview:").
 */
import { useEffect, useMemo, useState } from 'react'
import { backend } from '../backend/index.ts'
import { PreviewBackend } from '../backend/previewBackend.ts'
import { previewStore } from '../lib/identity.ts'
import { VillageEnvContext, type VillageEnv } from '../lib/env.ts'
import type { PublicAward, PublicAwards, RevealState, Village } from '../lib/types.ts'
import { PEOPLES_CHOICE, GRAND_AWARDS } from '../lib/scoring.ts'
import { DEMO_GROUPS, DEMO_SESSIONS } from '../backend/demoData.ts'
import { VillagePage } from './VillagePage.tsx'
import { WinnersReveal } from './WinnersReveal.tsx'
import { go } from '../App.tsx'

const EXIT = '#/instructor'

function useInstructorGate(): 'checking' | 'ok' | 'denied' {
  const [s, setS] = useState<'checking' | 'ok' | 'denied'>('checking')
  useEffect(() => { backend().then((b) => b.isInstructor()).then((ok) => setS(ok ? 'ok' : 'denied')).catch(() => setS('denied')) }, [])
  return s
}

function Denied() {
  return (
    <div className="page-msg locked-village">
      <div className="lock-big" aria-hidden="true">🔒</div>
      <h1>Instructor preview</h1>
      <p>Preview is available only to the signed-in instructor.</p>
      <a className="btn primary" href={EXIT}>Instructor sign-in</a> <a className="btn" href="#/">Village entrances</a>
    </div>
  )
}

export function PreviewBanner({ onReset, resetLabel = 'Reset Preview Progress' }: { onReset?: () => void; resetLabel?: string }) {
  return (
    <div className="preview-banner" role="note" aria-label="Instructor preview">
      <span className="pb-text"><span aria-hidden="true">👁 </span><strong>INSTRUCTOR PREVIEW</strong> — No real submissions are recorded.</span>
      <span className="pb-actions">
        {onReset && <button type="button" className="btn small" onClick={onReset}>{resetLabel}</button>}
        <button type="button" className="btn small primary" onClick={() => go(EXIT)}>Exit Preview</button>
      </span>
    </div>
  )
}

export function PreviewVillage({ sessionId }: { sessionId: string }) {
  const gate = useInstructorGate()
  const [village, setVillage] = useState<Village | null>(null)
  const [err, setErr] = useState('')
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (gate !== 'ok') return
    backend().then((b) => b.loadPreviewVillage(sessionId)).then(setVillage).catch(() => setErr('This village could not be loaded for preview. Please sign in again from the Instructor Control Center.'))
  }, [gate, sessionId])
  const sim = useMemo(() => (village ? new PreviewBackend(village) : null), [village])
  const reset = () => {
    if (!sim) return
    if (!confirm('Reset all preview progress for this village? (Only simulated answers are removed.)')) return
    sim.reset(); previewStore.clearSession(sessionId); setRound((r) => r + 1)
  }
  const env = useMemo<VillageEnv | null>(() => (sim ? { backend: async () => sim, store: previewStore, preview: { exitHref: EXIT, onReset: reset } } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sim])
  if (gate === 'checking') return <div className="page-msg"><p className="loading">Checking instructor access…</p></div>
  if (gate === 'denied') return <Denied />
  return (
    <div className="preview-shell">
      <PreviewBanner onReset={sim ? reset : undefined} />
      {err && <div className="page-msg"><p className="error" role="alert">{err}</p><a className="btn" href={EXIT}>Back to the Instructor Control Center</a></div>}
      {!err && !env && <div className="page-msg"><p className="loading">Building the preview village…</p></div>}
      {env && <VillageEnvContext.Provider value={env}><VillagePage key={`${sessionId}:${round}`} sessionId={sessionId} /></VillageEnvContext.Provider>}
    </div>
  )
}

/**
 * Clearly fictional results in the final seven-award structure (four session People's Choice + three Grand Awards),
 * used only to rehearse the ceremony. Built from the fictional demo groups; never sent anywhere. One fictional group
 * wins twice, to rehearse the case where a People's Choice winner also wins a Grand Award.
 */
export function rehearsalAwards(): PublicAwards {
  const fict = (g: typeof DEMO_GROUPS[number], key: PublicAward['key'], title: string, scope: PublicAward['scope']): PublicAward => ({
    key, scope, title, groupNumber: g.number, groupId: g.id, client: `${g.client} (fictional)`, style: g.style, courseCode: g.courseCode,
    day: DEMO_SESSIONS.find((s) => s.id === g.sessionId)!.day,
  })
  const firstOf = (sid: string) => DEMO_GROUPS.filter((g) => g.sessionId === sid).sort((a, b) => a.order - b.order)[0]
  const byId = (id: string) => DEMO_GROUPS.find((g) => g.id === id)!
  const grandWinners = [byId('2241-01-g7'), byId('2241-02-g5'), firstOf('tue-01')]
  return {
    version: 2,
    sessions: DEMO_SESSIONS.map((s) => ({ id: s.id, label: `${s.label} (fictional)`, courseCode: s.courseCode, day: s.day,
      awards: [fict(firstOf(s.id), PEOPLES_CHOICE.key, PEOPLES_CHOICE.title, 'SESSION')] })),
    grand: GRAND_AWARDS.map((a, i) => fict(grandWinners[i], a.key, a.title, 'FESTIVAL')),
  }
}

export function PreviewAwards() {
  const gate = useInstructorGate()
  const [stage, setStage] = useState<RevealState['state']>('countdown')
  const [round, setRound] = useState(0)
  if (gate === 'checking') return <div className="page-msg"><p className="loading">Checking instructor access…</p></div>
  if (gate === 'denied') return <Denied />
  const st: RevealState = { state: stage, revealAt: '2026-12-11T23:00:00Z', serverNow: new Date().toISOString(), awards: stage === 'released' ? rehearsalAwards() : undefined }
  return (
    <div className="preview-shell">
      <PreviewBanner onReset={() => { setStage('countdown'); setRound((r) => r + 1) }} resetLabel="Reset rehearsal" />
      <div className="preview-stages" role="group" aria-label="Rehearsal stage">
        <span>Rehearse:</span>
        {([['countdown', 'Sealed presents (before 6 PM)'], ['preparing', 'After 6 PM, not yet approved'], ['released', 'Ceremony with FICTIONAL winners']] as const).map(([k, t]) => (
          <button key={k} type="button" className={`btn small${stage === k ? ' primary' : ''}`} aria-pressed={stage === k} onClick={() => { setStage(k); setRound((r) => r + 1) }}>{t}</button>
        ))}
      </div>
      {stage === 'released' && <p className="notice gold center">Rehearsal only: all seven winners (four People’s Choice Awards and three Grand Awards) and their clients are fictional. Nothing is approved or published, and the real reveal time is unchanged.</p>}
      <WinnersReveal key={round} rehearsal={st} />
    </div>
  )
}
