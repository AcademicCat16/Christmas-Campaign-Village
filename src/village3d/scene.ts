/**
 * The village environment: a round snowy diorama on a wooden base, cobbled plaza and paths, snow hills with a
 * sledding slope, a frozen pond, an evergreen forest (instanced, gently swaying), lamps, fences, benches, a
 * snowman, decorative background cottages and a chapel, the sky dome, falling snow and chimney smoke.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Kit, M } from './kit.ts'
import * as T from './textures.ts'

export const WORLD_R = 34
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const HILL = { x: Math.sin(0.75) * 25, z: Math.cos(0.75) * 25, r: 7.5, h: 3.6 }
export const POND = { x: Math.sin(-0.85) * 22, z: Math.cos(-0.85) * 22, rx: 4.6, rz: 3.2 }

/** Ground height: flat village, rolling hills at the rim, a sledding hill front-right. */
export function groundY(x: number, z: number): number {
  const r = Math.hypot(x, z), a = Math.atan2(x, z)
  const rim = smooth(25, 31, r) * (1.4 + 0.9 * Math.sin(a * 3 + 1) + 0.5 * Math.sin(a * 7)) * (1 - smooth(32.6, 34, r))
  const dh = Math.hypot(x - HILL.x, z - HILL.z)
  const hill = HILL.h * Math.exp(-(dh * dh) / (2 * (HILL.r / 2) ** 2))
  return Math.max(0, rim) + hill
}

// --------------------------------------------------------------------- shaders (snow, smoke, sky)
const pointsVert = /* glsl */`
  attribute float size; attribute float alpha; varying float vA; uniform float uScale;
  void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`
const pointsFrag = /* glsl */`
  uniform sampler2D map; uniform vec3 color; varying float vA;
  void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`

export function makeSnow(count: number) {
  const pos = new Float32Array(count * 3), size = new Float32Array(count), alpha = new Float32Array(count), speed = new Float32Array(count), phase = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const layer = i % 3
    const r = Math.sqrt(Math.random()) * 52, a = Math.random() * Math.PI * 2
    pos.set([Math.cos(a) * r, Math.random() * 34, Math.sin(a) * r], i * 3)
    size[i] = [0.22, 0.38, 0.6][layer] * (0.7 + Math.random() * 0.6)
    alpha[i] = [0.55, 0.75, 0.9][layer]
    speed[i] = [0.9, 1.4, 2.1][layer] * (0.8 + Math.random() * 0.4)
    phase[i] = Math.random() * 10
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1))
  const m = new THREE.ShaderMaterial({ vertexShader: pointsVert, fragmentShader: pointsFrag, transparent: true, depthWrite: false, uniforms: { map: { value: T.puff() }, color: { value: new THREE.Color('#ffffff') }, uScale: { value: 600 } } })
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5
  const base = pos.slice()
  return {
    points: pts, material: m,
    update(t: number) {
      const p = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < count; i++) {
        let y = base[i * 3 + 1] - t * speed[i]
        y = ((y % 34) + 34) % 34
        p.setXYZ(i, base[i * 3] + Math.sin(t * 0.5 + phase[i]) * 0.8, y, base[i * 3 + 2] + Math.cos(t * 0.4 + phase[i]) * 0.6)
      }
      p.needsUpdate = true
    },
  }
}

export function makeSmoke(sources: THREE.Vector3[], perSource: number) {
  const n = sources.length * perSource
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1))
  const m = new THREE.ShaderMaterial({ vertexShader: pointsVert, fragmentShader: pointsFrag, transparent: true, depthWrite: false, uniforms: { map: { value: T.puff() }, color: { value: new THREE.Color('#d9dfea') }, uScale: { value: 600 } } })
  const pts = new THREE.Points(g, m); pts.frustumCulled = false
  return {
    points: pts, material: m,
    update(t: number) {
      for (let s = 0; s < sources.length; s++) for (let k = 0; k < perSource; k++) {
        const i = s * perSource + k, life = ((t * 0.22 + k / perSource + s * 0.37) % 1)
        const src = sources[s]
        pos[i * 3] = src.x + Math.sin(life * 4 + s) * 0.3 + life * 1.4; pos[i * 3 + 1] = src.y + life * 4.2; pos[i * 3 + 2] = src.z + Math.cos(life * 3 + s) * 0.3
        size[i] = 0.9 + life * 3.2; alpha[i] = 0.42 * (1 - life) * Math.min(1, life * 6)
      }
      g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true
    },
  }
}

export function skyDome(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#0d1836') }, mid: { value: new THREE.Color('#2a3f73') }, bottom: { value: new THREE.Color('#5d6fa3') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){ float y = vP.y; vec3 c = y > 0.15 ? mix(mid, top, smoothstep(0.15, 0.8, y)) : mix(bottom, mid, smoothstep(-0.2, 0.15, y));
        vec3 q = floor(vP * 260.0); float s = step(0.9975, h(q)) * smoothstep(0.1, 0.5, y); c += s * 0.9;
        gl_FragColor = vec4(c, 1.0); }`,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), m)
}

// --------------------------------------------------------------------- ground + base
export function ground(): THREE.Group {
  const grp = new THREE.Group()
  const g = new THREE.RingGeometry(0.01, WORLD_R, 160, 60)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, groundY(x, z)); uv.setXY(i, x / 8, z / 8) }
  g.computeVertexNormals()
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f3f6fc', map: T.snow(), bumpMap: T.snowBump(), bumpScale: 0.8, roughness: 0.95 })
  const mesh = new THREE.Mesh(g, snowMat); mesh.receiveShadow = true; mesh.name = 'ground'
  grp.add(mesh)
  // wooden diorama base with a gold trim
  const wood = new THREE.MeshStandardMaterial({ color: '#5a341d', map: T.planks(), roughness: 0.6 })
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(WORLD_R + 0.4, WORLD_R + 1.2, 3.2, 96, 1, true), wood)
  rim.position.y = -1.55; grp.add(rim)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(WORLD_R + 0.42, 0.22, 8, 120), M.gold()); lip.rotation.x = Math.PI / 2; lip.position.y = 0.02; grp.add(lip)
  const lip2 = new THREE.Mesh(new THREE.TorusGeometry(WORLD_R + 1.22, 0.18, 8, 120), M.gold()); lip2.rotation.x = Math.PI / 2; lip2.position.y = -3.1; grp.add(lip2)
  const snowLip = new THREE.Mesh(new THREE.TorusGeometry(WORLD_R + 0.1, 0.45, 8, 120), snowMat); snowLip.rotation.x = Math.PI / 2; snowLip.scale.z = 0.5; snowLip.position.y = 0.05; grp.add(snowLip)
  return grp
}

/** Cobbled ribbon along a polyline (used for paths), draped on the ground. */
function ribbon(points: THREE.Vector2[], width: number): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(points)
  const n = Math.max(8, Math.round(curve.getLength() * 1.5))
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  let dist = 0, prev = curve.getPoint(0)
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = curve.getPoint(t), tan = curve.getTangent(t)
    dist += c.distanceTo(prev); prev = c
    const nx = -tan.y, nz = tan.x
    for (const s of [-1, 1]) {
      const x = c.x + nx * s * width / 2, z = c.y + nz * s * width / 2
      pos.push(x, groundY(x, z) + 0.04, z); uv.push((s + 1) * width / 8, dist / 4)
    }
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function plazaAndPaths(doors: THREE.Vector3[]): THREE.Group {
  const grp = new THREE.Group()
  const cob = new THREE.MeshStandardMaterial({ map: T.cobbles(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const disc = new THREE.CircleGeometry(9.2, 64); disc.rotateX(-Math.PI / 2)
  const uv = disc.attributes.uv as THREE.BufferAttribute, p = disc.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 4, p.getZ(i) / 4)
  const plaza = new THREE.Mesh(disc, cob); plaza.position.y = 0.03; plaza.receiveShadow = true; grp.add(plaza)
  const border = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.16, 6, 80), M.stone(30, 6, 66)); border.rotation.x = Math.PI / 2; border.position.y = 0.04; grp.add(border)
  for (const d of doors) {
    const dir = new THREE.Vector2(d.x, d.z).normalize()
    const a = dir.clone().multiplyScalar(8.6), b = new THREE.Vector2(d.x, d.z)
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector2(-dir.y, dir.x).multiplyScalar(0.6))
    const m = new THREE.Mesh(ribbon([a, mid, b], 2.0), cob); m.receiveShadow = true; grp.add(m)
  }
  // the winding entrance path from the front rim, plus a branch to the sledding hill and the pond
  const entry = [new THREE.Vector2(0, 33.5), new THREE.Vector2(3.5, 27), new THREE.Vector2(-2.5, 20), new THREE.Vector2(1.5, 14), new THREE.Vector2(0, 8.8)]
  grp.add(new THREE.Mesh(ribbon(entry, 2.6), cob))
  grp.add(new THREE.Mesh(ribbon([new THREE.Vector2(-2.2, 20.5), new THREE.Vector2(-7, 19.5), new THREE.Vector2(POND.x + 3.5, POND.z + 1.5)], 1.6), cob))
  grp.children.forEach((c) => { c.receiveShadow = true })
  return grp
}

export function pond(): THREE.Group {
  const g = new THREE.Group()
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#bfe0f5', roughness: 0.08, metalness: 0.25, envMapIntensity: 1 }))
  ice.rotation.x = -Math.PI / 2; ice.scale.set(POND.rx, POND.rz, 1); ice.position.set(POND.x, groundY(POND.x, POND.z) + 0.06, POND.z); ice.receiveShadow = true
  g.add(ice)
  const bank = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 48), M.snow()); bank.rotation.x = Math.PI / 2; bank.scale.set(POND.rx, POND.rz, 3); bank.position.copy(ice.position); g.add(bank)
  return g
}

// --------------------------------------------------------------------- forest (instanced, swaying)
function conifer(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, c: string) => {
    const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv')
    const col = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3)
    for (let i = 0; i < a.length; i += 3) { const k = 0.85 + ((i * 7) % 13) / 60; a[i] = col.r * k; a[i + 1] = col.g * k; a[i + 2] = col.b * k }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(n)
  }
  add(new THREE.CylinderGeometry(0.18, 0.25, 1.2, 6).translate(0, 0.6, 0), '#4a2f1c')
  for (let i = 0; i < 4; i++) {
    const r = 1.9 - i * 0.42, h = 2.1 - i * 0.25, y = 0.9 + i * 1.2
    const c = new THREE.ConeGeometry(r, h, 9, 1, true)
    const p = c.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const a = Math.atan2(p.getZ(k), p.getX(k)); const f = 1 + 0.12 * Math.sin(a * 5 + i); p.setXYZ(k, p.getX(k) * f, p.getY(k) - 0.12 * Math.abs(Math.sin(a * 5 + i)), p.getZ(k) * f) }
    c.computeVertexNormals()
    add(c.translate(0, y + h / 2, 0), '#1f4a30')
    add(new THREE.ConeGeometry(r * 0.72, h * 0.5, 9, 1, true).translate(0, y + h * 0.78, 0), '#f3f7ff')
  }
  return mergeAll(parts)
}
const mergeAll = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!

export function forest(count: number, avoid: { x: number; z: number; r: number }[], sway: { value: number }): THREE.InstancedMesh {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = sway
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float k = max(0.0, position.y - 1.0) * 0.018;
      transformed.x += sin(uTime * 0.9 + wp.x * 0.3 + wp.z * 0.2) * k;
      transformed.z += cos(uTime * 0.7 + wp.z * 0.3) * k * 0.6;`)
  }
  const im = new THREE.InstancedMesh(conifer(), mat, count)
  const m4 = new THREE.Matrix4()
  let placed = 0, tries = 0
  const rnd = (() => { let s = 4242; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
  while (placed < count && tries < count * 40) {
    tries++
    const outer = placed < count * 0.85
    const r = outer ? 26.5 + rnd() * 7 : 18 + rnd() * 9, a = rnd() * Math.PI * 2
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    if (r > WORLD_R - 0.8) continue
    if (avoid.some((o) => Math.hypot(x - o.x, z - o.z) < o.r)) continue
    // keep the front-centre view and the entrance path open
    if (z > 7 && Math.abs(x) < 9 + (z - 7) * 0.55) continue
    // trees in the front sector stand nearest the camera: keep them small and sparse
    const front = Math.abs(a - Math.PI * 2 * Math.round(a / (Math.PI * 2))) < 1.0
    if (front && rnd() < 0.45) continue
    const s = (front ? 0.55 + rnd() * 0.4 : 0.7 + rnd() * 0.75 + (outer ? 0.2 : 0))
    m4.compose(new THREE.Vector3(x, groundY(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s, s * (0.9 + rnd() * 0.3), s))
    im.setMatrixAt(placed++, m4)
  }
  im.count = placed
  im.castShadow = true; im.receiveShadow = true
  return im
}

// --------------------------------------------------------------------- street furniture, fences, background houses
export function furniture(quality: 'high' | 'low'): { group: THREE.Group; glows: THREE.Vector3[]; smoke: THREE.Vector3[]; lampLights: THREE.Vector3[] } {
  const k = new Kit()
  const iron = M.metal('#1c1f24')
  const lamp = (x: number, z: number) => {
    const y = groundY(x, z)
    k.at(x, y, z, 0, () => {
      k.geo(new THREE.CylinderGeometry(0.22, 0.3, 0.35, 10), iron, 0, 0.17, 0)
      k.geo(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 8), iron, 0, 1.9, 0)
      k.geo(new THREE.CylinderGeometry(0.16, 0.24, 0.5, 6, 1, true), M.lampGlass(), 0, 3.75, 0)
      k.geo(new THREE.ConeGeometry(0.34, 0.36, 6), iron, 0, 4.15, 0)
      k.geo(new THREE.SphereGeometry(0.06, 6, 4), M.gold(), 0, 4.38, 0)
      k.geo(new THREE.ConeGeometry(0.3, 0.16, 6), M.snow(), 0, 4.28, 0)
      k.geo(new THREE.TorusGeometry(0.2, 0.06, 6, 12), M.green(), 0, 3.0, 0, [Math.PI / 2, 0, 0])
      k.geo(new THREE.SphereGeometry(0.07, 6, 4), M.berry(), 0, 2.85, 0.2)
    })
    k.lights.push(new THREE.Vector3(x, y + 3.75, z))
  }
  const lampLights: THREE.Vector3[] = []
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; lamp(Math.sin(a) * 9.9, Math.cos(a) * 9.9); if (i % 2 === 0) lampLights.push(new THREE.Vector3(Math.sin(a) * 9.9, 3.6, Math.cos(a) * 9.9)) }
  for (const [x, z] of [[2.6, 28], [-1.4, 22.5], [3.0, 16.5]]) lamp(x, z)
  // benches facing the tree
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    k.at(Math.sin(a) * 7.6, 0.03, Math.cos(a) * 7.6, a + Math.PI, () => {
      k.box(1.8, 0.08, 0.5, M.planks('#7a4a28'), 0, 0.45, 0); k.box(1.8, 0.45, 0.07, M.planks('#7a4a28'), 0, 0.6, -0.24, [-0.15, 0, 0])
      for (const x of [-0.75, 0.75]) { k.box(0.07, 0.46, 0.5, iron, x, 0, 0); k.box(0.07, 0.5, 0.07, iron, x, 0.45, -0.25) }
      k.box(1.7, 0.06, 0.42, M.snow(), 0, 0.53, 0.02, undefined, 4)
    })
  }
  // split-rail fences around the hill and along the rim
  const fence = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0)
      const y0 = groundY(x0, z0), y1 = groundY(x1, z1)
      k.at(x0, y0, z0, 0, () => { k.box(0.14, 1.1, 0.14, M.planks('#6b4426'), 0, 0, 0); k.box(0.2, 0.08, 0.2, M.snow(), 0, 1.1, 0) })
      k.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ang, () => { for (const y of [0.45, 0.85]) k.box(0.07, 0.1, len, M.planks('#7a5030'), 0, y, 0, [-Math.atan2(y1 - y0, len), 0, 0]); k.box(0.1, 0.05, len, M.snow(), 0, 0.95, 0, [-Math.atan2(y1 - y0, len), 0, 0], 4) })
    }
  }
  const arc = (r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [Math.sin(a) * r, Math.cos(a) * r] as [number, number] })
  fence(arc(17.8, 0.32, 1.25, 7))
  fence(arc(30.5, -0.35, -0.12, 2)); fence(arc(30.5, 0.12, 0.35, 2))
  // background cottages + chapel (decorative: smaller, no signs, dimmer windows, no labels)
  const smoke: THREE.Vector3[] = []
  const bg = new THREE.Group()
  const cottages: [number, number, number][] = [[2.6, 27.5, 0], [3.3, 27, 1], [3.75, 28, 2], [-2.45, 27.5, 1], [-1.6, 28.5, 0], [1.25, 29, 2]]
  if (quality === 'low') cottages.length = 4
  for (const [a, r, v] of cottages) {
    const c = new Kit(v, '#d98a3a')
    c.glass.emissiveIntensity = 0.55
    const w = 4 + v * 0.6, d = 3.6, h = 3 + (v % 2) * 1.6
    const walls = [M.plaster('#c9c1b2'), M.clap('#9fa9b8'), M.stone(30, 8, 55)][v]
    c.plinth(w, d); c.walls(w, h, d, walls, 0.2)
    c.gableRoof({ w, d, y: h + 0.2, rise: 1.8, axis: v === 1 ? 'z' : 'x', roof: M.shingle('#545a66'), gable: walls })
    c.chimney(w / 2 - 0.6, -0.5, h, h + 2.4)
    c.face('front', w, d, () => { c.door(0, 0.9, 1.9, { color: '#4a3a30', frame: M.paint('#d8d2c4'), wreath: false }); c.window(-1.3, 1.0, 0.7, 0.9, { frame: M.paint('#d8d2c4') }); c.window(1.3, 1.0, 0.7, 0.9, { frame: M.paint('#d8d2c4') }) })
    const b = c.build('bg-cottage')
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    b.position.set(x, groundY(x, z) - 0.15, z); b.rotation.y = a + Math.PI; b.scale.setScalar(0.72)
    b.updateMatrixWorld(true)
    for (const s of c.smoke) smoke.push(s.clone().applyMatrix4(b.matrixWorld))
    bg.add(b)
  }
  { // chapel with steeple behind the village
    const c = new Kit(0, '#e2a04a'); c.glass.emissiveIntensity = 0.75
    const w = 5, d = 8, h = 4.6, wall = M.clap('#ece6da'), roof = M.shingle('#4a5160')
    c.plinth(w, d); c.walls(w, h, d, wall, 0.2)
    c.gableRoof({ w, d, y: h + 0.2, rise: 2.6, axis: 'z', roof, gable: wall })
    c.at(0, 0, d / 2 - 1.1, 0, () => {
      c.box(2.0, 3.2, 2.0, wall, 0, h + 0.2, 0); c.box(2.3, 0.2, 2.3, M.paint('#d8d2c4'), 0, h + 3.4, 0)
      c.geo(new THREE.ConeGeometry(1.4, 5.2, 4), roof, 0, h + 6.2, 0, [0, Math.PI / 4, 0]); c.geo(new THREE.ConeGeometry(1.0, 3.2, 4, 1, true), M.snow(), 0, h + 5.4, 0, [0, Math.PI / 4, 0])
      c.geo(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), M.gold(), 0, h + 9.2, 0); c.box(0.6, 0.08, 0.08, M.gold(), 0, h + 9.3, 0)
      for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) c.at(0, h + 1.8, 0, r, () => c.window(0, 0, 0.6, 1.0, { frame: M.paint('#d8d2c4'), arch: true, sill: false }))
    })
    c.face('front', w, d, () => c.door(0, 1.2, 2.4, { color: '#6e1b2b', frame: M.paint('#d8d2c4'), arch: true, wreath: false }))
    for (const f of ['left', 'right'] as const) c.face(f, w, d, () => { for (const x of [-2.4, 0, 2.4]) c.window(x, 1.4, 0.7, 1.8, { frame: M.paint('#d8d2c4'), arch: true }) })
    const b = c.build('bg-chapel'); const a = Math.PI, r = 28.5
    b.position.set(Math.sin(a) * r, groundY(0, -r) - 0.15, Math.cos(a) * r); b.rotation.y = a + Math.PI; b.scale.setScalar(0.8)
    bg.add(b)
  }
  // snowman by the entrance path
  const group = k.build('furniture')
  group.add(bg)
  return { group, glows: k.lights, smoke, lampLights }
}
