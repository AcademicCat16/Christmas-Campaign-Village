/**
 * Building kit: small helpers that model architectural parts (walls, roofs, windows, doors, awnings, chimneys,
 * dormers, porches, turrets, garlands…) and merge everything that shares a material into one mesh, so a detailed
 * building costs only a dozen draw calls.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as T from './textures.ts'

export type Face = 'front' | 'back' | 'left' | 'right'
const tmp = new THREE.Matrix4()
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

// ---------------------------------------------------------------- shared materials
const matCache = new Map<string, THREE.Material>()
export function mat(key: string, make: () => THREE.Material): THREE.Material {
  let m = matCache.get(key)
  if (!m) { m = make(); matCache.set(key, m) }
  return m
}
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o })
export const M = {
  snow: () => mat('snow', () => std({ color: '#f7faff', map: T.snow(), bumpMap: T.snowBump(), bumpScale: 0.6, roughness: 0.95 })),
  ice: () => mat('ice', () => std({ color: '#dff2ff', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 })),
  brick: (h = 8, s = 48, l = 38) => mat(`brick${h}-${s}-${l}`, () => std({ map: T.brick(h, s, l) })),
  stone: (h = 35, s = 10, l = 62) => mat(`stone${h}-${s}-${l}`, () => std({ map: T.stone(h, s, l) })),
  plaster: (c: string) => mat(`plaster${c}`, () => std({ color: c, map: T.plaster() })),
  clap: (c: string) => mat(`clap${c}`, () => std({ color: c, map: T.clapboard() })),
  planks: (c: string) => mat(`planks${c}`, () => std({ color: c, map: T.planks() })),
  shingle: (c: string, round = false) => mat(`shingle${c}${round}`, () => std({ color: c, map: T.shingles(round) })),
  paint: (c: string, rough = 0.7) => mat(`paint${c}${rough}`, () => std({ color: c, roughness: rough })),
  metal: (c: string) => mat(`metal${c}`, () => std({ color: c, roughness: 0.35, metalness: 0.75 })),
  gold: () => mat('gold', () => std({ color: '#e6b94c', roughness: 0.3, metalness: 0.9, emissive: '#5a3a00', emissiveIntensity: 0.25 })),
  green: () => mat('greenery', () => std({ color: '#1f5a32', roughness: 0.9 })),
  greenDark: () => mat('greenery-d', () => std({ color: '#163f26', roughness: 0.95 })),
  berry: () => mat('berry', () => std({ color: '#c0182c', roughness: 0.4, emissive: '#400000', emissiveIntensity: 0.3 })),
  bulb: (c: string) => mat(`bulb${c}`, () => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })),
  lampGlass: () => mat('lampglass', () => new THREE.MeshBasicMaterial({ color: '#ffd58a', toneMapped: false })),
  fabric: (tex: THREE.Texture, key: string) => mat(`fabric${key}`, () => std({ map: tex, roughness: 0.9 })),
  cobble: () => mat('cobble', () => std({ map: T.cobbles(), roughness: 0.9 })),
}

/** Box geometry whose UVs are scaled to world size so textures tile at a constant density. */
export function boxGeo(w: number, h: number, d: number, tile = 2): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k
    uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile)
  }
  return g
}
const scaleUV = (g: THREE.BufferGeometry, s: number) => {
  const uv = g.attributes.uv as THREE.BufferAttribute | undefined
  if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s, uv.getY(i) * s)
  return g
}
const clean = (g: THREE.BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k)
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2))
  n.morphAttributes = {}
  return n
}

// ---------------------------------------------------------------- the kit
export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  readonly extras = new THREE.Group() // meshes that must stay separate (signs, wreath, glass)
  readonly glass: THREE.MeshStandardMaterial
  readonly smoke: THREE.Vector3[] = []
  readonly lights: THREE.Vector3[] = [] // positions for glow sprites (lanterns, lamps)
  readonly bulbs: { p: THREE.Vector3; c: string }[] = []
  wreathAt: THREE.Vector3 | null = null
  doorAt: THREE.Vector3 | null = null

  constructor(glassVariant = 0, warm = '#ffb54d') {
    this.glass = new THREE.MeshStandardMaterial({ map: T.windowGlass(glassVariant), emissive: warm, emissiveMap: T.windowGlass(glassVariant), emissiveIntensity: 1.05, roughness: 0.25 })
  }
  get m() { return this.stack[this.stack.length - 1] }
  /** Run fn with an extra transform (translation + Y rotation). */
  at(x: number, y: number, z: number, ry = 0, fn: () => void) {
    const n = this.m.clone().multiply(tmp.makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationY(ry))
    this.stack.push(n); fn(); this.stack.pop()
  }
  /** Work on a facade of a w×d box whose base is at height y0: local x = along the face, y = up, +z = outward. */
  face(f: Face, w: number, d: number, fn: (len: number) => void, y0 = 0) {
    const [x, z, r, len] = f === 'front' ? [0, d / 2, 0, w] : f === 'back' ? [0, -d / 2, Math.PI, w] : f === 'right' ? [w / 2, 0, Math.PI / 2, d] : [-w / 2, 0, -Math.PI / 2, d]
    this.at(x, y0, z, r, () => fn(len))
  }
  add(g: THREE.BufferGeometry, material: THREE.Material, local?: THREE.Matrix4) {
    const geo = clean(g)
    geo.applyMatrix4(local ? this.m.clone().multiply(local) : this.m)
    const list = this.parts.get(material)
    if (list) list.push(geo); else this.parts.set(material, [geo])
  }
  addMesh(mesh: THREE.Object3D) { mesh.applyMatrix4(this.m); this.extras.add(mesh) }
  world(x: number, y: number, z: number) { return v3(x, y, z).applyMatrix4(this.m) }

  box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, rot?: [number, number, number], tile = 2) {
    const l = new THREE.Matrix4().compose(v3(x, y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), v3(1, 1, 1))
    this.add(boxGeo(w, h, d, tile), material, l)
  }
  /** Generic geometry placed at x,y,z with optional euler rotation and scale. */
  geo(g: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, rot: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) {
    this.add(g, material, new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v3(...s)))
  }
  /** Extruded 2-D shape in the local XY plane, depth along +z starting at z. */
  shape(s: THREE.Shape, depth: number, material: THREE.Material, z = 0, tile = 2, bevel = 0) {
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 })
    scaleUV(g, 1 / tile)
    this.geo(g, material, 0, 0, z)
  }

  build(name: string): THREE.Group {
    const grp = new THREE.Group()
    grp.name = name
    for (const [material, geos] of this.parts) {
      const merged = mergeGeometries(geos, false)
      if (!merged) continue
      merged.computeBoundingSphere()
      const mesh = new THREE.Mesh(merged, material)
      mesh.castShadow = !(material as THREE.MeshBasicMaterial).isMeshBasicMaterial && material !== this.glass
      mesh.receiveShadow = true
      grp.add(mesh)
      for (const g of geos) g.dispose()
    }
    grp.add(this.extras)
    return grp
  }

  // ================================================================ architectural parts
  walls(w: number, h: number, d: number, material: THREE.Material, y0 = 0) { this.box(w, h, d, material, 0, y0, 0) }
  plinth(w: number, d: number, h = 0.4, material = M.stone(30, 8, 55)) { this.box(w + 0.24, h, d + 0.24, material, 0, 0, 0) }
  band(w: number, d: number, y: number, material: THREE.Material, h = 0.18, out = 0.1) { this.box(w + out * 2, h, d + out * 2, material, 0, y, 0) }

  /** Gable roof. axis 'x': ridge runs left-right (front sees the slope). axis 'z': ridge runs front-back (front sees the gable). */
  gableRoof(o: { w: number; d: number; y: number; rise: number; axis: 'x' | 'z'; roof: THREE.Material; gable: THREE.Material; over?: number; snow?: boolean; icicles?: boolean; trim?: THREE.Material }) {
    const over = o.over ?? 0.45, t = 0.22
    const span = o.axis === 'x' ? o.d : o.w, len = (o.axis === 'x' ? o.w : o.d) + over * 2
    const half = span / 2 + over
    const ang = Math.atan2(o.rise, span / 2)
    const slope = half / Math.cos(ang)
    const rot = o.axis === 'x' ? 0 : Math.PI / 2
    this.at(0, o.y, 0, rot, () => {
      for (const s of [1, -1]) {
        const cz = (s * half) / 2, cy = o.rise - (half / 2) * Math.tan(ang) + 0.02
        this.box(len, t, slope + 0.05, o.roof, 0, cy - t / 2, cz, [s * ang, 0, 0], 2)
        if (o.snow !== false) this.box(len - 0.12, 0.2, slope - 0.12, M.snow(), 0, cy + t / 2 - 0.08, cz - s * 0.02, [s * ang, 0, 0], 4)
        if (o.icicles !== false && o.snow !== false) this.icicles(len - 0.3, 0, -0.07 - (half - span / 2) * Math.tan(ang) + 0.02, s * half - s * 0.05, 0)
        if (o.trim) this.box(len, 0.16, 0.08, o.trim, 0, -(half - span / 2) * Math.tan(ang) - 0.12, s * (half - 0.02))
      }
      // ridge snow roll
      if (o.snow !== false) this.geo(new THREE.CylinderGeometry(0.16, 0.16, len - 0.1, 10), M.snow(), 0, o.rise + 0.12, 0, [0, 0, Math.PI / 2])
      // gable end walls
      const tri = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, o.rise)])
      for (const s of [1, -1]) this.at(s * (len / 2 - over), 0, 0, (s * Math.PI) / 2, () => this.shape(tri, 0.02, o.gable, -0.02, 2))
    })
  }

  /** Hip / pyramid roof over a w×d rectangle (ridge along the longer side). */
  hipRoof(o: { w: number; d: number; y: number; rise: number; roof: THREE.Material; over?: number; snow?: boolean; icicles?: boolean }) {
    const over = o.over ?? 0.4
    const a = o.w / 2 + over, b = o.d / 2 + over
    const mk = (a: number, b: number, rise: number) => {
      const r = a > b ? [a - b, 0] : [0, b - a]
      const P = [v3(-a, 0, -b), v3(a, 0, -b), v3(a, 0, b), v3(-a, 0, b), v3(-r[0], rise, -r[1]), v3(r[0], rise, r[1])]
      const tri = (i: number, j: number, k: number) => [P[i], P[j], P[k]]
      // which ridge end is near which edge
      const faces = a > b
        ? [...tri(3, 2, 5), ...tri(3, 5, 4), ...tri(1, 0, 4), ...tri(1, 4, 5), ...tri(2, 1, 5), ...tri(0, 3, 4)]
        : [...tri(3, 2, 5), ...tri(1, 0, 4), ...tri(2, 1, 4), ...tri(2, 4, 5), ...tri(0, 3, 5), ...tri(0, 5, 4)]
      const g = new THREE.BufferGeometry().setFromPoints(faces)
      g.computeVertexNormals()
      const pos = g.attributes.position as THREE.BufferAttribute
      const uv = new Float32Array(pos.count * 2)
      for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / 2 + pos.getZ(i) / 2; uv[2 * i + 1] = pos.getY(i) / 1.2 + (pos.getZ(i) + pos.getX(i)) / 4 }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      return g
    }
    this.geo(mk(a, b, o.rise), o.roof, 0, o.y, 0)
    this.geo(mk(a - 0.04, b - 0.04, o.rise), o.roof, 0, o.y - 0.2, 0)
    if (o.snow !== false) {
      this.geo(mk(a - 0.12, b - 0.12, o.rise * ((a - 0.12) / a)), M.snow(), 0, o.y + 0.14, 0)
      if (o.icicles !== false) { this.icicles(a * 2 - 0.4, 0, o.y - 0.05, b - 0.06, 0); this.icicles(a * 2 - 0.4, 0, o.y - 0.05, -(b - 0.06), 0) }
    }
  }

  /** Mansard: steep lower slopes, shallow top; dormers are added separately. */
  mansard(o: { w: number; d: number; y: number; h: number; inset: number; roof: THREE.Material; cap: THREE.Material }) {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, false)
    g.rotateY(Math.PI / 4)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const top = pos.getY(i) > 0
      const sx = top ? o.w / 2 + 0.2 - o.inset : o.w / 2 + 0.2, sz = top ? o.d / 2 + 0.2 - o.inset : o.d / 2 + 0.2
      pos.setXYZ(i, Math.sign(pos.getX(i)) * sx, top ? o.h : 0, Math.sign(pos.getZ(i)) * sz)
    }
    g.computeVertexNormals()
    scaleUV(g, 3)
    this.geo(g, o.roof, 0, o.y, 0)
    this.box(o.w + 0.5, 0.2, o.d + 0.5, o.cap, 0, o.y - 0.12, 0)
    this.box(o.w - o.inset * 2 + 0.5, 0.25, o.d - o.inset * 2 + 0.5, M.snow(), 0, o.y + o.h, 0, undefined, 4)
    this.icicles(o.w, 0, o.y - 0.06, o.d / 2 + 0.25, 0)
  }

  /** Flat roof with parapet and cornice. */
  flatRoof(w: number, d: number, y: number, wall: THREE.Material, cornice: THREE.Material, parapet = 0.6) {
    this.box(w + 0.4, 0.3, d + 0.4, cornice, 0, y, 0)
    this.box(w + 0.55, 0.12, d + 0.55, cornice, 0, y + 0.3, 0)
    for (const [bw, bd, x, z] of [[w, 0.25, 0, d / 2 - 0.12], [w, 0.25, 0, -d / 2 + 0.12], [0.25, d, w / 2 - 0.12, 0], [0.25, d, -w / 2 + 0.12, 0]] as const) this.box(bw, parapet, bd, wall, x, y + 0.3, z)
    this.box(w + 0.3, 0.1, d + 0.3, cornice, 0, y + 0.3 + parapet, 0)
    this.box(w - 0.4, 0.2, d - 0.4, M.snow(), 0, y + 0.3, 0, undefined, 4)
    this.box(w + 0.2, 0.12, d + 0.2, M.snow(), 0, y + 0.42 + parapet, 0, undefined, 4)
  }

  /** Row of icicles along local x, centred at (x, y, z). */
  icicles(len: number, x: number, y: number, z: number, ry: number) {
    const n = Math.max(2, Math.floor(len / 0.32))
    this.at(x, y, z, ry, () => {
      for (let i = 0; i < n; i++) {
        const h = 0.12 + ((i * 7919) % 13) / 40
        this.geo(new THREE.ConeGeometry(0.04, h, 5), M.ice(), -len / 2 + (i + 0.5) * (len / n), -h / 2, 0, [Math.PI, 0, 0])
      }
    })
  }

  chimney(x: number, z: number, base: number, top: number, material = M.brick(10, 40, 34), w = 0.7, d = 0.6) {
    this.box(w, top - base, d, material, x, base, z)
    this.box(w + 0.16, 0.16, d + 0.16, M.stone(30, 6, 50), x, top, z)
    this.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 8), M.brick(12, 35, 30), x - w * 0.18, top + 0.3, z)
    this.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), M.brick(12, 35, 30), x + w * 0.18, top + 0.27, z)
    this.geo(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.snow(), x, top + 0.14, z, [0, 0, 0], [w * 0.9, 0.35, d * 0.9])
    this.smoke.push(this.world(x, top + 0.5, z))
  }

  /** Rectangular or arched window with frame, mullions, sill (+snow) and optional shutters / flower box. */
  window(x: number, y: number, w: number, h: number, o: { frame: THREE.Material; arch?: boolean; round?: boolean; shutters?: THREE.Material; box?: boolean; panes?: [number, number]; lintel?: THREE.Material; sill?: boolean } ) {
    const out = 0.02
    if (o.round) {
      this.geo(new THREE.CircleGeometry(w / 2, 20), this.glass, x, y, out + 0.01)
      this.geo(new THREE.TorusGeometry(w / 2, 0.07, 6, 22), o.frame, x, y, out + 0.04)
      this.box(0.05, w, 0.04, o.frame, x, y - w / 2, out + 0.03); this.box(w, 0.05, 0.04, o.frame, x, y - 0.025, out + 0.03)
      return
    }
    if (o.arch) {
      const s = new THREE.Shape()
      s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0)
      this.at(x, y, out, 0, () => {
        this.geo(new THREE.ShapeGeometry(s, 16), this.glass, 0, 0, 0.01)
        const ring = new THREE.Shape(); const R = w / 2 + 0.09
        ring.moveTo(-R, -0.06); ring.lineTo(R, -0.06); ring.lineTo(R, h - w / 2); ring.absarc(0, h - w / 2, R, 0, Math.PI, false); ring.lineTo(-R, -0.06)
        ring.holes.push(new THREE.Path(s.getPoints(16)))
        this.shape(ring, 0.07, o.frame)
        this.box(0.05, h - 0.05, 0.05, o.frame, 0, 0, 0.04)
        this.box(w, 0.05, 0.05, o.frame, 0, h - w / 2 - 0.02, 0.04)
        if (o.lintel) this.geo(new THREE.TorusGeometry(R + 0.04, 0.08, 5, 18, Math.PI), o.lintel, 0, h - w / 2, 0.02)
      })
    } else {
      this.geo(new THREE.PlaneGeometry(w, h), this.glass, x, y + h / 2, out + 0.01)
      const f = 0.08
      this.box(w + f * 2, f, 0.08, o.frame, x, y + h, out); this.box(w + f * 2, f, 0.08, o.frame, x, y - f, out)
      this.box(f, h, 0.08, o.frame, x - w / 2 - f / 2, y, out); this.box(f, h, 0.08, o.frame, x + w / 2 + f / 2, y, out)
      const [cols, rows] = o.panes ?? [2, 2]
      for (let c = 1; c < cols; c++) this.box(0.04, h, 0.05, o.frame, x - w / 2 + (c * w) / cols, y, out + 0.01)
      for (let r = 1; r < rows; r++) this.box(w, 0.04, 0.05, o.frame, x, y + (r * h) / rows - 0.02, out + 0.01)
      if (o.lintel) this.box(w + 0.4, 0.18, 0.12, o.lintel, x, y + h + f, out)
    }
    if (o.sill !== false) {
      this.box(w + 0.3, 0.08, 0.22, o.frame, x, y - 0.14, out + 0.08)
      this.box(w + 0.22, 0.06, 0.18, M.snow(), x, y - 0.06, out + 0.09, undefined, 4)
    }
    if (o.shutters) for (const s of [-1, 1]) {
      this.box(w / 2 + 0.02, h + 0.04, 0.05, o.shutters, x + s * (w * 0.75 + 0.12), y - 0.02, out + 0.02)
      for (let k = 1; k < 5; k++) this.box(w / 2 - 0.06, 0.025, 0.03, M.paint('#000000', 0.9), x + s * (w * 0.75 + 0.12), y + (k * h) / 5, out + 0.05)
    }
    if (o.box) {
      this.box(w + 0.2, 0.22, 0.26, M.planks('#6b4426'), x, y - 0.4, out + 0.16)
      for (let k = 0; k < 5; k++) this.geo(new THREE.IcosahedronGeometry(0.13, 0), M.green(), x - w / 2 + (k + 0.5) * (w / 5), y - 0.12, out + 0.18)
      for (let k = 0; k < 4; k++) this.geo(new THREE.SphereGeometry(0.04, 6, 4), M.berry(), x - w / 2 + 0.2 + k * (w / 4), y - 0.05, out + 0.28)
    }
  }

  /** Door with frame, panels, transom glow, steps and an optional wreath (kept separate for highlighting). */
  door(x: number, w: number, h: number, o: { color: string; frame: THREE.Material; arch?: boolean; steps?: number; wreath?: boolean; lanterns?: boolean; transom?: boolean }) {
    const out = 0.02
    const steps = o.steps ?? 1
    const y0 = steps * 0.16
    for (let s = 0; s < steps; s++) {
      this.box(w + 0.8 - s * 0.2, 0.16, 0.5 - s * 0.14 + 0.3, M.stone(30, 5, 66), x, s * 0.16, out + 0.3 - s * 0.07)
      this.box(w + 0.7 - s * 0.2, 0.05, 0.3, M.snow(), x - 0.15, (s + 1) * 0.16, out + 0.38 - s * 0.07, undefined, 4)
    }
    const panel = M.paint(o.color, 0.55)
    if (o.arch) {
      const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0)
      this.at(x, y0, out, 0, () => {
        this.geo(new THREE.ShapeGeometry(s, 16), panel, 0, 0, 0.01)
        const R = w / 2 + 0.12, ring = new THREE.Shape()
        ring.moveTo(-R, 0); ring.lineTo(R, 0); ring.lineTo(R, h - w / 2); ring.absarc(0, h - w / 2, R, 0, Math.PI, false); ring.lineTo(-R, 0)
        ring.holes.push(new THREE.Path(s.getPoints(16)))
        this.shape(ring, 0.1, o.frame)
        this.geo(new THREE.CircleGeometry(w / 2 - 0.08, 16, 0, Math.PI), this.glass, 0, h - w / 2, 0.02)
      })
    } else {
      this.box(w, h, 0.04, panel, x, y0, out)
      for (const py of [0.25, 0.55]) for (const px of [-w / 4, w / 4]) this.box(w / 2 - 0.16, h * 0.24, 0.03, panel, x + px, y0 + h * py, out + 0.03)
      this.box(w + 0.24, 0.14, 0.1, o.frame, x, y0 + h, out); this.box(0.12, h, 0.1, o.frame, x - w / 2 - 0.06, y0, out); this.box(0.12, h, 0.1, o.frame, x + w / 2 + 0.06, y0, out)
      if (o.transom !== false) { this.geo(new THREE.CircleGeometry(w / 2, 16, 0, Math.PI), this.glass, x, y0 + h + 0.14, out + 0.01); this.geo(new THREE.TorusGeometry(w / 2, 0.05, 5, 16, Math.PI), o.frame, x, y0 + h + 0.14, out + 0.03) }
    }
    this.geo(new THREE.SphereGeometry(0.045, 8, 6), M.gold(), x + w * 0.32, y0 + h * 0.45, out + 0.08)
    this.doorAt = this.world(x, y0, out + 0.6)
    if (o.wreath !== false) this.wreathAt = this.world(x, y0 + h * 0.68, out + 0.1)
    if (o.lanterns) for (const s of [-1, 1]) this.lantern(x + s * (w / 2 + 0.45), y0 + h * 0.62, out + 0.14)
  }

  /** Wall lantern: bracket, glass box, cap; registers a glow position. */
  lantern(x: number, y: number, z: number, scale = 1) {
    const k = scale
    this.box(0.06 * k, 0.06 * k, 0.22 * k, M.metal('#1d1d1d'), x, y + 0.36 * k, z)
    this.box(0.24 * k, 0.32 * k, 0.24 * k, M.lampGlass(), x, y, z + 0.12 * k)
    this.geo(new THREE.ConeGeometry(0.2 * k, 0.16 * k, 4), M.metal('#1d1d1d'), x, y + 0.4 * k, z + 0.12 * k, [0, Math.PI / 4, 0])
    this.box(0.28 * k, 0.04 * k, 0.28 * k, M.metal('#1d1d1d'), x, y - 0.02 * k, z + 0.12 * k)
    this.lights.push(this.world(x, y + 0.16 * k, z + 0.14 * k))
  }

  /** Storefront: a big display window on a panelled base, with mullions and a fascia board. */
  storefront(x: number, w: number, h: number, o: { frame: THREE.Material; base: THREE.Material; panes?: number; y?: number }) {
    const y = o.y ?? 0.6, out = 0.03
    this.box(w + 0.2, y, 0.16, o.base, x, 0, out + 0.04)
    this.geo(new THREE.PlaneGeometry(w, h), this.glass, x, y + h / 2, out + 0.02)
    const n = o.panes ?? 3
    for (let i = 0; i <= n; i++) this.box(0.09, h, 0.1, o.frame, x - w / 2 + (i * w) / n, y, out + 0.03)
    this.box(w + 0.2, 0.1, 0.12, o.frame, x, y + h, out + 0.03)
    this.box(w, 0.06, 0.1, o.frame, x, y + h * 0.78, out + 0.03)
    this.box(w + 0.3, 0.1, 0.3, o.frame, x, y - 0.04, out + 0.12)
    this.box(w + 0.2, 0.06, 0.24, M.snow(), x, y + 0.04, out + 0.14, undefined, 4)
  }

  /** Striped canvas awning sloping out from the wall, with a scalloped valance. */
  awning(x: number, y: number, w: number, depth: number, a: string, b: string) {
    const tex = T.stripes(a, b, Math.max(6, Math.round(w * 2.4)))
    const cloth = M.fabric(tex, `${a}${b}${Math.round(w * 2.4)}`)
    const ang = 0.5
    this.box(w, 0.05, depth, cloth, x, y - (Math.sin(ang) * depth) / 2, depth / 2 * Math.cos(ang) + 0.05, [ang, 0, 0], w)
    const n = Math.round(w / 0.4)
    for (let i = 0; i < n; i++) this.geo(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12, 1, false, 0, Math.PI), M.paint(i % 2 ? b : a, 0.9), x - w / 2 + (i + 0.5) * (w / n), y - Math.sin(ang) * depth - 0.02, Math.cos(ang) * depth + 0.06, [Math.PI / 2, 0, 0], [1, 1, 1.3])
    this.box(w - 0.1, 0.06, depth * 0.8, M.snow(), x, y - (Math.sin(ang) * depth) / 2 + 0.06, (depth / 2) * Math.cos(ang) + 0.02, [ang, 0, 0], 4)
  }

  /** Painted fascia sign carrying the client's name (a separate mesh: unique texture). */
  sign(text: string, x: number, y: number, w: number, h: number, board: string, ink?: string) {
    const tex = T.signTexture(text, board, ink, 512, Math.round((512 * h) / w))
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18 }))
    m.position.set(x, y, 0.09)
    this.addMesh(m)
    this.box(w + 0.12, h + 0.12, 0.06, M.paint('#2a1a0e'), x, y - h / 2 - 0.06, 0.05)
    this.box(w + 0.1, 0.06, 0.12, M.snow(), x, y + h / 2 + 0.02, 0.08, undefined, 4)
  }

  /** Projecting blade sign on an iron bracket (round or square board) with a small prop on it. */
  bladeSign(x: number, y: number, color: string, round = true) {
    this.box(0.06, 0.06, 1.0, M.metal('#1d1d1d'), x, y + 0.5, 0.5)
    this.geo(new THREE.TorusGeometry(0.22, 0.02, 4, 12, Math.PI / 2), M.metal('#1d1d1d'), x, y + 0.3, 0.2, [0, Math.PI / 2, 0])
    if (round) this.geo(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 24), M.paint(color, 0.5), x, y, 0.75, [0, 0, Math.PI / 2])
    else this.box(0.06, 0.7, 0.7, M.paint(color, 0.5), x, y - 0.35, 0.75)
    this.geo(new THREE.TorusGeometry(0.42, 0.035, 6, 24), M.gold(), x, y, 0.75, [0, Math.PI / 2, 0])
  }

  /** Dormer on a roof slope: small box + gable, glowing window. Coordinates in building space. */
  dormer(x: number, y: number, z: number, roof: THREE.Material, wall: THREE.Material, frame: THREE.Material, w = 1.1, ry = 0) {
    this.at(x, y, z, ry, () => {
      this.box(w, 1.0, 1.3, wall, 0, 0, -0.4)
      this.window(0, 0.2, w * 0.5, 0.6, { frame, panes: [2, 2], sill: false })
      this.gableRoof({ w, d: 1.4, y: 1.0, rise: 0.55, axis: 'z', roof, gable: wall, over: 0.15, icicles: false })
    })
  }

  /** Swag garland across a facade with coloured bulbs. */
  garland(x0: number, x1: number, y: number, z: number, swags = 3, sag = 0.35, colors = ['#ff4b4b', '#ffd34d', '#5fc8ff', '#62e07a']) {
    const pts: THREE.Vector3[] = []
    const n = swags * 10
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, ph = (t * swags) % 1; pts.push(v3(x, y - Math.sin(ph * Math.PI) * sag, z)) }
    const curve = new THREE.CatmullRomCurve3(pts)
    this.geo(new THREE.TubeGeometry(curve, n * 2, 0.09, 6, false), M.green())
    for (let i = 0; i <= swags; i++) { const p = v3(x0 + ((x1 - x0) * i) / swags, y, z); this.geo(new THREE.SphereGeometry(0.11, 8, 6), M.berry(), p.x, p.y + 0.03, p.z + 0.05) }
    for (let i = 1; i < n; i += 2) { const p = pts[i]; this.bulbs.push({ p: this.world(p.x, p.y - 0.08, p.z + 0.06), c: colors[(i >> 1) % colors.length] }) }
  }

  /** String of bulbs along a straight line (eaves). */
  lightString(a: THREE.Vector3, b: THREE.Vector3, n: number, colors = ['#ffd27a', '#ffd27a', '#ff5b5b', '#7fd0ff', '#ffe28a']) {
    for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); p.y -= Math.sin((i / n) * Math.PI * Math.max(1, Math.round(n / 6))) * 0.04; this.bulbs.push({ p: this.world(p.x, p.y, p.z), c: colors[i % colors.length] }) }
  }

  /** Front porch / portico with columns, shed roof (with snow) and railings. */
  porch(w: number, depth: number, h: number, o: { floor: THREE.Material; column: THREE.Material; roof: THREE.Material; rail?: THREE.Material; pediment?: THREE.Material; gap?: number }) {
    this.box(w, 0.3, depth, o.floor, 0, 0, depth / 2)
    this.box(w - 0.1, 0.05, depth - 0.1, M.snow(), 0, 0.3, depth / 2 + 0.02, undefined, 4)
    const cols = Math.max(2, Math.round(w / 2.2) + 1)
    for (let i = 0; i < cols; i++) {
      const x = -w / 2 + 0.25 + (i * (w - 0.5)) / (cols - 1)
      this.geo(new THREE.CylinderGeometry(0.12, 0.14, h, 12), o.column, x, 0.3 + h / 2, depth - 0.25)
      this.box(0.36, 0.14, 0.36, o.column, x, 0.3, depth - 0.25)
      this.box(0.36, 0.14, 0.36, o.column, x, 0.3 + h - 0.14, depth - 0.25)
    }
    if (o.pediment) {
      this.box(w + 0.3, 0.3, depth + 0.2, o.pediment, 0, 0.3 + h, depth / 2)
      const tri = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.2, 0), new THREE.Vector2(w / 2 + 0.2, 0), new THREE.Vector2(0, 1.0)])
      this.at(0, 0.6 + h, depth + 0.02, 0, () => this.shape(tri, 0.12, o.pediment!))
      this.gableRoof({ w: w + 0.3, d: depth + 0.4, y: 0.6 + h, rise: 1.0, axis: 'z', roof: o.roof, gable: o.pediment, over: 0.12 })
    } else {
      this.box(w + 0.4, 0.2, depth + 0.3, o.roof, 0, 0.3 + h, depth / 2 + 0.05, [0.12, 0, 0])
      this.box(w + 0.2, 0.18, depth + 0.1, M.snow(), 0, 0.5 + h, depth / 2 + 0.02, [0.12, 0, 0], 4)
      this.icicles(w, 0, 0.3 + h - 0.05, depth + 0.15, 0)
    }
    if (o.rail) {
      const gap = o.gap ?? 1.4
      for (const side of [-1, 1]) {
        const x0 = side * (gap / 2), x1 = side * (w / 2 - 0.2)
        const len = Math.abs(x1 - x0), cx = (x0 + x1) / 2
        this.box(len, 0.07, 0.08, o.rail, cx, 0.95, depth - 0.25)
        this.box(len, 0.05, 0.12, M.snow(), cx, 1.02, depth - 0.25, undefined, 4)
        for (let k = 0; k <= len / 0.22; k++) this.box(0.04, 0.6, 0.04, o.rail, x0 + side * k * 0.22, 0.35, depth - 0.25)
      }
    }
  }

  /** Round turret with a conical roof and finial. */
  turret(x: number, z: number, r: number, h: number, wall: THREE.Material, roof: THREE.Material, frame: THREE.Material, y0 = 0) {
    const cyl = new THREE.CylinderGeometry(r, r, h, 20); scaleUV(cyl, 2)
    this.geo(cyl, wall, x, y0 + h / 2, z)
    this.geo(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.16, 20), frame, x, y0 + h, z)
    this.geo(new THREE.ConeGeometry(r + 0.3, r * 2.6, 20), roof, x, y0 + h + r * 1.3 + 0.08, z)
    this.geo(new THREE.ConeGeometry(r + 0.24, r * 1.7, 20, 1, true), M.snow(), x, y0 + h + r * 1.75 + 0.12, z)
    this.geo(new THREE.SphereGeometry(0.09, 8, 6), M.gold(), x, y0 + h + r * 2.6 + 0.12, z)
    this.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), M.gold(), x, y0 + h + r * 2.6 + 0.3, z)
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i - 1) * 0.75
      this.at(x + Math.sin(a) * r, y0 + h * 0.55, z + Math.cos(a) * r, a, () => this.window(0, 0, 0.42, 0.9, { frame, arch: true, sill: false }))
    }
  }

  /** Half-timbering: dark beams laid over a plastered facade (real geometry, so it catches light). */
  timbers(len: number, y0: number, h: number, beam: THREE.Material, n = 4, braces = true) {
    this.box(len, 0.14, 0.07, beam, 0, y0, 0.04); this.box(len, 0.14, 0.07, beam, 0, y0 + h - 0.14, 0.04)
    for (let i = 0; i <= n; i++) this.box(0.14, h, 0.07, beam, -len / 2 + 0.07 + (i * (len - 0.14)) / n, y0, 0.04)
    if (braces) for (const s of [-1, 1]) {
      const bx = s * (len / 2 - (len / n) / 2 - 0.07)
      const ang = Math.atan2(h - 0.3, len / n - 0.2)
      this.box(Math.hypot(h - 0.3, len / n - 0.2), 0.11, 0.06, beam, bx, y0 + 0.15 + (h - 0.3) / 2 - 0.055, 0.04, [0, 0, s * ang])
    }
  }

  /** Small snow drifts along the base of a facade. */
  drifts(len: number, n = 3) {
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + ((i + 0.5) * len) / n + (((i * 37) % 7) - 3) * 0.08
      this.geo(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.snow(), x, 0, 0.15, [0, 0, 0], [1.4, 0.45, 0.6])
    }
  }
}
