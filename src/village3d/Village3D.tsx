/**
 * React wrapper for the 3D village. Renders the WebGL canvas, camera-facing HTML labels (which are also the
 * keyboard-accessible buttons for each house and the tree) and the camera toolbar. If WebGL cannot start, it calls
 * onFail so the page can fall back to the simple 2-D village; participation never depends on graphics.
 */
import { useEffect, useRef, useState } from 'react'
import type { VillageGroup } from '../lib/types.ts'
import { VillageEngine, type BState, type Quality } from './engine.ts'

export interface Village3DProps {
  groups: VillageGroup[]
  stateOf: (g: VillageGroup) => BState
  labelOf: (g: VillageGroup) => string
  onBuilding: (g: VillageGroup) => void
  onTree: () => void
  treeDone: boolean; treeReady: boolean
  animate: boolean; reduced: boolean
  quality: Quality; auto: boolean
  onQuality: (q: Quality) => void
  onFail: (why: string) => void
}

declare global { interface Window { __ccvVillage?: { azimuth: () => number; distance: () => number; project: (id: string) => unknown; projectBody: (id: string) => unknown; stats: () => unknown; snapshot: () => string; moving: () => boolean; ready: boolean } } }

export default function Village3D(p: Village3DProps) {
  const host = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const eng = useRef<VillageEngine | null>(null)
  const [ready, setReady] = useState(false)
  const [dropped, setDropped] = useState(false)
  const busy = useRef(false)
  const latest = useRef(p)
  useEffect(() => { latest.current = p })

  const activate = async (id: string) => {
    if (busy.current) return
    const cur = latest.current
    if (id === 'tree') { cur.onTree(); return }
    const g = cur.groups.find((x) => x.id === id)
    if (!g) return
    busy.current = true
    try { await eng.current?.welcome(id, cur.reduced) } finally { busy.current = false }
    latest.current.onBuilding(g)
  }

  // create the engine once per group set / quality
  const groupKey = p.groups.map((g) => `${g.id}:${g.style}`).join('|')
  useEffect(() => {
    if (!host.current) return
    let e: VillageEngine
    try {
      e = new VillageEngine(host.current, latest.current.groups.map((g) => ({ id: g.id, style: g.style, name: g.client, state: latest.current.stateOf(g) })), {
        quality: latest.current.quality, auto: latest.current.auto, animate: latest.current.animate,
        onPick: (id) => void activate(id), onHover: () => {}, onQualityDrop: () => { setDropped(true); latest.current.onQuality('low') },
      })
    } catch (err) {
      latest.current.onFail(err instanceof Error ? err.message : String(err))
      return
    }
    e.reduced = latest.current.reduced
    e.lost = () => latest.current.onFail('webgl_context_lost')
    eng.current = e
    window.__ccvVillage = { azimuth: () => e.azimuthDeg, distance: () => e.distance, project: (id) => e.project(id), projectBody: (id) => e.projectBody(id), stats: () => e.stats(), snapshot: () => e.snapshot(), moving: () => e.moving, ready: true }
    setReady(true)
    return () => { e.dispose(); eng.current = null; window.__ccvVillage = undefined; setReady(false) }
  }, [groupKey, p.quality])

  useEffect(() => { eng.current?.setAnimating(p.animate) }, [p.animate, ready])
  useEffect(() => { if (eng.current) eng.current.reduced = p.reduced }, [p.reduced, ready])
  const stateKey = p.groups.map((g) => `${g.id}:${p.stateOf(g)}`).join('|')
  useEffect(() => { eng.current?.setStates(Object.fromEntries(p.groups.map((g) => [g.id, p.stateOf(g)]))) }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [stateKey, ready])

  // keyboard camera control when the scene area has focus
  const onKey = (e: React.KeyboardEvent) => {
    const x = eng.current
    if (!x || e.target !== wrap.current) return
    if (e.key === 'ArrowLeft') { x.rotate(-1); e.preventDefault() } else if (e.key === 'ArrowRight') { x.rotate(1); e.preventDefault() }
    else if (e.key === '+' || e.key === '=') x.zoom(1.25); else if (e.key === '-') x.zoom(0.8)
  }
  const fullscreen = () => { const el = wrap.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.() }
  const st = (g: VillageGroup) => p.stateOf(g)

  return (
    <div className="scene-wrap v3d" ref={wrap} tabIndex={0} onKeyDown={onKey} role="group"
      aria-label="3-D Christmas village. Each labelled house is a presenting group; the great tree opens the ranking. Use the left and right arrow keys or the toolbar to rotate the view.">
      <div className="v3d-host" ref={host} />
      {!ready && <p className="v3d-loading" role="status">Building the village…</p>}
      <div className="v3d-labels">
        {ready && p.groups.map((g) => (
          <button key={g.id} type="button" ref={(el) => eng.current?.attachLabel(g.id, el)} className={`v3d-label state-${st(g)}`}
            aria-label={p.labelOf(g)} data-group={g.id}
            onClick={() => void activate(g.id)} onFocus={() => eng.current?.setHover(g.id)} onBlur={() => eng.current?.setHover(null)}
            onMouseEnter={() => eng.current?.setHover(g.id)} onMouseLeave={() => eng.current?.setHover(null)}>
            <span className="v3d-num">Group {g.number}</span>
            <span className="v3d-client">{g.client}</span>
            <span className="v3d-state">{st(g) === 'done' ? '✓ Evaluated' : st(g) === 'own' ? '★ Your team' : st(g) === 'locked' ? 'View only' : 'Tap to evaluate'}</span>
          </button>
        ))}
        {ready && (
          <button type="button" ref={(el) => eng.current?.attachLabel('tree', el)} className={`v3d-label tree${p.treeDone ? ' state-done' : p.treeReady ? ' state-ready' : ''}`}
            aria-label={`The Christmas tree: choose your favorite campaigns. ${p.treeDone ? 'Ranking submitted.' : p.treeReady ? 'Ready to rank.' : 'Opens after all evaluations.'}`}
            onClick={() => void activate('tree')} onFocus={() => eng.current?.setHover('tree')} onBlur={() => eng.current?.setHover(null)}>
            <span className="v3d-client">🎄 Audience Choice</span>
            <span className="v3d-state">{p.treeDone ? '✓ Ranking submitted' : p.treeReady ? 'Ready to rank!' : 'Rank after evaluating'}</span>
          </button>
        )}
      </div>
      <div className="scene-tools v3d-tools" role="toolbar" aria-label="Camera controls">
        <button type="button" onClick={() => eng.current?.rotate(-1)} aria-label="Rotate left" title="Rotate left">⟲</button>
        <button type="button" onClick={() => eng.current?.rotate(1)} aria-label="Rotate right" title="Rotate right">⟳</button>
        <button type="button" onClick={() => eng.current?.zoom(1.3)} aria-label="Zoom in" title="Zoom in">＋</button>
        <button type="button" onClick={() => eng.current?.zoom(1 / 1.3)} aria-label="Zoom out" title="Zoom out">－</button>
        <div className="pad" role="group" aria-label="Pan">
          <button type="button" onClick={() => eng.current?.pan(0, 1)} aria-label="Pan forward" title="Pan forward">▲</button>
          <button type="button" onClick={() => eng.current?.pan(-1, 0)} aria-label="Pan left" title="Pan left">◀</button>
          <button type="button" onClick={() => eng.current?.pan(1, 0)} aria-label="Pan right" title="Pan right">▶</button>
          <button type="button" onClick={() => eng.current?.pan(0, -1)} aria-label="Pan back" title="Pan back">▼</button>
        </div>
        <button type="button" onClick={() => eng.current?.reset()} aria-label="Reset camera" title="Reset camera">⌂</button>
        <button type="button" onClick={() => eng.current?.fit()} aria-label="Fit entire village" title="Fit entire village">⤢</button>
        <button type="button" onClick={fullscreen} aria-label="Toggle fullscreen" title="Fullscreen">⛶</button>
        <button type="button" className="gfx" onClick={() => p.onQuality(p.quality === 'high' ? 'low' : 'high')} aria-label={`Graphics quality: ${p.quality}. Switch to ${p.quality === 'high' ? 'low' : 'high'}.`} title="Graphics quality">{p.quality === 'high' ? 'HD' : 'LO'}</button>
      </div>
      <p className="v3d-hint" aria-hidden="true">Drag to rotate · right-drag or two fingers to pan · scroll or pinch to zoom</p>
      {dropped && <p className="v3d-note" role="status">Graphics switched to Low for smoother performance.</p>}
    </div>
  )
}
