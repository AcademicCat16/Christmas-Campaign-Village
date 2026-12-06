/**
 * One illustrated client building in 2.5D. Each style has its own proportions, roof form, materials, storefront and
 * decorations so that no two houses look alike. Signs are drawn flat (not skewed) so they stay readable.
 */
import { memo } from 'react'
import { C, S, isoP, pts, frontMatrix, sideMatrix, PALETTE as P, type Pt } from './iso.ts'

type Roof = 'front' | 'side' | 'stepped' | 'bell' | 'flat' | 'mansard' | 'chalet'
interface Style {
  W: number; D: number; H: number; R: number; roof: Roof
  wall: string; wallSide: string; trim: string; roofColor: string; door: string
  awning?: [string, string]; shutters?: string; pattern?: 'brick' | 'timber' | 'clapboard' | 'stone' | 'plank'
  feature?: 'bay' | 'oven' | 'vinyl' | 'columns' | 'crates' | 'tower' | 'balcony' | 'roundWindow' | 'bigWindows' | 'cakes' | 'lanterns' | 'teacup' | 'mannequin'
  chimney?: number // x position fraction along W
}

export const STYLES: Record<string, Style> = {
  cafe:      { W: 232, D: 128, H: 168, R: 96, roof: 'front', wall: '#2f5d46', wallSide: '#24493a', trim: P.ivory, roofColor: '#3b2a22', door: P.cranberry, awning: [P.cranberry, P.ivory], shutters: P.ivory, pattern: 'clapboard', feature: 'lanterns', chimney: 0.72 },
  bakery:    { W: 224, D: 132, H: 176, R: 104, roof: 'stepped', wall: '#ecd9b0', wallSide: '#d6c094', trim: P.burgundy, roofColor: P.burgundy, door: P.forest, awning: [P.burgundy, P.ivory], shutters: P.forest, pattern: 'plank', feature: 'cakes', chimney: 0.3 },
  boutique:  { W: 214, D: 124, H: 182, R: 110, roof: 'bell', wall: P.burgundy, wallSide: '#561423', trim: P.gold, roofColor: '#2b2b38', door: P.navy, awning: [P.gold, P.burgundy], shutters: P.gold, pattern: 'stone', feature: 'mannequin', chimney: 0.75 },
  pizzeria:  { W: 244, D: 136, H: 160, R: 78, roof: 'side', wall: '#b5523b', wallSide: '#97432f', trim: P.ivory, roofColor: '#7a2d1f', door: P.forest, awning: ['#2f6b3f', P.ivory], shutters: '#2f6b3f', pattern: 'stone', feature: 'oven', chimney: 0.18 },
  tudor:     { W: 236, D: 136, H: 176, R: 118, roof: 'side', wall: '#efe4cc', wallSide: '#d9ccb0', trim: P.woodDark, roofColor: '#3a3230', door: P.cranberry, shutters: undefined, pattern: 'timber', feature: 'bay', chimney: 0.82 },
  brick:     { W: 250, D: 140, H: 188, R: 0, roof: 'flat', wall: P.brick, wallSide: '#80301f', trim: P.ivory, roofColor: '#4a3a33', door: P.navy, awning: [P.forest, P.ivory], shutters: P.forest, pattern: 'brick', feature: 'crates', chimney: 0.2 },
  inn:       { W: 262, D: 136, H: 158, R: 88, roof: 'side', wall: P.navy, wallSide: '#0e1a33', trim: P.ivory, roofColor: '#2d2f3d', door: P.cranberry, shutters: P.cranberry, pattern: 'clapboard', feature: 'lanterns', chimney: 0.5 },
  market:    { W: 246, D: 128, H: 150, R: 84, roof: 'side', wall: '#9b6b3f', wallSide: '#7f5733', trim: P.ivory, roofColor: P.forestDark, door: P.forest, awning: [P.forest, P.ivory], shutters: P.forest, pattern: 'plank', feature: 'crates', chimney: 0.78 },
  victorian: { W: 218, D: 130, H: 196, R: 116, roof: 'front', wall: '#1c2f55', wallSide: '#15243f', trim: P.gold, roofColor: '#3a2a3a', door: P.burgundy, awning: undefined, shutters: P.burgundy, pattern: 'clapboard', feature: 'tower', chimney: 0.25 },
  chalet:    { W: 248, D: 140, H: 156, R: 70, roof: 'chalet', wall: '#a87444', wallSide: '#8a5d36', trim: P.ivory, roofColor: '#4b2f1e', door: P.cranberry, shutters: P.cranberry, pattern: 'plank', feature: 'balcony', chimney: 0.8 },
  clinic:    { W: 240, D: 134, H: 176, R: 84, roof: 'side', wall: '#f3ecdc', wallSide: '#dcd2bd', trim: P.navy, roofColor: '#24324f', door: P.navy, shutters: P.navy, pattern: 'clapboard', feature: 'columns', chimney: 0.15 },
  records:   { W: 226, D: 126, H: 172, R: 0, roof: 'mansard', wall: '#21534f', wallSide: '#193f3c', trim: P.goldBright, roofColor: '#2b2833', door: P.burgundy, awning: [P.burgundy, P.goldBright], shutters: undefined, pattern: 'brick', feature: 'vinyl', chimney: 0.7 },
  teahouse:  { W: 210, D: 126, H: 166, R: 100, roof: 'bell', wall: '#6f8f74', wallSide: '#5a775f', trim: P.ivory, roofColor: '#3e2b2b', door: P.burgundy, awning: [P.ivory, '#6f8f74'], shutters: P.ivory, pattern: 'stone', feature: 'teacup', chimney: 0.8 },
  studio:    { W: 252, D: 134, H: 184, R: 0, roof: 'flat', wall: '#6b2433', wallSide: '#561b29', trim: P.ivory, roofColor: '#3a3232', door: P.navy, awning: [P.navy, P.ivory], shutters: undefined, pattern: 'brick', feature: 'bigWindows', chimney: 0.82 },
}

const GARLAND_COLORS = ['#ff4d4d', '#ffd34d', '#4dd17a', '#5db8ff', '#ff9e3d']

function Window({ x, y, w, h, s, arch = false, shutters }: { x: number; y: number; w: number; h: number; s: Style; arch?: boolean; shutters?: string }) {
  const r = arch ? w / 2 : 0
  const path = arch ? `M${x},${y + h} V${y + r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h} Z` : `M${x},${y} h${w} v${h} h${-w} Z`
  return (
    <g>
      {shutters && <><rect x={x - w * 0.42} y={y} width={w * 0.38} height={h} fill={shutters} rx={1} /><rect x={x + w * 1.04} y={y} width={w * 0.38} height={h} fill={shutters} rx={1} /></>}
      <path d={path} fill="url(#winGlow)" stroke={s.trim} strokeWidth={3} className="win" />
      <line x1={x + w / 2} y1={y + (arch ? r * 0.4 : 0)} x2={x + w / 2} y2={y + h} stroke={s.trim} strokeWidth={2} />
      <line x1={x} y1={y + h * 0.5} x2={x + w} y2={y + h * 0.5} stroke={s.trim} strokeWidth={2} />
      <rect x={x - 4} y={y + h} width={w + 8} height={5} fill={P.snow} rx={2} />
      <rect x={x - 2} y={y + h + 4} width={w + 4} height={7} fill={P.woodDark} />
      {[0.2, 0.5, 0.8].map((f) => <circle key={f} cx={x + w * f} cy={y + h + 5} r={3} fill={f === 0.5 ? P.cranberry : '#2e7d46'} />)}
    </g>
  )
}

function Wreath({ x, y, r = 11 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="none" stroke="#1f6b3a" strokeWidth={r * 0.55} />
      <circle cx={x} cy={y} r={r} fill="none" stroke="#2f8a4c" strokeWidth={r * 0.25} strokeDasharray="3 3" />
      {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * r} cy={y + Math.sin((a * Math.PI) / 180) * r} r={1.8} fill={P.cranberry} />)}
      <path d={`M${x - 5},${y + r} l5,-3 l5,3 l-3,7 M${x},${y + r - 3} l-3,10`} fill={P.cranberry} stroke={P.cranberry} strokeWidth={1.5} />
    </g>
  )
}

function Pattern({ s, w, h }: { s: Style; w: number; h: number }) {
  const lines: React.ReactNode[] = []
  if (s.pattern === 'clapboard') for (let y = 10; y < h; y += 10) lines.push(<line key={y} x1={0} y1={y} x2={w} y2={y} stroke="#000" strokeOpacity={0.12} strokeWidth={1} />)
  if (s.pattern === 'plank') for (let x = 14; x < w; x += 14) lines.push(<line key={x} x1={x} y1={0} x2={x} y2={h} stroke="#000" strokeOpacity={0.12} strokeWidth={1.2} />)
  if (s.pattern === 'brick') for (let y = 8, r = 0; y < h; y += 8, r++) {
    lines.push(<line key={`h${y}`} x1={0} y1={y} x2={w} y2={y} stroke="#000" strokeOpacity={0.16} strokeWidth={1} />)
    for (let x = r % 2 ? 9 : 0; x < w; x += 18) lines.push(<line key={`v${y}-${x}`} x1={x} y1={y - 8} x2={x} y2={y} stroke="#000" strokeOpacity={0.12} strokeWidth={1} />)
  }
  if (s.pattern === 'stone') for (let y = 0, r = 0; y < h; y += 16, r++) for (let x = r % 2 ? -10 : 0; x < w; x += 26)
    lines.push(<rect key={`${x}-${y}`} x={x + 1} y={y + 1} width={24} height={14} rx={3} fill="#fff" fillOpacity={0.05} stroke="#000" strokeOpacity={0.1} />)
  return <g>{lines}</g>
}

/** The front facade in flat coordinates (W × H, y down). */
function Facade({ s, opening }: { s: Style; opening: boolean }) {
  const { W, H } = s
  const g = H * 0.5 // ground floor height
  const doorW = 40, doorH = 66, doorX = s.feature === 'columns' ? W / 2 - doorW / 2 : W * 0.68
  const upperY = H * 0.12
  const els: React.ReactNode[] = []
  // shop windows
  if (s.feature === 'bigWindows') {
    els.push(<Window key="bw1" x={14} y={g + 8} w={doorX - 34} h={g - 18} s={s} />)
    for (let i = 0; i < 4; i++) els.push(<Window key={`u${i}`} x={14 + i * ((W - 28) / 4)} y={upperY} w={(W - 28) / 4 - 12} h={H * 0.3} s={s} />)
  } else if (s.feature === 'oven' || s.feature === 'vinyl' || s.feature === 'cakes' || s.feature === 'mannequin' || s.feature === 'teacup') {
    els.push(<Window key="sw" x={16} y={g + 10} w={doorX - 40} h={g - 22} s={s} arch={s.feature === 'oven'} />)
  } else if (s.feature !== 'columns') {
    els.push(<Window key="sw1" x={16} y={g + 14} w={(doorX - 44) / 2} h={g - 28} s={s} />)
    els.push(<Window key="sw2" x={28 + (doorX - 44) / 2} y={g + 14} w={(doorX - 44) / 2} h={g - 28} s={s} />)
  } else {
    els.push(<Window key="c1" x={22} y={g + 16} w={34} h={g - 30} s={s} shutters={s.shutters} />)
    els.push(<Window key="c2" x={W - 56} y={g + 16} w={34} h={g - 30} s={s} shutters={s.shutters} />)
  }
  // feature decorations inside shop window
  if (s.feature === 'oven') els.push(<g key="oven"><path d={`M${30},${H - 18} q${(doorX - 70) / 2},-40 ${doorX - 70},0 z`} fill="#3b1a12" /><path d={`M${44},${H - 18} q${(doorX - 98) / 2},-24 ${doorX - 98},0 z`} fill="#ff8a2a" className="flicker" /></g>)
  if (s.feature === 'vinyl') els.push(<g key="vinyl">{[0, 1].map((i) => <g key={i}><circle cx={44 + i * 44} cy={g + g / 2} r={17} fill="#141414" /><circle cx={44 + i * 44} cy={g + g / 2} r={5} fill={i ? P.goldBright : P.cranberry} /></g>)}</g>)
  if (s.feature === 'cakes') els.push(<g key="cakes">{[0, 1, 2].map((i) => <g key={i}><rect x={30 + i * 34} y={H - 36} width={24} height={14} rx={3} fill={i === 1 ? '#f4c2c2' : '#f7e3b5'} /><rect x={30 + i * 34} y={H - 40} width={24} height={5} rx={2} fill={P.snow} /><circle cx={42 + i * 34} cy={H - 43} r={2.5} fill={P.cranberry} /></g>)}</g>)
  if (s.feature === 'mannequin') els.push(<g key="mq">{[0, 1].map((i) => <g key={i}><circle cx={50 + i * 52} cy={g + 26} r={6} fill="#e8d3c0" /><path d={`M${40 + i * 52},${H - 14} l10,-42 l10,42 z`} fill={i ? P.cranberry : P.forest} /><path d={`M${44 + i * 52},${g + 36} h12`} stroke="#c33" strokeWidth={4} /></g>)}</g>)
  if (s.feature === 'teacup') els.push(<g key="tea"><path d={`M${52},${g + 40} h44 q0,26 -22,26 q-22,0 -22,-26 z`} fill={P.ivory} /><path d={`M96,${g + 46} q12,4 0,14`} stroke={P.ivory} strokeWidth={4} fill="none" /><path d={`M64,${g + 34} q4,-8 0,-14 M80,${g + 34} q4,-8 0,-14`} stroke="#fff" strokeOpacity={0.7} strokeWidth={2} fill="none" className="steam" /></g>)
  if (s.feature === 'columns') els.push(<g key="cols">{[doorX - 20, doorX + doorW + 8].map((x) => <rect key={x} x={x} y={g - 6} width={12} height={g + 6} fill={P.ivory} stroke="#c9bfa8" />)}<path d={`M${doorX - 28},${g - 6} L${W / 2},${g - 30} L${doorX + doorW + 28},${g - 6} z`} fill={P.ivory} stroke="#c9bfa8" /></g>)
  // door
  els.push(
    <g key="door">
      <rect x={doorX - 5} y={H - doorH - 5} width={doorW + 10} height={doorH + 5} fill={s.trim} rx={s.feature === 'oven' ? 20 : 2} />
      <rect x={doorX} y={H - doorH} width={doorW} height={doorH} fill="url(#doorGlow)" rx={s.feature === 'oven' ? 16 : 1} />
      <g className={`door-panel${opening ? ' open' : ''}`} style={{ transformOrigin: `${doorX}px ${H - doorH / 2}px` }}>
        <rect x={doorX} y={H - doorH} width={doorW} height={doorH} fill={s.door} rx={s.feature === 'oven' ? 16 : 1} />
        <rect x={doorX + 7} y={H - doorH + 8} width={doorW - 14} height={22} fill="url(#winGlow)" opacity={0.9} />
        <circle cx={doorX + doorW - 8} cy={H - doorH / 2 + 4} r={2.5} fill={P.goldBright} />
        <Wreath x={doorX + doorW / 2} y={H - doorH + 42} r={9} />
      </g>
      <rect x={doorX - 10} y={H - 3} width={doorW + 20} height={6} fill={P.stone} />
    </g>,
  )
  // upper floor windows
  if (s.feature !== 'bigWindows') {
    const n = W > 235 ? 3 : 2
    const ww = 30, gap = (W - n * ww) / (n + 1)
    for (let i = 0; i < n; i++) {
      const x = gap + i * (ww + gap)
      if (n === 3 && i === 1) continue // the hanging sign sits in the middle
      els.push(<Window key={`up${i}`} x={x} y={upperY} w={ww} h={H * 0.27} s={s} arch={s.roof === 'bell' || s.feature === 'tower'} shutters={s.shutters} />)
    }
  }
  // awning
  if (s.awning) {
    const aw = doorX - 6, stripes = 7
    els.push(
      <g key="awning" className="awning">
        {Array.from({ length: stripes }, (_, i) => <path key={i} d={`M${8 + (i * aw) / stripes},${g - 4} h${aw / stripes} l${4},22 h${-aw / stripes} z`} fill={i % 2 ? s.awning![1] : s.awning![0]} />)}
        {Array.from({ length: stripes }, (_, i) => <path key={`sc${i}`} d={`M${12 + (i * aw) / stripes},${g + 18} q${aw / stripes / 2},8 ${aw / stripes},0 z`} fill={i % 2 ? s.awning![1] : s.awning![0]} />)}
        <path d={`M8,${g - 6} h${aw} l2,4 h${-aw - 2} z`} fill={P.snow} />
      </g>,
    )
  }
  // balcony (chalet)
  if (s.feature === 'balcony') els.push(<g key="bal"><rect x={10} y={upperY + H * 0.27 + 8} width={W - 20} height={8} fill={P.woodDark} />{Array.from({ length: 22 }, (_, i) => <rect key={i} x={14 + i * ((W - 28) / 22)} y={upperY + H * 0.27 - 10} width={4} height={18} fill={P.woodDark} />)}<rect x={10} y={upperY + H * 0.27 - 14} width={W - 20} height={5} fill={P.snow} /></g>)
  // lanterns
  if (s.feature === 'lanterns') for (const x of [doorX - 16, doorX + doorW + 10]) els.push(<g key={`l${x}`}><rect x={x} y={H - doorH - 6} width={7} height={12} fill={P.woodDark} /><rect x={x + 1} y={H - doorH - 4} width={5} height={8} fill={P.glow} className="flicker" /></g>)
  // crates (market / brick grocer)
  if (s.feature === 'crates') els.push(<g key="crates">{[0, 1].map((i) => <g key={i}><rect x={14 + i * 36} y={H - 18} width={32} height={18} fill={P.wood} stroke={P.woodDark} />{[0, 1, 2, 3].map((k) => <circle key={k} cx={20 + i * 36 + k * 7} cy={H - 20} r={4} fill={i ? '#e2a33a' : P.cranberry} />)}</g>)}</g>)
  // timber framing (tudor)
  if (s.pattern === 'timber') els.push(<g key="tim" stroke={P.woodDark} strokeWidth={6}><line x1={0} y1={g - 4} x2={W} y2={g - 4} /><line x1={W * 0.33} y1={0} x2={W * 0.33} y2={g - 4} /><line x1={W * 0.66} y1={0} x2={W * 0.66} y2={g - 4} /><line x1={0} y1={0} x2={W * 0.33} y2={g - 4} /><line x1={W} y1={0} x2={W * 0.66} y2={g - 4} /></g>)
  // garland along the top with bulbs
  const sw = 6
  const garland = Array.from({ length: sw }, (_, i) => `M${(i * W) / sw},4 q${W / sw / 2},16 ${W / sw},0`).join(' ')
  els.push(
    <g key="garland">
      <path d={garland} stroke="#1d5a34" strokeWidth={7} fill="none" strokeLinecap="round" />
      {Array.from({ length: sw * 3 }, (_, i) => {
        const seg = Math.floor(i / 3), t = ((i % 3) + 0.5) / 3
        const x = (seg + t) * (W / sw), y = 4 + 16 * 2 * t * (1 - t)
        return <circle key={i} cx={x} cy={y + 3} r={2.6} fill={GARLAND_COLORS[i % GARLAND_COLORS.length]} className={`bulb b${i % 3}`} />
      })}
    </g>,
  )
  return (
    <g>
      <rect x={0} y={0} width={W} height={H} fill={s.wall} />
      <Pattern s={s} w={W} h={H} />
      <rect x={0} y={H - 10} width={W} height={10} fill="#000" fillOpacity={0.18} />
      <rect x={0} y={0} width={W} height={4} fill={s.trim} />
      {els}
      <rect x={0} y={0} width={3} height={H} fill="#fff" fillOpacity={0.12} />
    </g>
  )
}

function SideWall({ s }: { s: Style }) {
  const { D, H } = s
  return (
    <g>
      <rect x={0} y={0} width={D} height={H} fill={s.wallSide} />
      <Pattern s={s} w={D} h={H} />
      <rect x={0} y={0} width={D} height={H} fill="#0b1529" fillOpacity={0.18} />
      {[0.25, 0.62].map((f) => <Window key={f} x={D * f - 13} y={H * 0.16} w={26} h={H * 0.24} s={s} />)}
      {s.feature !== 'oven' && <Window x={D * 0.25 - 13} y={H * 0.58} w={26} h={H * 0.24} s={s} />}
      <rect x={0} y={H - 10} width={D} height={10} fill="#000" fillOpacity={0.2} />
    </g>
  )
}

/** Roof shapes; returns screen-space polygons drawn after the walls. */
function RoofShape({ s }: { s: Style }) {
  const { W, D, H, R } = s
  const p = isoP(D)
  const o = 12
  const col = s.roofColor
  const snowEdge = (a: Pt, b: Pt) => <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={P.snow} strokeWidth={7} strokeLinecap="round" />
  const icicles = (a: Pt, b: Pt, n = 9) => Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t
    return <path key={i} d={`M${x - 2.5},${y} l2.5,${6 + ((i * 7) % 5) * 2} l2.5,${-6 - ((i * 7) % 5) * 2} z`} fill="#e9f4ff" />
  })
  if (s.roof === 'flat' || s.roof === 'mansard') {
    const z = H
    const top = [p(-4, -4, z + 14), p(W + 4, -4, z + 14), p(W + 4, D + 4, z + 14), p(-4, D + 4, z + 14)]
    return (
      <g>
        {s.roof === 'mansard' && <>
          <polygon points={pts([p(-6, D + 6, z), p(W + 6, D + 6, z), p(W - 14, D - 14, z + 46), p(14, D - 14, z + 46)])} fill={col} />
          <polygon points={pts([p(W + 6, D + 6, z), p(W + 6, -6, z), p(W - 14, 14, z + 46), p(W - 14, D - 14, z + 46)])} fill={col} filter="brightness(0.8)" />
          <polygon points={pts([p(14, 14, z + 46), p(W - 14, 14, z + 46), p(W - 14, D - 14, z + 46), p(14, D - 14, z + 46)])} fill={P.snow} />
          {[0.3, 0.7].map((f) => {
            const c = p(W * f, D - 2, z + 22)
            return <g key={f}><rect x={c[0] - 10} y={c[1] - 16} width={20} height={22} fill="url(#winGlow)" stroke={s.trim} strokeWidth={2} /><path d={`M${c[0] - 13},${c[1] - 16} l13,-9 l13,9 z`} fill={P.snow} /></g>
          })}
          {snowEdge(p(-6, D + 6, z), p(W + 6, D + 6, z))}
        </>}
        {s.roof === 'flat' && <>
          <polygon points={pts([p(-4, D + 4, z), p(W + 4, D + 4, z), p(W + 4, D + 4, z + 14), p(-4, D + 4, z + 14)])} fill={s.trim} />
          <polygon points={pts([p(W + 4, D + 4, z), p(W + 4, -4, z), p(W + 4, -4, z + 14), p(W + 4, D + 4, z + 14)])} fill={s.trim} filter="brightness(0.8)" />
          <polygon points={pts(top)} fill={P.snow} />
          <polygon points={pts([p(6, 6, z + 14), p(W - 6, 6, z + 14), p(W - 6, D - 6, z + 14), p(6, D - 6, z + 14)])} fill={P.snowShade} />
          {Array.from({ length: 10 }, (_, i) => { const a = p((W * (i + 0.5)) / 10, D + 4, z + 7); return <circle key={i} cx={a[0]} cy={a[1]} r={2.6} fill={GARLAND_COLORS[i % 5]} className={`bulb b${i % 3}`} /> })}
        </>}
        {icicles(p(-4, D + 4, z), p(W + 4, D + 4, z), 12)}
      </g>
    )
  }
  if (s.roof === 'side' || s.roof === 'chalet') {
    const rH = s.roof === 'chalet' ? R * 0.8 : R
    const oo = s.roof === 'chalet' ? 22 : o
    const back = [p(-oo, -oo, H), p(W + oo, -oo, H), p(W + oo, D / 2, H + rH), p(-oo, D / 2, H + rH)]
    const front = [p(-oo, D + oo, H), p(W + oo, D + oo, H), p(W + oo, D / 2, H + rH), p(-oo, D / 2, H + rH)]
    const gable = [p(W, D, H), p(W, 0, H), p(W, D / 2, H + rH)]
    return (
      <g>
        <polygon points={pts(back)} fill={col} />
        <polygon points={pts(gable)} fill={s.wallSide} />
        {s.pattern === 'timber' && <g stroke={P.woodDark} strokeWidth={5}><line x1={p(W, D / 2, H)[0]} y1={p(W, D / 2, H)[1]} x2={p(W, D / 2, H + rH)[0]} y2={p(W, D / 2, H + rH)[1]} /></g>}
        {(() => { const c = p(W, D / 2, H + rH * 0.35); return <circle cx={c[0]} cy={c[1]} r={9} fill="url(#winGlow)" stroke={s.trim} strokeWidth={2} /> })()}
        <polygon points={pts(front)} fill={col} />
        <polygon points={pts([p(-oo + 6, D + oo - 10, H + 9), p(W + oo - 6, D + oo - 10, H + 9), p(W + oo - 2, D / 2 + 2, H + rH), p(-oo + 2, D / 2 + 2, H + rH)])} fill={P.snow} />
        <polyline points={pts([p(W + oo, D + oo, H), p(W + oo, D / 2, H + rH), p(W + oo, -oo, H)])} fill="none" stroke={P.snow} strokeWidth={7} strokeLinejoin="round" />
        {snowEdge(p(-oo, D / 2, H + rH), p(W + oo, D / 2, H + rH))}
        {icicles(p(-oo, D + oo, H), p(W + oo, D + oo, H), 14)}
        {/* dormers */}
        {s.roof === 'side' && [0.28, 0.72].map((f) => { const c = p(W * f, D * 0.8, H + rH * 0.45); return <g key={f}><rect x={c[0] - 11} y={c[1] - 18} width={22} height={22} fill="url(#winGlow)" stroke={s.trim} strokeWidth={2} /><path d={`M${c[0] - 15},${c[1] - 18} l15,-11 l15,11 z`} fill={P.snow} /></g> })}
      </g>
    )
  }
  // front-facing gables: front | stepped | bell
  const left = [p(-o, D + o, H), p(-o, -o, H), p(W / 2, -o, H + R), p(W / 2, D + o, H + R)]
  const right = [p(W + o, D + o, H), p(W + o, -o, H), p(W / 2, -o, H + R), p(W / 2, D + o, H + R)]
  const fm = frontMatrix(H)
  let gablePath = `M0,0 L${W / 2},${-R} L${W},0 Z`
  if (s.roof === 'stepped') {
    const steps = 4, sw = W / 2 / steps, sh = R / steps
    gablePath = `M0,0 V${-sh} H${sw} V${-2 * sh} H${2 * sw} V${-3 * sh} H${3 * sw} V${-4 * sh} H${W - 3 * sw} V${-3 * sh} H${W - 2 * sw} V${-2 * sh} H${W - sw} V${-sh} H${W} V0 Z`
  }
  if (s.roof === 'bell') gablePath = `M0,0 C${W * 0.05},${-R * 0.35} ${W * 0.32},${-R * 0.45} ${W * 0.36},${-R * 0.8} Q${W / 2},${-R * 1.12} ${W * 0.64},${-R * 0.8} C${W * 0.68},${-R * 0.45} ${W * 0.95},${-R * 0.35} ${W},0 Z`
  return (
    <g>
      <polygon points={pts(left)} fill={col} filter="brightness(0.75)" />
      <polygon points={pts(right)} fill={col} />
      <polygon points={pts([p(W + o - 8, D + o - 6, H + 8), p(W + o - 8, -o + 6, H + 8), p(W / 2 + 4, -o + 4, H + R - 4), p(W / 2 + 4, D + o - 4, H + R - 4)])} fill={P.snow} />
      {icicles(p(W + o, D + o, H), p(W + o, -o, H), 8)}
      <g transform={fm}>
        <path d={gablePath} fill={s.wall} stroke={s.trim} strokeWidth={4} />
        {s.feature === 'tower'
          ? <><circle cx={W / 2} cy={-R * 0.42} r={16} fill="url(#winGlow)" stroke={s.trim} strokeWidth={3} /><path d={`M${W / 2 - 16},${-R * 0.42} h32 M${W / 2},${-R * 0.42 - 16} v32`} stroke={s.trim} strokeWidth={2} /></>
          : <><path d={`M${W / 2 - 15},${-6} V${-R * 0.38} a15,15 0 0 1 30,0 V${-6} Z`} fill="url(#winGlow)" stroke={s.trim} strokeWidth={3} className="win" /><line x1={W / 2} y1={-6} x2={W / 2} y2={-R * 0.52} stroke={s.trim} strokeWidth={2} /></>}
        <path d={gablePath} fill="none" stroke={P.snow} strokeWidth={5} strokeDasharray={s.roof === 'stepped' ? undefined : '0'} opacity={0.9} clipPath="none" />
        {s.feature === 'tower' && <path d={`M${W * 0.08},${-R * 0.1} L${W / 2},${-R - 6} L${W * 0.92},${-R * 0.1}`} fill="none" stroke={s.trim} strokeWidth={3} strokeDasharray="6 4" />}
      </g>
      {s.roof !== 'stepped' && <polyline points={pts([p(-o, D + o, H - 6), p(W / 2, D + o, H + R + 4), p(W + o, D + o, H - 6)])} fill="none" stroke={col} strokeWidth={9} strokeLinejoin="round" />}
      {s.roof !== 'stepped' && <polyline points={pts([p(-o, D + o, H - 2), p(W / 2, D + o, H + R + 8), p(W + o, D + o, H - 2)])} fill="none" stroke={P.snow} strokeWidth={5} strokeLinejoin="round" />}
      {s.roof !== 'stepped' && (() => { const a = p(W / 2, D + o, H + R + 8); return <circle cx={a[0]} cy={a[1] - 4} r={5} fill={P.goldBright} className="twinkle" /> })()}
    </g>
  )
}

function Chimney({ s, smoke }: { s: Style; smoke: boolean }) {
  if (s.chimney === undefined) return null
  const { W, D, H, R } = s
  const p = isoP(D)
  const x = W * s.chimney, y = s.roof === 'side' || s.roof === 'chalet' ? D * 0.3 : D * 0.35
  const zb = s.roof === 'flat' || s.roof === 'mansard' ? H + 10 : H + R * 0.55, zt = H + Math.max(R, 30) + 22
  const w = 20
  const front = [p(x, y + w, zb), p(x + w, y + w, zb), p(x + w, y + w, zt), p(x, y + w, zt)]
  const side = [p(x + w, y + w, zb), p(x + w, y, zb), p(x + w, y, zt), p(x + w, y + w, zt)]
  const top = [p(x - 2, y - 2, zt), p(x + w + 2, y - 2, zt), p(x + w + 2, y + w + 2, zt), p(x - 2, y + w + 2, zt)]
  const c = p(x + w / 2, y + w / 2, zt)
  return (
    <g>
      <polygon points={pts(front)} fill={P.brick} />
      <polygon points={pts(side)} fill="#7a2d22" />
      <polygon points={pts(top)} fill={P.snow} />
      {smoke && <g className="smoke">{[0, 1, 2].map((i) => <circle key={i} cx={c[0]} cy={c[1] - 8} r={7 + i * 2} fill="#e8eef6" className={`puff p${i}`} />)}</g>}
    </g>
  )
}

export interface BuildingProps {
  x: number; y: number; style: string; number: number; client: string
  state: 'open' | 'done' | 'own' | 'locked'; opening: boolean; animate: boolean
  onActivate: () => void; label: string; decorative?: boolean
}

/** The whole building: walls, roof, chimney, the readable hanging sign and state decorations. */
export const Building = memo(function Building({ x, y, style, number, client, state, opening, animate, onActivate, label, decorative = false }: BuildingProps) {
  const s = STYLES[style] ?? STYLES.cafe
  const { W, D, H, R } = s
  const p = isoP(D)
  const signC = p(W / 2, D, H * 0.82)
  const fs = Math.max(16, Math.min(27, 400 / Math.max(10, client.length)))
  const shadow = [p(-10, D + 24, 0), p(W + 30, D + 24, 0), p(W + 30, -10, 0), p(-10, -10, 0)]
  return (
    <g transform={`translate(${x},${y})`} className={`bldg state-${state}${decorative ? ' decorative' : ''}`}
      {...(decorative ? { 'aria-hidden': true } : {
        role: 'button', tabIndex: 0, 'aria-label': label,
        onClick: (e: React.MouseEvent) => { e.stopPropagation(); onActivate() },
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate() } },
      })}>
      <polygon points={pts(shadow)} fill="#7f93b3" opacity={0.28} />
      <g className="lift">
        <g transform={sideMatrix(W, H)}><SideWall s={s} /></g>
        <g transform={frontMatrix(H)}><Facade s={s} opening={opening} /></g>
        <RoofShape s={s} />
        <Chimney s={s} smoke={animate} />
        {/* snow drifts along the base (drawn on the facade and side planes) */}
        <g transform={frontMatrix(H)}><path d={`M-6,${H + 4} ${Array.from({ length: 8 }, (_, i) => `Q${(i + 0.5) * (W / 8)},${H - 10 - (i % 3) * 3} ${(i + 1) * (W / 8) + (i === 7 ? 6 : 0)},${H + 2}`).join(' ')} V${H + 8} H-6 Z`} fill={P.snow} /></g>
        <g transform={sideMatrix(W, H)}><path d={`M0,${H + 2} ${Array.from({ length: 4 }, (_, i) => `Q${(i + 0.5) * (D / 4)},${H - 8 - (i % 2) * 3} ${(i + 1) * (D / 4)},${H + 2}`).join(' ')} V${H + 6} H0 Z`} fill={P.snowShade} /></g>
        {/* hanging sign */}
        {!decorative && <g className="sign" transform={`translate(${signC[0]},${signC[1]})`}>
          <line x1={-80} y1={-48} x2={-80} y2={-30} stroke="#2b2b2b" strokeWidth={2} />
          <line x1={80} y1={-48} x2={80} y2={-30} stroke="#2b2b2b" strokeWidth={2} />
          <rect x={-132} y={-32} width={264} height={76} rx={10} fill={P.woodDark} />
          <rect x={-126} y={-26} width={252} height={64} rx={7} fill={state === 'own' ? P.navy : P.forestDark} stroke={P.gold} strokeWidth={2.5} />
          <text x={0} y={-4} textAnchor="middle" className="sign-group">GROUP {number}</text>
          <text x={0} y={26} textAnchor="middle" className="sign-client" style={{ fontSize: fs }}>{client}</text>
          <path d="M-132,-32 q16.5,-10 33,0 q16.5,-10 33,0 q16.5,-10 33,0 q16.5,-10 33,0 q16.5,-10 33,0 q16.5,-10 33,0 q16.5,-10 33,0 q16.5,-10 33,0" fill={P.snow} stroke="none" />
          {state === 'done' && <g transform="translate(120,34)" className="done-badge"><Wreath x={0} y={0} r={15} /><circle r={10} fill={P.forest} /><path d="M-5,0 l3.5,4 l7,-8" stroke={P.snow} strokeWidth={3} fill="none" strokeLinecap="round" /></g>}
          {state === 'own' && <g transform="translate(0,56)"><rect x={-62} y={-10} width={124} height={22} rx={11} fill={P.gold} /><text x={0} y={6} textAnchor="middle" className="ribbon-text">YOUR TEAM</text></g>}
          {state === 'done' && <g transform="translate(0,56)"><rect x={-58} y={-10} width={116} height={22} rx={11} fill={P.forest} stroke={P.goldBright} /><text x={0} y={6} textAnchor="middle" className="ribbon-text light">✓ EVALUATED</text></g>}
          {state === 'locked' && <g transform="translate(0,56)"><rect x={-54} y={-10} width={108} height={22} rx={11} fill="#555c6e" /><text x={0} y={6} textAnchor="middle" className="ribbon-text light">VIEW ONLY</text></g>}
        </g>}
        {/* focus ring target */}
        <polygon className="focus-ring" points={pts([p(-14, D + 14, 0), p(W + 14, D + 14, 0), p(W + 14, D + 14, H + R + 30), p(-14, D + 14, H + R + 30)])} fill="none" />
      </g>
    </g>
  )
})

export const buildingSize = (style: string) => { const s = STYLES[style] ?? STYLES.cafe; return { w: (s.W + s.D) * C, h: s.H + s.R + (s.W + s.D) * S } }
