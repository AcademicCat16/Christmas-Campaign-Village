// Quick visual check: node tests/shot.mjs <route e.g. village/tue-02> <out.png> [width] [height]
import { chromium } from 'playwright-core'
const [hash = '', out = 'tests/output/shot.png', w = '1440', h = '900'] = process.argv.slice(2)
const b = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'chrome' })
const p = await b.newPage({ viewport: { width: Number(w), height: Number(h) } })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
await p.goto(`http://localhost:4410/Christmas-Campaign-Village/${hash ? '#/' + hash : ''}`)
await p.waitForTimeout(1500)
if (process.env.PASS) {
  const [course, name] = process.env.PASS.split('|')
  await p.getByLabel(course, { exact: false }).check()
  await p.locator('#name-select').selectOption({ label: name })
  await p.locator('.check input').check()
  await p.getByRole('button', { name: 'Enter the Village' }).click()
  await p.waitForTimeout(1200)
}
await p.screenshot({ path: out })
await b.close()
