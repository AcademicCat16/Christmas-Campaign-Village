import { Building } from '../village/Building.tsx'
import { STYLES } from '../village/Building.tsx'
import { C, S } from '../village/iso.ts'

/** A small static rendering of a group's building (used in modals, ranking cards and the Winners Reveal). */
export function MiniHouse({ style, size = 120 }: { style: string; size?: number }) {
  const s = STYLES[style] ?? STYLES.cafe
  const w = (s.W + s.D) * C + 40, h = s.H + Math.max(s.R, 40) + 120
  return (
    <svg viewBox={`-20 ${-(s.H + Math.max(s.R, 40) + 70)} ${w} ${h}`} width={size} height={size} aria-hidden="true" className="mini-house">
      <defs>
        <linearGradient id="winGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe6a3" /><stop offset="1" stopColor="#f2a33a" /></linearGradient>
        <linearGradient id="doorGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe9b0" /><stop offset="1" stopColor="#f6b24a" /></linearGradient>
      </defs>
      <g className="mini-no-sign"><Building x={0} y={(s.W * S) / 2} style={style} number={0} client="" state="open" opening={false} animate={false} onActivate={() => {}} label="" decorative /></g>
    </svg>
  )
}
