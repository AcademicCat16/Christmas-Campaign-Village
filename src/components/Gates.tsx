/**
 * Illustrated festival entrance gates for the home page: four distinct designs (stone arch, wrought-iron gate,
 * timber lychgate, brick pillars with lamp globes). Pure SVG, decorative only (aria-hidden); falling snow is CSS
 * and stops under prefers-reduced-motion.
 */
const BULBS = ['#ff5a5a', '#ffd34d', '#6cc4ff', '#5fd88a']

function Sky({ id, glow }: { id: string; glow: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1a36" /><stop offset="1" stopColor="#2a3d6b" /></linearGradient>
        <radialGradient id={`glow-${id}`} cx="0.5" cy="0.62" r="0.5"><stop offset="0" stopColor={glow} stopOpacity=".95" /><stop offset=".55" stopColor={glow} stopOpacity=".25" /><stop offset="1" stopColor={glow} stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="320" height="190" fill={`url(#sky-${id})`} />
      {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={(i * 73) % 320} cy={(i * 37) % 70 + 6} r={i % 3 ? 0.8 : 1.3} fill="#fff" opacity={0.5 + (i % 4) * 0.12} />)}
      <path d="M0,150 Q60,128 120,146 T240,140 T320,146 V190 H0 Z" fill="#c9d6ec" opacity=".45" />
      <ellipse cx="160" cy="122" rx="120" ry="80" fill={`url(#glow-${id})`} />
    </>
  )
}

function Pine({ x, y, s = 1, lights = false }: { x: number; y: number; s?: number; lights?: boolean }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <rect x="-2.5" y="-6" width="5" height="8" fill="#4a2f1c" />
      <path d="M0,-58 L14,-34 L8,-34 L20,-14 L12,-14 L24,4 L-24,4 L-12,-14 L-20,-14 L-8,-34 L-14,-34 Z" fill="#164a30" />
      <path d="M0,-58 L8,-45 L2,-43 L-4,-46 Z M-12,-14 L-20,-14 L-16,-19 Z M12,-14 L20,-14 L16,-19 Z M-24,4 L-14,-4 L-6,2 Z M24,4 L14,-4 L6,2 Z" fill="#f4f8ff" />
      {lights && [[-6, -30], [7, -22], [-10, -8], [11, -4], [0, -12], [-3, -42]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r="1.6" fill={BULBS[i % 4]} className={`bulb b${i % 3}`} />)}
    </g>
  )
}

function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <circle r="13" fill="#ffd27a" opacity=".28" className="lantern-glow" />
      <path d="M-5,-9 H5 L6,-6 H-6 Z" fill="#1d1f24" />
      <rect x="-5" y="-6" width="10" height="12" rx="1.5" fill="#ffdf8f" stroke="#1d1f24" strokeWidth="1.4" />
      <path d="M-6,6 H6 L4,9 H-4 Z" fill="#1d1f24" />
      <path d="M-4,-9 Q0,-15 4,-9" fill="none" stroke="#1d1f24" strokeWidth="1.2" />
    </g>
  )
}

function Wreath({ x, y, r = 13 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <circle r={r} fill="none" stroke="#1d5a36" strokeWidth={r * 0.55} />
      <circle r={r} fill="none" stroke="#2f7a4a" strokeWidth={r * 0.22} strokeDasharray="3 4" />
      {Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return <circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r="1.8" fill="#c8102e" /> })}
      <path d={`M0,${r - 2} l-6,7 l4,0 l2,-4 l2,4 l4,0 Z`} fill="#c8102e" />
      <circle cy={r - 2} r="2.4" fill="#e23a4e" />
    </g>
  )
}

/** a garland swag along the quadratic curve a → c (control b), with bulbs evenly spaced along it */
function Garland({ a, b, c, bulbs = 12 }: { a: [number, number]; b: [number, number]; c: [number, number]; bulbs?: number }) {
  const d = `M${a[0]},${a[1]} Q${b[0]},${b[1]} ${c[0]},${c[1]}`
  const at = (t: number) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k])
  return (
    <g>
      <path d={d} fill="none" stroke="#174d2f" strokeWidth="8" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#2c7a49" strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
      {Array.from({ length: bulbs }, (_, i) => { const [x, y] = at((i + 0.5) / bulbs); return <circle key={i} cx={x} cy={y + 3} r="2.3" fill={BULBS[i % 4]} className={`bulb b${i % 3}`} /> })}
    </g>
  )
}

function Snowfall() {
  return (
    <g className="gate-snow">
      {Array.from({ length: 26 }, (_, i) => <circle key={i} cx={(i * 47 + 11) % 320} cy={(i * 29) % 190} r={i % 4 === 0 ? 2 : 1.2} fill="#fff" opacity=".85" style={{ animationDelay: `${-(i * 0.73) % 9}s`, animationDuration: `${7 + (i % 5)}s` }} />)}
    </g>
  )
}

/** 0: carved stone arch with wreath, garland and twin lanterns */
function StoneArch() {
  return (
    <svg viewBox="0 0 320 190" className="gate-art" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <Sky id="g0" glow="#ffcf7a" />
      <Pine x={26} y={170} s={1.1} lights /><Pine x={292} y={172} s={1.15} lights /><Pine x={60} y={176} s={0.7} />
      <path d="M78,184 V92 Q160,8 242,92 V184 H212 V100 Q160,44 108,100 V184 Z" fill="#8c8174" />
      <path d="M78,184 V92 Q160,8 242,92 V184 H212 V100 Q160,44 108,100 V184 Z" fill="none" stroke="#5f564d" strokeWidth="2" />
      {[120, 140, 160].map((y) => <g key={y}><path d={`M78,${y} H108`} stroke="#5f564d" strokeWidth="1.4" /><path d={`M212,${y} H242`} stroke="#5f564d" strokeWidth="1.4" /></g>)}
      <path d="M150,26 L170,26 L168,44 L152,44 Z" fill="#a89c8c" stroke="#5f564d" strokeWidth="1.5" />
      <path d="M72,94 Q160,0 248,94 L250,88 Q160,-8 70,88 Z" fill="#f4f8ff" />
      <rect x="72" y="182" width="176" height="8" fill="#f4f8ff" />
      <Garland a={[86, 96]} b={[160, 22]} c={[234, 96]} bulbs={14} />
      <Wreath x={160} y={40} r={12} />
      <Lantern x={98} y={128} /><Lantern x={222} y={128} />
      <path d="M108,184 V100 Q160,44 212,100 V184 Z" fill="#ffd88a" opacity=".22" />
      <Snowfall />
    </svg>
  )
}

/** 1: wrought-iron scroll gate between evergreen-wrapped pillars */
function IronGate() {
  const scroll = (x: number, flip: number) => <path d={`M${x},150 c${12 * flip},-6 ${12 * flip},-22 0,-24 c${-8 * flip},-1 ${-9 * flip},10 ${-2 * flip},11`} fill="none" stroke="#1a1d22" strokeWidth="2.6" />
  return (
    <svg viewBox="0 0 320 190" className="gate-art" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <Sky id="g1" glow="#ffe1a0" />
      <Pine x={30} y={172} s={1.0} /><Pine x={290} y={170} s={1.05} lights /><Pine x={262} y={178} s={0.65} />
      {[70, 226].map((x) => <g key={x}>
        <rect x={x} y="70" width="24" height="114" fill="#6e6a66" stroke="#3b3835" strokeWidth="2" />
        <rect x={x - 4} y="62" width="32" height="10" fill="#8a847d" />
        <path d={`M${x - 6},62 Q${x + 12},50 ${x + 30},62 Z`} fill="#f4f8ff" />
        <path d={`M${x + 12},58 V44`} stroke="#1a1d22" strokeWidth="2" />
        <Lantern x={x + 12} y={40} />
        <path d={`M${x},80 Q${x + 26},92 ${x},104 Q${x + 26},116 ${x},128 Q${x + 26},140 ${x},152 Q${x + 26},164 ${x},176`} fill="none" stroke="#1d5a36" strokeWidth="6" />
        {[86, 110, 134, 158].map((y, i) => <circle key={y} cx={x + (i % 2 ? 6 : 18)} cy={y} r="2.2" fill={BULBS[i]} className={`bulb b${i % 3}`} />)}
      </g>)}
      {/* double gate leaves with arched top */}
      <path d="M94,184 V92 Q127,80 160,74 Q193,80 226,92 V184" fill="none" stroke="#1a1d22" strokeWidth="3.4" />
      <path d="M160,74 V184" stroke="#1a1d22" strokeWidth="3" />
      {Array.from({ length: 13 }, (_, i) => { const x = 100 + i * 10; const top = 92 - 18 * Math.sin(((x - 94) / 132) * Math.PI) * 0.95; return <g key={i}><path d={`M${x},184 V${top}`} stroke="#1a1d22" strokeWidth="2" /><path d={`M${x},${top - 7} l2.5,5 h-5 Z`} fill="#c9a043" /></g> })}
      <path d="M94,140 H226 M94,170 H226" stroke="#1a1d22" strokeWidth="2.6" />
      {scroll(112, 1)}{scroll(208, -1)}{scroll(142, 1)}{scroll(178, -1)}
      <path d="M94,92 Q127,80 160,74 Q193,80 226,92" fill="none" stroke="#f4f8ff" strokeWidth="3" />
      <Wreath x={160} y={112} r={11} />
      <rect x="60" y="182" width="200" height="8" fill="#f4f8ff" />
      <Snowfall />
    </svg>
  )
}

/** 2: timber lychgate with a snowy shingle roof and hanging lantern */
function Lychgate() {
  return (
    <svg viewBox="0 0 320 190" className="gate-art" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <Sky id="g2" glow="#ffc76a" />
      <Pine x={34} y={174} s={1.15} lights /><Pine x={286} y={174} s={1.1} /><Pine x={262} y={180} s={0.7} lights />
      {[94, 214].map((x) => <g key={x}><rect x={x} y="84" width="12" height="100" fill="#6b4426" /><rect x={x - 4} y="176" width="20" height="8" fill="#4a2f1c" /></g>)}
      <rect x="88" y="84" width="144" height="10" fill="#5a3a22" />
      <path d="M100,94 L118,112 M220,94 L202,112" stroke="#5a3a22" strokeWidth="6" />
      <path d="M64,88 L160,30 L256,88 Z" fill="#5b3b33" />
      <path d="M60,90 L160,26 L260,90 L250,92 L160,36 L70,92 Z" fill="#f4f8ff" />
      <path d="M86,78 L160,34 L234,78 Q200,62 160,58 Q120,62 86,78 Z" fill="#f4f8ff" opacity=".92" />
      <path d="M64,88 L256,88" stroke="#3e2722" strokeWidth="3" />
      {Array.from({ length: 18 }, (_, i) => <path key={i} d={`M${68 + i * 10.5},89 l1.6,${5 + (i % 3) * 3} l1.6,${-5 - (i % 3) * 3}`} fill="#dff1ff" />)}
      <path d="M160,94 V108" stroke="#1a1d22" strokeWidth="1.6" />
      <Lantern x={160} y={118} />
      <Garland a={[100, 98]} b={[160, 128]} c={[220, 98]} bulbs={10} />
      <Wreath x={160} y={62} r={10} />
      <path d="M106,184 L120,140 H200 L214,184 Z" fill="#ffd88a" opacity=".16" />
      <rect x="60" y="182" width="200" height="8" fill="#f4f8ff" />
      <Snowfall />
    </svg>
  )
}

/** 3: brick pillars with glowing lamp globes and a ribbon banner */
function BrickPillars() {
  return (
    <svg viewBox="0 0 320 190" className="gate-art" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <Sky id="g3" glow="#ffd590" />
      <Pine x={28} y={172} s={1.05} lights /><Pine x={292} y={172} s={1.1} lights /><Pine x={58} y={178} s={0.66} /><Pine x={262} y={180} s={0.62} />
      {[78, 218].map((x) => <g key={x}>
        <rect x={x} y="68" width="26" height="116" fill="#9a3d2c" />
        {Array.from({ length: 14 }, (_, r) => <path key={r} d={`M${x},${76 + r * 8} H${x + 26} M${x + (r % 2 ? 8 : 16)},${68 + r * 8} V${76 + r * 8}`} stroke="#6e2a1e" strokeWidth="1" />)}
        <rect x={x - 4} y="62" width="34" height="8" fill="#c7b9a5" />
        <path d={`M${x - 6},62 Q${x + 13},52 ${x + 32},62 Z`} fill="#f4f8ff" />
        <circle cx={x + 13} cy="44" r="18" fill="#ffd27a" opacity=".3" className="lantern-glow" />
        <circle cx={x + 13} cy="44" r="10" fill="#fff1c4" stroke="#1a1d22" strokeWidth="1.6" />
        <rect x={x + 9} y="53" width="8" height="9" fill="#1a1d22" />
        <path d={`M${x + 4},40 Q${x + 13},30 ${x + 22},40`} fill="#f4f8ff" />
        <Wreath x={x + 13} y={110} r={8} />
      </g>)}
      {/* ribbon banner strung between the pillars */}
      <path d="M104,86 Q160,110 216,86 L216,104 Q160,128 104,104 Z" fill="#b3122e" />
      <path d="M104,86 Q160,110 216,86" fill="none" stroke="#e8c66a" strokeWidth="2" />
      <path d="M104,104 Q160,128 216,104" fill="none" stroke="#e8c66a" strokeWidth="2" />
      <path d="M104,86 L92,92 L100,96 L92,102 L104,104 Z M216,86 L228,92 L220,96 L228,102 L216,104 Z" fill="#8e0e24" />
      <g transform="translate(160,112)"><path d="M0,0 C-14,-10 -18,6 -3,2 Z M0,0 C14,-10 18,6 3,2 Z" fill="#e8c66a" /><path d="M-2,2 L-8,14 L-3,12 Z M2,2 L8,14 L3,12 Z" fill="#e8c66a" /><circle r="3" fill="#c9a043" /></g>
      <Garland a={[104, 142]} b={[160, 158]} c={[216, 142]} bulbs={9} />
      {/* low picket path edging */}
      {Array.from({ length: 6 }, (_, i) => <g key={i}><rect x={40 + i * 6} y="166" width="3" height="16" fill="#f4efe4" /><rect x={260 + i * 6} y="166" width="3" height="16" fill="#f4efe4" /></g>)}
      <rect x="40" y="182" width="240" height="8" fill="#f4f8ff" />
      <Snowfall />
    </svg>
  )
}

const DESIGNS = [StoneArch, IronGate, Lychgate, BrickPillars]

export function Gate({ design }: { design: number }) {
  const D = DESIGNS[((design % 4) + 4) % 4]
  return <D />
}
