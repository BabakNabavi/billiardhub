/* آزمونِ قیفِ درخواستِ مربیان (lib/coach/funnel) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-coach-funnel.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const toUrl = js => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
const compile = (rel, swap = {}) => {
  let js = ts.transpileModule(readFileSync(join(ROOT, rel), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
  }).outputText
  for (const [from, to] of Object.entries(swap)) js = js.split(`'${from}'`).join(`'${to}'`)
  return toUrl(js)
}
const F = await import(compile('lib/coach/funnel.ts', { '../jalali': compile('lib/jalali.ts') }))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const NOW = Date.parse('2026-12-07T12:00:00Z')
const H = 3600_000
const at = h => new Date(NOW - h * H).toISOString()
const req = (coach, createdH, contactedH, status) => ({
  coach_id: coach, status: status ?? (contactedH == null ? 'new' : 'contacted'),
  created_at: at(createdH), contacted_at: contactedH == null ? null : at(contactedH),
})

check('میانه، نه میانگین', () => {
  assert.equal(F.median([]), null)
  assert.equal(F.median([5]), 5)
  assert.equal(F.median([1, 100, 3]), 3)
  assert.equal(F.median([4, 1, 3, 2]), 2.5)
})

check('قیفِ کل و هر مربی', () => {
  const reqs = [
    req('a', 100, 99),        // پاسخ در ۱ ساعت
    req('a', 100, 40),        // پاسخ در ۶۰ ساعت — بیرون از ۲۴ ساعت
    req('a', 72),             // بی‌پاسخ، ۷۲ ساعت ⟵ «بی‌پاسخ»
    req('b', 10),             // بی‌پاسخ ولی هنوز زیرِ ۴۸ ساعت
    req('b', 200, null, 'cancelled'),
  ]
  const views = [{ profile_id: 'a', views: 30 }, { profile_id: 'a', views: 10 }, { profile_id: 'c', views: 5 }]
  const f = F.buildFunnel(reqs, views, NOW)
  assert.deepEqual(f.total, { views: 45, requests: 5, contacted: 2, due24h: 4, contactedIn24h: 1, waiting: 1, responseMedianMin: 30 * 60 + 30 })
  assert.deepEqual(f.coaches.map(c => c.coachId), ['a', 'b', 'c'], 'بی‌پاسخ اول، بعد درخواست، بعد بازدید')
  const a = f.coaches[0]
  assert.equal(a.views, 40); assert.equal(a.requests, 3); assert.equal(a.waiting, 1); assert.equal(a.contactedIn24h, 1)
  assert.equal(f.coaches[1].due24h, 1, 'درخواستِ ۱۰ ساعته هنوز در مخرجِ ۲۴ ساعت نیست')
  const c = f.coaches[2]
  assert.equal(c.requests, 0); assert.equal(c.views, 5); assert.equal(c.responseMedianMin, null, 'بی‌تماس ⟵ —')
})

check('تماسِ سریع روی درخواستِ تازه در صورت و مخرج نمی‌آید', () => {
  const f = F.buildFunnel([req('a', 5, 4)], [], NOW)
  assert.equal(f.total.due24h, 0)
  assert.equal(f.total.contactedIn24h, 0)
  assert.equal(f.total.contacted, 1)
})

check('بازدیدِ ناخوانده «—» است، نه صفر', () => {
  const f = F.buildFunnel([req('a', 5, 4)], null, NOW)
  assert.equal(f.total.views, null)
  assert.equal(f.coaches[0].views, null)
})

check('درصد و زمان', () => {
  assert.equal(F.pct(1, 3), 33)
  assert.equal(F.pct(0, 0), null, 'مخرجِ صفر ⟵ —')
  assert.equal(F.responseDuration(0.2), '۱ دقیقه')
  assert.equal(F.responseDuration(45), '۴۵ دقیقه')
  assert.equal(F.responseDuration(180), '۳ ساعت')
  assert.equal(F.responseDuration(72 * 60), '۳ روز')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
