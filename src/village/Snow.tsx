import { useEffect, useRef } from 'react'

/** Lightweight falling snow on a canvas. Stops completely when not running (paused, reduced motion, hidden tab). */
export function Snow({ running, density = 110 }: { running: boolean; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv || !running) { const c = cv?.getContext('2d'); c?.clearRect(0, 0, cv!.width, cv!.height); return }
    const ctx = cv.getContext('2d')!
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let w = 0, h = 0
    const resize = () => { w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    resize()
    const n = Math.round(density * Math.min(1, (w * h) / (1400 * 800)) + 30)
    const flakes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.4, v: 0.25 + Math.random() * 0.7, d: Math.random() * Math.PI * 2 }))
    let raf = 0, last = performance.now()
    const tick = (t: number) => {
      const dt = Math.min(50, t - last) / 16.7; last = t
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.beginPath()
      for (const f of flakes) {
        f.y += f.v * dt * (0.6 + f.r * 0.3); f.d += 0.01 * dt; f.x += Math.sin(f.d) * 0.35 * dt
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w }
        ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
      }
      ctx.fill()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('resize', resize)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [running, density])
  return <canvas ref={ref} className="snow-canvas" aria-hidden="true" />
}
