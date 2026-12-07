import { useState } from 'react'
import { Modal } from './Modal.tsx'
import type { Village } from '../lib/types.ts'
import { PREVIEW_GUEST, presenterId } from '../backend/previewBackend.ts'

/**
 * Instructor preview replacement for the Festival Pass: choose a SYNTHETIC identity, never a real student.
 * "Guest visitor" may evaluate every group; "Presenter of Group N" belongs to that group, so the self-evaluation and
 * self-ranking restrictions can be checked.
 */
export function PreviewPass({ village, onDone, onCancel }: { village: Village; onDone: (p: { studentId: string; first: string; last: string; course: string }) => void; onCancel: () => void }) {
  const [who, setWho] = useState(PREVIEW_GUEST)
  const choose = () => {
    const g = village.groups.find((x) => presenterId(x.id) === who)
    onDone(g ? { studentId: who, first: 'Preview', last: `Presenter (Group ${g.number})`, course: village.session.courseCode }
      : { studentId: PREVIEW_GUEST, first: 'Preview', last: 'Guest', course: 'Instructor preview' })
  }
  return (
    <Modal title="Preview identity" onClose={onCancel} className="pass preview-pass">
      <div className="pass-head">
        <span className="preview-eye" aria-hidden="true">👁</span>
        <div><h2>Preview as…</h2><p className="muted">{village.session.label} · synthetic identity, nothing is recorded</p></div>
      </div>
      <fieldset className="pass-step">
        <legend>Choose a preview identity</legend>
        <div className="class-options">
          <label className={`class-option${who === PREVIEW_GUEST ? ' on' : ''}`}>
            <input type="radio" name="preview-who" checked={who === PREVIEW_GUEST} onChange={() => setWho(PREVIEW_GUEST)} data-autofocus />
            <span><strong>Guest visitor</strong> — can evaluate and rank all {village.groups.length} groups</span>
          </label>
          {village.groups.map((g) => (
            <label key={g.id} className={`class-option${who === presenterId(g.id) ? ' on' : ''}`}>
              <input type="radio" name="preview-who" checked={who === presenterId(g.id)} onChange={() => setWho(presenterId(g.id))} />
              <span><strong>Presenter, Group {g.number}</strong> ({g.client}) — own group is view-only</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className="btn primary block" onClick={choose}>Enter the preview village</button>
      <p className="fine">Preview identities are synthetic. No real student is selected and no attendance is recorded.</p>
    </Modal>
  )
}
