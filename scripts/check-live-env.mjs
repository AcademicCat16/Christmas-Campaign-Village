// Guards the LIVE build: the frontend may only ever carry the Supabase URL and a PUBLISHABLE key.
// Usage: node scripts/check-live-env.mjs          (checks the environment before building)
//        node scripts/check-live-env.mjs --dist   (checks the built files)
// Never prints key values.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const fail = (m) => { console.error(`check-live-env: FAILED — ${m}`); process.exit(1) }
const url = (process.env.VITE_SUPABASE_URL ?? '').trim()
const key = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
if (process.env.VITE_APP_MODE !== 'live') fail('VITE_APP_MODE is not "live"')
if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)) fail('VITE_SUPABASE_URL is missing or not a Supabase project URL')
if (!key) fail('VITE_SUPABASE_ANON_KEY is missing')
if (key.startsWith('sb_secret_')) fail('a SECRET key was supplied; only the publishable key may be used in the frontend')
if (!key.startsWith('sb_publishable_')) {
  // legacy JWT keys: accept only role "anon"
  const parts = key.split('.')
  let role = ''
  try { role = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8')).role } catch { /* not a JWT */ }
  if (role !== 'anon') fail('the key is neither a publishable key nor a legacy anon key')
}

if (process.argv.includes('--dist')) {
  const files = []
  const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p) } }
  walk('dist')
  const all = files.filter((f) => /\.(js|html|css|json|map|txt)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')])
  if (files.some((f) => f.endsWith('.map'))) fail('source maps are present in dist')
  if (!all.some(([, t]) => t.includes(url))) fail('the built site does not contain the Supabase URL — not a live build')
  for (const [f, t] of all) {
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(t)) fail(`${f} contains a secret key`)
    if (/service_role/.test(t)) fail(`${f} mentions service_role`)
  }
  console.log(`check-live-env: live build OK (${files.length} files; URL present, publishable key only, no source maps).`)
} else {
  console.log('check-live-env: environment OK (live mode, Supabase URL, publishable key).')
}
