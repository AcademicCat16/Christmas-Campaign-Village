/**
 * Browser tests (demo build, fictional data) + screenshots for visual QA.
 * Usage: npm run build && npm run test:e2e   (starts `vite preview` itself; uses installed Chrome or Edge)
 * The 3-D village needs WebGL: on Windows the GPU is used; elsewhere Chrome's software renderer (SwiftShader).
 * `?nowebgl` forces the 2-D fallback village for the fallback tests.
 */
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
if (!existsSync(path.join(ROOT, 'package.json'))) throw new Error('bad project root')
const OUT = path.join(ROOT, 'tests', 'output', `e2e-${process.env.E2E_CHANNEL || 'chrome'}`)
await mkdir(OUT, { recursive: true })
const PORT = 4411
const ORIGIN = `http://localhost:${PORT}`
const BASE = `${ORIGIN}/Christmas-Campaign-Village/`

const server = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'pipe' })
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)) }

const GL_ARGS = process.platform === 'win32' && !process.env.E2E_SOFTWARE_GL
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'chrome', args: GL_ARGS })
const results = []
const errors = []
const requests = new Set()
let lastPage = null
async function t(name, fn) {
  if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return
  const t0 = Date.now()
  try { await fn(); results.push(['PASS', name, Date.now() - t0]); console.log(`✔ ${name}`) }
  catch (e) {
    results.push(['FAIL', name, Date.now() - t0]); console.log(`✖ ${name}\n   ${e.message.split('\n').slice(0, 4).join('\n   ')}`)
    await lastPage?.screenshot({ path: path.join(OUT, `FAIL-${results.length}.png`) }).catch(() => {})
    await lastPage?.context().close().catch(() => {})
  }
}
async function newPage({ graphics, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts })
  if (graphics) await ctx.addInitScript((g) => { if (!localStorage.getItem('ccv:demo:prefs')) localStorage.setItem('ccv:demo:prefs', JSON.stringify({ graphics: g })) }, graphics)
  ctx.on('request', (r) => requests.add(new URL(r.url()).origin))
  const p = await ctx.newPage()
  lastPage = p
  p.on('pageerror', (e) => errors.push(e.message))
  return p
}
const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) })
async function pass(p, course, name) {
  await p.getByRole('radio', { name: new RegExp(course) }).check()
  await p.locator(`#name-select option:text-is("${name}")`).waitFor({ state: 'attached' })
  await p.locator('#name-select').selectOption({ label: name })
  await p.locator('.check input').check()
  await p.getByRole('button', { name: 'Enter the Village' }).click()
  await p.locator('.progress-strip').waitFor()
}
/** wait for the 3-D village (WebGL) to finish building */
const ready3d = (p) => p.waitForFunction(() => window.__ccvVillage?.ready === true, null, { timeout: 60000 })
/** wait until the camera move has finished (frame rates vary a lot: GPU locally, software WebGL in CI) */
const settle = async (p) => { await p.waitForTimeout(150); await p.waitForFunction(() => window.__ccvVillage?.ready && !window.__ccvVillage.moving(), null, { timeout: 30000 }); await p.waitForTimeout(150) }
const v = (p, expr) => p.evaluate(`window.__ccvVillage.${expr}`)
const label = (p, name) => p.locator('.v3d-label', { hasText: name }).first()
const treeLabel = (p) => p.locator('.v3d-label.tree')
const dismissWelcome = (p) => p.getByRole('button', { name: 'OK' }).click({ timeout: 3000 }).catch(() => {})
async function answerAll(p) {
  for (let c = 0; c < 5; c++) {
    const ranges = p.locator('.cat-page input[type=range]')
    for (let i = 0; i < 2; i++) await ranges.nth(i).fill(String(40 + c * 10 + i))
    await p.getByRole('button', { name: c === 4 ? 'Review →' : 'Next →' }).click()
  }
}
async function submitOne(p) {
  await p.getByRole('dialog').waitFor()
  await answerAll(p)
  await p.getByRole('button', { name: 'Submit evaluation' }).click()
  await p.getByText('Evaluation received').waitFor()
}
/** switch the demo to the instructor's Friday scenario (Tuesday closes, Friday opens) through the dashboard */
async function fridayScenario(p) {
  await p.goto(`${BASE}#/instructor`)
  await p.getByRole('button', { name: 'Enter the demo dashboard' }).click()
  await p.getByRole('button', { name: 'Friday scenario' }).click()
  await p.getByText('Demo scenario: Friday.').waitFor()
}

// ------------------------------------------------------------------ home, locking, terminology
await t('home: four distinct gates; Tuesday open; Friday locked (grayed, lock icon, disabled, "Opens Friday, Dec 11")', async () => {
  const p = await newPage()
  await p.goto(BASE)
  await p.getByRole('heading', { name: 'Christmas Campaign Village' }).waitFor()
  await p.locator('.entrance').nth(3).waitFor()
  assert.equal(await p.locator('.entrance').count(), 4)
  assert.equal(await p.locator('.entrance .gate-art').count(), 4)
  const arts = await p.locator('.entrance .gate-art').evaluateAll((els) => els.map((e) => e.innerHTML.length))
  assert.equal(new Set(arts).size, 4, 'each entrance has its own gate design')
  for (const i of [0, 1]) {
    const e = p.locator('.entrance').nth(i)
    assert.match(await e.textContent(), /Tuesday/); assert.match(await e.locator('.status-badge').textContent(), /Open/)
    assert.equal(await e.getByRole('button', { name: /Enter village/ }).isEnabled(), true)
  }
  for (const i of [2, 3]) {
    const e = p.locator('.entrance').nth(i)
    assert.match(await e.getAttribute('class'), /locked/)
    assert.match(await e.textContent(), /Locked/)
    assert.equal(await e.locator('.gate-lock-icon').count(), 1)
    assert.match(await e.locator('.gate-lock-text').textContent(), /^Opens Friday, Dec 11$/)
    const btn = e.getByRole('button')
    assert.equal(await btn.isDisabled(), true)
    assert.match(await btn.getAttribute('aria-label'), /locked\. Opens Friday, Dec 11/)
    assert.match(await e.locator('.gate-art').evaluate((el) => getComputedStyle(el).filter), /grayscale/)
  }
  // headings never break mid-phrase: the course code fits on one line
  for (const h of await p.locator('.entrance .e-course').all()) { const b = await h.boundingBox(); assert.ok(b && b.height < 34, 'course code on one line') }
  await shot(p, '01-home')
  await p.context().close()
})

await t('locked village rejects direct navigation (no Festival Pass, no village)', async () => {
  const p = await newPage()
  for (const id of ['fri-01', 'fri-02']) {
    await p.goto(`${BASE}#/village/${id}`)
    await p.getByRole('heading', { name: /is locked/ }).waitFor()
    assert.match(await p.locator('.locked-village').textContent(), /opens on/i)
    assert.equal(await p.getByRole('dialog', { name: 'Festival Pass' }).count(), 0)
    assert.equal(await p.locator('.v3d, .scene-wrap').count(), 0)
  }
  await shot(p, '02-locked-direct-navigation')
  await p.context().close()
})

await t('terminology: Winners Reveal everywhere; no "gift reveal" or prize wording; sealed awards before the reveal', async () => {
  const p = await newPage()
  await p.goto(BASE)
  await p.getByRole('link', { name: 'Winners Reveal' }).waitFor()
  for (const route of ['', '#/guide', '#/awards']) {
    await p.goto(BASE + route); await p.waitForTimeout(800)
    const text = await p.locator('body').innerText()
    assert.doesNotMatch(text, /gift reveal|christmas gift|prize/i, `wording on ${route || 'home'}`)
  }
  await p.getByRole('heading', { name: 'Winners Reveal' }).waitFor()
  assert.match(await p.locator('body').innerText(), /Discover the Winners/)
  // Mission 05: exactly seven sealed awards — four People's Choice (one per session) then three larger Grand Awards
  assert.equal(await p.locator('.sealed-award').count(), 7)
  assert.deepEqual(await p.locator('.sealed-awards.pc .award-caption').allTextContents(), ['Tuesday — MKTG 2241-01', 'Tuesday — MKTG 2241-02', 'Friday — MKTG 2241-01', 'Friday — MKTG 2241-02'])
  assert.deepEqual(await p.locator('.sealed-awards.grand .award-name').allTextContents(), ['Creative Excellence Award', 'Business Impact Award', 'Campaign of the Season'])
  assert.equal(await p.locator('.sealed-award.top .award-name').textContent(), 'Campaign of the Season')
  assert.match(await p.locator('body').innerText(), /all 14 presenting groups/)
  const [pcBox, topBox] = [await p.locator('.sealed-awards.pc svg').first().boundingBox(), await p.locator('.sealed-award.top svg').boundingBox()]
  assert.ok(topBox.width > pcBox.width * 1.3, 'Campaign of the Season present is the most prominent')
  assert.equal(await p.locator('.award-winner, .award-card').count(), 0, 'no winners before release')
  assert.equal(await p.locator('.reveal-tree [tabindex]').count(), 0, 'decorative tree is not focusable')
  await shot(p, '03-winners-reveal-sealed')
  await p.context().close()
})

// ------------------------------------------------------------------ 3-D village
await t('3-D village: festival pass, four houses, evaluation, demo-honest confirmation, wreath, refresh persistence', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/village/tue-02`)
  await p.getByRole('dialog', { name: 'Festival Pass' }).waitFor()
  await shot(p, '04-festival-pass')
  await pass(p, 'MKTG 1101', 'Holly Winters')
  await p.getByText('Welcome, guest visitor!').waitFor()
  await ready3d(p)
  await dismissWelcome(p)
  assert.equal(await p.locator('.v3d-label:not(.tree)').count(), 4)
  assert.equal(await p.locator('canvas').count(), 1)
  await shot(p, '05-village-3d')
  await label(p, 'Evergreen Hearth').click()
  const dlg = p.getByRole('dialog', { name: /Evaluate Group 1/ })
  await dlg.waitFor()
  assert.equal(await v(p, 'stats().animating'), false, 'scene animation pauses during evaluation')
  assert.match(await dlg.textContent(), /0\/10/)
  await p.getByRole('tab', { name: /Review/ }).click()
  assert.equal(await p.getByRole('button', { name: 'Submit evaluation' }).isDisabled(), true)
  await p.getByRole('tab', { name: /Creative Impact/ }).click()
  const r1 = p.locator('.cat-page input[type=range]').first()
  await r1.focus(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight')
  assert.equal(await r1.inputValue(), '5')
  await p.locator('.num-box input').nth(1).fill('88')
  assert.match(await dlg.textContent(), /2\/10/)
  await shot(p, '06-evaluation-modal')
  await p.getByRole('button', { name: 'Next →' }).click()
  await p.locator('.cat-page input[type=range]').first().fill('61')
  await p.reload()
  await ready3d(p)
  await label(p, 'Evergreen Hearth').click()
  await p.getByRole('dialog', { name: /Evaluate Group 1/ }).waitFor()
  assert.match(await p.getByRole('dialog').textContent(), /3\/10/)
  await p.getByRole('tab', { name: /Creative Impact/ }).click()
  await answerAll(p)
  await p.getByRole('button', { name: 'Submit evaluation' }).click()
  await p.getByText('Evaluation received').waitFor()
  const status = await p.locator('.submit-confirm [role=status]').textContent()
  assert.match(status, /Demo only/); assert.match(status, /Nothing was sent to a server/)
  assert.doesNotMatch(status, /saved on the server|Supabase/i)
  await shot(p, '07-confirmation')
  await p.getByRole('button', { name: 'Back to the village' }).click()
  await p.locator('.v3d-label.state-done').first().waitFor()
  assert.equal(await v(p, 'stats().animating'), true, 'animation resumes after the modal closes')
  await shot(p, '08-completed-building')
  await p.reload()
  await ready3d(p)
  await p.locator('.v3d-label.state-done').first().waitFor()
  assert.match(await p.locator('.progress-strip').textContent(), /1\/4/)
  await p.context().close()
})

await t('confirmation layout: six stacked regions, no overlap, no absolute text — desktop, laptop, tablet, phone, 200% text', async () => {
  const sizes = [['desktop', 1440, 900], ['laptop', 1280, 720], ['tablet', 820, 1180], ['phone', 375, 740], ['text-zoom', 1280, 800, true]]
  for (const [name, width, height, zoom] of sizes) {
    const p = await newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    await p.goto(`${BASE}?nowebgl#/village/tue-02`)
    await pass(p, 'MKTG 1101', 'Carol Snow')
    await p.getByRole('button', { name: 'List view' }).click()
    await p.locator('.list-house', { hasText: 'Northstar' }).getByRole('button', { name: 'Evaluate' }).click()
    if (zoom) await p.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await submitOne(p)
    const rep = await p.locator('.submit-confirm').evaluate((root) => {
      const kids = [...root.children].map((el) => ({ cls: el.className, tag: el.tagName, pos: getComputedStyle(el).position, r: el.getBoundingClientRect() }))
      const texts = [...root.querySelectorAll('*')].filter((el) => el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((el) => getComputedStyle(el).position)
      const dlg = root.closest('[role=dialog]').getBoundingClientRect()
      return { kids: kids.map((k) => ({ cls: k.cls, tag: k.tag, pos: k.pos, top: k.r.top, bottom: k.r.bottom, left: k.r.left, right: k.r.right })), textPos: texts, dlg: { left: dlg.left, right: dlg.right }, vw: innerWidth }
    })
    assert.equal(rep.kids.length, 6, `${name}: six regions`)
    assert.deepEqual(rep.kids.map((k) => k.cls.split(' ')[0] || k.tag), ['done-title', 'submit-confirm-art', 'submit-confirm-id', 'eval-desc', 'notice', 'btn'])
    for (let i = 1; i < 6; i++) assert.ok(rep.kids[i].top >= rep.kids[i - 1].bottom - 0.5, `${name}: region ${i} starts below region ${i - 1}`)
    assert.ok(rep.kids.every((k) => k.pos !== 'absolute' && k.pos !== 'fixed'), `${name}: regions are in normal flow`)
    assert.ok(rep.textPos.every((x) => x !== 'absolute' && x !== 'fixed'), `${name}: no absolutely-positioned text`)
    assert.ok(rep.dlg.left >= 0 && rep.dlg.right <= rep.vw + 0.5, `${name}: dialog fits the viewport`)
    await p.getByRole('dialog').screenshot({ path: path.join(OUT, `09-confirmation-${name}.png`) })
    await p.context().close()
  }
})

await t('camera: rotate left/right, mouse drag orbit, zoom, pan, reset and fit', async () => {
  const p = await newPage({ graphics: 'low' }) // fixed quality: no mid-test rebuild on slow CI machines
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Holly Winters')
  await ready3d(p); await dismissWelcome(p)
  const az0 = await v(p, 'azimuth()'), d0 = await v(p, 'distance()'), t0 = await v(p, 'stats().target')
  await p.getByRole('button', { name: 'Rotate right' }).click(); await settle(p)
  const az1 = await v(p, 'azimuth()')
  const diff = (a, b) => ((a - b + 540) % 360) - 180
  assert.ok(Math.abs(Math.abs(diff(az1, az0)) - 45) < 3, `rotates 45° (${az0} → ${az1})`)
  await shot(p, '10-camera-rotated-45')
  await p.getByRole('button', { name: 'Rotate right' }).click(); await settle(p)
  await p.getByRole('button', { name: 'Rotate right' }).click(); await settle(p)
  await p.getByRole('button', { name: 'Rotate right' }).click(); await settle(p)
  assert.ok(Math.abs(Math.abs(diff(await v(p, 'azimuth()'), az0)) - 180) < 4, 'genuine orbit: can view the village from behind')
  await shot(p, '11-camera-rotated-180')
  await p.getByRole('button', { name: 'Rotate left' }).click(); await settle(p)
  assert.ok(Math.abs(Math.abs(diff(await v(p, 'azimuth()'), az0)) - 135) < 4, 'rotate left goes back 45°')
  await p.getByRole('button', { name: 'Reset camera' }).click(); await settle(p)
  assert.ok(Math.abs(diff(await v(p, 'azimuth()'), az0)) < 2, 'reset restores the default angle')
  // mouse drag
  const box = await p.locator('.v3d-host canvas').boundingBox()
  await p.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.85)
  await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.85, { steps: 12 }); await p.mouse.up()
  await settle(p)
  assert.ok(Math.abs(diff(await v(p, 'azimuth()'), az0)) > 10, 'drag orbits the camera')
  // zoom
  await p.getByRole('button', { name: 'Reset camera' }).click(); await settle(p)
  await p.getByRole('button', { name: 'Zoom in' }).click(); await settle(p)
  assert.ok(await v(p, 'distance()') < d0 * 0.9, 'zoom in moves closer')
  await p.getByRole('button', { name: 'Zoom out' }).click(); await p.getByRole('button', { name: 'Zoom out' }).click(); await settle(p)
  assert.ok(await v(p, 'distance()') > d0 * 0.95, 'zoom out moves away')
  // pan
  await p.getByRole('button', { name: 'Pan right' }).click(); await settle(p)
  const t1 = await v(p, 'stats().target')
  assert.ok(Math.hypot(t1[0] - t0[0], t1[2] - t0[2]) > 1, `pan moves the view (${t0} → ${t1})`)
  await p.getByRole('button', { name: 'Fit entire village' }).click(); await settle(p)
  await p.getByRole('button', { name: 'Reset camera' }).click(); await settle(p)
  const t2 = await v(p, 'stats().target')
  assert.ok(Math.hypot(t2[0] - t0[0], t2[2] - t0[2]) < 0.2, 'reset restores the target')
  // the camera never goes below the ground even when dragged steeply upward
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3)
  await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.95, { steps: 12 }); await p.mouse.up()
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.95)
  await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.05, { steps: 12 }); await p.mouse.up()
  await p.waitForTimeout(500)
  assert.ok(await p.evaluate(() => window.__ccvVillage.stats().target[1] >= 0), 'target stays above ground')
  await p.context().close()
})

await t('group and tree selection still work after rotating (labels and the 3-D buildings themselves)', async () => {
  const p = await newPage({ graphics: 'low' }) // fixed quality: no mid-test rebuild on slow CI machines
  await p.goto(`${BASE}#/village/tue-01`)
  await pass(p, 'MKTG 1101', 'Ivy Chandler')
  await ready3d(p); await dismissWelcome(p)
  for (let i = 0; i < 2; i++) { await p.getByRole('button', { name: 'Rotate right' }).click(); await settle(p) }
  // tree first: ranking waits for evaluations
  await treeLabel(p).click()
  await p.getByText('The tree is waiting for you').waitFor()
  await p.getByRole('button', { name: 'Back to the village' }).click()
  // label click after rotation
  await label(p, 'Juniper').click()
  await p.getByRole('dialog', { name: /Group 4/ }).waitFor()
  await submitOne(p)
  await p.getByRole('button', { name: 'Back to the village' }).click()
  // click on the building geometry itself (not the label) after rotation
  for (const [id, name] of [['2241-01-g3', 'Group 3'], ['2241-01-g6', 'Group 6']]) {
    await settle(p) // the camera glides back after a dialog closes: project only once it has stopped
    const pt = await v(p, `projectBody(${JSON.stringify(id)})`)
    assert.ok(pt && pt.visible, `${id} is on screen`)
    // the label sits on the roof; collect points down the facade where the canvas itself is under the pointer
    const ys = await p.evaluate(({ x, y }) => { const out = []; for (let dy = 0; dy <= 160; dy += 8) if (document.elementFromPoint(x, y + dy)?.tagName === 'CANVAS') out.push(y + dy); return out }, pt)
    assert.ok(ys.length > 0, `${id}: part of the building is not covered by a label`)
    // click the facade; on very slow software WebGL a single click can be missed, so try a few facade points
    const dialog = p.getByRole('dialog', { name: new RegExp(name) })
    let opened = false
    for (const y of [ys[0], ys[Math.floor(ys.length / 2)], ys[ys.length - 1], ys[0]]) {
      await p.mouse.click(pt.x, y)
      opened = await dialog.waitFor({ timeout: 8000 }).then(() => true, () => false)
      if (opened) break
      if (await p.getByRole('dialog').count()) await p.keyboard.press('Escape') // another house opened: close and retry
      await settle(p)
    }
    assert.ok(opened, `${id}: clicking the building geometry opened its evaluation`)
    await submitOne(p)
    await p.getByRole('button', { name: 'Back to the village' }).click()
  }
  await shot(p, '12-three-group-village-done')
  assert.match(await treeLabel(p).textContent(), /Ready to rank/)
  await treeLabel(p).click()
  await p.getByRole('dialog', { name: 'Choose Your Favorite Campaigns' }).waitFor()
  assert.equal(await p.locator('.gift').count(), 3)
  await p.waitForTimeout(700); await shot(p, '13-ranking-modal')
  await p.getByLabel('Rank for Group 6, Hollyberry Boutique').selectOption('0')
  await p.getByLabel('Rank for Group 4, Juniper & Pine Bakehouse').selectOption('1')
  await p.getByLabel('Rank for Group 3, Lantern Lane Tea Room').selectOption('2')
  await shot(p, '14-ranking-filled')
  await p.getByRole('button', { name: 'Review ranking →' }).click()
  assert.match(await p.locator('.rank-review').textContent(), /1st.*Hollyberry.*2nd.*Juniper.*3rd.*Lantern/s)
  await p.getByRole('button', { name: 'Submit ranking' }).click()
  await p.getByText('Thank you for choosing your favorites!').waitFor()
  assert.match(await p.locator('[role=dialog] .notice').textContent(), /nothing was sent to a server/i)
  await p.getByRole('button', { name: 'Back to the village' }).click()
  assert.match(await p.locator('.progress-strip').textContent(), /Ranking submitted/)
  await p.context().close()
})

await t('drag-and-drop ranking still places a campaign on a present', async () => {
  const p = await newPage({ reducedMotion: 'reduce' })
  await p.goto(`${BASE}?nowebgl#/village/tue-01`)
  await pass(p, 'MKTG 1101', 'Gwen Pine')
  await p.getByRole('button', { name: 'List view' }).click()
  for (const name of ['Juniper', 'Lantern Lane', 'Hollyberry']) {
    await p.locator('.list-house', { hasText: name }).getByRole('button', { name: 'Evaluate' }).click()
    await submitOne(p); await p.getByRole('button', { name: 'Back to the village' }).click()
  }
  await p.locator('.list-house.tree').getByRole('button').first().click()
  await p.getByRole('dialog', { name: 'Choose Your Favorite Campaigns' }).waitFor()
  await p.locator('.pool-cards .rank-card', { hasText: 'Lantern Lane' }).dragTo(p.locator('.present-slot').first())
  assert.match(await p.locator('.present-slot').first().textContent(), /Lantern Lane/)
  await p.context().close()
})

await t('keyboard: tab to a house label, Enter opens it, Escape closes; arrow keys rotate the focused scene', async () => {
  const p = await newPage({ graphics: 'low' }) // fixed quality: no mid-test rebuild on slow CI machines
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Holly Winters')
  await ready3d(p); await dismissWelcome(p)
  const scene = p.locator('.v3d')
  await scene.focus()
  const az0 = await v(p, 'azimuth()')
  await p.keyboard.press('ArrowRight'); await settle(p)
  assert.ok(Math.abs(((await v(p, 'azimuth()')) - az0 + 540) % 360 - 180) > 30, 'arrow key rotates')
  let found = false
  for (let i = 0; i < 25; i++) {
    await p.keyboard.press('Tab')
    const lab = await p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
    if (/^Group \d/.test(lab)) { found = true; break }
  }
  assert.ok(found, 'a house label receives keyboard focus')
  await shot(p, '15-keyboard-focus')
  await p.keyboard.press('Enter')
  await p.getByRole('dialog').waitFor()
  await p.keyboard.press('Escape')
  await p.getByRole('dialog').waitFor({ state: 'detached' })
  await p.context().close()
})

await t('low graphics setting and reduced motion', async () => {
  const p = await newPage({ reducedMotion: 'reduce' })
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Carol Snow')
  await ready3d(p); await dismissWelcome(p)
  assert.match(await p.getByRole('button', { name: /Reduced motion/ }).textContent(), /on/)
  assert.equal(await v(p, 'stats().animating'), false, 'reduced motion: no scene animation')
  const gfx = p.locator('.v3d-tools .gfx')
  if ((await v(p, 'stats().quality')) === 'high') await gfx.click()
  await p.waitForFunction(() => window.__ccvVillage?.ready && window.__ccvVillage.stats().quality === 'low', null, { timeout: 60000 })
  const low = await v(p, 'stats()')
  assert.equal(low.quality, 'low')
  assert.match(await gfx.textContent(), /LO/)
  await shot(p, '16-low-graphics')
  await label(p, 'Northstar').click()
  await submitOne(p)
  await p.context().close()
})

await t('mobile touch (375×812): tap a house label, modal fits, no horizontal overflow', async () => {
  const p = await newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  await p.goto(BASE)
  await shot(p, '17-mobile-home')
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 2241-02', 'Opal Juniper')
  await ready3d(p); await dismissWelcome(p)
  await shot(p, '18-mobile-village')
  const lab = p.locator('.v3d-label.state-open').first()
  await lab.tap()
  await p.getByRole('dialog').waitFor()
  const box = await p.getByRole('dialog').boundingBox()
  assert.ok(box && box.width <= 375 && box.x >= 0, 'modal fits')
  await shot(p, '19-mobile-evaluation')
  const scrollW = await p.evaluate(() => document.documentElement.scrollWidth)
  assert.ok(scrollW <= 380, `no horizontal overflow (${scrollW})`)
  await p.context().close()
})

await t('WebGL fallback: the 2-D village supports evaluation, ranking access and the list view', async () => {
  const p = await newPage()
  await p.goto(`${BASE}?nowebgl#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Holly Winters')
  await p.locator('.bldg').first().waitFor()
  assert.equal(await p.locator('.v3d').count(), 0, 'no WebGL scene')
  assert.equal(await p.locator('.bldg').count(), 4)
  await shot(p, '20-webgl-fallback')
  await p.locator('.bldg', { hasText: 'Evergreen Hearth' }).first().locator('.sign').first().click({ force: true })
  await submitOne(p)
  await p.getByRole('button', { name: 'Back to the village' }).click()
  await p.locator('.bldg.state-done').first().waitFor()
  await p.context().close()
})

await t('list view: evaluation and submission without the 3-D scene', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Carol Snow')
  await p.getByRole('button', { name: 'List view' }).click()
  assert.equal(await p.locator('.list-house').count(), 5)
  assert.equal(await p.locator('.v3d canvas').count(), 0, 'the 3-D scene is not running in list view')
  await shot(p, '21-list-view')
  await p.locator('.list-house', { hasText: 'Fresh Start' }).getByRole('button', { name: 'Evaluate' }).click()
  await submitOne(p)
  await p.context().close()
})

// ------------------------------------------------------------------ Friday scenario + all villages
await t('instructor Friday scenario: Tuesday closes, Friday villages open and render', async () => {
  const p = await newPage()
  await fridayScenario(p)
  await p.goto(BASE)
  await p.locator('.entrance').nth(3).waitFor()
  await p.waitForTimeout(400)
  for (const i of [0, 1]) { assert.match(await p.locator('.entrance').nth(i).textContent(), /Closed/); assert.equal(await p.locator('.entrance').nth(i).getByRole('button').isDisabled(), true) }
  for (const i of [2, 3]) assert.equal(await p.locator('.entrance').nth(i).getByRole('button', { name: /Enter village/ }).isEnabled(), true)
  await shot(p, '22-home-friday-scenario')
  await p.goto(`${BASE}#/village/tue-01`)
  await p.getByRole('heading', { name: /is locked/ }).waitFor()
  for (const [id, n, tag] of [['fri-01', 3, '23-village-fri-01'], ['fri-02', 4, '24-village-fri-02']]) {
    await p.goto(`${BASE}#/village/${id}`)
    await pass(p, 'MKTG 1101', 'Holly Winters')
    await ready3d(p); await dismissWelcome(p)
    assert.equal(await p.locator('.v3d-label:not(.tree)').count(), n)
    await p.waitForTimeout(800)
    await shot(p, tag)
  }
  await p.evaluate(() => localStorage.clear())
  await p.context().close()
})

await t('instructor dashboard: sessions, analytics, awards approval, Excel export, Winners Reveal', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/instructor`)
  await p.getByRole('button', { name: 'Enter the demo dashboard' }).click()
  await p.getByRole('heading', { name: 'Instructor Control Center' }).waitFor()
  await shot(p, '25-dashboard-sessions')
  await p.getByRole('tab', { name: /Attendance/ }).click(); await shot(p, '26-dashboard-attendance')
  await p.getByRole('tab', { name: /Visual Analytics/ }).click(); await p.locator('.chart').first().waitFor(); await shot(p, '27-dashboard-analytics')
  await p.getByRole('tab', { name: /Ranking Results/ }).click()
  // Section A: four session People's Choice leaderboards; Section B: one Grand Award leaderboard of all 14 groups
  assert.equal(await p.locator('.pc-board').count(), 4)
  assert.equal(await p.locator('table.grand-board tbody tr').count(), 14)
  const proposals = await p.locator('.grand-proposals').innerText()
  await p.getByRole('combobox', { name: 'Class' }).selectOption('MKTG 2241-01')
  assert.equal(await p.locator('table.grand-board tbody tr').count(), 6)
  await p.getByRole('combobox', { name: 'Session' }).selectOption({ label: 'Friday · MKTG 2241-01' })
  assert.equal(await p.locator('table.grand-board tbody tr').count(), 3)
  assert.equal(await p.locator('.grand-proposals').innerText(), proposals, 'filters do not change the Grand Award competition')
  await p.getByRole('button', { name: 'Real-World Potential' }).click()
  assert.equal(await p.getByRole('button', { name: 'Real-World Potential' }).getAttribute('aria-pressed'), 'true')
  await p.getByRole('combobox', { name: 'Class' }).selectOption('all'); await p.getByRole('combobox', { name: 'Session' }).selectOption('all')
  await shot(p, '28-dashboard-rankings')
  await p.getByRole('tab', { name: /Data Quality/ }).click(); await shot(p, '29-dashboard-quality')
  await p.getByRole('tab', { name: /Export Center/ }).click()
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Download Christmas_Campaign_Village_Results.xlsx/ }).click()])
  assert.equal(dl.suggestedFilename(), 'Christmas_Campaign_Village_Results.xlsx')
  const file = path.join(OUT, 'export.xlsx'); await dl.saveAs(file)
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file)
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['01_Session_Summary', '02_Group_Scores', '03_Individual_Evaluations', '04_Ranking_Results', '05_Individual_Ballots', '06_Attendance', '07_Guest_Extra_Credit', '08_Awards', '09_Group_Membership', '10_Grand_Award_Leaderboard'])
  assert.equal(wb.getWorksheet('08_Awards').rowCount, 8, 'header + exactly seven award categories')
  assert.equal(wb.getWorksheet('10_Grand_Award_Leaderboard').rowCount, 15, 'header + all 14 presenting groups')
  const ev = wb.getWorksheet('03_Individual_Evaluations')
  assert.ok(ev.rowCount > 10); assert.equal(typeof ev.getRow(2).getCell(8).value, 'number'); assert.ok(ev.getRow(2).getCell(24).value instanceof Date)
  await p.getByRole('tab', { name: /Awards/ }).click()
  await shot(p, '30-dashboard-awards')
  assert.match(await p.locator('.section-head').last().innerText(), /exactly 7 award categories/)
  assert.equal(await p.locator('td select').count(), 7, 'four People’s Choice + three Grand Awards')
  // the demo is "Tuesday" and Friday is not held yet: approval needs an explicit, recorded reason
  for (const sel of await p.locator('td select').all()) { if (!(await sel.inputValue())) await sel.selectOption({ index: 1 }) }
  await p.getByLabel(/Reason for approving before every session/).fill('Synthetic end-to-end test of the approval flow')
  for (const inp of await p.locator('input[placeholder="Required"]').all()) await inp.fill('Instructor decision (test)')
  for (const inp of await p.locator('input[placeholder="Required"]').all()) await inp.fill('Instructor decision (test)')
  p.on('dialog', (d) => d.accept())
  await p.getByRole('button', { name: 'Approve award snapshot' }).click()
  await p.getByText('Award snapshot approved.').waitFor()
  // approved but before the reveal time: the public page still shows only sealed presents
  const pub = await p.context().newPage()
  await pub.goto(`${BASE}#/awards`)
  await pub.locator('.countdown').waitFor()
  await shot(pub, '31-award-countdown')
  assert.ok(!(await pub.content()).includes('award-winner'))
  await p.getByRole('button', { name: /Privately preview ceremony/ }).click()
  await p.locator('.ceremony').waitFor()
  await p.locator('input[type=date]').first().fill('2026-01-01')
  await p.getByRole('button', { name: 'Save reveal time' }).click()
  await p.getByText('Reveal time saved.').waitFor()
  await pub.reload()
  await pub.locator('.ceremony').waitFor()
  assert.match(await pub.locator('body').innerText(), /Discover the Winners/)
  await pub.waitForTimeout(600); await shot(pub, '32-winners-reveal-ready')
  assert.equal(await pub.locator('.award-gift').count(), 7)
  assert.equal(await pub.locator('.award-gift.grand').count(), 3)
  assert.equal(await pub.locator('.award-gift.top').count(), 1)
  await pub.locator('.unwrap').first().click()
  await pub.locator('.award-card').first().waitFor()
  await pub.getByRole('button', { name: /Open the Campaign of the Season/ }).click()
  await pub.locator('.award-gift.top .award-card').waitFor()
  assert.match(await pub.locator('.award-gift.top .award-card').innerText(), /MKTG 2241-0[12]/, 'the grand winner shows its class section')
  await pub.waitForTimeout(900); await shot(pub, '33-winners-reveal-open')
  await p.evaluate(() => localStorage.clear())
  await p.context().close()
})

await t('student guide renders all eight steps', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/guide`)
  assert.equal(await p.locator('.guide-steps li').count(), 8)
  await shot(p, '34-student-guide')
  await p.context().close()
})

// ------------------------------------------------------------------ Mission 04: instructor preview
const demoDb = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('ccv:demo:db')))
const counts = (db) => ({ evaluations: db.evaluations.length, ballots: db.ballots.length, attendance: db.attendance.length, snapshots: (db.snapshots ?? []).length,
  sessions: JSON.stringify(Object.fromEntries(Object.entries(db.sessions).map(([k, v]) => [k, v.rawStatus]))), scenario: db.scenario })

await t('preview: refused without instructor sign-in (direct URL, storage tampering); students still locked out', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/preview/village/fri-01`)
  await p.getByText('Preview is available only to the signed-in instructor.').waitFor()
  assert.equal(await p.locator('.v3d, .scene-holder, .preview-banner').count(), 0, 'no village and no preview controls')
  // tampering with the preview store does not unlock anything
  await p.evaluate(() => { sessionStorage.setItem('ccv:preview:identity:fri-01', JSON.stringify({ studentId: 'preview-guest', first: 'x', last: 'y', course: 'z', confirmedAt: '' })); localStorage.setItem('ccv:demo:identity:fri-01', JSON.stringify({ studentId: 'preview-guest', first: 'x', last: 'y', course: 'z', confirmedAt: '' })) })
  await p.reload()
  await p.getByText('Preview is available only to the signed-in instructor.').waitFor()
  await p.goto(`${BASE}#/preview/awards`)
  await p.getByText('Preview is available only to the signed-in instructor.').waitFor()
  await p.goto(`${BASE}#/village/fri-01?preview=1`)
  await p.getByRole('heading', { name: /is locked/ }).waitFor()
  await p.context().close()
})

await t('preview: instructor walks a LOCKED village as a presenter — evaluations, self-restrictions, ranking — and nothing real changes', async () => {
  const p = await newPage({ graphics: 'low' })
  await p.goto(`${BASE}#/instructor`)
  await p.getByRole('button', { name: 'Enter the demo dashboard' }).click()
  await p.getByRole('heading', { name: 'Instructor Control Center' }).waitFor()
  assert.equal(await p.getByRole('link', { name: /^Preview Village/ }).count(), 4, 'one Preview Village button per session')
  const before = counts(await demoDb(p))
  await p.getByRole('link', { name: /Preview Village: Friday · MKTG 2241-01/ }).click()
  await p.getByText('INSTRUCTOR PREVIEW').waitFor()
  assert.match(await p.locator('.preview-banner').textContent(), /No real submissions are recorded/)
  await p.getByRole('radio', { name: /Presenter, Group 1/ }).check()
  await p.getByRole('button', { name: 'Enter the preview village' }).click()
  await p.locator('.progress-strip').waitFor()
  await shot(p, '40-preview-village')
  await p.getByRole('button', { name: 'List view' }).click()
  assert.equal(await p.locator('.list-house').count(), 4, 'three Friday 01 houses + the tree (real session content)')
  assert.match(await p.locator('.progress-strip').textContent(), /0\/2/, 'presenter has two eligible groups')
  // own group: view only (self-evaluation restriction)
  await p.locator('.list-house.state-own').getByRole('button', { name: 'View' }).click()
  assert.equal(await p.getByRole('button', { name: 'Submit evaluation' }).count(), 0)
  await p.keyboard.press('Escape')
  // unanswered validation: with questions left at 0 the review cannot be submitted
  await p.locator('.list-house.state-open').first().getByRole('button', { name: 'Evaluate' }).click()
  await p.getByRole('dialog').waitFor()
  for (let c = 0; c < 5; c++) await p.getByRole('button', { name: c === 4 ? 'Review →' : 'Next →' }).click()
  assert.equal(await p.getByRole('button', { name: 'Submit evaluation' }).isDisabled(), true, 'unanswered questions block submission')
  await p.keyboard.press('Escape')
  for (let i = 0; i < 2; i++) {
    await p.locator('.list-house.state-open').first().getByRole('button', { name: 'Evaluate' }).click()
    await submitOne(p)
    assert.match(await p.getByRole('dialog').textContent(), /No real academic records were created/)
    await p.getByRole('button', { name: 'Back to the village' }).click()
  }
  assert.match(await p.locator('.progress-strip').textContent(), /2\/2/)
  await p.locator('.list-house.tree').getByRole('button', { name: 'Rank' }).click()
  const selects = p.locator('.rank-select select')
  assert.equal(await selects.count(), 2, 'own group is not on the ballot (self-ranking restriction)')
  await selects.nth(0).selectOption('1'); await selects.nth(1).selectOption('0')
  await p.getByRole('button', { name: 'Review ranking →' }).click()
  await p.getByRole('button', { name: 'Submit ranking' }).click()
  await p.getByText(/this ranking was simulated in this browser tab only/).waitFor()
  await shot(p, '41-preview-ranking-done')
  // the simulated state lives only in sessionStorage under ccv:preview:
  const keys = await p.evaluate(() => ({ session: Object.keys(sessionStorage), local: Object.keys(localStorage) }))
  assert.ok(keys.session.some((k) => k.startsWith('ccv:preview:state:fri-01')))
  assert.equal(keys.local.filter((k) => k.startsWith('ccv:preview')).length, 0)
  assert.equal(keys.local.filter((k) => /^ccv:demo:(identity|draft|submitted|ranking|token):fri-01/.test(k)).length, 0, 'no student-side state for fri-01')
  assert.deepEqual(counts(await demoDb(p)), before, 'no evaluation, ballot, attendance, award or session change in the (demo) database')
  // reset clears only preview progress
  p.once('dialog', (d) => d.accept())
  await p.getByRole('button', { name: 'Reset Preview Progress' }).click()
  await p.getByRole('button', { name: 'Enter the preview village' }).waitFor()
  assert.equal(await p.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('ccv:preview:') && k.includes('fri-01')).length), 0)
  // exit preview → dashboard; the real village is still locked for students
  await p.getByRole('button', { name: 'Exit Preview' }).click()
  await p.getByRole('heading', { name: 'Instructor Control Center' }).waitFor()
  await p.goto(`${BASE}#/village/fri-01`)
  await p.getByRole('heading', { name: /is locked/ }).waitFor()
  assert.deepEqual(counts(await demoDb(p)), before)
  await p.context().close()
})

await t('preview: guest walks an OPEN village without touching the real one; Winners Reveal rehearsal publishes nothing', async () => {
  const p = await newPage({ graphics: 'low' })
  await p.goto(`${BASE}#/instructor`)
  await p.getByRole('button', { name: 'Enter the demo dashboard' }).click()
  await p.getByRole('heading', { name: 'Instructor Control Center' }).waitFor()
  const before = counts(await demoDb(p))
  await p.goto(`${BASE}#/preview/village/tue-02`)
  await p.getByRole('button', { name: 'Enter the preview village' }).click()
  await p.locator('.progress-strip').waitFor()
  await p.getByRole('button', { name: 'List view' }).click()
  assert.match(await p.locator('.progress-strip').textContent(), /0\/4/, 'guest may evaluate all four groups')
  await p.locator('.list-house.state-open').first().getByRole('button', { name: 'Evaluate' }).click()
  await submitOne(p)
  await p.getByRole('button', { name: 'Back to the village' }).click()
  // a real student in the same browser starts clean: no preview answers carried over
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Carol Snow')
  await p.getByRole('button', { name: 'List view' }).click().catch(() => {})
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ccv:demo:submitted:tue-02:preview')).length), 0)
  assert.deepEqual({ ...counts(await demoDb(p)), attendance: 0 }, { ...before, attendance: 0 }, 'preview added no evaluation or ballot')
  // Winners Reveal rehearsal
  await p.goto(`${BASE}#/preview/awards`)
  await p.getByText('INSTRUCTOR PREVIEW').waitFor()
  await p.locator('.sealed-award').nth(3).waitFor()
  await p.getByRole('button', { name: /Ceremony with FICTIONAL winners/ }).click()
  await p.getByRole('button', { name: /Open the People's Choice Award: Tuesday — MKTG 2241-01/ }).click()
  await p.locator('.award-card').first().waitFor()
  assert.match(await p.locator('.award-card').first().textContent(), /fictional/)
  assert.equal(await p.locator('.award-gift').count(), 7, 'rehearsal shows all seven categories')
  assert.equal(await p.locator('.award-gift.grand').count(), 3)
  await p.getByRole('button', { name: /Open the Campaign of the Season/ }).click()
  await p.locator('.award-gift.top .award-card').waitFor()
  assert.match(await p.locator('.award-gift.top .award-card').innerText(), /fictional/)
  await shot(p, '42-preview-reveal-rehearsal')
  await p.goto(`${BASE}#/awards`)
  await p.locator('.sealed-award').nth(3).waitFor()
  assert.equal(await p.locator('.award-card').count(), 0, 'the public page is still sealed')
  const after = await demoDb(p)
  assert.equal((after.snapshots ?? []).length, before.snapshots, 'no award snapshot was approved')
  await p.context().close()
})

await t('no production data touched: every request went to the local demo server', async () => {
  const outside = [...requests].filter((o) => o !== ORIGIN && !o.startsWith('data:') && !o.startsWith('blob:') && o !== 'null')
  assert.deepEqual(outside, [], `unexpected origins: ${outside.join(', ')}`)
})

await browser.close()
server.kill()
const failed = results.filter((r) => r[0] === 'FAIL').length
if (errors.length) console.log('Page errors:', [...new Set(errors)].join(' | '))
console.log(`\n${results.length - failed} passed, ${failed} failed. Screenshots: ${OUT}`)
process.exit(failed || errors.length ? 1 : 0)
