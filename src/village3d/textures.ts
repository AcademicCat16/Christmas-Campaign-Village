/**
 * Procedural textures, painted on small canvases at start-up. Nothing is downloaded: every surface pattern in the
 * village (brick, stone, plaster, clapboard, shingles, cobbles, snow, tartan, wrapping paper, signs) is original
 * and generated here, which keeps the total asset size near zero.
 */
import * as THREE from 'three'

type Paint = (g: CanvasRenderingContext2D, s: number, rnd: () => number) => void
const cache = new Map<string, THREE.Texture>()
let anisotropy = 4
export const setAnisotropy = (a: number) => { anisotropy = a }

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const hsl = (h: number, s: number, l: number) => `hsl(${h},${s}%,${l}%)`

function make(key: string, size: number, paint: Paint, opts: { repeat?: boolean; color?: boolean; seed?: number } = {}): THREE.Texture {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  paint(g, size, rng(opts.seed ?? 1234 + key.length * 97))
  const t = new THREE.CanvasTexture(c)
  if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = opts.color === false ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = anisotropy
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  cache.set(key, t)
  return t
}

function grain(g: CanvasRenderingContext2D, s: number, rnd: () => number, n: number, alpha: number, light = false) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = light ? `rgba(255,255,255,${rnd() * alpha})` : `rgba(0,0,0,${rnd() * alpha})`
    const r = 0.5 + rnd() * 1.6
    g.fillRect(rnd() * s, rnd() * s, r, r)
  }
}

/** Running-bond brick. One texture tile = 2 × 2 world units. */
export const brick = (hue = 8, sat = 48, light = 38) => make(`brick-${hue}-${sat}-${light}`, 512, (g, s, rnd) => {
  g.fillStyle = hsl(30, 12, 72); g.fillRect(0, 0, s, s) // mortar
  const rows = 24, cols = 8, bh = s / rows, bw = s / cols
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
    const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh
    g.fillStyle = hsl(hue + (rnd() - 0.5) * 10, sat + (rnd() - 0.5) * 14, light + (rnd() - 0.5) * 12)
    g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3)
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 1.5, y + 1.5, bw - 3, 2)
  }
  grain(g, s, rnd, 5000, 0.18)
})

/** Coursed fieldstone. Tile = 2 × 2 units. */
export const stone = (hue = 35, sat = 10, light = 62) => make(`stone-${hue}-${sat}-${light}`, 512, (g, s, rnd) => {
  g.fillStyle = hsl(hue, sat, light - 22); g.fillRect(0, 0, s, s)
  let y = 0
  while (y < s) {
    const h = 34 + rnd() * 26
    let x = -rnd() * 40
    while (x < s) {
      const w = 50 + rnd() * 70
      g.fillStyle = hsl(hue + (rnd() - 0.5) * 16, sat + rnd() * 6, light + (rnd() - 0.5) * 16)
      g.beginPath(); g.roundRect(x + 3, y + 3, w - 6, h - 6, 9); g.fill()
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.roundRect(x + 5, y + 4, w - 12, 5, 3); g.fill()
      x += w
    }
    y += h
  }
  grain(g, s, rnd, 6000, 0.2)
})

/** Rough plaster / stucco, near-white so a material colour tints it. Tile = 2 × 2. */
export const plaster = () => make('plaster', 256, (g, s, rnd) => {
  g.fillStyle = '#f1ede4'; g.fillRect(0, 0, s, s)
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,100,80' : '255,255,255'},${rnd() * 0.07})`; g.beginPath(); g.arc(rnd() * s, rnd() * s, 4 + rnd() * 18, 0, 7); g.fill() }
  grain(g, s, rnd, 2600, 0.12)
})

/** Horizontal clapboard siding. Tile = 2 × 2 (10 boards). */
export const clapboard = () => make('clapboard', 256, (g, s, rnd) => {
  const n = 10, h = s / n
  for (let i = 0; i < n; i++) {
    const grad = g.createLinearGradient(0, i * h, 0, (i + 1) * h)
    grad.addColorStop(0, '#d9d4cb'); grad.addColorStop(0.75, '#f7f4ee'); grad.addColorStop(1, '#a9a399')
    g.fillStyle = grad; g.fillRect(0, i * h, s, h)
  }
  grain(g, s, rnd, 1800, 0.08)
})

/** Vertical wood planks (chalets, barns). Tile = 2 × 2. */
export const planks = () => make('planks', 256, (g, s, rnd) => {
  const n = 8, w = s / n
  for (let i = 0; i < n; i++) {
    g.fillStyle = hsl(0, 0, 82 + (rnd() - 0.5) * 14); g.fillRect(i * w, 0, w, s)
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * w, 0, 2, s)
    for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(60,40,20,${0.05 + rnd() * 0.08})`; g.beginPath(); const x = i * w + 4 + rnd() * (w - 8); g.moveTo(x, 0); g.bezierCurveTo(x + 6, s / 3, x - 6, (2 * s) / 3, x, s); g.stroke() }
  }
  grain(g, s, rnd, 1500, 0.1)
})

/** Roof shingles in staggered rows (tinted by material). Tile = 2 × 2. */
export const shingles = (round = false) => make(`shingles-${round}`, 256, (g, s, rnd) => {
  g.fillStyle = '#6d6d6d'; g.fillRect(0, 0, s, s)
  const rows = 12, cols = 10, h = s / rows, w = s / cols
  for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
    const x = c * w + (r % 2 ? w / 2 : 0), y = r * h
    g.fillStyle = hsl(0, 0, 70 + (rnd() - 0.5) * 18)
    g.beginPath()
    if (round) { g.moveTo(x + 1, y); g.lineTo(x + w - 1, y); g.lineTo(x + w - 1, y + h * 0.55); g.arc(x + w / 2, y + h * 0.55, w / 2 - 1, 0, Math.PI); g.closePath() }
    else g.rect(x + 1, y, w - 2, h + 2)
    g.fill()
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 1, y + h - 2, w - 2, 2)
  }
  grain(g, s, rnd, 2000, 0.12)
})

/** Cobblestones with a dusting of snow. Tile = 4 × 4. */
export const cobbles = () => make('cobbles', 512, (g, s, rnd) => {
  g.fillStyle = '#7e7a74'; g.fillRect(0, 0, s, s)
  for (let i = 0; i < 420; i++) {
    const x = rnd() * s, y = rnd() * s, r = 10 + rnd() * 9
    g.fillStyle = hsl(30, 6, 52 + (rnd() - 0.5) * 22)
    g.beginPath(); g.ellipse(x, y, r, r * (0.7 + rnd() * 0.3), rnd() * 3, 0, 7); g.fill()
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(250,252,255,${0.25 + rnd() * 0.5})`; g.beginPath(); g.arc(rnd() * s, rnd() * s, 1 + rnd() * 6, 0, 7); g.fill() }
  grain(g, s, rnd, 4000, 0.15)
})

/** Snow: soft white with cool blue undulations and sparkles. Tile = 8 × 8. */
export const snow = () => make('snow', 512, (g, s, rnd) => {
  g.fillStyle = '#f4f7fc'; g.fillRect(0, 0, s, s)
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(150,175,215,${rnd() * 0.08})`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 20 + rnd() * 70, 8 + rnd() * 30, rnd() * 3, 0, 7); g.fill() }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.6})`; g.fillRect(rnd() * s, rnd() * s, 1.4, 1.4) }
})
/** Grey-scale bump for snow (lumps). */
export const snowBump = () => make('snow-bump', 256, (g, s, rnd) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, s, s)
  for (let i = 0; i < 400; i++) { const v = 100 + rnd() * 120; g.fillStyle = `rgba(${v},${v},${v},0.18)`; g.beginPath(); g.arc(rnd() * s, rnd() * s, 3 + rnd() * 16, 0, 7); g.fill() }
}, { color: false })

/** Tartan plaid for presents and scarves. */
export const tartan = (base: string, a: string, b: string) => make(`tartan-${base}-${a}-${b}`, 256, (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s)
  const band = (c: string, pos: number, w: number, alpha: number) => {
    g.globalAlpha = alpha; g.fillStyle = c
    for (let k = 0; k < 2; k++) { g.fillRect(pos + k * (s / 2), 0, w, s); g.fillRect(0, pos + k * (s / 2), s, w) }
    g.globalAlpha = 1
  }
  band(a, 10, 30, 0.55); band(b, 56, 6, 0.9); band(a, 80, 12, 0.5); band('#000', 110, 8, 0.25)
})
/** Candy stripes (awnings, presents). */
export const stripes = (a: string, b: string, n = 8, diagonal = false) => make(`stripes-${a}-${b}-${n}-${diagonal}`, 256, (g, s) => {
  g.fillStyle = b; g.fillRect(0, 0, s, s)
  g.fillStyle = a
  const w = s / n
  if (!diagonal) for (let i = 0; i < n; i += 2) g.fillRect(i * w, 0, w, s)
  else { g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); for (let i = -2 * n; i < 2 * n; i += 2) g.fillRect(i * w * 0.7, -s, w * 0.7, 2 * s); g.restore() }
})
/** Polka-dot wrapping paper. */
export const dots = (base: string, dot: string) => make(`dots-${base}-${dot}`, 128, (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s); g.fillStyle = dot
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 32 + (y % 2 ? 16 : 0) + 8, y * 32 + 16, 6, 0, 7); g.fill() }
})
/** Stars-on-navy wrapping paper. */
export const starPaper = (base: string, star: string) => make(`stars-${base}-${star}`, 128, (g, s, rnd) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s); g.fillStyle = star
  for (let i = 0; i < 14; i++) {
    const x = rnd() * s, y = rnd() * s, r = 4 + rnd() * 4
    g.beginPath()
    for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) }
    g.fill()
  }
})

/** A painted shop sign: gold serif lettering on a coloured board with a thin border. Not cached (unique text). */
export function signTexture(text: string, board: string, ink = '#f6dc8c', w = 512, h = 128): THREE.Texture {
  const key = `sign-${text}-${board}-${ink}-${w}x${h}`
  return make(key, w, (g) => {
    const c = g.canvas
    c.width = w; c.height = h
    g.fillStyle = board; g.fillRect(0, 0, w, h)
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, 'rgba(255,255,255,.12)'); grad.addColorStop(1, 'rgba(0,0,0,.18)')
    g.fillStyle = grad; g.fillRect(0, 0, w, h)
    g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18)
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
    let size = 64
    g.font = `700 ${size}px 'Cormorant Garamond', Georgia, serif`
    while (g.measureText(text).width > w - 50 && size > 18) { size -= 2; g.font = `700 ${size}px 'Cormorant Garamond', Georgia, serif` }
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowOffsetY = 2; g.shadowBlur = 3
    g.fillText(text, w / 2, h / 2 + 3)
  }, { repeat: false })
}

/** Soft radial glow for light halos (additive sprites). */
export const glow = () => make('glow', 128, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(255,240,200,1)'); grad.addColorStop(0.25, 'rgba(255,200,120,.55)'); grad.addColorStop(1, 'rgba(255,170,80,0)')
  g.fillStyle = grad; g.fillRect(0, 0, s, s)
}, { repeat: false })
/** Round soft particle for snowflakes and smoke. */
export const puff = () => make('puff', 64, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, s, s)
}, { repeat: false })
/** Warm window interior: lamplit room with curtains and a hint of a tree / shelves. Tinted by emissive colour. */
export const windowGlass = (variant = 0) => make(`window-${variant}`, 128, (g, s, rnd) => {
  const grad = g.createRadialGradient(s / 2, s * 0.6, 4, s / 2, s / 2, s * 0.75)
  grad.addColorStop(0, '#fff3c8'); grad.addColorStop(0.55, '#ffc861'); grad.addColorStop(1, '#d9792a')
  g.fillStyle = grad; g.fillRect(0, 0, s, s)
  g.fillStyle = 'rgba(150,40,30,.55)' // curtains
  g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.22, 0); g.quadraticCurveTo(s * 0.1, s * 0.5, s * 0.16, s); g.lineTo(0, s); g.fill()
  g.beginPath(); g.moveTo(s, 0); g.lineTo(s * 0.78, 0); g.quadraticCurveTo(s * 0.9, s * 0.5, s * 0.84, s); g.lineTo(s, s); g.fill()
  if (variant === 1) { g.fillStyle = 'rgba(30,90,50,.75)'; g.beginPath(); g.moveTo(s / 2, s * 0.35); g.lineTo(s * 0.66, s * 0.95); g.lineTo(s * 0.34, s * 0.95); g.fill() }
  if (variant === 2) { g.fillStyle = 'rgba(90,50,25,.5)'; for (let i = 0; i < 3; i++) g.fillRect(s * 0.25, s * (0.35 + i * 0.22), s * 0.5, 5) }
  if (variant === 3) { g.fillStyle = 'rgba(70,40,30,.45)'; g.beginPath(); g.arc(s * 0.5, s * 0.62, s * 0.12, 0, 7); g.fill(); g.fillRect(s * 0.38, s * 0.72, s * 0.24, s * 0.3) }
  grain(g, s, rnd, 300, 0.08)
}, { repeat: false })
