import { useId, useState } from 'react'
import type { Question } from '../lib/questions.ts'

/**
 * 0–100 slider where 0 means "unanswered" (valid answers 1–100). Native range input for mouse/touch/keyboard,
 * plus a numeric box. The celebration is for answering, never for the value chosen.
 */
export function FestiveSlider({ q, value, onChange, reduced }: { q: Question; value: number; onChange: (v: number) => void; reduced: boolean }) {
  const id = useId()
  const [pop, setPop] = useState(0)
  const answered = value >= 1
  const set = (v: number) => {
    const n = Math.max(0, Math.min(100, Math.round(v)))
    if (n >= 1 && value < 1) setPop((p) => p + 1)
    onChange(n)
  }
  return (
    <div className={`q${answered ? ' answered' : ''}`}>
      <div className="q-head">
        <label htmlFor={`${id}-r`} className="q-text"><span className="q-num">Q{q.id}</span> {q.text}</label>
        <div className="q-value" aria-hidden="true">
          {answered ? <span key={pop} className={reduced ? '' : 'pop'}>{value}</span> : <span className="unanswered">—</span>}
        </div>
      </div>
      <div className="slider-row">
        <input id={`${id}-r`} type="range" min={0} max={100} step={1} value={value} className="festive-range"
          style={{ ['--pct' as string]: `${value}%` }}
          onChange={(e) => set(Number(e.target.value))}
          aria-valuetext={answered ? `${value} out of 100` : 'Not answered yet'}
          aria-describedby={`${id}-ends`} />
        <label className="num-box">
          <span className="sr-only">Type a number from 1 to 100 for question {q.id}</span>
          <input type="number" inputMode="numeric" min={1} max={100} value={answered ? value : ''} placeholder="—"
            onChange={(e) => set(e.target.value === '' ? 0 : Number(e.target.value))} />
        </label>
      </div>
      <div className="ends" id={`${id}-ends`}><span>1 · {q.low}</span><span>{q.high} · 100</span></div>
      {!answered && <p className="q-hint">Move the slider or type a number. 0 means not answered yet.</p>}
    </div>
  )
}
