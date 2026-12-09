/* آزمونِ شهرهای محلِ تدریسِ مربی (lib/coach/cities + فیلتر و صفحه‌ی شهری) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-coach-cities.mjs */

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
const C = await import(compile('lib/coach/cities.ts'))
const F = await import(compile('lib/coach/list-filter.ts'))
const P = await import(compile('lib/coach/city-pages.ts'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

check('پاک‌سازی: شهرِ اصلی، تکراری، خالی و شکلِ خراب بیرون؛ ترتیب می‌ماند', () => {
  const r = C.cleanExtraCities([
    { province: 'فارس', city: 'شیراز' }, { province: 'تهران', city: 'تهران' }, null, 5,
    { province: 'خراسان رضوی', city: '  مشهد ' }, { city: 'شیراز' }, 'اصفهان', { province: 'x' },
  ], 'تهران')
  assert.deepEqual(r, [
    { province: 'فارس', city: 'شیراز' }, { province: 'خراسان رضوی', city: 'مشهد' }, { province: '', city: 'اصفهان' },
  ])
  assert.deepEqual(C.cleanExtraCities('تهران'), [])
})

check('سقفِ ذخیره', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ province: 'p', city: 'c' + i }))
  assert.equal(C.cleanExtraCities(many).length, C.EXTRA_CITIES_MAX)
})

check('کارت سه شهرِ اول را نشان می‌دهد، اصلی اول', () => {
  const all = C.allCities('تهران', [{ city: 'شیراز' }, { city: 'مشهد' }, { city: 'اصفهان' }])
  assert.deepEqual(all, ['تهران', 'شیراز', 'مشهد', 'اصفهان'])
  assert.equal(C.cardCitiesLabel(all), 'تهران، شیراز، مشهد')
  assert.equal(C.cardCitiesLabel(['کرج']), 'کرج')
})

const card = (o) => ({
  slug: 's', name: 'n', province: 'تهران', city: 'تهران', cities: ['تهران'], provinces: ['تهران'],
  photo: '', disciplines: ['snooker'], verified: false, ratingAvg: 0, ratingCount: 0, sessionPrice: 0,
  since: null, gender: '', teachesWomen: false, levels: [], isDemo: false, hasStory: false, ...o,
})
const multi = card({ slug: 'm', cities: ['تهران', 'شیراز', 'مشهد'], provinces: ['تهران', 'فارس', 'خراسان رضوی'] })
const solo = card({ slug: 'o' })

check('فیلترِ شهر و استان هر شهرِ مربی را می‌سنجد', () => {
  const f = { ...F.EMPTY_FILTERS }
  assert.equal(F.matchesFilters(multi, { ...f, city: 'مشهد' }), true)
  assert.equal(F.matchesFilters(solo, { ...f, city: 'مشهد' }), false)
  assert.equal(F.matchesFilters(multi, { ...f, province: 'فارس' }), true)
  assert.equal(F.matchesFilters(solo, { ...f, province: 'فارس' }), false)
  assert.equal(F.matchesFilters(multi, { ...f, province: 'تهران', city: 'تهران' }), true)
})

check('گزینه‌های فیلتر شهرهای دیگر را هم دارند', () => {
  assert.deepEqual(F.provinceOptions([multi, solo]).sort(), ['تهران', 'خراسان رضوی', 'فارس'].sort())
  assert.deepEqual(F.cityOptions([multi, solo], 'فارس'), ['شیراز'])
  assert.ok(F.cityOptions([multi, solo], '').includes('مشهد'))
})

check('صفحه‌ی شهری: مربی در همه‌ی شهرهایش شمرده می‌شود', () => {
  const counts = Object.fromEntries(P.citiesWithCoaches([multi, solo]).map(c => [c.city, c.count]))
  assert.deepEqual(counts, { 'تهران': 2, 'شیراز': 1, 'مشهد': 1 })
  assert.equal(P.teachesIn(multi, 'شیراز'), true)
  assert.equal(P.teachesIn(solo, 'شیراز'), false)
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
