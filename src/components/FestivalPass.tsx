import { useEffect, useState } from 'react'
import { Modal } from './Modal.tsx'
import { COURSES, type StudentName } from '../lib/types.ts'
import { backend } from '../backend/index.ts'

/** "Festival Pass": choose class, then name, then confirm. Honor system — no passwords, no accounts. */
export function FestivalPass({ sessionLabel, onDone, onCancel }: { sessionLabel: string; onDone: (p: { studentId: string; first: string; last: string; course: string }) => void; onCancel: () => void }) {
  const [course, setCourse] = useState('')
  const [names, setNames] = useState<StudentName[] | null>(null)
  const [sid, setSid] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!course) return
    let alive = true
    setNames(null); setSid(''); setConfirm(false); setErr('')
    backend().then((b) => b.listStudents(course)).then((n) => alive && setNames(n)).catch(() => alive && setErr('Could not load the class list. Please try again.'))
    return () => { alive = false }
  }, [course])
  const chosen = names?.find((n) => n.id === sid)
  return (
    <Modal title="Festival Pass" onClose={onCancel} className="pass">
      <div className="pass-head">
        <svg viewBox="0 0 60 60" aria-hidden="true" className="pass-icon"><rect x="6" y="10" width="48" height="40" rx="6" fill="#b3263a" /><rect x="6" y="10" width="48" height="12" rx="6" fill="#6e1b2b" /><circle cx="30" cy="36" r="9" fill="none" stroke="#f2cf6b" strokeWidth="3" /><path d="M30 27 v18 M21 36 h18" stroke="#f2cf6b" strokeWidth="2" /></svg>
        <div><h2>Your Festival Pass</h2><p className="muted">{sessionLabel}</p></div>
      </div>
      <fieldset className="pass-step">
        <legend>Which class are you from?</legend>
        <div className="class-options">
          {COURSES.map((c) => (
            <label key={c.code} className={`class-option${course === c.code ? ' on' : ''}`}>
              <input type="radio" name="course" value={c.code} checked={course === c.code} onChange={() => setCourse(c.code)} data-autofocus={c.code === 'MKTG 1101' ? true : undefined} />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {course && (
        <div className="pass-step">
          <label htmlFor="name-select" className="legend">Select your name</label>
          {err && <p className="error" role="alert">{err}</p>}
          {!names && !err && <p className="loading">Finding your class list…</p>}
          {names && (
            <select id="name-select" value={sid} onChange={(e) => { setSid(e.target.value); setConfirm(false) }}>
              <option value="">— Choose your name —</option>
              {names.map((n) => <option key={n.id} value={n.id}>{n.first} {n.last}</option>)}
            </select>
          )}
        </div>
      )}
      {chosen && (
        <div className="pass-step confirm">
          <label className="check">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
            <span>I am <strong>{chosen.first} {chosen.last}</strong> from {course}, and I will only evaluate presentations I attended.</span>
          </label>
          <button type="button" className="btn primary block" disabled={!confirm} onClick={() => onDone({ studentId: chosen.id, first: chosen.first, last: chosen.last, course })}>Enter the Village</button>
        </div>
      )}
      <p className="fine">Honor system: selecting a name does not verify identity. Please choose only your own name.</p>
    </Modal>
  )
}
