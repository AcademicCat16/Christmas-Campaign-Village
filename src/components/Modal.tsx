import { useEffect, useRef, type ReactNode } from 'react'

/** Accessible modal dialog: focus trap, Escape to close, focus restored on close, background inert. */
export function Modal({ title, onClose, children, wide = false, className = '' }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = box.current!
    const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    first?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key !== 'Tab') return
      const f = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null)
      if (!f.length) return
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    document.addEventListener('keydown', onKey)
    document.body.classList.add('modal-open')
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('modal-open'); prev?.focus?.() }
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} className={`modal${wide ? ' wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
        {children}
      </div>
    </div>
  )
}

/**
 * A short festive confetti burst. Purely decorative: an absolutely positioned, pointer-transparent layer that
 * covers its positioned parent and holds NO text, so it can never overlap or displace the content in flow.
 */
export function Celebration({ reduced }: { reduced: boolean }) {
  if (reduced) return null
  return (
    <div className="celebrate" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ ['--i' as string]: i, left: `${(i * 37) % 100}%`, background: ['#c9a44c', '#b3263a', '#1f4d36', '#f6eedc', '#f2cf6b'][i % 5] }} />)}
    </div>
  )
}

export function DemoBanner() {
  return <div className="demo-banner" role="note"><strong>DEMO MODE</strong> — fictional students and businesses. Nothing here is a real evaluation.</div>
}
