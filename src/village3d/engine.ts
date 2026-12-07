/**
 * VillageEngine: owns the WebGL renderer, scene, camera, orbit controls, picking, camera-facing HTML labels and the
 * animation loop. The React layer talks to it only through this small API, so the renderer can be replaced
 * without touching evaluation, ranking or data code.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildBuilding, type Built } from './buildings.ts'
import { buildTree, type GreatTree } from './tree.ts'
import { furniture, forest, ground, groundY, makeSmoke, makeSnow, plazaAndPaths, pond, skyDome, HILL, POND } from './scene.ts'
import { dog, person, sled, sleighTeam, snowman, type Figure } from './actors.ts'
import * as T from './textures.ts'

export type BState = 'open' | 'done' | 'own' | 'locked'
export interface GroupSpec { id: string; style: string; name: string; state: BState }
export type Quality = 'high' | 'low'
export interface EngineOptions {
  quality: Quality; auto: boolean; animate: boolean
  onPick: (id: string) => void; onHover: (id: string | null) => void; onQualityDrop?: () => void
}
export interface EngineStats { fps: number; frameMs: number; calls: number; triangles: number; geometries: number; textures: number; quality: Quality; buildMs: number; pixelRatio: number; animating: boolean; target: [number, number, number] }

const FOV = 30
const DEFAULT_POLAR = THREE.MathUtils.degToRad(57)
const MIN_POLAR = THREE.MathUtils.degToRad(18), MAX_POLAR = THREE.MathUtils.degToRad(76)
const TARGET0 = new THREE.Vector3(0, 2.6, -1.5)

function slots(n: number): number[] {
  if (n === 1) return [Math.PI]
  if (n === 2) return [Math.PI + 0.55, Math.PI - 0.55]
  // keep every house clear of the great tree from the default front view
  if (n === 3) return [Math.PI + 1.28, Math.PI + 0.42, Math.PI - 0.86]
  if (n === 4) return [Math.PI + 1.28, Math.PI + 0.44, Math.PI - 0.44, Math.PI - 1.28]
  return Array.from({ length: n }, (_, i) => Math.PI + 1.5 - (3 * i) / (n - 1))
}

interface BEntry { spec: GroupSpec; built: Built; root: THREE.Group; anchor: THREE.Vector3; door: THREE.Vector3; halo: THREE.Mesh; light: THREE.PointLight | null; check: THREE.Sprite; label: HTMLElement | null }

export class VillageEngine {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls
  private container: HTMLElement
  private opts: EngineOptions
  private quality: Quality
  private bld = new Map<string, BEntry>()
  private tree!: GreatTree
  private treeLabel: HTMLElement | null = null
  private treeAnchor = new THREE.Vector3()
  private snow!: ReturnType<typeof makeSnow>
  private smoke!: ReturnType<typeof makeSmoke>
  private sway = { value: 0 }
  private bulbs!: THREE.InstancedMesh
  private bulbBase: THREE.Color[] = []
  private actors: ((t: number, dt: number) => void)[] = []
  private sun!: THREE.DirectionalLight
  private pointLights: THREE.PointLight[] = []
  private clock = new THREE.Timer()
  private time = 0
  private animating: boolean
  private dirty = true
  private hover: string | null = null
  private ray = new THREE.Raycaster()
  private down: { x: number; y: number; t: number } | null = null
  private tween: ((now: number) => boolean) | null = null
  private ro: ResizeObserver
  private fpsSamples: number[] = []
  private lastFrame = 0
  private disposed = false
  private fitDist = 100
  buildMs = 0

  constructor(container: HTMLElement, groups: GroupSpec[], opts: EngineOptions) {
    const t0 = performance.now()
    this.container = container
    this.opts = opts
    this.quality = opts.quality
    this.animating = opts.animate
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, preserveDrawingBuffer: !!navigator.webdriver })
    if (!this.renderer.getContext()) throw new Error('webgl_unavailable')
    const r = this.renderer
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1))
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 1.12
    r.shadowMap.enabled = this.quality === 'high'
    r.shadowMap.type = THREE.PCFShadowMap
    T.setAnisotropy(Math.min(8, r.capabilities.getMaxAnisotropy()))
    r.domElement.className = 'village-canvas'
    r.domElement.setAttribute('aria-hidden', 'true')
    r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost?.() })
    container.appendChild(r.domElement)

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 900)
    this.controls = new OrbitControls(this.camera, r.domElement)
    const c = this.controls
    c.enableDamping = true; c.dampingFactor = 0.09
    c.minPolarAngle = MIN_POLAR; c.maxPolarAngle = MAX_POLAR
    c.minDistance = 18; c.maxDistance = 190
    c.screenSpacePanning = false
    c.rotateSpeed = 0.55; c.zoomSpeed = 0.9; c.panSpeed = 0.8
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    c.addEventListener('change', () => { this.clampTarget(); this.dirty = true })

    this.buildWorld(groups)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(container)
    this.resize()
    this.reset(true)
    this.bindPointer()
    this.buildMs = Math.round(performance.now() - t0)
    r.setAnimationLoop(() => this.frame())
  }

  lost?: () => void

  // ------------------------------------------------------------------ world
  private buildWorld(groups: GroupSpec[]) {
    const s = this.scene, hi = this.quality === 'high'
    s.add(skyDome())
    s.fog = new THREE.FogExp2('#34477a', 0.0048)
    s.add(new THREE.HemisphereLight('#b4c6f0', '#5a4a66', 1.2))
    s.add(new THREE.AmbientLight('#8796c7', 0.35))
    const sun = new THREE.DirectionalLight('#cfdcff', 1.55)
    sun.position.set(-26, 42, 22)
    sun.castShadow = hi
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 5; sc.far = 120
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3
    this.sun = sun
    s.add(sun)
    const warm = new THREE.DirectionalLight('#ffc98f', 0.45); warm.position.set(20, 18, -14); s.add(warm)

    s.add(ground())
    // presenting buildings
    const angles = slots(groups.length)
    const R = groups.length >= 4 ? 16.8 : 15.6
    const doors: THREE.Vector3[] = [], avoid: { x: number; z: number; r: number }[] = []
    const allBulbs: { p: THREE.Vector3; c: string }[] = []
    const glows: THREE.Vector3[] = []
    const smokeSrc: THREE.Vector3[] = []
    groups.forEach((g, i) => {
      const a = angles[i]
      const built = buildBuilding(g.style, g.name)
      const root = built.root
      const x = Math.sin(a) * R, z = Math.cos(a) * R
      root.position.set(x, 0, z)
      root.rotation.y = a + Math.PI
      root.updateMatrixWorld(true)
      root.userData.groupId = g.id
      root.traverse((o) => { o.userData.groupId = g.id })
      s.add(root)
      const door = (built.kit.doorAt ?? new THREE.Vector3(0, 0, built.d / 2 + 0.6)).clone().applyMatrix4(root.matrixWorld)
      doors.push(door)
      avoid.push({ x, z, r: Math.max(built.w, built.d) * 0.75 + 1.5 })
      for (const b of built.kit.bulbs) allBulbs.push({ p: b.p.clone().applyMatrix4(root.matrixWorld), c: b.c })
      for (const l of built.kit.lights) glows.push(l.clone().applyMatrix4(root.matrixWorld))
      for (const sm of built.kit.smoke) smokeSrc.push(sm.clone().applyMatrix4(root.matrixWorld))
      // hover halo on the ground in front of the door
      const halo = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.3, 48), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
      halo.rotation.x = -Math.PI / 2; halo.position.set(door.x, 0.08, door.z); halo.scale.set(1.4, 1, 1)
      s.add(halo)
      let light: THREE.PointLight | null = null
      if (hi) { light = new THREE.PointLight('#ffad5c', 16, 12, 1.5); light.position.set(door.x, 2.6, door.z); s.add(light); this.pointLights.push(light) }
      const check = new THREE.Sprite(new THREE.SpriteMaterial({ map: checkTexture(), transparent: true, depthWrite: false }))
      check.scale.setScalar(0.85)
      const wreath = root.userData.wreath as THREE.Object3D | undefined
      if (wreath) { const wp = new THREE.Vector3(); wreath.getWorldPosition(wp); const out = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)); check.position.copy(wp).addScaledVector(out, 0.5).add(new THREE.Vector3(0, 0.75, 0)) }
      check.visible = false
      s.add(check)
      const anchor = new THREE.Vector3(x, built.top + 0.6, z)
      this.bld.set(g.id, { spec: g, built, root, anchor, door, halo, light, check, label: null })
      this.applyState(g.id)
    })

    // tree
    this.tree = buildTree(this.quality)
    s.add(this.tree.group)
    this.treeAnchor.set(0, this.tree.topY + 1.2, 0)
    const treeLight = new THREE.PointLight('#ffb15e', hi ? 60 : 40, 26, 1.5); treeLight.position.set(0, 6, 0); s.add(treeLight); this.pointLights.push(treeLight)

    s.add(plazaAndPaths(doors))
    s.add(pond())
    const furn = furniture(this.quality)
    s.add(furn.group)
    glows.push(...furn.glows)
    smokeSrc.push(...furn.smoke)
    if (hi) for (const p of furn.lampLights) { const l = new THREE.PointLight('#ffc278', 6, 9, 1.8); l.position.copy(p); s.add(l); this.pointLights.push(l) }
    avoid.push({ x: 0, z: 0, r: 10.5 }, { x: HILL.x, z: HILL.z, r: 5.5 }, { x: POND.x, z: POND.z, r: 5.5 })
    s.add(forest(hi ? 150 : 80, avoid, this.sway))

    // glow sprites for lanterns and lamps
    const glowMat = new THREE.SpriteMaterial({ map: T.glow(), color: '#ffcf8a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 })
    for (const p of glows) { const sp = new THREE.Sprite(glowMat); sp.position.copy(p); sp.scale.setScalar(1.6); s.add(sp) }

    // bulbs (garlands + strings), twinkling
    const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), Math.max(1, allBulbs.length))
    const m4 = new THREE.Matrix4()
    allBulbs.forEach((b, i) => { m4.makeTranslation(b.p.x, b.p.y, b.p.z); bm.setMatrixAt(i, m4); const c = new THREE.Color(b.c).multiplyScalar(2); this.bulbBase.push(c); bm.setColorAt(i, c) })
    bm.count = allBulbs.length
    this.bulbs = bm
    s.add(bm)

    // snow, smoke
    this.snow = makeSnow(hi ? 2600 : 900)
    s.add(this.snow.points)
    this.smoke = makeSmoke(smokeSrc, hi ? 9 : 5)
    if (smokeSrc.length) s.add(this.smoke.points)

    this.addActors(hi)
  }

  private addActors(hi: boolean) {
    const s = this.scene
    const place = (f: Figure, x: number, z: number, ry = 0) => { f.root.position.set(x, groundY(x, z) + 0.02, z); f.root.rotation.y = ry; s.add(f.root) }
    const walkLegs = (f: Figure, ph: number, amp = 0.5) => { if (f.legL) f.legL.rotation.x = Math.sin(ph) * amp; if (f.legR) f.legR.rotation.x = -Math.sin(ph) * amp; if (f.arm) f.arm.rotation.x = -Math.sin(ph) * amp * 0.6 }
    // strollers on the ring around the plaza (some with dogs)
    const nWalk = hi ? 11 : 6
    for (let i = 0; i < nWalk; i++) {
      const p = person(i + 1, i % 4 === 3 ? 'child' : 'adult')
      const r = 11.4 + (i % 3) * 0.55, dir = i % 2 ? 1 : -1, sp = (0.055 + (i % 4) * 0.012) * dir
      const a0 = (i / nWalk) * Math.PI * 2
      s.add(p.root)
      const d = i % 3 === 0 ? dog(i) : null
      if (d) s.add(d.root)
      this.actors.push((t) => {
        const a = a0 + t * sp
        const x = Math.sin(a) * r, z = Math.cos(a) * r
        p.root.position.set(x, 0.03 + Math.abs(Math.sin(t * 5 + i)) * 0.03, z)
        p.root.rotation.y = a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2)
        walkLegs(p, t * 5 + i)
        if (d) {
          const ad = a - dir * 0.09, rd = r - 0.6
          d.root.position.set(Math.sin(ad) * rd, 0.03, Math.cos(ad) * rd); d.root.rotation.y = ad + (dir > 0 ? Math.PI / 2 : -Math.PI / 2)
          d.tail!.rotation.y = Math.sin(t * 14 + i) * 0.7
        }
      })
    }
    // walkers on the entrance path
    const entry = new THREE.CatmullRomCurve3([[0, 33], [3.5, 27], [-2.5, 20], [1.5, 14], [0, 9.6]].map(([x, z]) => new THREE.Vector3(x, 0, z)))
    for (let i = 0; i < (hi ? 3 : 1); i++) {
      const p = person(20 + i, i === 2 ? 'child' : 'adult')
      s.add(p.root)
      const period = 38 + i * 9, off = i * 0.37
      this.actors.push((t) => {
        let u = ((t / period + off) % 1) * 2, back = false
        if (u > 1) { u = 2 - u; back = true }
        const pt = entry.getPointAt(Math.min(0.999, u)), tan = entry.getTangentAt(Math.min(0.999, u))
        p.root.position.set(pt.x + (back ? 0.5 : -0.5), groundY(pt.x, pt.z) + 0.03, pt.z)
        p.root.rotation.y = Math.atan2(tan.x, tan.z) + (back ? Math.PI : 0)
        walkLegs(p, t * 5 + i)
      })
    }
    // carolers in a little arc, swaying, with a lantern-bearer
    const ca = 0.78, cr = 10.3
    for (let i = 0; i < 5; i++) {
      const a = ca + (i - 2) * 0.09, rr = cr + (i % 2) * 0.35
      const p = person(30 + i, 'caroler')
      place(p, Math.sin(a) * rr, Math.cos(a) * rr, a)
      p.arm!.rotation.x = -1.0
      this.actors.push((t) => { p.root.rotation.z = Math.sin(t * 1.6 + i * 0.5) * 0.06; p.root.position.y = 0.03 + Math.abs(Math.sin(t * 1.6 + i * 0.5)) * 0.03 })
    }
    // children sledding down the hill and walking back up
    const top = new THREE.Vector3(HILL.x, 0, HILL.z)
    const down = top.clone().add(new THREE.Vector3(-Math.sin(0.75), 0, -Math.cos(0.75)).multiplyScalar(7.2)).add(new THREE.Vector3(1.5, 0, -1))
    for (let i = 0; i < (hi ? 3 : 2); i++) {
      const kid = person(40 + i, 'child'), sl = sled()
      s.add(kid.root, sl)
      const off = i * 3.3, lane = (i - 1) * 1.2
      const side = new THREE.Vector3(Math.cos(0.75), 0, -Math.sin(0.75)).multiplyScalar(lane)
      this.actors.push((t) => {
        const u = ((t + off) % 10) / 10
        const a = top.clone().add(side), b = down.clone().add(side)
        let p: THREE.Vector3, facing: number, riding = false
        if (u < 0.3) { const k = (u / 0.3) ** 1.6; p = a.clone().lerp(b, k); facing = Math.atan2(b.x - a.x, b.z - a.z); riding = true }
        else { const k = (u - 0.3) / 0.7; p = b.clone().lerp(a, k); facing = Math.atan2(a.x - b.x, a.z - b.z) }
        const y = groundY(p.x, p.z)
        sl.position.set(p.x, y + 0.02, p.z); sl.rotation.y = facing
        sl.rotation.x = 0
        if (riding) { kid.root.position.set(p.x, y + 0.02 - 0.18, p.z); kid.root.rotation.y = facing; kid.legL!.rotation.x = -1.4; kid.legR!.rotation.x = -1.4; kid.arm!.rotation.x = -0.6 + Math.sin(t * 8) * 0.2 }
        else { const back = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)).multiplyScalar(0.9); kid.root.position.set(p.x + back.x, y + 0.02, p.z + back.z); kid.root.rotation.y = facing; walkLegs(kid, t * 6 + i); kid.arm!.rotation.x = 0.6 }
      })
    }
    // skaters on the pond
    for (let i = 0; i < 2; i++) {
      const p = person(50 + i, 'adult'); s.add(p.root)
      const y0 = groundY(POND.x, POND.z) + 0.08
      this.actors.push((t) => {
        const a = t * 0.35 + i * Math.PI
        p.root.position.set(POND.x + Math.sin(a) * POND.rx * 0.6, y0, POND.z + Math.cos(a) * POND.rz * 0.6)
        p.root.rotation.y = a + Math.PI / 2; p.root.rotation.z = -0.12
        walkLegs(p, t * 2.4 + i, 0.35)
      })
    }
    // a snowman and a resting reindeer pair by the entrance
    const sm = snowman(); place({ root: sm as THREE.Group }, -4.2, 17.5, 0.4)
    // Santa's sleigh circling high above
    const team = sleighTeam()
    s.add(team.root)
    this.actors.push((t) => {
      const a = t * 0.09
      team.root.position.set(Math.sin(a) * 31, 25 + Math.sin(t * 0.8) * 0.8, Math.cos(a) * 27)
      team.root.rotation.y = a + Math.PI / 2
      team.root.rotation.z = -0.08
      team.deer.forEach((d, i) => { d.root.position.y = Math.sin(t * 3 + i) * 0.15 })
    })
  }

  // ------------------------------------------------------------------ state + interaction
  setStates(states: Record<string, BState>) { for (const [id, st] of Object.entries(states)) { const b = this.bld.get(id); if (b && b.spec.state !== st) { b.spec.state = st; this.applyState(id) } } this.dirty = true }
  private applyState(id: string) {
    const b = this.bld.get(id)!
    const st = b.spec.state, hov = this.hover === id
    b.built.kit.glass.emissiveIntensity = (st === 'locked' ? 0.6 : 1.05) * (hov ? 1.85 : 1)
    if (b.light) b.light.intensity = hov ? 40 : st === 'locked' ? 6 : 16
    const wreath = b.root.userData.wreath as THREE.Group | undefined
    if (wreath) {
      const m = (wreath.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
      m.emissive.set(st === 'done' ? '#ffc94a' : hov ? '#4a8a3a' : '#000000'); m.emissiveIntensity = st === 'done' ? 0.75 : 0.5
      wreath.scale.setScalar(st === 'done' ? 1.25 : 1)
    }
    b.check.visible = st === 'done'
    ;(b.halo.material as THREE.MeshBasicMaterial).opacity = hov ? 0.7 : 0
    if (b.label) { b.label.classList.toggle('hover', hov) }
    this.dirty = true
  }
  setHover(id: string | null) {
    if (this.hover === id) return
    const prev = this.hover
    this.hover = id
    if (prev && this.bld.has(prev)) this.applyState(prev)
    if (id && this.bld.has(id)) this.applyState(id)
    this.treeLabel?.classList.toggle('hover', id === 'tree')
    this.container.style.cursor = id ? 'pointer' : ''
    this.opts.onHover(id)
  }
  setAnimating(on: boolean) { this.animating = on; this.dirty = true }
  attachLabel(id: string, el: HTMLElement | null) { if (id === 'tree') this.treeLabel = el; else { const b = this.bld.get(id); if (b) b.label = el } this.dirty = true }

  private pickAt(cx: number, cy: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1)
    this.ray.setFromCamera(ndc, this.camera)
    const targets: THREE.Object3D[] = [this.tree.pick, ...[...this.bld.values()].map((b) => b.root)]
    const hit = this.ray.intersectObjects(targets, true)[0]
    if (!hit) return null
    if (hit.object === this.tree.pick) return 'tree'
    return (hit.object.userData.groupId as string) ?? null
  }
  private bindPointer() {
    const el = this.renderer.domElement
    let raf = 0
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.down) return
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => this.setHover(this.pickAt(e.clientX, e.clientY)))
    })
    el.addEventListener('pointerleave', () => this.setHover(null))
    el.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, y: e.clientY, t: e.timeStamp } })
    el.addEventListener('pointerup', (e) => {
      const d = this.down; this.down = null
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7 || e.timeStamp - d.t > 700) return // input timestamps: robust to slow frames
      const id = this.pickAt(e.clientX, e.clientY)
      if (id) this.opts.onPick(id)
    })
  }

  /** Short welcome: windows brighten, camera eases a little toward the building. Resolves when done. */
  welcome(id: string, reduced: boolean): Promise<void> {
    const b = this.bld.get(id)
    if (!b || reduced) return Promise.resolve()
    this.setHover(id)
    const from = this.controls.target.clone(), to = from.clone().lerp(new THREE.Vector3(b.door.x, 2, b.door.z), 0.35)
    const camFrom = this.camera.position.clone(), camTo = camFrom.clone().add(to.clone().sub(from)).lerp(to, 0.12)
    return new Promise((res) => {
      const t0 = performance.now()
      this.tween = (now) => {
        const k = Math.min(1, (now - t0) / 380), e = 1 - (1 - k) ** 3
        this.controls.target.lerpVectors(from, to, e); this.camera.position.lerpVectors(camFrom, camTo, e)
        this.dirty = true
        if (k >= 1) { res(); return false }
        return true
      }
    })
  }

  // ------------------------------------------------------------------ camera
  private clampTarget() {
    const t = this.controls.target
    const r = Math.hypot(t.x, t.z)
    if (r > 22) { t.x *= 22 / r; t.z *= 22 / r }
    t.y = Math.min(9, Math.max(0, t.y))
  }
  /** true while a camera move (rotate, zoom, pan, reset, fit, welcome) is still animating */
  get moving() { return this.tween !== null }
  get azimuthDeg() { return Math.round(THREE.MathUtils.radToDeg(this.controls.getAzimuthalAngle())) }
  get distance() { return this.camera.position.distanceTo(this.controls.target) }
  private computeFit() {
    const rect = this.container.getBoundingClientRect()
    const aspect = Math.max(0.3, rect.width / Math.max(1, rect.height))
    const v = THREE.MathUtils.degToRad(FOV), h = 2 * Math.atan(Math.tan(v / 2) * aspect)
    // the village is a disc seen from ~57°: use an ellipse-aware fit (width 72, depth foreshortened)
    const needH = 37 / Math.tan(h / 2), needV = 25 / Math.tan(v / 2)
    this.fitDist = Math.max(needH, needV)
    this.controls.maxDistance = this.fitDist * 1.35
  }
  private animateTo(target: THREE.Vector3, azimuth: number, polar: number, dist: number, instant: boolean) {
    const fromT = this.controls.target.clone()
    const sph0 = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(fromT))
    let dA = azimuth - sph0.theta
    dA = Math.atan2(Math.sin(dA), Math.cos(dA))
    const apply = (e: number) => {
      const tt = fromT.clone().lerp(target, e)
      const sph = new THREE.Spherical(sph0.radius + (dist - sph0.radius) * e, sph0.phi + (polar - sph0.phi) * e, sph0.theta + dA * e)
      this.controls.target.copy(tt)
      this.camera.position.copy(tt).add(new THREE.Vector3().setFromSpherical(sph))
      this.camera.lookAt(tt)
      this.dirty = true
    }
    if (instant) { apply(1); this.controls.update(); return }
    const t0 = performance.now()
    this.tween = (now) => { const k = Math.min(1, (now - t0) / 650); apply(1 - (1 - k) ** 3); return k < 1 }
  }
  reset(instant = false) { this.computeFit(); this.animateTo(TARGET0, 0, DEFAULT_POLAR, this.fitDist * 0.86, instant || this.reduced) }
  fit() { this.computeFit(); const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)); this.animateTo(TARGET0, sph.theta, Math.min(sph.phi, DEFAULT_POLAR), this.fitDist * 1.02, this.reduced) }
  rotate(dir: 1 | -1) { const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)); this.animateTo(this.controls.target.clone(), sph.theta + dir * (Math.PI / 4), sph.phi, sph.radius, this.reduced) }
  zoom(f: number) { const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)); const d = THREE.MathUtils.clamp(sph.radius / f, this.controls.minDistance, this.controls.maxDistance); this.animateTo(this.controls.target.clone(), sph.theta, sph.phi, d, this.reduced) }
  pan(dx: number, dz: number) {
    const az = this.controls.getAzimuthalAngle()
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), fwd = new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az))
    const k = this.distance * 0.12
    const t = this.controls.target.clone().addScaledVector(right, dx * k).addScaledVector(fwd, dz * k)
    const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target))
    this.animateTo(t, sph.theta, sph.phi, sph.radius, this.reduced)
  }
  reduced = false

  /** Screen position (CSS px, relative to the container) of a building's label anchor; for tests and tools. */
  project(id: string): { x: number; y: number; visible: boolean } | null {
    const p = id === 'tree' ? this.treeAnchor : this.bld.get(id)?.anchor
    if (!p) return null
    return this.toScreen(p)
  }
  /** Screen position of a point on the building's facade (for clicking the mesh itself). */
  projectBody(id: string): { x: number; y: number; visible: boolean } | null {
    if (id === 'tree') return this.toScreen(new THREE.Vector3(0, 6, 0))
    const b = this.bld.get(id); if (!b) return null
    return this.toScreen(new THREE.Vector3(b.door.x, 2.4, b.door.z).lerp(new THREE.Vector3(b.root.position.x, 2.4, b.root.position.z), 0.25))
  }
  private toScreen(p: THREE.Vector3) {
    const v = p.clone().project(this.camera)
    const rect = this.container.getBoundingClientRect()
    return { x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height, visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }
  }

  // ------------------------------------------------------------------ loop
  private resize() {
    const rect = this.container.getBoundingClientRect()
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.computeFit()
    // a resize clears the drawing buffer: draw again right away so the canvas is never left blank
    if (this.tree) { this.renderer.render(this.scene, this.camera); this.placeLabels() }
    this.dirty = true
  }
  private placeLabels() {
    // position with the `translate` property (applied last) and centre the box with `transform` (applied first), so the
    // CSS `scale` (depth / hover) pivots on the anchor point (transform-origin 0 0) instead of shifting the label
    const put = (el: HTMLElement | null, p: THREE.Vector3, below = false, lift = 0, dx = 0) => {
      if (!el) return
      const s = this.toScreen(p)
      el.style.translate = `${(s.x + dx).toFixed(1)}px ${(s.y - lift).toFixed(1)}px`
      el.style.transform = below ? 'translate(-50%, 14px)' : 'translate(-50%, -100%)'
      el.classList.toggle('offscreen', !s.visible)
      const depth = p.distanceTo(this.camera.position)
      el.style.zIndex = String(1000 - Math.round(depth))
      el.style.setProperty('--depth', String(Math.min(1, Math.max(0, (depth - 40) / 140))))
    }
    // house labels: nearer labels keep their spot; a farther label that would overlap one is lifted above it
    const items = [...this.bld.values()].filter((b) => b.label).map((b) => {
      const s = this.toScreen(b.anchor), depth = b.anchor.distanceTo(this.camera.position)
      return { b, s, depth, w: b.label!.offsetWidth, h: b.label!.offsetHeight, lift: 0, dx: 0 }
    }).sort((a, c) => a.depth - c.depth)
    const placed: { l: number; r: number; t: number; btm: number }[] = []
    const viewW = this.renderer.domElement.clientWidth
    const overlaps = (x: number, y: number, w: number, h: number) => placed.find((q) => x - w / 2 < q.r + 6 && x + w / 2 > q.l - 6 && y - h < q.btm + 4 && y > q.t - 4)
    for (const it of items) {
      let x = it.s.x, y = it.s.y
      for (let pass = 0; pass < 6; pass++) {
        const hit = overlaps(x, y, it.w, it.h)
        if (!hit) break
        y = hit.t - 4
      }
      // never push a label off the top of the scene: slide it sideways beside the one it collides with instead
      if (y - it.h < 4) {
        y = Math.max(it.s.y, it.h + 4)
        const hit = overlaps(x, y, it.w, it.h)
        if (hit) {
          const mid = (hit.l + hit.r) / 2
          x = it.s.x >= mid ? hit.r + 8 + it.w / 2 : hit.l - 8 - it.w / 2
          x = Math.min(Math.max(x, it.w / 2 + 4), viewW - it.w / 2 - 4)
        }
      }
      it.lift = it.s.y - y
      it.dx = x - it.s.x
      placed.push({ l: x - it.w / 2, r: x + it.w / 2, t: y - it.h, btm: y })
    }
    for (const it of items) {
      put(it.b.label, it.b.anchor, false, it.lift, it.dx)
      it.b.label!.classList.toggle('lifted', it.lift > 0 || it.dx !== 0)
    }
    if (this.treeLabel) { const dir = this.camera.position.clone().setY(0).normalize(); this.treeAnchor.set(dir.x * 5.6, 0.2, dir.z * 5.6); put(this.treeLabel, this.treeAnchor, true) }
  }
  private frame() {
    if (this.disposed) return
    const now = performance.now()
    this.clock.update(now)
    const dt = Math.min(0.1, this.clock.getDelta())
    if (this.tween && !this.tween(now)) this.tween = null
    const moved = this.controls.update()
    if (this.animating) {
      this.time += dt
      const t = this.time
      this.tree.update(t)
      this.snow.update(t)
      this.smoke.update(t)
      this.sway.value = t
      for (const a of this.actors) a(t, dt)
      for (let i = 0; i < this.bulbBase.length; i++) this.bulbs.setColorAt(i, tmpC.copy(this.bulbBase[i]).multiplyScalar(0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.7))))
      if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true
      for (const b of this.bld.values()) if (this.hover === b.spec.id) (b.halo.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.3 * Math.sin(t * 5)
      this.dirty = true
    }
    if (!this.dirty && !moved && !this.tween) return
    this.dirty = false
    this.renderer.render(this.scene, this.camera)
    this.placeLabels()
    // frame-rate sampling for adaptive quality and the performance report
    if (this.lastFrame) { this.fpsSamples.push(now - this.lastFrame); if (this.fpsSamples.length > 120) this.fpsSamples.shift() }
    this.lastFrame = now
    if (this.opts.auto && this.quality === 'high' && this.animating && this.fpsSamples.length >= 120 && this.time > 4) {
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length
      if (avg > 36) this.degrade()
    }
  }
  /** Switch to low graphics at runtime (no shadows, pixel ratio 1, fewer particles, fewer lights). */
  degrade() {
    if (this.quality === 'low') return
    this.quality = 'low'
    this.renderer.setPixelRatio(1)
    this.renderer.shadowMap.enabled = false
    this.sun.castShadow = false
    for (const l of this.pointLights.slice(1)) { l.visible = false }
    this.snow.points.geometry.setDrawRange(0, 900)
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true })
    this.resize()
    this.fpsSamples = []
    this.opts.onQualityDrop?.()
  }
  /** Render now and return the canvas as a PNG data URL (visual QA and tests). */
  snapshot(): string { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png') }
  stats(): EngineStats {
    const info = this.renderer.info
    const avg = this.fpsSamples.length ? this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length : 0
    return { fps: avg ? Math.round(1000 / avg) : 0, frameMs: Math.round(avg * 10) / 10, calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, quality: this.quality, buildMs: this.buildMs, pixelRatio: this.renderer.getPixelRatio(), animating: this.animating, target: this.controls.target.toArray().map((v) => Math.round(v * 100) / 100) as [number, number, number] }
  }
  dispose() {
    this.disposed = true
    this.renderer.setAnimationLoop(null)
    this.ro.disconnect()
    this.controls.dispose()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.()
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
const tmpC = new THREE.Color()

let checkTex: THREE.Texture | null = null
function checkTexture() {
  if (checkTex) return checkTex
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#1f6b3a'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill()
  g.lineWidth = 8; g.strokeStyle = '#f2cf6b'; g.stroke()
  g.strokeStyle = '#ffffff'; g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); g.moveTo(38, 66); g.lineTo(56, 84); g.lineTo(92, 46); g.stroke()
  checkTex = new THREE.CanvasTexture(c); checkTex.colorSpace = THREE.SRGBColorSpace
  return checkTex
}

