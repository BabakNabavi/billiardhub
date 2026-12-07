/* آزمونِ ساعتِ کاری و تلفنِ JSON-LDِ باشگاه (lib/clubs/schema-hours) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-club-schema.mjs

   همان الگوی test-club-open-status: working-hours با transpileModule بار می‌شود و
   وارداتِ '@/lib/…' با نشانیِ داده‌ی آن جایگزین. */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(ROOT, rel), 'utf8')
const toUrl = src => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText).toString('base64')
const whUrl = toUrl(read('lib/booking/working-hours.ts'))
const src = read('lib/clubs/schema-hours.ts')
  .replace(/(['"])@\/lib\/booking\/working-hours\1/, JSON.stringify(whUrl))
const { openingHoursSpec, intlTel } = await import(toUrl(src))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const DAYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday']
const week = (day = { isOpen: true, open: '10:00', close: '23:45' }) =>
  Object.fromEntries(DAYS.map(d => [d, { ...day }]))
const S = d => `https://schema.org/${d[0].toUpperCase()}${d.slice(1)}`

check('هفته‌ی یکسان ⇒ یک مدخل با هفت روز، شنبه اول', () => {
  const r = openingHoursSpec(week())
  assert.equal(r.length, 1)
  assert.deepEqual(r[0], { '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS.map(S), opens: '10:00', closes: '23:45' })
})

check('روزِ تعطیل نمی‌آید (یعنی بسته)', () => {
  const h = week(); h.friday = { isOpen: false }
  const days = openingHoursSpec(h).flatMap(g => g.dayOfWeek)
  assert.ok(!days.includes(S('friday')))
  assert.equal(days.length, 6)
})

check('یک روزِ نامعلوم ⇒ هیچ ساعتی — جا انداختنش در schema.org یعنی «تعطیل»', () => {
  const missing = week(); delete missing.thursday
  assert.deepEqual(openingHoursSpec(missing), [])
  const bad = week(); bad.monday = { isOpen: true, open: '9:00', close: '22:00' }
  assert.deepEqual(openingHoursSpec(bad), [])
})

check('ساعتِ متفاوت ⇒ مدخلِ جدا', () => {
  const h = week(); h.friday = { isOpen: true, open: '14:00', close: '22:00' }
  const r = openingHoursSpec(h)
  assert.equal(r.length, 2)
  assert.deepEqual(r.find(g => g.opens === '14:00').dayOfWeek, [S('friday')])
})

check('تا نیمه‌شب (24:00 و 00:00ِ قدیمی) ⇒ 23:59', () => {
  assert.equal(openingHoursSpec(week({ isOpen: true, open: '10:00', close: '24:00' }))[0].closes, '23:59')
  assert.equal(openingHoursSpec(week({ isOpen: true, open: '10:00', close: '00:00' }))[0].closes, '23:59')
})

check('۲۴ ساعته (close = open) ⇒ 00:00 تا 23:59', () => {
  const r = openingHoursSpec(week({ isOpen: true, open: '08:00', close: '08:00' }))
  assert.equal(r.length, 1)
  assert.equal(r[0].opens, '00:00'); assert.equal(r[0].closes, '23:59')
})

check('۲۴ ساعته‌ی وسطِ روز پس از روزِ تعطیل ⇒ بازه‌ی شبانه، نه از نیمه‌شب', () => {
  const h = week({ isOpen: true, open: '08:00', close: '08:00' }); h.friday = { isOpen: false }
  const r = openingHoursSpec(h)
  /* شنبه پس از جمعه‌ی تعطیل: از ۸ صبح تا ۷:۵۹ِ فردا — پیش از ۸ بسته است */
  const sat = r.find(g => g.dayOfWeek.includes(S('saturday')))
  assert.equal(sat.opens, '08:00'); assert.equal(sat.closes, '07:59')
  /* یک‌شنبه: شیفتِ شنبه تا ۸ ادامه دارد ⇒ پیوسته */
  const sun = r.find(g => g.dayOfWeek.includes(S('sunday')))
  assert.equal(sun.opens, '00:00'); assert.equal(sun.closes, '23:59')
  /* ۲۴ ساعته‌ای که از نیمه‌شب شروع می‌شود، پس از تعطیلی هم پیوسته است */
  const z = week({ isOpen: true, open: '00:00', close: '00:00' }); z.friday = { isOpen: false }
  const zs = openingHoursSpec(z).find(g => g.dayOfWeek.includes(S('saturday')))
  assert.equal(zs.opens, '00:00'); assert.equal(zs.closes, '23:59')
})

check('عبور از نیمه‌شب دست‌نخورده می‌رود (closes کوچک‌تر — قاعده‌ی گوگل)', () => {
  const r = openingHoursSpec(week({ isOpen: true, open: '18:00', close: '02:00' }))[0]
  assert.equal(r.opens, '18:00'); assert.equal(r.closes, '02:00')
})

check('ساعتِ ثبت‌نشده ⇒ هیچ مدخلی', () => {
  for (const raw of [null, undefined, '', {}, [], 'x']) assert.deepEqual(openingHoursSpec(raw), [])
})

check('تلفن: فقط شماره‌ی کاملِ ۱۱ رقمی ⇒ +98', () => {
  assert.equal(intlTel('02122859551'), '+982122859551')
  assert.equal(intlTel('09121234567'), '+989121234567')
  /* بی‌کدِ شهر (iranTel کد پیدا نکرد) — نیمه‌شماره در نتیجه‌ی گوگل نمی‌رود */
  assert.equal(intlTel('22859551'), null)
  assert.equal(intlTel(''), null)
  assert.equal(intlTel('0212285'), null)
  /* «۰۰…» پیش‌شماره‌ی بین‌المللی است — «+980…» نسازد */
  assert.equal(intlTel('00982122859'), null)
})

check('لایه‌ی صفحه از همین‌ها می‌خواند و امتیاز را فقط با نظر می‌گذارد', () => {
  const layout = read('app/clubs/[id]/layout.tsx')
  assert.ok(layout.includes('openingHoursSpec(c.workingHours)'))
  assert.ok(layout.includes('intlTel(iranTel('))
  assert.ok(/ratingCount > 0 && ratingAvg > 0/.test(layout), 'aggregateRating بی‌نظر نمی‌آید')
  assert.ok(!/priceRange/.test(layout.replace(/\/\*[\s\S]*?\*\//g, '')), 'priceRange بی‌داده ساختگی است')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
