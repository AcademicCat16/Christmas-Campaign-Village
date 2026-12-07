/**
 * Wrapped presents drawn in SVG: tartan, striped or dotted paper, a satin ribbon, a looped bow and an optional
 * gift tag or wax seal. Decorative only (aria-hidden); the surrounding button carries the accessible name.
 */
import { useId } from 'react'

export interface Paper { kind: 'tartan' | 'stripes' | 'dots'; base: string; a: string; b: string; ribbon: string }

export const PAPERS: Paper[] = [
  { kind: 'tartan', base: '#a3122a', a: '#1f4d36', b: '#f2cf6b', ribbon: '#f2cf6b' },
  { kind: 'tartan', base: '#1f4d36', a: '#a3122a', b: '#f6eedc', ribbon: '#c8102e' },
  { kind: 'stripes', base: '#f6eedc', a: '#c8102e', b: '#1f4d36', ribbon: '#1f4d36' },
  { kind: 'tartan', base: '#13223f', a: '#2f6f9a', b: '#e8c66a', ribbon: '#e8c66a' },
  { kind: 'dots', base: '#6e1b2b', a: '#f2cf6b', b: '#f6eedc', ribbon: '#f6eedc' },
  { kind: 'stripes', base: '#1f4d36', a: '#f6eedc', b: '#c8102e', ribbon: '#e8c66a' },
  { kind: 'tartan', base: '#8a5a35', a: '#3a1f12', b: '#f2cf6b', ribbon: '#c8102e' },
  { kind: 'dots', base: '#2f6f9a', a: '#f6eedc', b: '#e8c66a', ribbon: '#c8102e' },
]

function PaperPattern({ id, p, s }: { id: string; p: Paper; s: number }) {
  const u = 22 * s
  if (p.kind === 'tartan') return (
    <pattern id={id} width={u} height={u} patternUnits="userSpaceOnUse">
      <rect width={u} height={u} fill={p.base} />
      <rect y={u * 0.3} width={u} height={u * 0.28} fill={p.a} opacity=".7" />
      <rect x={u * 0.3} width={u * 0.28} height={u} fill={p.a} opacity=".55" />
      <rect y={u * 0.78} width={u} height={u * 0.06} fill={p.b} opacity=".85" />
      <rect x={u * 0.78} width={u * 0.06} height={u} fill={p.b} opacity=".75" />
      <rect y={u * 0.12} width={u} height={u * 0.03} fill="#000" opacity=".25" />
      <rect x={u * 0.12} width={u * 0.03} height={u} fill="#000" opacity=".2" />
    </pattern>
  )
  if (p.kind === 'stripes') return (
    <pattern id={id} width={u * 0.7} height={u * 0.7} patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width={u * 0.7} height={u * 0.7} fill={p.base} />
      <rect width={u * 0.22} height={u * 0.7} fill={p.a} />
      <rect x={u * 0.36} width={u * 0.06} height={u * 0.7} fill={p.b} />
    </pattern>
  )
  return (
    <pattern id={id} width={u * 0.75} height={u * 0.75} patternUnits="userSpaceOnUse">
      <rect width={u * 0.75} height={u * 0.75} fill={p.base} />
      <circle cx={u * 0.18} cy={u * 0.18} r={u * 0.08} fill={p.a} />
      <circle cx={u * 0.55} cy={u * 0.55} r={u * 0.06} fill={p.b} />
    </pattern>
  )
}

/** A present whose base sits at (0,0); w × h body plus a lid. viewBox suggestion: "-80 -160 160 170". */
export function WrappedPresent({ w = 120, h = 90, paper = PAPERS[0], tag, seal = false, lidLift = 0 }: {
  w?: number; h?: number; paper?: Paper; tag?: string; seal?: boolean; lidLift?: number
}) {
  const raw = useId().replace(/:/g, '')
  const pid = `pp${raw}`, sh = `ps${raw}`
  const s = Math.max(0.55, w / 120)
  const lidH = 16 * s, rib = Math.max(8, w * 0.13), rc = paper.ribbon
  const lidY = -h - lidH - lidLift
  return (
    <g>
      <defs>
        <PaperPattern id={pid} p={paper} s={s} />
        <linearGradient id={sh} x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity=".18" /><stop offset=".35" stopColor="#fff" stopOpacity=".08" /><stop offset="1" stopColor="#000" stopOpacity=".28" /></linearGradient>
      </defs>
      <ellipse cx="0" cy="3" rx={w / 2 + 10} ry={7 * s} fill="#000" opacity=".22" />
      {/* body */}
      <rect x={-w / 2} y={-h} width={w} height={h} rx={3} fill={`url(#${pid})`} />
      <rect x={-w / 2} y={-h} width={w} height={h} rx={3} fill={`url(#${sh})`} />
      <rect x={-rib / 2} y={-h} width={rib} height={h} fill={rc} />
      <rect x={-rib / 2 + rib * 0.18} y={-h} width={rib * 0.12} height={h} fill="#fff" opacity=".35" />
      {/* lid (outer group is animated by CSS when a present is unwrapped) */}
      <g className="present-lid"><g transform={`translate(0 ${lidY})`}>
        <rect x={-w / 2 - 6 * s} y={0} width={w + 12 * s} height={lidH} rx={3} fill={`url(#${pid})`} />
        <rect x={-w / 2 - 6 * s} y={0} width={w + 12 * s} height={lidH} rx={3} fill={`url(#${sh})`} />
        <rect x={-w / 2 - 6 * s} y={lidH - 3} width={w + 12 * s} height={3} fill="#000" opacity=".18" />
        <rect x={-rib / 2} y={0} width={rib} height={lidH} fill={rc} />
        {/* bow: two loops, two tails and a knot */}
        <g transform="translate(0 1)">
          <path d={`M0,0 C${-34 * s},${-34 * s} ${-56 * s},${-6 * s} ${-6 * s},${-2 * s} Z`} fill={rc} stroke="#000" strokeOpacity=".2" strokeWidth="1" />
          <path d={`M0,0 C${34 * s},${-34 * s} ${56 * s},${-6 * s} ${6 * s},${-2 * s} Z`} fill={rc} stroke="#000" strokeOpacity=".2" strokeWidth="1" />
          <path d={`M${-4 * s},${-3 * s} C${-20 * s},${-24 * s} ${-36 * s},${-8 * s} ${-10 * s},${-4 * s}`} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth={2 * s} />
          <path d={`M${-3 * s},${2 * s} L${-22 * s},${24 * s} L${-12 * s},${22 * s} L${-8 * s},${30 * s} Z`} fill={rc} opacity=".95" />
          <path d={`M${3 * s},${2 * s} L${22 * s},${24 * s} L${12 * s},${22 * s} L${8 * s},${30 * s} Z`} fill={rc} opacity=".95" />
          <ellipse cx="0" cy={-2 * s} rx={8 * s} ry={6 * s} fill={rc} stroke="#000" strokeOpacity=".25" strokeWidth="1" />
        </g>
      </g></g>
      {seal && (
        <g transform={`translate(0 ${-h * 0.45})`}>
          <circle r={14 * s} fill="#8e0e24" stroke="#5c0716" strokeWidth={2} />
          <circle r={10 * s} fill="none" stroke="#c43a50" strokeWidth={1.4} />
          <path d={`M0,${-6 * s} l${1.8 * s},${4 * s} l${4.4 * s},${0.4 * s} l${-3.4 * s},${2.8 * s} l${1.1 * s},${4.3 * s} l${-3.9 * s},${-2.4 * s} l${-3.9 * s},${2.4 * s} l${1.1 * s},${-4.3 * s} l${-3.4 * s},${-2.8 * s} l${4.4 * s},${-0.4 * s} Z`} fill="#f2cf6b" />
        </g>
      )}
      {tag && (
        <g transform={`translate(${w / 2 - 6} ${-h + 10}) rotate(10)`}>
          <path d="M0,0 L8,-8 H58 V8 H8 Z" fill="#f6eedc" stroke="#8a6a3a" strokeWidth="1.2" />
          <circle cx="8" cy="0" r="2" fill="#8a6a3a" />
          <text x="34" y="4" textAnchor="middle" fontSize="10" fontWeight="700" fill="#3a2a14">{tag}</text>
        </g>
      )}
    </g>
  )
}
