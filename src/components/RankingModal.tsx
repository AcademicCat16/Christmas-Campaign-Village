import { useState } from 'react'
import { Modal, Celebration } from './Modal.tsx'
import { MiniHouse } from './MiniHouse.tsx'
import type { VillageGroup, SubmitResult } from '../lib/types.ts'
import { errorText } from '../lib/types.ts'
import { useVillageEnv } from '../lib/env.ts'
import { IS_DEMO } from '../config.ts'
import { WrappedPresent, PAPERS } from './Presents.tsx'

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']
function Gift({ rank, total, filled }: { rank: number; total: number; filled: boolean }) {
  const scale = total <= 1 ? 1 : 1 - (rank / (total - 1 || 1)) * 0.42
  return (
    <svg viewBox="-80 -160 160 170" className={`gift${filled ? " filled" : ""}`} aria-hidden="true">
      <WrappedPresent w={118 * scale} h={88 * scale} paper={PAPERS[rank % PAPERS.length]} />
    </svg>
  )
}

/**
 * Ranking ceremony: every eligible group goes on exactly one present (largest = 1st). Three ways to place:
 * drag-and-drop, tap a card then tap a present, or the accessible "Rank" dropdown on each card.
 */
export function RankingModal({ groups, sessionId, studentId, reduced, canSubmit, alreadyDone, closedReason, submit, onClose, onSubmitted }: {
  groups: VillageGroup[]; sessionId: string; studentId: string; reduced: boolean; canSubmit: boolean; alreadyDone: boolean; closedReason?: string
  submit: (order: string[]) => Promise<SubmitResult>; onClose: () => void; onSubmitted: () => void
}) {
  const m = groups.length
  const { store: { getSubmittedRanking, saveSubmittedRanking }, preview } = useVillageEnv()
  const prev = getSubmittedRanking(sessionId, studentId)
  const [slots, setSlots] = useState<(string | null)[]>(() => prev && prev.length === m && prev.every((g) => groups.some((x) => x.id === g)) ? prev : Array(m).fill(null))
  const [picked, setPicked] = useState<string | null>(null)
  const [step, setStep] = useState<'rank' | 'review' | 'done'>('rank')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const g = (id: string) => groups.find((x) => x.id === id)!
  const place = (gid: string, rank: number | null) => setSlots((s) => {
    const next = s.map((x) => (x === gid ? null : x))
    if (rank !== null) next[rank] = gid
    return next
  })
  const pool = groups.filter((x) => !slots.includes(x.id))
  const complete = slots.every(Boolean) && new Set(slots).size === m
  const doSubmit = async () => {
    if (!complete || busy) return
    setBusy(true); setError('')
    const order = slots as string[]
    const r = await submit(order)
    setBusy(false)
    if (r.ok) { saveSubmittedRanking(sessionId, studentId, order); setStep('done'); onSubmitted() } else setError(errorText(r.error))
  }
  const card = (x: VillageGroup, where: 'pool' | number) => (
    <div key={x.id} className={`rank-card${picked === x.id ? ' picked' : ''}`} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', x.id); e.dataTransfer.effectAllowed = 'move' }}>
      <button type="button" className="rank-card-main" onClick={() => setPicked(picked === x.id ? null : x.id)} aria-pressed={picked === x.id}
        aria-label={`Group ${x.number}, ${x.client}${typeof where === 'number' ? `, currently ${ORD[where]}` : ''}. Select, then choose a present.`}>
        <MiniHouse style={x.style} size={56} />
        <span><strong>Group {x.number}</strong><br />{x.client}</span>
      </button>
      <label className="rank-select">
        <span className="sr-only">Rank for Group {x.number}, {x.client}</span>
        <select value={typeof where === 'number' ? String(where) : ''} onChange={(e) => place(x.id, e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Rank…</option>
          {Array.from({ length: m }, (_, i) => <option key={i} value={i}>{ORD[i]} place</option>)}
        </select>
      </label>
    </div>
  )
  if (step === 'done') return (
    <Modal title="Ranking submitted" onClose={onClose} className="rank">
      <Celebration reduced={reduced} />
      <h2 className="done-title">Thank you for choosing your favorites!</h2>
      <p className="notice green" role="status">{preview ? 'Instructor preview: this ranking was simulated in this browser tab only. No real academic records were created.' : IS_DEMO ? 'Your demo ranking was recorded in this browser only — nothing was sent to a server.' : 'Your ranking was saved on the server.'} Results stay secret until the Winners Reveal on <strong>Friday, December 11 at 6:00 PM ET</strong>.</p>
      <button type="button" className="btn primary" onClick={onClose} data-autofocus>Back to the village</button>
    </Modal>
  )
  return (
    <Modal title="Choose Your Favorite Campaigns" onClose={onClose} className="rank" wide>
      <h2 className="rank-title">Choose Your Favorite Campaigns</h2>
      <p className="muted">Place each campaign on a present. The <strong>largest present is 1st place</strong>. Drag a card, tap a card then a present, or use the Rank menu. Your own group is not listed.</p>
      {alreadyDone && <p className="notice green">✓ You already submitted a ranking{canSubmit ? ' — you can revise it from this browser while the festival is open.' : '.'}</p>}
      {step === 'rank' ? <>
        <div className="presents" role="list">
          {slots.map((gid, i) => (
            <div key={i} role="listitem" className={`present-slot${gid ? ' has' : ''}${picked ? ' target' : ''}`}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) place(id, i) }}>
              <button type="button" className="present-btn" onClick={() => { if (picked) { place(picked, i); setPicked(null) } }} aria-label={`${ORD[i]} place present${gid ? `: Group ${g(gid).number}, ${g(gid).client}` : ', empty'}${picked ? '. Place the selected group here.' : ''}`}>
                <Gift rank={i} total={m} filled={!!gid} />
                <span className="present-label">{ORD[i]}</span>
              </button>
              {gid && card(g(gid), i)}
            </div>
          ))}
        </div>
        {pool.length > 0 && <div className="rank-pool" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData('text/plain'); if (id) place(id, null) }}>
          <p className="pool-title">Campaigns to place ({pool.length})</p>
          <div className="pool-cards">{pool.map((x) => card(x, 'pool'))}</div>
        </div>}
        <div className="eval-nav">
          <button type="button" className="btn" onClick={() => setSlots(Array(m).fill(null))}>Clear</button>
          <button type="button" className="btn primary" disabled={!complete} onClick={() => setStep('review')}>Review ranking →</button>
        </div>
      </> : <>
        <ol className="rank-review">
          {(slots as string[]).map((gid, i) => <li key={gid}><span className="medal">{ORD[i]}</span> Group {g(gid).number} — {g(gid).client}</li>)}
        </ol>
        {!canSubmit && <p className="notice">{closedReason ?? 'Submissions are paused.'}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="eval-nav">
          <button type="button" className="btn" onClick={() => setStep('rank')}>← Change</button>
          <button type="button" className="btn gold" onClick={doSubmit} disabled={busy || !canSubmit} aria-busy={busy}>{busy ? 'Submitting your ranking…' : 'Submit ranking'}</button>
        </div>
      </>}
    </Modal>
  )
}
