/**
 * Fourteen distinct, hand-composed building designs, one per presenting group's style key. Each design varies the
 * footprint, floors, roof form and orientation, materials, windows, doors, storefront and business details.
 * Origin = ground centre of the footprint; the main facade faces +z.
 */
import * as THREE from 'three'
import { Kit, M } from './kit.ts'
import * as T from './textures.ts'

export interface Built { root: THREE.Group; top: number; w: number; d: number; kit: Kit }
type Recipe = (k: Kit, name: string) => { top: number; w: number; d: number }


const white = () => M.paint('#f6f3ea', 0.6)

// ------------------------------------------------------------ 1. New England colonial café (brick, symmetrical)
const cafe: Recipe = (k, name) => {
  const w = 8, d = 5.4, h = 6
  const brick = M.brick(8, 46, 36), trim = white(), green = M.paint('#1f4a33', 0.55)
  k.plinth(w, d); k.walls(w, h, d, brick, 0.2)
  k.band(w, d, 3.05, M.stone(35, 8, 70), 0.16, 0.06)
  k.gableRoof({ w, d, y: h + 0.2, rise: 2.3, axis: 'x', roof: M.shingle('#4d5563'), gable: brick, trim })
  k.chimney(-w / 2 + 0.5, 0, 5, 9.1, brick, 1.0, 1.4); k.chimney(w / 2 - 0.5, 0, 5, 9.1, brick, 1.0, 1.4)
  k.dormer(-1.8, h + 0.42, d / 2 - 0.5, M.shingle('#4d5563'), white(), trim); k.dormer(1.8, h + 0.42, d / 2 - 0.5, M.shingle('#4d5563'), white(), trim)
  k.face('front', w, d, (len) => {
    k.door(0, 1.15, 2.25, { color: '#7a1626', frame: trim, lanterns: true })
    for (const x of [-2.55, 2.55]) { k.storefront(x, 2.3, 1.7, { frame: green, base: green }); k.awning(x, 2.95, 2.6, 1.1, '#1f4a33', '#f1ead6') }
    k.sign(name, 0, 3.55, 2.8, 0.55, '#1f4a33')
    for (const x of [-2.9, -1.0, 1.0, 2.9]) k.window(x, 3.95, 0.95, 1.45, { frame: trim, shutters: green, panes: [2, 3], box: x === -1.0 || x === 1.0 })
    k.garland(-len / 2 + 0.2, len / 2 - 0.2, 5.95, 0.2, 4)
    k.bladeSign(1.9, 2.75, '#1f4a33')
    k.drifts(len, 4)
  })
  k.face('back', w, d, () => { for (const x of [-2.4, 0, 2.4]) { k.window(x, 1.1, 0.9, 1.3, { frame: trim, panes: [2, 2] }); k.window(x, 3.95, 0.9, 1.3, { frame: trim, panes: [2, 2] }) } })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(-1.1, 3.95, 0.8, 1.3, { frame: trim, shutters: green }); k.window(1.1, 1.1, 0.8, 1.3, { frame: trim, shutters: green }); k.drifts(d, 2) })
  // café props: a coffee-cup sign on the bracket and a bench
  k.at(1.9, 2.75, d / 2 + 0.78, 0, () => {
    k.geo(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 14), white(), 0, 0, 0.06)
    k.geo(new THREE.TorusGeometry(0.08, 0.025, 6, 12), white(), 0.18, 0.02, 0.06)
  })
  return { top: h + 3.2, w, d }
}

// ------------------------------------------------------------ 2. Country inn / family restaurant (clapboard + porch)
const inn: Recipe = (k, name) => {
  const w = 9.6, d = 5.6, h = 5.4
  const clap = M.clap('#a9c3d6'), trim = white(), roof = M.shingle('#5b3b33')
  k.plinth(w, d); k.walls(w, h, d, clap, 0.2)
  k.gableRoof({ w, d, y: h + 0.2, rise: 2.4, axis: 'x', roof, gable: clap, trim })
  k.chimney(-2.6, -0.9, 5, 8.7, M.stone(30, 10, 58), 0.9, 0.8); k.chimney(3.2, -0.6, 5, 8.6, M.brick(12, 40, 36))
  for (const x of [-3, 0, 3]) k.dormer(x, h + 0.42, d / 2 - 0.5, roof, M.clap('#a9c3d6'), trim, 1.15)
  k.face('front', w, d, (len) => {
    k.door(0, 1.3, 2.2, { color: '#284a6b', frame: trim, transom: true })
    for (const x of [-3.4, -1.8, 1.8, 3.4]) k.window(x, 0.9, 0.95, 1.4, { frame: trim, panes: [2, 3], shutters: M.paint('#284a6b', 0.6) })
    for (const x of [-3.4, -1.2, 1.2, 3.4]) k.window(x, 3.35, 0.9, 1.3, { frame: trim, panes: [2, 3], box: true })
    k.at(0, 0, 0.0, 0, () => k.porch(len - 0.6, 1.9, 2.55, { floor: M.planks('#9b7652'), column: white(), roof, rail: white(), gap: 1.8 }))
    k.at(0, 0, 1.9, 0, () => { k.sign(name, 0, 3.32, 3.6, 0.56, '#284a6b'); k.garland(-len / 2 + 0.6, len / 2 - 0.6, 2.75, 0.06, 6, 0.28) })
    for (const s of [-1, 1]) k.lantern(s * 1.0, 1.75, 0.02)
    k.drifts(len, 4)
  })
  k.face('back', w, d, () => { for (const x of [-3, -1, 1, 3]) { k.window(x, 0.9, 0.9, 1.3, { frame: trim }); k.window(x, 3.35, 0.9, 1.2, { frame: trim }) } })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(-1.2, 0.9, 0.85, 1.3, { frame: trim, shutters: M.paint('#284a6b', 0.6) }); k.window(1.2, 0.9, 0.85, 1.3, { frame: trim, shutters: M.paint('#284a6b', 0.6) }); k.window(0, 3.35, 0.8, 1.2, { frame: trim }); k.window(0, 6.0, 0.6, 0.6, { frame: trim, round: true }) })
  // rocking bench and a sled leaning by the porch
  k.at(-3.6, 0.3, d / 2 + 1.0, 0, () => { k.box(1.4, 0.08, 0.45, M.planks('#6b4426'), 0, 0.42, 0); k.box(1.4, 0.5, 0.06, M.planks('#6b4426'), 0, 0.5, -0.2); for (const x of [-0.6, 0.6]) k.box(0.06, 0.42, 0.4, M.metal('#222'), x, 0, 0) })
  return { top: h + 3.2, w, d }
}

// ------------------------------------------------------------ 3. Georgian clinic / skin studio (stone, hip roof, portico)
const clinic: Recipe = (k, name) => {
  const w = 7.4, d = 6.2, h = 6.2
  const ashlar = M.stone(40, 14, 80), trim = M.paint('#f8f6f0', 0.5), slate = M.shingle('#3e4756', true), black = M.paint('#1b1f26', 0.45)
  k.plinth(w, d, 0.55); k.walls(w, h, d, ashlar, 0.3)
  k.band(w, d, 3.2, trim, 0.2, 0.08); k.band(w, d, h + 0.1, trim, 0.32, 0.18)
  k.hipRoof({ w, d, y: h + 0.45, rise: 2.4, roof: slate })
  k.chimney(-2.4, 0, 6, 9.2, M.brick(14, 30, 45), 0.7, 1.4); k.chimney(2.4, 0, 6, 9.2, M.brick(14, 30, 45), 0.7, 1.4)
  k.face('front', w, d, (len) => {
    k.door(0, 1.2, 2.35, { color: '#14233f', frame: trim, steps: 3, transom: true })
    k.at(0, 0, 0, 0, () => k.porch(2.6, 1.4, 2.95, { floor: M.stone(30, 5, 72), column: trim, roof: slate, pediment: trim }))
    for (const x of [-2.6, -1.6, 1.6, 2.6]) k.window(x, 1.0, 0.72, 1.6, { frame: trim, panes: [2, 4], lintel: trim })
    for (const x of [-2.6, -1.3, 1.3, 2.6]) k.window(x, 3.75, 0.72, 1.5, { frame: trim, panes: [2, 4], lintel: trim })
    k.window(0, 3.75, 0.9, 1.6, { frame: trim, arch: true, lintel: trim })
    k.sign(name, 0, 5.62, 3.4, 0.5, '#14233f', '#f2d98d')
    k.lightString(new THREE.Vector3(-len / 2, h + 0.1, 0.25), new THREE.Vector3(len / 2, h + 0.1, 0.25), 18, ['#fff2c0'])
    for (const s of [-1, 1]) { // topiaries in urns
      k.geo(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 12), black, s * 1.85, 0.25, 1.0)
      k.geo(new THREE.SphereGeometry(0.42, 12, 10), M.greenDark(), s * 1.85, 0.95, 1.0)
      k.geo(new THREE.SphereGeometry(0.3, 12, 10), M.greenDark(), s * 1.85, 1.55, 1.0)
      k.geo(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.snow(), s * 1.85, 1.62, 1.0, [0, 0, 0], [0.9, 0.5, 0.9])
    }
    k.drifts(len, 3)
  })
  for (const f of ['left', 'right', 'back'] as const) k.face(f, w, d, (len) => { for (const x of len > 7 ? [-2.4, 0, 2.4] : [-1.5, 1.5]) { k.window(x, 1.0, 0.72, 1.5, { frame: trim, panes: [2, 4], lintel: trim }); k.window(x, 3.75, 0.72, 1.4, { frame: trim, panes: [2, 4], lintel: trim }) } })
  // brass plaque by the door
  k.face('front', w, d, () => k.box(0.5, 0.36, 0.04, M.gold(), 1.05, 1.2, 0.05))
  return { top: h + 3.4, w, d }
}

// ------------------------------------------------------------ 4. Tudor cottage café (jettied half-timber, cross gable)
const tudor: Recipe = (k, name) => {
  const w = 7.2, d = 5.6, h1 = 2.9, h2 = 2.6
  const brick = M.brick(16, 38, 40), plaster = M.plaster('#efe4c8'), beam = M.paint('#3a2717', 0.8), roof = M.shingle('#5f4a3a', true), trim = M.paint('#3a2717', 0.6)
  k.plinth(w, d); k.walls(w, h1, d, brick, 0.2)
  // jettied upper storey: overhangs the front by 0.45
  k.at(0, 0, 0.22, 0, () => k.walls(w + 0.3, h2, d + 0.45, plaster, h1 + 0.2))
  k.at(0, 0, 0.22, 0, () => k.band(w + 0.3, d + 0.45, h1 + 0.12, beam, 0.2, 0.04))
  k.gableRoof({ w: w + 0.3, d: d + 0.45, y: h1 + h2 + 0.2, rise: 3.0, axis: 'x', roof, gable: plaster, over: 0.5 })
  // cross gable over the front entrance
  k.at(-1.2, h1 + 0.2, d / 2 + 0.2, 0, () => {
    k.box(3.0, h2, 1.4, plaster, 0, 0, -0.2)
    k.gableRoof({ w: 3.0, d: 2.2, y: h2, rise: 2.2, axis: 'z', roof, gable: plaster, over: 0.35 })
    k.at(0, 0, 0.52, 0, () => {
      k.timbers(3.0, 0, h2, beam, 3)
      k.window(0, 0.65, 1.6, 1.2, { frame: trim, panes: [4, 3], box: true })
      const tri = new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 2.2)])
      k.at(0, h2, 0.02, 0, () => { k.shape(tri, 0.02, plaster); k.box(0.12, 2.1, 0.07, beam, 0, 0, 0.03); k.box(2.6, 0.12, 0.07, beam, 0, 0.6, 0.03) })
    })
  })
  k.face('front', w, d, (len) => {
    k.door(-1.2, 1.1, 2.15, { color: '#4c2a15', frame: trim, arch: true, lanterns: true })
    k.storefront(1.6, 2.6, 1.55, { frame: trim, base: brick, panes: 4 })
    k.sign(name, 1.6, 2.72, 2.9, 0.46, '#3a2717', '#f4d98a')
    k.at(0, 0, 0.45, 0, () => { k.timbers(len + 0.3, h1 + 0.2, h2, beam, 6, false); for (const x of [1.4, 3.0]) k.window(x, h1 + 0.85, 0.9, 1.1, { frame: trim, panes: [3, 3] }) })
    k.drifts(len, 3)
  })
  k.face('back', w, d, (len) => { k.at(0, 0, 0.0, 0, () => k.timbers(len + 0.3, h1 + 0.2, h2, beam, 5)); k.window(-1.5, 0.9, 1.0, 1.2, { frame: trim, panes: [3, 3] }); k.window(1.5, 0.9, 1.0, 1.2, { frame: trim, panes: [3, 3] }) })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, (len) => { k.at(0, 0, 0.15, 0, () => k.timbers(len + 0.45, h1 + 0.2, h2, beam, 4)); k.window(0, h1 + 0.85, 1.0, 1.1, { frame: trim, panes: [3, 3] }); k.window(0, 0.9, 1.0, 1.2, { frame: trim, panes: [3, 3] }) })
  k.chimney(w / 2 - 0.2, -0.8, 0.2, h1 + h2 + 4.0, M.brick(12, 42, 34), 0.9, 1.0)
  return { top: h1 + h2 + 3.6, w, d }
}


// ------------------------------------------------------------ 5. European bakery / sweet shop (curved bell gable)
const bakery: Recipe = (k, name) => {
  const w = 6.4, d = 5.6, h = 6.2
  const wall = M.plaster('#ecb9ae'), trim = white(), roof = M.shingle('#6a4a52', true)
  k.plinth(w, d); k.walls(w, h, d, wall, 0.2)
  k.band(w, d, 3.1, trim, 0.16, 0.06)
  k.gableRoof({ w, d, y: h + 0.2, rise: 3.0, axis: 'z', roof, gable: wall, over: 0.3 })
  k.chimney(-w / 2 + 0.6, -1.2, 5, h + 3.6, M.brick(14, 30, 48))
  // bell gable rising above the eave on the front facade
  const s = new THREE.Shape(), hw = w / 2
  s.moveTo(-hw, 0); s.lineTo(-hw, 0.35); s.bezierCurveTo(-hw + 0.1, 1.6, -1.2, 1.4, -1.0, 2.5); s.lineTo(-1.0, 3.0); s.quadraticCurveTo(0, 4.1, 1.0, 3.0); s.lineTo(1.0, 2.5); s.bezierCurveTo(1.2, 1.4, hw - 0.1, 1.6, hw, 0.35); s.lineTo(hw, 0)
  k.at(0, h + 0.2, d / 2 - 0.35, 0, () => {
    k.shape(s, 0.4, wall, 0, 2)
    k.window(0, 1.7, 1.0, 0, { frame: trim, round: true })
    k.box(2.3, 0.14, 0.5, trim, 0, 2.45, 0.2)
    k.geo(new THREE.SphereGeometry(0.16, 10, 8), M.gold(), 0, 3.75, 0.2)
    k.geo(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.snow(), 0, 3.48, 0.2, [0, 0, 0], [2.0, 0.4, 0.8])
  })
  k.face('front', w, d, (len) => {
    k.door(1.85, 1.05, 2.2, { color: '#3e7a6b', frame: trim, lanterns: false })
    k.storefront(-0.9, 3.2, 1.7, { frame: trim, base: M.paint('#3e7a6b'), panes: 4 })
    k.awning(-0.9, 2.95, 3.5, 1.1, '#c8102e', '#fbf6ea')
    k.sign(name, 0, 3.55, 3.6, 0.5, '#3e7a6b', '#ffe7a3')
    for (const x of [-1.9, 0, 1.9]) k.window(x, 4.05, 0.85, 1.3, { frame: trim, panes: [2, 3], box: true, arch: x === 0 })
    for (const sx of [1.85 - 0.9, 1.85 + 0.9]) { // candy-cane posts flanking the door
      k.geo(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), M.fabric(T.stripes('#c8102e', '#ffffff', 6, true), 'cane'), sx, 0.65, 0.5)
      k.geo(new THREE.TorusGeometry(0.15, 0.06, 6, 10, Math.PI), M.fabric(T.stripes('#c8102e', '#ffffff', 6, true), 'cane'), sx - 0.15, 1.3, 0.5)
    }
    k.lantern(1.85, 2.75, 0.05, 0.9)
    k.garland(-len / 2 + 0.1, len / 2 - 0.1, 3.3, 0.18, 4, 0.25)
    k.drifts(len, 3)
  })
  k.face('back', w, d, () => { k.window(-1.4, 1.0, 0.9, 1.3, { frame: trim }); k.window(1.4, 1.0, 0.9, 1.3, { frame: trim }); k.window(0, 4.05, 0.9, 1.3, { frame: trim }) })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(-1.2, 1.0, 0.8, 1.3, { frame: trim, panes: [2, 3] }); k.window(1.2, 4.05, 0.8, 1.2, { frame: trim, panes: [2, 3] }); k.drifts(d, 2) })
  return { top: h + 4.6, w, d }
}

// ------------------------------------------------------------ 6. Stone tea cottage (steep roof, bay window, dormers)
const teahouse: Recipe = (k, name) => {
  const w = 7.2, d = 5.2, h = 3.3
  const wall = M.stone(32, 14, 60), trim = M.paint('#2f6f6a', 0.55), roof = M.shingle('#4d6a6c', true), cream = M.paint('#f3ecd9')
  k.plinth(w, d); k.walls(w, h, d, wall, 0.2)
  k.gableRoof({ w, d, y: h + 0.2, rise: 3.6, axis: 'x', roof, gable: wall, over: 0.5 })
  k.chimney(w / 2 - 0.2, 0, 2, h + 5.0, M.stone(30, 10, 52), 1.0, 1.0)
  for (const x of [-1.8, 1.4]) k.dormer(x, h + 0.42, d / 2 - 0.55, roof, M.plaster('#efe4cf'), cream, 1.2)
  k.face('front', w, d, (len) => {
    // bay window with its own little roof
    k.at(-1.6, 0, 0, 0, () => {
      k.box(2.6, 2.1, 0.8, M.plaster('#efe4cf'), 0, 0.45, 0.4)
      k.window(0, 0.85, 2.1, 1.4, { frame: cream, panes: [4, 2], sill: false })
      k.at(0, 0, 0.82, 0, () => k.window(0, 0.85, 2.1, 1.4, { frame: cream, panes: [4, 2] }))
      k.box(2.9, 0.15, 1.1, trim, 0, 2.55, 0.45)
      k.box(2.8, 0.22, 1.0, M.snow(), 0, 2.7, 0.45, undefined, 4)
      k.icicles(2.6, 0, 2.5, 1.0, 0)
    })
    k.door(1.6, 1.0, 2.1, { color: '#2f6f6a', frame: cream, arch: true, lanterns: true })
    k.sign(name, 0.2, 2.95, 3.2, 0.48, '#2f6f6a', '#f6e2a0')
    k.bladeSign(len / 2 - 0.5, 2.6, '#2f6f6a')
    k.window(3.0, 1.0, 0.6, 1.1, { frame: cream, panes: [1, 2], shutters: trim })
    k.garland(-len / 2 + 0.2, len / 2 - 0.2, h + 0.12, 0.35, 5, 0.25)
    k.drifts(len, 3)
  })
  k.at(w / 2 - 0.5, 2.6, d / 2 + 0.75, 0, () => { // teapot on the blade sign
    k.geo(new THREE.SphereGeometry(0.2, 12, 10), cream, 0, 0, 0.06, [0, 0, 0], [1, 0.8, 1])
    k.geo(new THREE.CylinderGeometry(0.03, 0.05, 0.2, 6), cream, 0.22, 0.04, 0.06, [0, 0, -0.9])
    k.geo(new THREE.SphereGeometry(0.05, 6, 4), cream, 0, 0.17, 0.06)
  })
  k.face('back', w, d, () => { for (const x of [-2, 0, 2]) k.window(x, 0.95, 0.85, 1.2, { frame: cream, panes: [2, 2] }) })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(0, 1.0, 0.9, 1.2, { frame: cream, shutters: trim }); k.window(0, h + 1.0, 0.7, 0.9, { frame: cream, arch: true }); k.drifts(d, 2) })
  return { top: h + 4.4, w, d }
}

// ------------------------------------------------------------ 7. Parisian boutique (mansard, iron balconies)
const boutique: Recipe = (k, name) => {
  const w = 6.2, d = 5.4, h = 6.4
  const wall = M.plaster('#efe2c8'), trim = M.paint('#f7f3ea', 0.5), black = M.paint('#16181d', 0.45), slate = M.shingle('#3c4454', true), iron = M.metal('#1c1f24')
  k.plinth(w, d); k.walls(w, h, d, wall, 0.2)
  k.band(w, d, 3.15, trim, 0.2, 0.08)
  k.mansard({ w, d, y: h + 0.2, h: 2.1, inset: 0.85, roof: slate, cap: trim })
  for (const x of [-1.8, 0, 1.8]) k.at(x, h + 0.55, d / 2 + 0.1, 0, () => {
    k.box(0.9, 1.1, 0.8, trim, 0, 0, -0.3)
    k.window(0, 0.18, 0.5, 0.75, { frame: trim, arch: true, sill: false })
    k.geo(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 12, 1, false, 0, Math.PI), slate, 0, 1.1, -0.3, [0, 0, Math.PI / 2])
    k.geo(new THREE.CylinderGeometry(0.42, 0.42, 0.85, 12, 1, false, 0, Math.PI), M.snow(), 0, 1.2, -0.3, [0, 0, Math.PI / 2])
  })
  k.chimney(-w / 2 + 0.6, -1.4, 6, h + 3.4, M.brick(20, 22, 60))
  k.chimney(w / 2 - 0.6, -1.4, 6, h + 3.4, M.brick(20, 22, 60))
  k.face('front', w, d, (len) => {
    k.door(0, 1.15, 2.3, { color: '#16181d', frame: M.gold(), transom: true })
    for (const x of [-1.95, 1.95]) k.storefront(x, 1.9, 1.85, { frame: black, base: black, panes: 2 })
    k.awning(0, 3.0, len - 0.4, 0.9, '#16181d', '#f7f3ea')
    k.sign(name, 0, 3.58, 3.6, 0.48, '#16181d', '#e6c46a')
    for (const x of [-1.9, 0, 1.9]) {
      k.window(x, 3.95, 0.85, 1.75, { frame: trim, panes: [2, 4], arch: true, sill: false })
      k.box(1.3, 0.1, 0.55, trim, x, 3.82, 0.28) // balcony slab
      k.box(1.3, 0.06, 0.06, iron, x, 4.62, 0.53)
      for (let i = 0; i <= 8; i++) k.box(0.03, 0.75, 0.03, iron, x - 0.62 + i * 0.155, 3.9, 0.53)
      k.box(1.2, 0.08, 0.4, M.snow(), x, 3.93, 0.3, undefined, 4)
    }
    for (const s of [-1, 1]) { // topiary urns
      k.geo(new THREE.CylinderGeometry(0.24, 0.18, 0.45, 12), black, s * 3.35, 0.22, 0.6)
      k.geo(new THREE.ConeGeometry(0.36, 1.2, 12), M.greenDark(), s * 3.35, 1.05, 0.6)
      k.geo(new THREE.ConeGeometry(0.26, 0.4, 12), M.snow(), s * 3.35, 1.55, 0.6)
    }
    k.lightString(new THREE.Vector3(-len / 2, h, 0.2), new THREE.Vector3(len / 2, h, 0.2), 16, ['#fff2c0'])
    k.drifts(len, 3)
  })
  for (const f of ['left', 'right', 'back'] as const) k.face(f, w, d, () => { for (const x of [-1.4, 1.4]) { k.window(x, 1.0, 0.75, 1.5, { frame: trim, panes: [2, 3] }); k.window(x, 3.95, 0.75, 1.5, { frame: trim, panes: [2, 3], shutters: M.paint('#5c6f8a', 0.6) }) } })
  return { top: h + 3.6, w, d }
}

// ------------------------------------------------------------ 8. Victorian gift boutique (turret, porch, front gable)
const victorian: Recipe = (k, name) => {
  const w = 6.6, d = 6.0, h = 5.6
  const wall = M.clap('#a9bfa3'), trim = M.paint('#f4ecd8', 0.55), accent = M.paint('#7a2140', 0.55), roof = M.shingle('#5a3a4a', true)
  k.plinth(w, d); k.walls(w, h, d, wall, 0.2)
  k.band(w, d, 2.95, trim, 0.16, 0.06)
  k.gableRoof({ w, d, y: h + 0.2, rise: 3.6, axis: 'z', roof, gable: wall, over: 0.4, trim: accent })
  k.turret(w / 2 - 0.1, d / 2 - 0.3, 1.25, h + 1.4, M.clap('#c9b6a2'), roof, trim)
  k.chimney(-w / 2 + 0.7, -1.5, 5, h + 4.0, M.brick(10, 40, 38))
  k.face('front', w, d, (len) => {
    k.door(-0.9, 1.1, 2.25, { color: '#7a2140', frame: trim, lanterns: true })
    k.storefront(-2.55, 1.4, 1.6, { frame: trim, base: accent, panes: 2 })
    k.at(0, 0, 0, 0, () => k.porch(4.4, 1.6, 2.5, { floor: M.planks('#8a6a4a'), column: trim, roof, rail: trim, gap: 1.6 }))
    k.at(-1.1, 0, 0, 0, () => {})
    k.sign(name, -1.1, 3.35, 3.2, 0.5, '#7a2140', '#f6e2a0')
    for (const x of [-2.1, -0.4]) k.window(x, 3.75, 0.85, 1.4, { frame: trim, panes: [2, 3], box: true })
    k.at(0, h + 0.2, 0.05, 0, () => { k.window(-0.9, 1.0, 0.9, 0, { frame: trim, round: true }); for (let i = 0; i < 9; i++) k.box(0.05, 0.4, 0.05, trim, -2.2 + i * 0.55 - 0.9 + 0.9, 0.2, 0.05) })
    k.garland(-len / 2 + 0.2, 1.3, 2.85 + 0.15, 1.65, 3, 0.25)
    k.drifts(len, 3)
  })
  k.face('back', w, d, () => { for (const x of [-1.8, 0, 1.8]) { k.window(x, 1.0, 0.8, 1.3, { frame: trim }); k.window(x, 3.75, 0.8, 1.3, { frame: trim }) } })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(-1.6, 1.0, 0.8, 1.4, { frame: trim, shutters: accent }); k.window(0.6, 3.75, 0.8, 1.3, { frame: trim, shutters: accent }); k.drifts(d, 2) })
  return { top: h + 5.2, w, d }
}

// ------------------------------------------------------------ 9. Brick warehouse cycling studio (stepped parapet, arched windows, bikes)
const studio: Recipe = (k, name) => {
  const w = 9.0, d = 6.0, h = 5.4
  const brick = M.brick(14, 42, 32), steel = M.paint('#1d232b', 0.4), stone = M.stone(30, 6, 68)
  k.plinth(w, d); k.walls(w, h, d, brick, 0.2)
  k.flatRoof(w, d, h + 0.2, brick, stone, 0.5)
  const sp = new THREE.Shape() // stepped parapet on the front
  sp.moveTo(-w / 2, 0); sp.lineTo(-w / 2, 0.9); sp.lineTo(-2.6, 0.9); sp.lineTo(-2.6, 1.5); sp.lineTo(-1.4, 1.5); sp.lineTo(-1.4, 2.0); sp.lineTo(1.4, 2.0); sp.lineTo(1.4, 1.5); sp.lineTo(2.6, 1.5); sp.lineTo(2.6, 0.9); sp.lineTo(w / 2, 0.9); sp.lineTo(w / 2, 0)
  k.at(0, h + 0.2, d / 2 - 0.3, 0, () => { k.shape(sp, 0.32, brick); k.box(2.9, 0.14, 0.45, stone, 0, 2.0, 0.16); k.box(2.8, 0.14, 0.4, M.snow(), 0, 2.14, 0.16, undefined, 4); for (const x of [-2.0, 2.0]) k.box(1.3, 0.12, 0.42, M.snow(), x, 1.52, 0.16, undefined, 4) })
  k.box(0.4, 1.6, 0.4, M.metal('#6b737c'), 2.8, h + 0.4, -1.5)
  k.geo(new THREE.CylinderGeometry(0.25, 0.25, 1.6, 10), M.metal('#6b737c'), -3, h + 1.2, -1.6)
  k.face('front', w, d, (len) => {
    k.storefront(0, 2.8, 2.8, { frame: steel, base: steel, panes: 4, y: 0.35 })
    k.door(0, 1.1, 2.4, { color: '#1d232b', frame: steel, transom: false, wreath: true, steps: 1 })
    for (const x of [-3.2, 3.2]) k.window(x, 0.9, 1.6, 3.0, { frame: steel, arch: true, lintel: stone, sill: true })
    k.sign(name, 0, 3.9, 3.4, 0.62, '#1d232b', '#ffd26b')
    k.lightString(new THREE.Vector3(-len / 2 + 0.3, 4.6, 0.25), new THREE.Vector3(len / 2 - 0.3, 4.6, 0.25), 26, ['#fff0b8', '#ffd27a'])
    k.drifts(len, 4)
  })
  k.face('back', w, d, () => { for (const x of [-3, 0, 3]) k.window(x, 1.4, 1.4, 2.4, { frame: steel, arch: true, lintel: stone }) })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { for (const x of [-1.6, 1.6]) k.window(x, 1.4, 1.3, 2.4, { frame: steel, arch: true, lintel: stone }); k.drifts(d, 2) })
  // a bike rack with three bicycles
  k.at(-2.6, 0.02, d / 2 + 1.5, 0, () => {
    k.box(3.2, 0.08, 0.08, steel, 0, 0.45, -0.3)
    for (let i = 0; i < 3; i++) k.at(-1.1 + i * 1.1, 0, 0, Math.PI / 2, () => {
      for (const z of [-0.45, 0.45]) k.geo(new THREE.TorusGeometry(0.32, 0.035, 6, 20), M.metal('#1a1a1a'), z, 0.34, 0, [0, Math.PI / 2, 0])
      k.box(0.05, 0.05, 0.9, M.paint(['#c8102e', '#1f6b9a', '#e8b33b'][i]), 0, 0.62, 0, [0.2, 0, 0])
      k.box(0.05, 0.42, 0.05, M.paint(['#c8102e', '#1f6b9a', '#e8b33b'][i]), 0, 0.3, -0.1)
      k.box(0.3, 0.04, 0.05, M.metal('#1a1a1a'), 0, 0.82, 0.38)
    })
  })
  return { top: h + 2.8, w, d }
}

// ------------------------------------------------------------ 10. Country market (red gambrel barn, porch of produce)
const market: Recipe = (k, name) => {
  const w = 8.4, d = 6.0, h = 3.4
  const wall = M.planks('#9e2f28'), trim = M.paint('#f4efe4', 0.6), roof = M.shingle('#4a4f58')
  k.plinth(w, d); k.walls(w, h, d, wall, 0.2)
  const prof = (o: number) => { const s = new THREE.Shape(); const hd = d / 2 + o; s.moveTo(-hd, 0); s.lineTo(-hd + 1.0, 2.1); s.lineTo(-1.1, 3.4 + o * 0.3); s.lineTo(0, 3.7 + o * 0.3); s.lineTo(1.1, 3.4 + o * 0.3); s.lineTo(hd - 1.0, 2.1); s.lineTo(hd, 0); s.lineTo(-hd, 0); return s }
  k.at(-(w / 2 + 0.35), h + 0.2, 0, Math.PI / 2, () => k.shape(prof(0.45), w + 0.7, roof, 0, 2))
  k.at(-(w / 2 + 0.25), h + 0.32, 0, Math.PI / 2, () => k.shape(prof(0.38), w + 0.5, M.snow(), 0, 4))
  k.at(-(w / 2 + 0.36), h + 0.2, 0, Math.PI / 2, () => k.shape(prof(0.47), 0.04, trim, -0.02, 2))
  k.at(w / 2 + 0.36, h + 0.2, 0, -Math.PI / 2, () => k.shape(prof(0.47), 0.04, trim, -0.02, 2))
  k.icicles(w, 0, h + 0.15, d / 2 + 0.42, 0); k.icicles(w, 0, h + 0.15, -(d / 2 + 0.42), 0)
  k.chimney(2.6, -0.8, h, h + 4.6, M.stone(28, 8, 55))
  k.face('front', w, d, (len) => {
    // barn doors with white cross-bucks
    for (const s of [-1, 1]) k.at(s * 0.75, 0.2, 0.03, 0, () => {
      k.box(1.4, 2.6, 0.06, M.planks('#8a2620'), 0, 0, 0)
      k.box(1.4, 0.12, 0.08, trim, 0, 0, 0.02); k.box(1.4, 0.12, 0.08, trim, 0, 2.48, 0.02); k.box(0.12, 2.6, 0.08, trim, -0.64, 0, 0.02); k.box(0.12, 2.6, 0.08, trim, 0.64, 0, 0.02)
      k.box(1.85, 0.1, 0.07, trim, 0, 1.22, 0.04, [0, 0, 1.08]); k.box(1.85, 0.1, 0.07, trim, 0, 1.22, 0.04, [0, 0, -1.08])
    })
    k.wreathAt = k.world(0, 3.05, 0.1); k.doorAt = k.world(0, 0.2, 0.8)
    k.at(0, h + 0.2, 0.02, 0, () => { k.box(1.2, 1.3, 0.06, M.planks('#8a2620'), 0, 0.9, 0); k.window(0, 1.15, 0.8, 0.8, { frame: trim, panes: [2, 2], sill: false }); k.box(0.12, 0.12, 1.0, M.planks('#5a3a22'), 0, 2.55, 0.4) })
    for (const x of [-3.0, 3.0]) k.window(x, 1.0, 1.0, 1.2, { frame: trim, panes: [3, 2], box: true })
    k.at(0, 0, 0, 0, () => {
      k.box(len + 0.4, 0.2, 1.6, roof, 0, 2.85, 0.9, [0.28, 0, 0])
      k.box(len + 0.3, 0.18, 1.5, M.snow(), 0, 3.02, 0.88, [0.28, 0, 0], 4)
      for (const x of [-len / 2, len / 2]) k.box(0.16, 2.65, 0.16, M.planks('#5a3a22'), x, 0.2, 1.55)
      k.icicles(len, 0, 2.55, 1.66, 0)
    })
    k.sign(name, 0, 3.32, 3.6, 0.5, '#2f3b22', '#f4e3a1')
    // produce crates
    const fruit = [M.berry(), M.paint('#f08a24', 0.5), M.paint('#7fb23a', 0.5), M.paint('#d6b03a', 0.5)]
    for (let i = 0; i < 4; i++) k.at(-3.6 + i * 0.75 + (i > 1 ? 4.6 : 0), 0.05, 1.15, 0, () => {
      k.box(0.7, 0.4, 0.5, M.planks('#a57a4a'), 0, 0, 0)
      for (let j = 0; j < 6; j++) k.geo(new THREE.SphereGeometry(0.09, 8, 6), fruit[i], -0.22 + (j % 3) * 0.22, 0.45, -0.1 + Math.floor(j / 3) * 0.2)
    })
    k.at(2.6, 0.02, 2.1, -0.3, () => { k.box(0.6, 0.9, 0.05, M.paint('#22272b'), 0, 0.1, 0, [-0.15, 0, 0]); k.box(0.66, 0.06, 0.08, M.planks('#6b4426'), 0, 1.0, -0.06) })
    k.lantern(-1.75, 2.0, 0.05, 0.9); k.lantern(1.75, 2.0, 0.05, 0.9)
    k.drifts(len, 3)
  })
  k.face('back', w, d, () => { k.window(-2, 1.0, 1.0, 1.2, { frame: trim }); k.window(2, 1.0, 1.0, 1.2, { frame: trim }) })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(0, 1.0, 1.0, 1.2, { frame: trim, panes: [3, 2] }); k.window(0, h + 1.5, 0.8, 0.8, { frame: trim, round: true }); k.drifts(d, 2) })
  return { top: h + 4.8, w, d }
}

// ------------------------------------------------------------ 11. Brick corner grocer (three storeys, flat roof, oriel)
const brick: Recipe = (k, name) => {
  const w = 6.2, d = 6.0, h = 8.4
  const b = M.brick(6, 50, 34), stone = M.stone(36, 10, 74), green = M.paint('#24523a', 0.5)
  k.plinth(w, d); k.walls(w, h, d, b, 0.2)
  k.band(w, d, 3.1, stone, 0.22, 0.06)
  k.flatRoof(w, d, h + 0.2, b, stone, 0.55)
  k.chimney(-2.2, -2.0, h, h + 2.2, M.brick(6, 40, 30))
  k.box(1.2, 1.4, 1.2, M.planks('#6b4426'), 1.8, h + 0.5, -1.6) // rooftop shed
  k.box(1.4, 0.18, 1.4, M.snow(), 1.8, h + 1.9, -1.6, undefined, 4)
  k.face('front', w, d, (len) => {
    k.storefront(-0.95, 3.4, 1.9, { frame: green, base: green, panes: 4 })
    k.door(2.05, 1.05, 2.25, { color: '#24523a', frame: green })
    k.awning(-0.2, 3.0, len - 0.6, 1.2, '#24523a', '#f6f1e2')
    k.sign(name, 0, 3.6, 4.0, 0.55, '#24523a', '#f4dc8e')
    // oriel bay on floors 2–3
    k.at(0, 0, 0, 0, () => {
      k.box(2.2, 4.4, 0.7, b, 0, 3.6, 0.35)
      for (const y of [4.2, 6.4]) { k.at(0, 0, 0.7, 0, () => k.window(0, y, 1.5, 1.5, { frame: M.paint('#f4efe4'), panes: [3, 3], lintel: stone })) }
      k.box(2.4, 0.18, 0.9, stone, 0, 8.0, 0.4); k.box(2.3, 0.15, 0.8, M.snow(), 0, 8.18, 0.4, undefined, 4)
    })
    for (const x of [-2.25, 2.25]) for (const y of [4.2, 6.4]) k.window(x, y, 0.85, 1.5, { frame: M.paint('#f4efe4'), panes: [2, 3], lintel: stone, box: y === 4.2 })
    k.drifts(len, 3)
  })
  for (const f of ['left', 'right', 'back'] as const) k.face(f, w, d, () => { for (const x of [-1.6, 1.6]) for (const y of [1.0, 4.2, 6.4]) k.window(x, y, 0.85, 1.4, { frame: M.paint('#f4efe4'), panes: [2, 3], lintel: stone }) })
  // crates of greens and a stack of firewood bundles
  for (let i = 0; i < 3; i++) k.at(-2.4 + i * 0.75, 0.05, d / 2 + 1.2, 0, () => { k.box(0.68, 0.36, 0.46, M.planks('#a57a4a'), 0, 0, 0); for (let j = 0; j < 4; j++) k.geo(new THREE.IcosahedronGeometry(0.13, 0), i === 1 ? M.berry() : M.green(), -0.2 + (j % 2) * 0.4, 0.42, -0.1 + Math.floor(j / 2) * 0.2) })
  return { top: h + 2.4, w, d }
}

// ------------------------------------------------------------ 12. Alpine chalet noodle house (stone + timber, balcony, lanterns)
const chalet: Recipe = (k, name) => {
  const w = 8.0, d = 6.8, h1 = 2.9, h2 = 2.5
  const stone = M.stone(28, 10, 56), wood = M.planks('#8a5a35'), trim = M.paint('#5a2a14', 0.6), roof = M.shingle('#3d3a3a')
  k.plinth(w, d); k.walls(w, h1, d, stone, 0.2); k.walls(w, h2, d, wood, h1 + 0.2)
  k.gableRoof({ w, d, y: h1 + h2 + 0.2, rise: 2.3, axis: 'z', roof, gable: wood, over: 1.1, trim })
  k.chimney(-2.4, -1.6, h1, h1 + h2 + 3.4, stone, 0.9, 0.9)
  k.face('front', w, d, (len) => {
    k.door(0, 1.3, 2.25, { color: '#5a2a14', frame: trim, lanterns: false, arch: true })
    for (const x of [-2.6, 2.6]) k.window(x, 0.9, 1.4, 1.3, { frame: trim, panes: [3, 2], shutters: M.paint('#a5162a', 0.6) })
    k.sign(name, 0, 2.85, 3.6, 0.5, '#5a2a14', '#ffd98a')
    // balcony with carved railing, flower boxes and paper lanterns
    k.box(len + 0.4, 0.16, 1.3, wood, 0, h1 + 0.25, 0.65)
    k.box(len + 0.3, 0.08, 1.2, M.snow(), 0, h1 + 0.41, 0.63, undefined, 4)
    k.box(len + 0.4, 0.1, 0.1, trim, 0, h1 + 1.25, 1.27)
    for (let i = 0; i <= 26; i++) k.box(0.12, 0.85, 0.05, trim, -len / 2 - 0.1 + i * ((len + 0.2) / 26), h1 + 0.41, 1.27)
    k.box(len + 0.3, 0.07, 0.14, M.snow(), 0, h1 + 1.35, 1.27, undefined, 4)
    for (const x of [-2.4, 0, 2.4]) k.window(x, h1 + 0.75, 1.1, 1.3, { frame: trim, panes: [2, 2], sill: false })
    for (let i = 0; i < 7; i++) {
      const x = -len / 2 + 0.6 + i * ((len - 1.2) / 6)
      k.geo(new THREE.SphereGeometry(0.2, 12, 10), M.bulb(i % 2 ? '#ff5a3a' : '#ff8a3a'), x, h1 + h2 - 0.1 - Math.sin((i / 6) * Math.PI) * 0.25, 1.55, [0, 0, 0], [1, 1.25, 1])
      k.lights.push(k.world(x, h1 + h2 - 0.1 - Math.sin((i / 6) * Math.PI) * 0.25, 1.55))
    }
    // carved gable trim
    k.at(0, h1 + h2 + 0.2, 0.05, 0, () => { k.window(0, 0.9, 0.8, 0, { frame: trim, round: true }); k.box(0.12, 2.2, 0.1, trim, 0, 0, 0.05) })
    k.drifts(len, 3)
  })
  k.face('back', w, d, () => { for (const x of [-2.4, 0, 2.4]) { k.window(x, 0.9, 1.0, 1.2, { frame: trim }); k.window(x, h1 + 0.75, 0.9, 1.1, { frame: trim }) } })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { for (const x of [-1.8, 1.8]) { k.window(x, 0.9, 1.0, 1.2, { frame: trim, shutters: M.paint('#a5162a', 0.6) }); k.window(x, h1 + 0.75, 0.9, 1.1, { frame: trim, box: true }) } k.drifts(d, 2) })
  return { top: h1 + h2 + 3.2, w, d }
}

// ------------------------------------------------------------ 13. Record shop (narrow Dutch stepped-gable townhouse)
const records: Recipe = (k, name) => {
  const w = 5.4, d = 6.0, h = 7.2
  const b = M.brick(186, 34, 30), stone = M.stone(40, 8, 78), white2 = M.paint('#f3efe6', 0.5)
  k.plinth(w, d); k.walls(w, h, d, b, 0.2)
  k.band(w, d, 3.1, stone, 0.2, 0.06)
  k.gableRoof({ w, d, y: h + 0.2, rise: 3.0, axis: 'z', roof: M.shingle('#3a3f48'), gable: b, over: 0.15 })
  const sg = new THREE.Shape(), hw = w / 2
  sg.moveTo(-hw, 0); sg.lineTo(-hw, 0.7); sg.lineTo(-hw + 0.7, 0.7); sg.lineTo(-hw + 0.7, 1.5); sg.lineTo(-hw + 1.4, 1.5); sg.lineTo(-hw + 1.4, 2.3); sg.lineTo(-0.7, 2.3); sg.lineTo(-0.7, 3.2); sg.lineTo(0.7, 3.2); sg.lineTo(0.7, 2.3); sg.lineTo(hw - 1.4, 2.3); sg.lineTo(hw - 1.4, 1.5); sg.lineTo(hw - 0.7, 1.5); sg.lineTo(hw - 0.7, 0.7); sg.lineTo(hw, 0.7); sg.lineTo(hw, 0)
  for (const z of [d / 2 - 0.32, -d / 2 - 0.02]) k.at(0, h + 0.2, z, 0, () => {
    k.shape(sg, 0.34, b)
    for (const [x, y, ww] of [[-hw + 0.35, 0.7, 0.8], [-hw + 1.05, 1.5, 0.8], [-hw + 1.75 + 0.15, 2.3, 1.1], [0, 3.2, 1.5], [hw - 1.75 - 0.15, 2.3, 1.1], [hw - 1.05, 1.5, 0.8], [hw - 0.35, 0.7, 0.8]] as const) {
      k.box(ww, 0.1, 0.46, stone, x, y, 0.17); k.box(ww - 0.06, 0.1, 0.4, M.snow(), x, y + 0.1, 0.17, undefined, 4)
    }
    k.window(0, 1.3, 0.9, 1.2, { frame: white2, panes: [2, 2], sill: false })
  })
  k.face('front', w, d, (len) => {
    k.storefront(-0.75, 3.0, 2.0, { frame: M.paint('#16181d', 0.4), base: M.paint('#16181d', 0.4), panes: 2 })
    k.door(1.85, 1.0, 2.3, { color: '#c8102e', frame: M.paint('#16181d', 0.4) })
    k.sign(name, 0, 3.55, 3.8, 0.55, '#16181d', '#7fe0ff')
    // neon-like glowing border around the shop window
    k.box(3.15, 0.05, 0.05, M.bulb('#ff5ad0'), -0.75, 2.72, 0.12); k.box(0.05, 2.1, 0.05, M.bulb('#ff5ad0'), -2.3, 0.62, 0.12); k.box(0.05, 2.1, 0.05, M.bulb('#ff5ad0'), 0.8, 0.62, 0.12)
    for (const x of [-1.5, 0, 1.5]) for (const y of [4.0, 5.65]) k.window(x, y, 0.85, 1.25, { frame: white2, panes: [2, 3], lintel: stone, box: y === 4.0 })
    // vinyl record blade sign
    k.box(0.06, 0.06, 1.0, M.metal('#1d1d1d'), 2.3, 3.4, 0.5)
    k.geo(new THREE.CylinderGeometry(0.48, 0.48, 0.04, 32), M.paint('#0e0e10', 0.25), 2.3, 2.85, 0.8, [0, 0, Math.PI / 2])
    k.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20), M.paint('#c8102e', 0.5), 2.3, 2.85, 0.8, [0, 0, Math.PI / 2])
    k.drifts(len, 2)
  })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { for (const x of [-1.4, 1.4]) for (const y of [1.0, 4.0, 5.65]) k.window(x, y, 0.8, 1.2, { frame: white2, panes: [2, 3], lintel: stone }) })
  k.face('back', w, d, () => { for (const y of [1.0, 4.0]) k.window(0, y, 0.9, 1.2, { frame: white2 }) })
  k.chimney(hw - 0.5, -1.8, h, h + 3.3, M.brick(186, 20, 28))
  return { top: h + 3.9, w, d }
}

// ------------------------------------------------------------ 14. Italian pizzeria (stucco, terracotta hip roof, oven, pergola)
const pizzeria: Recipe = (k, name) => {
  const w = 8.0, d = 6.0, h = 4.2
  const wall = M.plaster('#e0a95e'), trim = M.paint('#f6eedb', 0.55), green = M.paint('#24603d', 0.55), roof = M.shingle('#b65a32', true)
  k.plinth(w, d); k.walls(w, h, d, wall, 0.2)
  k.band(w, d, h + 0.05, trim, 0.22, 0.12)
  k.hipRoof({ w, d, y: h + 0.35, rise: 1.9, roof })
  // campanile-style chimney
  k.at(-w / 2 + 0.9, 0, -d / 2 + 0.9, 0, () => {
    k.box(1.2, h + 3.4, 1.2, wall, 0, 0, 0)
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) k.at(0, h + 2.0, 0, r, () => k.at(0, 0, 0.6, 0, () => k.window(0, 0, 0.45, 0.8, { frame: trim, arch: true, sill: false })))
    k.geo(new THREE.ConeGeometry(1.0, 1.0, 4), roof, 0, h + 3.9, 0, [0, Math.PI / 4, 0])
    k.geo(new THREE.ConeGeometry(0.8, 0.6, 4, 1, true), M.snow(), 0, h + 4.05, 0, [0, Math.PI / 4, 0])
    k.smoke.push(k.world(0, h + 4.6, 0))
  })
  k.face('front', w, d, (len) => {
    k.door(0, 1.3, 2.5, { color: '#5a2e18', frame: trim, arch: true, lanterns: true })
    for (const x of [-2.6, 2.6]) k.window(x, 0.85, 1.5, 2.3, { frame: green, arch: true, shutters: green, panes: [2, 3] })
    k.awning(0, 3.35, 2.8, 0.9, '#24603d', '#f6eedb')
    k.box(2.8, 0.1, 0.06, M.paint('#c8102e'), 0, 3.32, 0.85, [0.5, 0, 0])
    k.sign(name, 0, 3.85, 4.4, 0.5, '#24603d', '#ffe39a')
    k.garland(-len / 2 + 0.2, len / 2 - 0.2, h + 0.0, 0.25, 5, 0.25)
    k.drifts(len, 3)
  })
  k.face('back', w, d, () => { for (const x of [-2, 2]) k.window(x, 1.0, 1.2, 1.8, { frame: green, arch: true }) })
  for (const f of ['left', 'right'] as const) k.face(f, w, d, () => { k.window(0, 0.9, 1.3, 2.0, { frame: green, arch: true, shutters: green }); k.drifts(d, 2) })
  // wood-fired oven beside the restaurant, glowing
  k.at(w / 2 + 1.6, 0, 0.8, 0, () => {
    k.box(1.8, 0.9, 1.8, M.stone(28, 8, 55), 0, 0, 0)
    k.geo(new THREE.SphereGeometry(0.9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.brick(16, 50, 40), 0, 0.9, 0)
    k.geo(new THREE.SphereGeometry(0.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.snow(), 0, 1.05, 0, [0, 0, 0], [0.9, 0.55, 0.9])
    k.geo(new THREE.CircleGeometry(0.34, 16, 0, Math.PI), M.bulb('#ff8a2a'), 0, 0.92, 0.9)
    k.geo(new THREE.CylinderGeometry(0.13, 0.13, 1.0, 10), M.brick(16, 40, 34), 0, 2.1, -0.3)
    k.lights.push(k.world(0, 1.1, 1.0)); k.smoke.push(k.world(0, 2.7, -0.3))
  })
  // pergola with string lights on the other side
  k.at(-w / 2 - 1.5, 0, 0.6, 0, () => {
    for (const x of [-0.9, 0.9]) for (const z of [-1.2, 1.2]) k.box(0.14, 2.6, 0.14, M.planks('#5a3a22'), x, 0, z)
    for (const z of [-1.2, 1.2]) k.box(2.2, 0.14, 0.14, M.planks('#5a3a22'), 0, 2.6, z)
    for (let i = 0; i < 5; i++) { k.box(0.1, 0.12, 2.8, M.planks('#6b4426'), -0.9 + i * 0.45, 2.74, 0); k.box(0.14, 0.06, 2.7, M.snow(), -0.9 + i * 0.45, 2.83, 0, undefined, 4) }
    k.lightString(new THREE.Vector3(-0.9, 2.55, 1.25), new THREE.Vector3(0.9, 2.55, -1.25), 10, ['#fff0b8'])
    k.box(1.0, 0.08, 1.0, M.planks('#7a4a28'), 0, 0.75, 0); k.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), M.metal('#222'), 0, 0, 0)
  })
  return { top: h + 3.2, w, d }
}

export const RECIPES: Record<string, Recipe> = { cafe, inn, clinic, tudor, bakery, teahouse, boutique, victorian, studio, market, brick, chalet, records, pizzeria }

/** Build a building for a style key (unknown keys fall back to the café). */
export function buildBuilding(style: string, name: string): Built {
  const variant = ({ cafe: 2, inn: 1, clinic: 0, tudor: 3, bakery: 2, teahouse: 3, boutique: 0, victorian: 1, studio: 0, market: 2, brick: 2, chalet: 3, records: 0, pizzeria: 1 } as Record<string, number>)[style] ?? 0
  const k = new Kit(variant)
  const r = (RECIPES[style] ?? cafe)(k, name)
  const root = k.build(style)
  // wreath (separate so its state can change)
  if (k.wreathAt) {
    const wreath = new THREE.Group()
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 8, 20), new THREE.MeshStandardMaterial({ color: '#1f5a32', roughness: 0.9, emissive: '#000000' }))
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M.berry())
    bow.position.set(0, -0.27, 0.06); bow.scale.set(1.8, 0.8, 0.6)
    wreath.add(ring, bow)
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), M.berry()); b.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.09); wreath.add(b) }
    wreath.position.copy(k.wreathAt)
    wreath.name = 'wreath'
    root.add(wreath)
    root.userData.wreath = wreath
  }
  void T
  return { root, top: r.top, w: r.w, d: r.d, kit: k }
}
