/** 2.5D isometric helpers. +x runs down-right, +y runs down-left, z is up. */
export const C = Math.cos(Math.PI / 6)
export const S = 0.5

export type Pt = [number, number]
/** Screen point of (x, y, z) relative to a building whose front-left ground corner (0, D, 0) is the origin. */
export const isoP = (D: number) => (x: number, y: number, z: number): Pt => [(x - y + D) * C, (x + y - D) * S - z]
export const pts = (ps: Pt[]) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

/** SVG transform mapping a front facade drawn in (u right, v down from wall top) onto the y = D plane. */
export const frontMatrix = (H: number) => `matrix(${C},${S},0,1,0,${-H})`
/** SVG transform for the right side wall (x = W): t runs from the front corner to the back. */
export const sideMatrix = (W: number, H: number) => `matrix(${C},${-S},0,1,${W * C},${W * S - H})`

/** Tiny deterministic PRNG so scenery is identical on every render. */
export function rng(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

export const PALETTE = {
  forest: '#1f4d36', forestDark: '#143526', cranberry: '#b3263a', burgundy: '#6e1b2b', navy: '#13223f', navyDeep: '#0b1529',
  gold: '#c9a44c', goldBright: '#f2cf6b', ivory: '#f6eedc', wood: '#8a5a35', woodDark: '#5b3a22', snow: '#fbfdff', snowShade: '#dfe8f3',
  glow: '#ffd27a', glowDeep: '#f2a33a', brick: '#9c3b2e', stone: '#b9b2a6',
}
