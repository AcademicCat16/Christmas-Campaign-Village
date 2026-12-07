/**
 * Miniature villagers and animals: walkers in wool coats with tartan scarves and knit hats, children with sleds,
 * carolers, skaters, dogs with wagging tails, reindeer and Santa's sleigh. Each figure is a few merged meshes
 * with vertex colours; movement follows fixed paths that avoid the buildings.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as T from './textures.ts'

type Part = [THREE.BufferGeometry, string]
const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
let scarfMats: THREE.Material[] | null = null
const scarfs = () => (scarfMats ??= [T.tartan('#a5162a', '#1f5a32', '#e8c15a'), T.tartan('#1f4d36', '#a5162a', '#f6eedc'), T.tartan('#13223f', '#b3263a', '#e8eef8'), T.tartan('#c8a23a', '#6e1b2b', '#1f4d36')].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })))

function merge(parts: Part[]): THREE.BufferGeometry {
  const gs = parts.map(([g, c]) => {
    const n = g.index ? g.toNonIndexed() : g
    n.deleteAttribute('uv')
    const col = new THREE.Color(c), arr = new Float32Array(n.attributes.position.count * 3)
    for (let i = 0; i < arr.length; i += 3) { arr[i] = col.r; arr[i + 1] = col.g; arr[i + 2] = col.b }
    n.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return n
  })
  return mergeGeometries(gs)!
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)))
  return g
}
const mesh = (g: THREE.BufferGeometry, m: THREE.Material = vmat) => { const x = new THREE.Mesh(g, m); x.castShadow = true; return x }

const SKIN = ['#f1c7a1', '#d9a27b', '#a8714f', '#7a4b32', '#f5d3b8']
const COATS = ['#a5162a', '#1f4d36', '#13223f', '#6e1b2b', '#8a5a35', '#2f5d8a', '#c8a23a', '#5b2c4f', '#3d4f2a']
const HATS = ['#f6eedc', '#a5162a', '#1f4d36', '#c8a23a', '#13223f', '#e8e2d0']
const HAIR = ['#2b1a10', '#6b3f1f', '#c99a4c', '#1a1a1a', '#8a4a2a']

export interface Figure { root: THREE.Group; legL?: THREE.Object3D; legR?: THREE.Object3D; arm?: THREE.Object3D; tail?: THREE.Object3D }

/** A villager. kind: adult | child | caroler | santa. */
export function person(seed: number, kind: 'adult' | 'child' | 'caroler' | 'santa' = 'adult'): Figure {
  const pick = <T,>(a: T[], k = 0) => a[(seed * 7 + k * 13) % a.length]
  const coat = kind === 'santa' ? '#b3122a' : kind === 'caroler' ? pick(['#6e1b2b', '#13223f', '#1f4d36']) : pick(COATS)
  const skin = pick(SKIN, 1), hat = kind === 'santa' ? '#b3122a' : pick(HATS, 2), hair = pick(HAIR, 3), trouser = pick(['#2a2f3a', '#3b2f2a', '#4a4f5a'], 4)
  const g = new THREE.Group()
  const body: Part[] = [
    [at(new THREE.CylinderGeometry(0.2, 0.3, 0.78, 14), 0, 0.98, 0), coat],
    [at(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.36, 0, 0, 0, 0, 1, 0.5, 1), coat],
    [at(new THREE.SphereGeometry(0.17, 16, 12), 0, 1.56, 0), skin],
    [at(new THREE.SphereGeometry(0.03, 6, 4), -0.06, 1.58, 0.155), '#1d1410'],
    [at(new THREE.SphereGeometry(0.03, 6, 4), 0.06, 1.58, 0.155), '#1d1410'],
    [at(new THREE.SphereGeometry(0.035, 6, 4), -0.1, 1.52, 0.135), '#e88b8b'],
    [at(new THREE.SphereGeometry(0.035, 6, 4), 0.1, 1.52, 0.135), '#e88b8b'],
    [at(new THREE.SphereGeometry(0.175, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), 0, 1.58, -0.02, -0.3), hair],
  ]
  for (const y of [0.85, 1.0, 1.15]) body.push([at(new THREE.SphereGeometry(0.025, 6, 4), 0, y, 0.24 - (y - 0.85) * 0.18), '#e8c15a'])
  if (kind === 'santa') {
    body.push([at(new THREE.ConeGeometry(0.17, 0.42, 14), 0, 1.84, -0.04, -0.35), '#b3122a'], [at(new THREE.TorusGeometry(0.16, 0.05, 6, 16), 0, 1.68, 0, Math.PI / 2), '#ffffff'],
      [at(new THREE.SphereGeometry(0.07, 8, 6), 0, 1.92, -0.2), '#ffffff'], [at(new THREE.SphereGeometry(0.16, 12, 8), 0, 1.44, 0.08, 0, 0, 0, 1, 1.1, 0.7), '#ffffff'],
      [at(new THREE.CylinderGeometry(0.31, 0.31, 0.08, 14), 0, 0.98, 0), '#1a1a1a'], [at(new THREE.BoxGeometry(0.12, 0.1, 0.03), 0, 0.98, 0.3), '#e8c15a'])
  } else if (kind === 'caroler') {
    body.push([at(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 14), 0, 1.82, 0), '#1a1a1a'], [at(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 16), 0, 1.7, 0), '#1a1a1a'],
      [at(new THREE.BoxGeometry(0.26, 0.2, 0.05), 0, 1.18, 0.3, -0.5), '#7a1626'], [at(new THREE.BoxGeometry(0.24, 0.18, 0.06), 0, 1.19, 0.31, -0.5), '#f6eedc'])
  } else {
    body.push([at(new THREE.SphereGeometry(0.185, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.6, 0), hat], [at(new THREE.TorusGeometry(0.17, 0.045, 6, 16), 0, 1.62, 0, Math.PI / 2), hat],
      [at(new THREE.SphereGeometry(0.07, 8, 6), 0, 1.82, 0), '#ffffff'])
  }
  // arms (one separate so it can wave / swing)
  body.push([at(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8), -0.27, 1.1, 0.02, 0, 0, 0.25), coat], [at(new THREE.SphereGeometry(0.07, 8, 6), -0.34, 0.84, 0.03), kind === 'santa' ? '#1a1a1a' : pick(['#a5162a', '#f6eedc', '#1f4d36'], 5)])
  const torso = mesh(merge(body))
  g.add(torso)
  const arm = new THREE.Group(); arm.position.set(0.24, 1.33, 0)
  arm.add(mesh(merge([[at(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8), 0.04, -0.26, 0.02, 0, 0, -0.18), coat], [at(new THREE.SphereGeometry(0.07, 8, 6), 0.09, -0.52, 0.03), kind === 'santa' ? '#1a1a1a' : '#f6eedc']])))
  g.add(arm)
  if (kind !== 'santa') { // tartan scarf
    const sc = scarfs()[seed % 4]
    const ring = mesh(new THREE.TorusGeometry(0.15, 0.06, 6, 14), sc); ring.rotation.x = Math.PI / 2; ring.position.y = 1.4
    const tailM = mesh(new THREE.BoxGeometry(0.1, 0.32, 0.04), sc); tailM.position.set(0.08, 1.22, 0.2); tailM.rotation.z = 0.15
    g.add(ring, tailM)
  }
  const leg = () => { const lg = new THREE.Group(); lg.add(mesh(merge([[at(new THREE.CylinderGeometry(0.075, 0.07, 0.55, 8), 0, -0.3, 0), trouser], [at(new THREE.BoxGeometry(0.15, 0.13, 0.24), 0, -0.6, 0.04), '#2a1a10']]))); lg.position.y = 0.66; return lg }
  const legL = leg(), legR = leg(); legL.position.x = -0.1; legR.position.x = 0.1
  g.add(legL, legR)
  if (kind === 'child') g.scale.setScalar(0.68)
  return { root: g, legL, legR, arm }
}

export function dog(seed: number): Figure {
  const c = ['#b07a3c', '#3a2a20', '#e2c48f', '#f2efe6'][seed % 4], c2 = seed % 4 === 3 ? '#2a2a2a' : '#5a3a1e'
  const g = new THREE.Group()
  const body = mesh(merge([
    [at(new THREE.CapsuleGeometry(0.16, 0.42, 4, 10), 0, 0.42, 0, Math.PI / 2), c],
    [at(new THREE.SphereGeometry(0.15, 12, 10), 0, 0.62, 0.34), c],
    [at(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), 0, 0.58, 0.48, Math.PI / 2), c],
    [at(new THREE.SphereGeometry(0.035, 6, 4), 0, 0.59, 0.57), '#111111'],
    [at(new THREE.SphereGeometry(0.07, 8, 6), -0.1, 0.72, 0.3, 0, 0, 0.6, 0.6, 1.3, 0.5), c2],
    [at(new THREE.SphereGeometry(0.07, 8, 6), 0.1, 0.72, 0.3, 0, 0, -0.6, 0.6, 1.3, 0.5), c2],
    [at(new THREE.TorusGeometry(0.1, 0.025, 5, 12), 0, 0.55, 0.3, Math.PI / 2.4), '#c8102e'],
    ...[-0.1, 0.1].flatMap((x) => [-0.2, 0.22].map((z) => [at(new THREE.CylinderGeometry(0.04, 0.035, 0.3, 6), x, 0.15, z), c] as Part)),
  ]))
  g.add(body)
  const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.36)
  tail.add(mesh(merge([[at(new THREE.CylinderGeometry(0.025, 0.04, 0.26, 6), 0, 0.11, -0.04, -0.6), c]])))
  g.add(tail)
  return { root: g, tail }
}

export function reindeer(leader: boolean): Figure {
  const c = '#8a5a35', l = '#e8dcc0', a = '#d8c7a0'
  const parts: Part[] = [
    [at(new THREE.CapsuleGeometry(0.28, 0.75, 4, 12), 0, 1.05, 0, Math.PI / 2), c],
    [at(new THREE.CylinderGeometry(0.12, 0.17, 0.55, 10), 0, 1.42, 0.5, 0.6), c],
    [at(new THREE.SphereGeometry(0.17, 12, 10), 0, 1.66, 0.7, 0, 0, 0, 1, 0.9, 1.3), c],
    [at(new THREE.SphereGeometry(0.07, 8, 6), 0, 1.6, 0.92), leader ? '#ff2b2b' : '#2a1a10'],
    [at(new THREE.SphereGeometry(0.08, 8, 6), 0, 1.1, -0.58), l],
    [at(new THREE.TorusGeometry(0.2, 0.04, 6, 14), 0, 1.36, 0.42, 1.0), '#a5162a'],
  ]
  for (const x of [-0.14, 0.14]) for (const z of [-0.38, 0.38]) parts.push([at(new THREE.CylinderGeometry(0.06, 0.045, 0.85, 8), x, 0.45, z), c])
  for (const s of [-1, 1]) {
    parts.push([at(new THREE.CylinderGeometry(0.025, 0.035, 0.45, 6), s * 0.12, 1.92, 0.62, -0.3, 0, s * -0.45), a])
    parts.push([at(new THREE.CylinderGeometry(0.02, 0.025, 0.22, 6), s * 0.24, 2.0, 0.72, 0.6, 0, s * -0.9), a])
    parts.push([at(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 6), s * 0.2, 2.12, 0.56, -0.5, 0, s * -0.2), a])
  }
  const g = new THREE.Group(); g.add(mesh(merge(parts)))
  if (leader) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color: '#ff4040', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(0.9); s.position.set(0, 1.6, 0.95); g.add(s) }
  return { root: g }
}

/** Santa's sleigh with four reindeer. */
export function sleighTeam(): { root: THREE.Group; deer: Figure[] } {
  const root = new THREE.Group()
  const shape = new THREE.Shape()
  shape.moveTo(-1.2, 0); shape.lineTo(1.0, 0); shape.quadraticCurveTo(1.6, 0.1, 1.5, 0.9); shape.quadraticCurveTo(1.2, 0.6, 0.9, 0.55); shape.lineTo(-0.6, 0.55); shape.quadraticCurveTo(-1.2, 1.6, -1.6, 1.1); shape.quadraticCurveTo(-1.5, 0.3, -1.2, 0)
  const sg = new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }); sg.translate(0, 0.4, -0.55)
  const body = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: '#b3122a', roughness: 0.4, metalness: 0.2 })); body.rotation.y = -Math.PI / 2; body.castShadow = true
  root.add(body)
  const gold = new THREE.MeshStandardMaterial({ color: '#e6b94c', metalness: 0.9, roughness: 0.3 })
  for (const x of [-0.5, 0.5]) { const run = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.05, 6, 24, Math.PI * 0.55), gold); run.position.set(x, 1.2, 0); run.rotation.set(0, Math.PI / 2, Math.PI * 1.2); root.add(run) }
  const santa = person(3, 'santa'); santa.root.position.set(0, 0.55, -0.3); santa.root.scale.setScalar(0.95); root.add(santa.root)
  santa.arm!.rotation.z = 2.3
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshStandardMaterial({ color: '#7a5532', roughness: 0.95 })); sack.position.set(0, 1.1, -1.05); sack.scale.set(1, 1.2, 1); root.add(sack)
  const deer: Figure[] = []
  for (let i = 0; i < 4; i++) { const d = reindeer(i === 3); d.root.position.set((i % 2 ? 0.55 : -0.55), 0, 2.2 + Math.floor(i / 2) * 1.7); d.root.scale.setScalar(0.85); root.add(d.root); deer.push(d) }
  const reins = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 3.6, 4), gold); reins.rotation.x = Math.PI / 2 - 0.15; reins.position.set(0, 1.3, 1.6); root.add(reins)
  return { root, deer }
}

/** A child's wooden sled. */
export function sled(): THREE.Object3D {
  return mesh(merge([[at(new THREE.BoxGeometry(0.5, 0.06, 1.0), 0, 0.2, 0), '#a5162a'], [at(new THREE.BoxGeometry(0.04, 0.12, 1.1), -0.22, 0.1, 0.02), '#5a3a22'], [at(new THREE.BoxGeometry(0.04, 0.12, 1.1), 0.22, 0.1, 0.02), '#5a3a22'], [at(new THREE.TorusGeometry(0.12, 0.02, 4, 8, Math.PI), 0, 0.14, 0.56, 0, Math.PI / 2, 0), '#5a3a22']]))
}

/** Snowman with coal buttons, carrot nose, top hat and tartan scarf. */
export function snowman(): THREE.Object3D {
  const g = new THREE.Group()
  g.add(mesh(merge([
    [at(new THREE.SphereGeometry(0.62, 16, 12), 0, 0.55, 0), '#f6f9ff'], [at(new THREE.SphereGeometry(0.45, 16, 12), 0, 1.38, 0), '#f6f9ff'], [at(new THREE.SphereGeometry(0.32, 16, 12), 0, 2.0, 0), '#f6f9ff'],
    [at(new THREE.ConeGeometry(0.06, 0.32, 8), 0, 2.0, 0.42, Math.PI / 2), '#f08a24'], [at(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14), 0, 2.45, 0), '#1a1a1a'], [at(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16), 0, 2.27, 0), '#1a1a1a'],
    [at(new THREE.SphereGeometry(0.035, 6, 4), -0.1, 2.08, 0.29), '#111111'], [at(new THREE.SphereGeometry(0.035, 6, 4), 0.1, 2.08, 0.29), '#111111'],
    ...[1.25, 1.45, 1.65].map((y) => [at(new THREE.SphereGeometry(0.045, 6, 4), 0, y, 0.44), '#111111'] as Part),
    [at(new THREE.CylinderGeometry(0.02, 0.025, 0.9, 5), -0.6, 1.5, 0, 0, 0, 1.0), '#5a3a22'], [at(new THREE.CylinderGeometry(0.02, 0.025, 0.9, 5), 0.6, 1.5, 0, 0, 0, -1.0), '#5a3a22'],
  ])))
  const sc = mesh(new THREE.TorusGeometry(0.3, 0.08, 6, 16), scarfs()[0]); sc.rotation.x = Math.PI / 2; sc.position.y = 1.72; g.add(sc)
  return g
}
