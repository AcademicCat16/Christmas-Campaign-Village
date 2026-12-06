/** The interactive village: pan, zoom (wheel, pinch, buttons), fit, reset, fullscreen; buildings + tree as buttons. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { VillageGroup } from '../lib/types.ts'
import { Building } from './Building.tsx'
import { Decor, Defs, GreatTree, Ground, Sky, Villagers, SCENE_W } from './Scenery.tsx'

const SLOTS: Record<number, [number, number][]> = {
  1: [[960, 520]],
  2: [[230, 600], [1000, 520]],
  3: [[170, 660], [1030, 440], [1110, 860]],
  4: [[300, 500], [1030, 430], [110, 900], [1130, 870]],
}
const slotsFor = (n: number): [number, number][] => SLOTS[n] ?? Array.from({ length: n }, (_, i) => [150 + (i % 4) * 330, 520 + Math.floor(i / 4) * 300])

interface View { x: number; y: number; w: number; h: number }
const FULL: View = { x: -60, y: 100, w: SCENE_W + 120, h: 1060 }
const DEFAULT: View = { x: 20, y: 150, w: 1560, h: 980 }

export interface SceneProps {
  groups: VillageGroup[]
  stateOf: (g: VillageGroup) => 'open' | 'done' | 'own' | 'locked'
  labelOf: (g: VillageGroup) => string
  onBuilding: (g: VillageGroup) => void
  onTree: () => void
  treeDone: boolean; treeReady: boolean
  animate: boolean; paused: boolean
  openingId: string | null
}

export function VillageScene(p: SceneProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>(DEFAULT)
  const drag = useRef<{ id: number; x: number; y: number; v: View; moved: boolean } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; v: View } | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    const el = svg.current
    if (!el) return
    if (p.paused || !p.animate) el.pauseAnimations?.(); else el.unpauseAnimations?.()
  }, [p.paused, p.animate])

  const toScene = (cx: number, cy: number, v: View) => {
    const r = svg.current!.getBoundingClientRect()
    const scale = Math.min(r.width / v.w, r.height / v.h)
    const ox = (r.width - v.w * scale) / 2, oy = (r.height - v.h * scale) / 2
    return { x: v.x + (cx - r.left - ox) / scale, y: v.y + (cy - r.top - oy) / scale, scale }
  }
  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    setView((v) => {
      const r = svg.current!.getBoundingClientRect()
      const pt = cx === undefined ? { x: v.x + v.w / 2, y: v.y + v.h / 2 } : toScene(cx, cy!, v)
      const w = Math.min(FULL.w * 1.4, Math.max(320, v.w / factor)), h = (w * v.h) / v.w
      void r
      return { x: pt.x - ((pt.x - v.x) * w) / v.w, y: pt.y - ((pt.y - v.y) * h) / v.h, w, h }
    })
  }, [])

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const onWheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY) }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), v: view }
      drag.current = null
    } else drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, v: view, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const f = d / pinch.current.d
      const v0 = pinch.current.v
      const w = Math.min(FULL.w * 1.4, Math.max(320, v0.w / f)), h = (w * v0.h) / v0.w
      setView({ x: v0.x + (v0.w - w) / 2, y: v0.y + (v0.h - h) / 2, w, h })
      suppressClick.current = true
      return
    }
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 6) return
    if (!d.moved) { d.moved = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId) }
    const { scale } = toScene(0, 0, d.v)
    setView({ ...d.v, x: d.v.x - dx / scale, y: d.v.y - dy / scale })
  }
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (drag.current?.moved) suppressClick.current = true
    drag.current = null
    setTimeout(() => { suppressClick.current = false }, 0)
  }
  const guard = (fn: () => void) => () => { if (!suppressClick.current) fn() }

  const fullscreen = () => {
    const el = wrap.current
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.()
  }

  const slots = slotsFor(p.groups.length)
  const placed = useMemo(() => p.groups.map((g, i) => ({ g, x: slots[i][0], y: slots[i][1] })), [p.groups, slots])
  const back = placed.filter((b) => b.y < 700), front = placed.filter((b) => b.y >= 700)
  const render = (b: { g: VillageGroup; x: number; y: number }) => (
    <Building key={b.g.id} x={b.x} y={b.y} style={b.g.style} number={b.g.number} client={b.g.client} state={p.stateOf(b.g)}
      opening={p.openingId === b.g.id} animate={p.animate} onActivate={guard(() => p.onBuilding(b.g))} label={p.labelOf(b.g)} />
  )

  return (
    <div className="scene-wrap" ref={wrap}>
      <svg ref={svg} className={`scene${p.paused || !p.animate ? ' paused' : ''}`} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet" role="group" aria-label="Christmas village. Each house is a presenting group; the tree in the square opens the ranking."
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <Defs />
        <Sky />
        <Ground />
        <Decor layer="back" />
        {[...back].sort((a, b) => a.y - b.y).map(render)}
        {p.animate && <Villagers />}
        <GreatTree x={800} y={720} onActivate={guard(p.onTree)} done={p.treeDone} ready={p.treeReady} />
        {[...front].sort((a, b) => a.y - b.y).map(render)}
        <Decor layer="front" />
      </svg>
      <div className="scene-tools" role="toolbar" aria-label="Village view controls">
        <button type="button" onClick={() => zoomAt(1.25)} aria-label="Zoom in">＋</button>
        <button type="button" onClick={() => zoomAt(0.8)} aria-label="Zoom out">－</button>
        <button type="button" onClick={() => setView(DEFAULT)} aria-label="Reset view">⟲</button>
        <button type="button" onClick={() => setView(FULL)} aria-label="Fit village to screen">⤢</button>
        <button type="button" onClick={fullscreen} aria-label="Toggle fullscreen">⛶</button>
      </div>
    </div>
  )
}
