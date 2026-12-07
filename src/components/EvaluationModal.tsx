import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Celebration } from './Modal.tsx'
import { FestiveSlider } from './FestiveSlider.tsx'
import { CATEGORIES, answeredCount, isComplete } from '../lib/questions.ts'
import type { VillageGroup, SubmitResult } from '../lib/types.ts'
import { errorText } from '../lib/types.ts'
import { useVillageEnv } from '../lib/env.ts'
import { MiniHouse } from './MiniHouse.tsx'
import { IS_DEMO } from '../config.ts'

interface Props {
  group: VillageGroup; sessionId: string; studentId: string; reduced: boolean
  mode: 'evaluate' | 'own' | 'view'; alreadyDone: boolean; canSubmit: boolean; closedReason?: string
  submit: (ratings: number[], seconds: number | null) => Promise<SubmitResult>
  onClose: () => void; onSubmitted: () => void
}

export function EvaluationModal(p: Props) {
  const { store: { getDraft, saveDraft, clearDraft, getSubmitted, saveSubmitted }, preview } = useVillageEnv()
  const { group, sessionId, studentId } = p
  const initial = useMemo(() => getDraft(sessionId, studentId, group.id) ?? { ratings: getSubmitted(sessionId, studentId, group.id) ?? Array(10).fill(0), startedAt: Date.now() }, [sessionId, studentId, group.id, getDraft, getSubmitted])
  const [ratings, setRatings] = useState<number[]>(initial.ratings)
  const [page, setPage] = useState(0) // 0..4 categories, 5 = review
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const started = useRef(initial.startedAt)
  const [revising, setRevising] = useState(!p.alreadyDone)
  useEffect(() => { if (p.mode === 'evaluate' && revising) saveDraft(sessionId, studentId, group.id, { ratings, startedAt: started.current }) }, [ratings, sessionId, studentId, group.id, p.mode, revising, saveDraft])

  const header = (
    <div className="eval-head">
      <MiniHouse style={group.style} />
      <div>
        <p className="eval-group">Group {group.number}</p>
        <h2>{group.client}</h2>
        <p className="eval-cat">{group.category}</p>
        <p className="eval-desc">{group.description}</p>
      </div>
    </div>
  )
  if (p.mode !== 'evaluate') return (
    <Modal title={`Group ${group.number} — ${group.client}`} onClose={p.onClose} className="eval">
      {header}
      <div className={`notice ${p.mode === 'own' ? 'gold' : ''}`}>
        {p.mode === 'own' ? <><strong>This is your team’s house!</strong> You cannot evaluate or rank your own group. Visit the other houses to evaluate their campaigns.</> : <>{p.closedReason ?? 'Evaluation is not available right now.'}</>}
      </div>
      <button type="button" className="btn primary" onClick={p.onClose} data-autofocus>Back to the village</button>
    </Modal>
  )

  const n = answeredCount(ratings)
  const catState = (i: number) => { const a = [ratings[2 * i], ratings[2 * i + 1]].filter((v) => v >= 1).length; return a === 2 ? 'complete' : a === 1 ? 'partial' : 'empty' }
  const set = (qi: number, v: number) => setRatings((r) => r.map((x, i) => (i === qi ? v : x)))
  const doSubmit = async () => {
    if (!isComplete(ratings)) { setError('Please answer all ten questions (1–100) before submitting.'); return }
    if (busy) return
    setBusy(true); setError('')
    const seconds = Math.round((Date.now() - started.current) / 1000)
    const r = await p.submit(ratings, seconds)
    setBusy(false)
    if (r.ok) { saveSubmitted(sessionId, studentId, group.id, ratings); clearDraft(sessionId, studentId, group.id); setDone(true); p.onSubmitted() }
    else setError(errorText(r.error))
  }

  if (done) return (
    <Modal title="Evaluation submitted" onClose={p.onClose} className="eval done">
      <Celebration reduced={p.reduced} />
      <div className="submit-confirm">
        <h2 className="done-title">Evaluation received — thank you!</h2>
        <div className="submit-confirm-art"><MiniHouse style={group.style} size={132} /></div>
        <div className="submit-confirm-id">
          <p className="eval-group">Group {group.number}</p>
          <p className="confirm-client">{group.client}</p>
          <p className="eval-cat">{group.category}</p>
        </div>
        <p className="eval-desc">{group.description}</p>
        <p className="notice green" role="status">
          {preview
            ? <>Instructor preview: your evaluation of <strong>Group {group.number}</strong> was simulated in this browser tab only. No real academic records were created.</>
            : IS_DEMO
            ? <>Demo only: your evaluation of <strong>Group {group.number}</strong> was recorded in this browser. Nothing was sent to a server.</>
            : <>Your evaluation of <strong>Group {group.number}</strong> was saved on the server.</>} A wreath now hangs on their door.
        </p>
        <button type="button" className="btn primary" onClick={p.onClose} data-autofocus>Back to the village</button>
      </div>
    </Modal>
  )

  if (p.alreadyDone && !revising) return (
    <Modal title={`Group ${group.number} — ${group.client}`} onClose={p.onClose} className="eval">
      {header}
      <p className="notice green">✓ You already evaluated this group.</p>
      {p.canSubmit && <p className="muted">You can revise your answers from this browser while the festival is open.</p>}
      <div className="row">
        {p.canSubmit && <button type="button" className="btn" onClick={() => setRevising(true)}>Revise my answers</button>}
        <button type="button" className="btn primary" onClick={p.onClose} data-autofocus>Back to the village</button>
      </div>
    </Modal>
  )

  return (
    <Modal title={`Evaluate Group ${group.number} — ${group.client}`} onClose={p.onClose} className="eval" wide>
      {header}
      <div className="eval-progress" aria-live="polite">
        <div className="bar"><span style={{ width: `${n * 10}%` }} /></div>
        <span><strong>{n}/10</strong> answered</span>
      </div>
      <div className="cat-tabs" role="tablist" aria-label="Question categories">
        {CATEGORIES.map((c, i) => (
          <button key={c.key} type="button" role="tab" aria-selected={page === i} className={`cat-tab ${catState(i)}${page === i ? ' on' : ''}`} onClick={() => setPage(i)}>
            <span className="cat-dot" aria-hidden="true">{catState(i) === 'complete' ? '✓' : catState(i) === 'partial' ? '½' : c.icon}</span>
            <span className="cat-name">{c.title}</span>
            <span className="sr-only">{catState(i) === 'complete' ? 'complete' : catState(i) === 'partial' ? 'partially answered' : 'not answered'}</span>
          </button>
        ))}
        <button type="button" role="tab" aria-selected={page === 5} className={`cat-tab review${page === 5 ? ' on' : ''}`} onClick={() => setPage(5)}>
          <span className="cat-dot" aria-hidden="true">★</span><span className="cat-name">Review</span>
        </button>
      </div>
      {page < 5 ? (
        <section className="cat-page" role="tabpanel" aria-label={CATEGORIES[page].title}>
          <h3 className="cat-title">{CATEGORIES[page].title}</h3>
          {CATEGORIES[page].questions.map((q) => <FestiveSlider key={q.id} q={q} value={ratings[q.id - 1]} onChange={(v) => set(q.id - 1, v)} reduced={p.reduced} />)}
        </section>
      ) : (
        <section className="cat-page review" role="tabpanel" aria-label="Review answers">
          <h3 className="cat-title">Review before submitting</h3>
          <table className="review-table">
            <tbody>
              {CATEGORIES.flatMap((c) => c.questions).map((q) => (
                <tr key={q.id} className={ratings[q.id - 1] >= 1 ? '' : 'missing'}>
                  <th scope="row">Q{q.id}</th><td>{q.text}</td>
                  <td className="num">{ratings[q.id - 1] >= 1 ? ratings[q.id - 1] : <button type="button" className="link" onClick={() => setPage(Math.floor((q.id - 1) / 2))}>Answer</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {!p.canSubmit && <p className="notice">{p.closedReason ?? 'Submissions are paused.'} Your answers are saved on this device.</p>}
      <div className="eval-nav">
        <button type="button" className="btn" disabled={page === 0} onClick={() => setPage((x) => x - 1)}>← Previous</button>
        {page < 5
          ? <button type="button" className="btn primary" onClick={() => setPage((x) => x + 1)}>{page === 4 ? 'Review →' : 'Next →'}</button>
          : <button type="button" className="btn gold" disabled={busy || !isComplete(ratings) || !p.canSubmit} onClick={doSubmit} aria-busy={busy}>{busy ? 'Sending to the North Pole…' : p.alreadyDone ? 'Submit revision' : 'Submit evaluation'}</button>}
      </div>
    </Modal>
  )
}
