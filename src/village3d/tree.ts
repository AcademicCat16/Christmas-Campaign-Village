/** The great Christmas tree: snowy layered branches, ornaments, twinkling lights, gold garlands, a glowing star,
 * a stone planter and wrapped presents. Returned as one group with an update(t) for the lights. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Kit, M } from './kit.ts'
import * as T from './textures.ts'

const rnd = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()

export interface GreatTree { group: THREE.Group; star: THREE.Object3D; update: (t: number) => void; pick: THREE.Object3D; topY: number }

/** One soft tier of branches: a cone with a scalloped, drooping rim; deep greens darker underneath. */
function tier(r: number, h: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, 72, 6, true)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const a = Math.atan2(z, x), t = (h / 2 - y) / h
    const sc = 0.5 + 0.5 * Math.cos(a * 12 + seed)
    const k = 1 + (0.09 * sc + 0.03 * Math.sin(a * 31 + seed * 2)) * t * t
    pos.setXYZ(i, x * k, y - 0.32 * t * t * t * (1 - sc) + 0.05 * Math.sin(a * 5 + seed), z * k)
  }
  g.computeVertexNormals()
  const n = g.toNonIndexed(); n.deleteAttribute('uv')
  const p = n.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const t = (h / 2 - p.getY(i)) / h, k = 0.82 + rnd() * 0.2; col.set([0.012 * k, (0.05 + 0.05 * t) * k, (0.025 + 0.01 * t) * k], i * 3) }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return n
}
/** One bough: a flattened, drooping cone along +x; dark green with snow resting on its upper middle (not the tip). */
function bough(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.62, 1, 10, 4)
  g.translate(0, 0.5, 0)
  g.rotateZ(-Math.PI / 2 - 0.2)
  g.scale(1, 0.5, 1)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setY(i, pos.getY(i) - 0.14 * x * x) }
  g.computeVertexNormals()
  const n = g.toNonIndexed(); n.deleteAttribute('uv')
  const nor = n.attributes.normal as THREE.BufferAttribute, p = n.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const up = nor.getY(i), x = p.getX(i), k = 0.8 + rnd() * 0.3
    if (up > 0.5 && x > 0.12 && x < 0.72 && rnd() < 0.8) { const v = 0.82 + rnd() * 0.15; col.set([v, v, Math.min(1, v + 0.06)], i * 3) }
    else col.set([0.014 * k, (0.055 + 0.07 * x) * k, 0.03 * k], i * 3)
  }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return n
}
/** Snow resting on a tier: a thinner cone over its upper part with a lumpy lower edge. */
function snowCap(r: number, h: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r * 0.8, h * 0.62, 60, 3, true)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), t = (h * 0.31 - y) / (h * 0.62)
    const lump = Math.max(0, Math.sin(a * 12 + seed)) * 0.6 + 0.4 * Math.max(0, Math.sin(a * 7 + seed * 3))
    pos.setXYZ(i, x * 1.045, y + h * 0.17 - t * t * 0.3 * lump, z * 1.045)
  }
  g.computeVertexNormals()
  const n = g.toNonIndexed(); n.deleteAttribute('uv')
  const col = new Float32Array(n.attributes.position.count * 3)
  for (let i = 0; i < col.length; i += 3) { const v = 0.9 + rnd() * 0.08; col[i] = v; col[i + 1] = v; col[i + 2] = Math.min(1, v + 0.05) }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return n
}

export function buildTree(quality: 'high' | 'low'): GreatTree {
  const group = new THREE.Group(); group.name = 'tree'
  const H = 14, base = 0.75
  const y0 = base + 1.9, y1 = H - 0.6
  const rAt = (y: number) => { const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); return 4.3 * (1 - t) ** 1.05 + 0.25 }
  // planter: a low fieldstone ring with a snowy top and an evergreen garland
  const k = new Kit()
  k.geo(new THREE.CylinderGeometry(4.7, 4.95, 0.75, 44), M.stone(28, 8, 52), 0, 0.37, 0)
  k.geo(new THREE.TorusGeometry(4.72, 0.2, 8, 56), M.stone(28, 6, 64), 0, 0.76, 0, [Math.PI / 2, 0, 0])
  k.geo(new THREE.CylinderGeometry(4.6, 4.6, 0.1, 44), M.snow(), 0, 0.78, 0)
  k.geo(new THREE.TorusGeometry(4.98, 0.13, 6, 56), M.green(), 0, 0.5, 0, [Math.PI / 2, 0, 0])
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.geo(new THREE.SphereGeometry(0.11, 8, 6), M.berry(), Math.cos(a) * 5.07, 0.5, Math.sin(a) * 5.07) }
  k.geo(new THREE.CylinderGeometry(0.45, 0.65, 2.4, 12), M.planks('#5a3a22'), 0, base + 1.0, 0)
  // gold garlands spiralling down
  for (const ph of [0, Math.PI]) {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 160; i++) { const t = i / 160, y = y0 + 0.2 + t * (y1 - y0 - 0.9), r = rAt(y) * 0.95 + 0.15, a = ph + t * Math.PI * 2 * 4.5; pts.push(new THREE.Vector3(Math.cos(a) * r, y - 0.15 * Math.sin(t * 64), Math.sin(a) * r)) }
    k.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.05, 5), M.gold())
  }
  group.add(k.build('planter'))

  // layered tiers with snow
  const parts: THREE.BufferGeometry[] = []
  const tiers = quality === 'high' ? 10 : 8
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = y0 + t * (y1 - y0 - 1.2), r = rAt(y) * 0.8 + 0.1, h = 2.6 - t * 1.0
    const g = tier(r, h, i * 1.3); g.translate(0, y + h / 2 - 0.35, 0); parts.push(g)
    const c = snowCap(r, h, i * 1.3); c.translate(0, y + h / 2 - 0.35, 0); parts.push(c)
  }
  const foliage = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }))
  foliage.castShadow = true; foliage.receiveShadow = true
  group.add(foliage)
  const levels = quality === 'high' ? 14 : 10
  const mats: THREE.Matrix4[] = []
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1), y = y0 + 0.2 + t * (y1 - y0 - 0.8), L = rAt(y) * 1.02 + 0.2
    const n = Math.max(6, Math.round(8 + 10 * (1 - t)))
    for (let j = 0; j < n; j++) {
      const yaw = (j / n) * Math.PI * 2 + i * 0.47 + (rnd() - 0.5) * 0.3, sc = L * (0.9 + rnd() * 0.2)
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(0, y, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, (rnd() - 0.5) * 0.14)), new THREE.Vector3(sc, Math.min(1.6, 0.7 + sc * 0.22), Math.min(1.8, 0.8 + sc * 0.25))))
    }
  }
  const boughs = new THREE.InstancedMesh(bough(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), mats.length)
  mats.forEach((m, i) => boughs.setMatrixAt(i, m))
  boughs.castShadow = true; boughs.receiveShadow = true
  group.add(boughs)

  // ornaments
  const ornN = quality === 'high' ? 120 : 70
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 12, 10), new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.65 }), ornN)
  const palette = ['#c8102e', '#e8b33b', '#d9dde6', '#2f6fd6', '#8e1b3a', '#c8102e', '#e8b33b']
  const m4 = new THREE.Matrix4(), col = new THREE.Color()
  for (let i = 0; i < ornN; i++) {
    const y = y0 + 0.3 + rnd() * (y1 - y0 - 1.0), r = rAt(y) * (0.92 + rnd() * 0.1) + 0.1, a = rnd() * Math.PI * 2
    const s = 0.75 + rnd() * 0.6
    m4.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s, s, s))
    orn.setMatrixAt(i, m4); orn.setColorAt(i, col.set(palette[i % palette.length]))
  }
  orn.castShadow = true
  group.add(orn)

  // lights (twinkling)
  const lightN = quality === 'high' ? 300 : 160
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), lightN)
  const lightCols = ['#fff1b8', '#ffd36b', '#ff6b6b', '#7fd3ff', '#fff1b8', '#9dff9d']
  const base0: THREE.Color[] = [], phase: number[] = []
  for (let i = 0; i < lightN; i++) {
    const t = i / lightN, y = y0 + 0.1 + t * (y1 - y0 - 0.4), r = rAt(y) * 0.98 + 0.15, a = t * Math.PI * 2 * 9 + rnd() * 0.4
    m4.makeTranslation(Math.cos(a) * r, y + (rnd() - 0.5) * 0.3, Math.sin(a) * r)
    lights.setMatrixAt(i, m4)
    const c = new THREE.Color(lightCols[i % lightCols.length]).multiplyScalar(2.2)
    base0.push(c); phase.push(rnd() * 20)
    lights.setColorAt(i, c)
  }
  group.add(lights)

  // star
  const starShape = new THREE.Shape()
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1.0; if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
  const sg = new THREE.ExtrudeGeometry(starShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }); sg.center()
  const star = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: '#ffd86b', emissive: '#ffc43a', emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.3, toneMapped: false }))
  star.position.set(0, y1 + 1.0, 0)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color: '#ffe3a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }))
  halo.scale.set(5.5, 5.5, 1); halo.position.copy(star.position)
  group.add(star, halo)

  // presents around the planter
  group.add(presents())

  // an invisible, generous pick volume
  const pick = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5.2, H + 2, 12), new THREE.MeshBasicMaterial({ visible: false }))
  pick.position.y = (H + 2) / 2; pick.name = 'tree-pick'
  group.add(pick)

  const tmpC = new THREE.Color()
  return {
    group, star, pick, topY: H + 2.2,
    update(t: number) {
      star.rotation.y = t * 0.6
      halo.material.opacity = 0.75 + 0.2 * Math.sin(t * 2.2)
      for (let i = 0; i < lightN; i++) {
        const f = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1.2 + (i % 5) * 0.35) + phase[i]))
        lights.setColorAt(i, tmpC.copy(base0[i]).multiplyScalar(f))
      }
      lights.instanceColor!.needsUpdate = true
    },
  }
}

/** Wrapped presents with tartan, stripes, dots and starry papers, gold ribbons and bows. */
export function presents(spots?: { x: number; z: number; s: number; r: number }[]): THREE.Group {
  const papers = [T.tartan('#a5162a', '#1f5a32', '#e8c15a'), T.stripes('#c8102e', '#fbf6ea', 10, true), T.dots('#1f4d36', '#f3d27a'), T.starPaper('#13223f', '#f2cf6b'), T.tartan('#1f4d36', '#a5162a', '#f6eedc'), T.stripes('#e8b33b', '#7a1626', 8, true)]
  const g = new THREE.Group()
  const list = spots ?? Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * Math.PI * 2 + 0.3; return { x: Math.cos(a) * (5.75 + (i % 2) * 0.5), z: Math.sin(a) * (5.75 + (i % 2) * 0.5), s: 0.55 + ((i * 37) % 10) / 22, r: a } })
  list.forEach((p, i) => {
    const s = p.s, h = s * (0.75 + ((i * 13) % 5) / 10)
    const box = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), new THREE.MeshStandardMaterial({ map: papers[i % papers.length], roughness: 0.6 }))
    box.position.set(p.x, h / 2, p.z); box.rotation.y = p.r; box.castShadow = true; box.receiveShadow = true
    const rib = M.gold()
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, h + 0.02, s * 0.16), rib)
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, h + 0.02, s + 0.02), rib)
    box.add(r1, r2)
    for (const a of [0.6, -0.6]) { const bow = new THREE.Mesh(new THREE.TorusGeometry(s * 0.16, s * 0.05, 6, 12), rib); bow.position.set(Math.sin(a) * s * 0.12, h / 2 + s * 0.12, 0); bow.rotation.set(0, Math.PI / 2, a); box.add(bow) }
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(s * 0.9, 0.04, s * 0.9), M.snow()); snowCap.position.y = h / 2 + 0.02; box.add(snowCap)
    g.add(box)
  })
  return g
}
