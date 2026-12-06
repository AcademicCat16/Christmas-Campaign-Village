/**
 * Browser tests (demo build, fictional data) + screenshots for visual QA.
 * Usage: npm run build && npm run test:e2e   (starts `vite preview` itself; uses installed Chrome or Edge)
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
const BASE = `http://localhost:${PORT}/Christmas-Campaign-Village/`

const server = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'pipe' })
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)) }

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'chrome' })
const results = []
const errors = []
async function t(name, fn) {
  const t0 = Date.now()
  try { await fn(); results.push(['PASS', name, Date.now() - t0]); console.log(`✔ ${name}`) }
  catch (e) { results.push(['FAIL', name, Date.now() - t0]); console.log(`✖ ${name}\n   ${e.message.split('\n')[0]}`) }
}
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  return p
}
const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) })
async function pass(p, course, name) {
  await p.getByRole('radio', { name: new RegExp(course) }).check()
  await p.locator('#name-select').selectOption({ label: name })
  await p.locator('.check input').check()
  await p.getByRole('button', { name: 'Enter the Village' }).click()
  await p.locator('.progress-strip').waitFor()
}
// Buildings breathe (chimney smoke, hover lift), so click the sign rather than waiting for a "stable" box.
const clickHouse = (loc) => loc.locator('.sign').first().click({ force: true })
async function answerAll(p) {
  for (let c = 0; c < 5; c++) {
    const ranges = p.locator('.cat-page input[type=range]')
    for (let i = 0; i < 2; i++) await ranges.nth(i).fill(String(40 + c * 10 + i))
    await p.getByRole('button', { name: c === 4 ? 'Review →' : 'Next →' }).click()
  }
}

// ------------------------------------------------------------------ tests
await t('home page: title and four entrances with statuses; upcoming is locked', async () => {
  const p = await newPage()
  await p.goto(BASE)
  await p.getByRole('heading', { name: 'Christmas Campaign Village' }).waitFor()
  await p.locator('.entrance').nth(3).waitFor()
  assert.equal(await p.locator('.entrance').count(), 4)
  const fri01 = p.locator('.entrance', { hasText: 'Friday — MKTG 2241-01' })
  assert.match(await fri01.textContent(), /Upcoming/)
  assert.equal(await fri01.getByRole('button').isDisabled(), true)
  assert.match(await p.locator('.entrance').nth(0).textContent(), /3 presenting groups/)
  assert.match(await p.locator('.entrance').nth(1).textContent(), /4 presenting groups/)
  await shot(p, '01-home')
  await p.context().close()
})

await t('festival pass, guest welcome, village with four houses, evaluation with sliders, submit, wreath, refresh persistence', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/village/tue-02`)
  await p.getByRole('dialog', { name: 'Festival Pass' }).waitFor()
  await shot(p, '02-festival-pass')
  await pass(p, 'MKTG 1101', 'Holly Winters')
  await p.getByText('Welcome, guest visitor!').waitFor()
  assert.equal(await p.locator('.bldg').count(), 4)
  await shot(p, '03-village-four-groups')
  await clickHouse(p.locator('.bldg', { hasText: 'Evergreen Hearth' }).first())
  const dlg = p.getByRole('dialog', { name: /Evaluate Group 1/ })
  await dlg.waitFor()
  assert.match(await dlg.textContent(), /0\/10/)
  // unanswered prevention: submit disabled on review with nothing answered
  await p.getByRole('tab', { name: /Review/ }).click()
  assert.equal(await p.getByRole('button', { name: 'Submit evaluation' }).isDisabled(), true)
  await p.getByRole('tab', { name: /Creative Impact/ }).click()
  // keyboard slider interaction
  const r1 = p.locator('.cat-page input[type=range]').first()
  await r1.focus(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight')
  assert.equal(await r1.inputValue(), '5')
  // numeric box alternative
  await p.locator('.num-box input').nth(1).fill('88')
  assert.match(await dlg.textContent(), /2\/10/)
  await shot(p, '04-evaluation-modal-sliders')
  await p.getByRole('button', { name: 'Next →' }).click()
  // partial draft survives a refresh
  await p.locator('.cat-page input[type=range]').first().fill('61')
  await p.reload()
  await clickHouse(p.locator('.bldg', { hasText: 'Evergreen Hearth' }).first())
  await p.getByRole('dialog', { name: /Evaluate Group 1/ }).waitFor()
  assert.match(await p.getByRole('dialog').textContent(), /3\/10/)
  await p.getByRole('tab', { name: /Creative Impact/ }).click()
  await answerAll(p)
  await shot(p, '05-evaluation-review')
  await p.getByRole('button', { name: 'Submit evaluation' }).click()
  await p.getByText('Evaluation received').waitFor()
  await p.getByRole('button', { name: 'Back to the village' }).click()
  await p.locator('.bldg.state-done').first().waitFor()
  await shot(p, '06-completed-building')
  await p.reload()
  await p.locator('.bldg.state-done').first().waitFor()
  assert.match(await p.locator('.progress-strip').textContent(), /1\/4/)
  await p.context().close()
})

await t('self-evaluation restriction: own house is view-only; same number in other section is evaluable', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/village/tue-01`)
  await pass(p, 'MKTG 2241-01', 'Joy Lantern') // fictional member of 2241-01 Group 4
  await p.locator('.bldg.state-own').waitFor()
  await clickHouse(p.locator('.bldg.state-own'))
  await p.getByText('This is your team’s house!').waitFor()
  await shot(p, '07-own-group')
  await p.getByRole('button', { name: 'Back to the village' }).click()
  assert.match(await p.locator('.progress-strip').textContent(), /0\/2/)
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 2241-01', 'Joy Lantern')
  assert.equal(await p.locator('.bldg.state-own').count(), 0, 'Group 4 of 2241-02 is not their group')
  assert.match(await p.locator('.progress-strip').textContent(), /0\/4/)
  await p.context().close()
})

await t('ranking: locked until evaluations done, then rank with dropdowns, review, submit', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/village/tue-01`)
  await pass(p, 'MKTG 1101', 'Ivy Chandler')
  await p.locator('.great-tree .tree-sign').click({ force: true })
  await p.getByText('The tree is waiting for you').waitFor()
  await p.getByRole('button', { name: 'Back to the village' }).click()
  for (const name of ['Juniper', 'Lantern Lane', 'Hollyberry']) {
    await clickHouse(p.locator('.bldg', { hasText: name }).first())
    await p.getByRole('dialog').waitFor()
    await answerAll(p)
    await p.getByRole('button', { name: 'Submit evaluation' }).click()
    await p.getByText('Evaluation received').waitFor()
    await p.getByRole('button', { name: 'Back to the village' }).click()
  }
  await shot(p, '08-three-group-village-done')
  await p.locator('.great-tree .tree-sign').click({ force: true })
  await p.getByRole('dialog', { name: 'Choose Your Favorite Campaigns' }).waitFor()
  await shot(p, '09-ranking-modal')
  const selects = p.locator('.rank-select select')
  assert.equal(await selects.count(), 3)
  await p.getByLabel('Rank for Group 6, Hollyberry Boutique').selectOption('0')
  await p.getByLabel('Rank for Group 4, Juniper & Pine Bakehouse').selectOption('1')
  await p.getByLabel('Rank for Group 3, Lantern Lane Tea Room').selectOption('2')
  await shot(p, '10-ranking-filled')
  await p.getByRole('button', { name: 'Review ranking →' }).click()
  assert.match(await p.locator('.rank-review').textContent(), /1st.*Hollyberry.*2nd.*Juniper.*3rd.*Lantern/s)
  await p.getByRole('button', { name: 'Submit ranking' }).click()
  await p.getByText('Thank you for choosing your favorites!').waitFor()
  await p.getByRole('button', { name: 'Back to the village' }).click()
  assert.match(await p.locator('.progress-strip').textContent(), /Ranking submitted/)
  await p.context().close()
})

await t('keyboard navigation: tab to a house and open it with Enter; Escape closes the dialog', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Holly Winters')
  await p.getByRole('button', { name: 'OK' }).click()
  let found = false
  for (let i = 0; i < 25; i++) {
    await p.keyboard.press('Tab')
    const lab = await p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
    if (/^Group \d/.test(lab)) { found = true; break }
  }
  assert.ok(found, 'a building receives keyboard focus')
  await shot(p, '11-keyboard-focus')
  await p.keyboard.press('Enter')
  await p.getByRole('dialog').waitFor()
  await p.keyboard.press('Escape')
  await p.getByRole('dialog').waitFor({ state: 'detached' })
  await p.context().close()
})

await t('list view and reduced motion support every function', async () => {
  const p = await newPage({ reducedMotion: 'reduce' })
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 1101', 'Carol Snow')
  assert.match(await p.getByRole('button', { name: /Reduced motion/ }).textContent(), /on/)
  await p.getByRole('button', { name: 'List view' }).click()
  assert.equal(await p.locator('.list-house').count(), 5)
  await shot(p, '12-list-view')
  await p.locator('.list-house', { hasText: 'Northstar' }).getByRole('button', { name: 'Evaluate' }).click()
  await p.getByRole('dialog').waitFor()
  await answerAll(p)
  await p.getByRole('button', { name: 'Submit evaluation' }).click()
  await p.getByText('Evaluation received').waitFor()
  await p.context().close()
})

await t('mobile layout (375×812): pass, village, evaluation modal fit the screen', async () => {
  const p = await newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  await p.goto(BASE)
  await shot(p, '13-mobile-home')
  await p.goto(`${BASE}#/village/tue-02`)
  await pass(p, 'MKTG 2241-02', 'Opal Juniper')
  await shot(p, '14-mobile-village')
  await p.locator('.bldg').first().dispatchEvent('click')
  await p.getByRole('dialog').waitFor()
  const box = await p.getByRole('dialog').boundingBox()
  assert.ok(box && box.width <= 375 && box.x >= 0, 'modal fits')
  await shot(p, '15-mobile-evaluation')
  const scrollW = await p.evaluate(() => document.documentElement.scrollWidth)
  assert.ok(scrollW <= 380, `no horizontal overflow (${scrollW})`)
  await p.context().close()
})

await t('instructor dashboard: sessions, analytics, awards approval, Excel export, gift reveal', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/instructor`)
  await p.getByRole('button', { name: 'Enter the demo dashboard' }).click()
  await p.getByRole('heading', { name: 'Instructor Control Center' }).waitFor()
  await shot(p, '16-dashboard-sessions')
  await p.getByRole('tab', { name: /Attendance/ }).click(); await shot(p, '17-dashboard-attendance')
  await p.getByRole('tab', { name: /Visual Analytics/ }).click(); await p.locator('.chart').first().waitFor(); await shot(p, '18-dashboard-analytics')
  await p.getByRole('tab', { name: /Ranking Results/ }).click(); await shot(p, '19-dashboard-rankings')
  await p.getByRole('tab', { name: /Data Quality/ }).click(); await shot(p, '20-dashboard-quality')
  // export
  await p.getByRole('tab', { name: /Export Center/ }).click()
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Download Christmas_Campaign_Village_Results.xlsx/ }).click()])
  assert.equal(dl.suggestedFilename(), 'Christmas_Campaign_Village_Results.xlsx')
  const file = path.join(OUT, 'export.xlsx'); await dl.saveAs(file)
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file)
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['01_Session_Summary', '02_Group_Scores', '03_Individual_Evaluations', '04_Ranking_Results', '05_Individual_Ballots', '06_Attendance', '07_Guest_Extra_Credit', '08_Awards', '09_Group_Membership'])
  const ev = wb.getWorksheet('03_Individual_Evaluations')
  assert.ok(ev.rowCount > 10); assert.equal(typeof ev.getRow(2).getCell(8).value, 'number'); assert.ok(ev.getRow(2).getCell(24).value instanceof Date)
  // awards: tie handling may require reasons; approve with reasons filled
  await p.getByRole('tab', { name: /Awards/ }).click()
  await shot(p, '21-dashboard-awards')
  for (const inp of await p.locator('input[placeholder="Required"]').all()) await inp.fill('Instructor decision (test)')
  for (const sel of await p.locator('td select').all()) { if (!(await sel.inputValue())) await sel.selectOption({ index: 1 }) }
  for (const inp of await p.locator('input[placeholder="Required"]').all()) await inp.fill('Instructor decision (test)')
  p.on('dialog', (d) => d.accept())
  await p.getByRole('button', { name: 'Approve award snapshot' }).click()
  await p.getByText('Award snapshot approved.').waitFor()
  // before reveal time: public page shows countdown, no winners
  const pub = await p.context().newPage() // same browser = same demo data
  await pub.goto(`${BASE}#/awards`)
  await pub.locator('.countdown').waitFor()
  await shot(pub, '22-award-countdown')
  assert.ok(!(await pub.content()).includes('award-winner'))
  // private preview
  await p.getByRole('button', { name: /Privately preview ceremony/ }).click()
  await p.locator('.ceremony').waitFor()
  // move reveal into the past (demo) → released
  await p.locator('input[type=date]').first().fill('2026-01-01')
  await p.getByRole('button', { name: 'Save reveal time' }).click()
  await p.getByText('Reveal time saved.').waitFor()
  await pub.reload()
  await pub.locator('.ceremony').waitFor()
  await pub.locator('.unwrap').first().click()
  await pub.locator('.award-card').first().waitFor()
  await shot(pub, '23-gift-reveal')
  // reset for other runs
  await p.evaluate(() => localStorage.clear())
  await p.context().close()
})

await t('student guide renders all eight steps', async () => {
  const p = await newPage()
  await p.goto(`${BASE}#/guide`)
  assert.equal(await p.locator('.guide-steps li').count(), 8)
  await shot(p, '24-student-guide')
  await p.context().close()
})

await browser.close()
server.kill()
const failed = results.filter((r) => r[0] === 'FAIL').length
if (errors.length) console.log('Page errors:', [...new Set(errors)].join(' | '))
console.log(`\n${results.length - failed} passed, ${failed} failed. Screenshots: ${OUT}`)
process.exit(failed || errors.length ? 1 : 0)
