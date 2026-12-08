/* آزمونِ انواع کلاس و بسته‌های مربی (lib/coach/offerings) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-coach-offerings.mjs */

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
const O = await import(compile('lib/coach/offerings.ts', { '../jalali': compile('lib/jalali.ts') }))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

check('انواع: ترتیبِ ثابت، بی‌تکرار، نوعِ ناشناخته و شکلِ خراب بیرون', () => {
  const r = O.cleanOfferings([
    { kind: 'consult', minutes: 30, price: 400000 },
    null, 'x', [], { kind: 'private', minutes: 60 },
    { kind: 'group', minutes: '90', price: '-5', groupMax: 6, note: '  باشگاه نیلوفر  ' },
    { kind: 'consult', minutes: 45, price: 1 },
  ])
  assert.deepEqual(r, [
    { kind: 'group', minutes: 90, price: 0, groupMax: 6, note: 'باشگاه نیلوفر' },
    { kind: 'consult', minutes: 30, price: 400000 },
  ])
  assert.deepEqual(O.cleanOfferings({ kind: 'group' }), [], 'شیء به‌جای آرایه')
})

check('انواع: مدتِ نامعتبر ⟵ ۶۰، سقفِ قیمت، groupMax فقط برای گروهی', () => {
  const [g, o] = O.cleanOfferings([
    { kind: 'group', minutes: 5, price: 9e12, groupMax: 50 },
    { kind: 'online', minutes: 45, price: 100, groupMax: 4, note: 'ن'.repeat(200) },
  ])
  assert.equal(g.minutes, 60); assert.equal(g.price, O.PRICE_MAX); assert.equal('groupMax' in g, false)
  assert.equal('groupMax' in o, false); assert.equal(o.note.length, O.NOTE_MAX)
})

check('بسته: بی‌جلسه حذف، سقفِ سه، مرتب به جلسه؛ مهلتِ قدیمی نادیده', () => {
  const r = O.cleanPackages([
    { id: 'a', sessions: 8, price: 4000000 },
    { id: 'b', sessions: 1, price: 1 },
    { id: 'd', sessions: 4, price: 2200000 },
    { id: 'bad id!', sessions: 10, price: 1 },
    { id: 'e', sessions: 12, price: 1 },
  ])
  assert.deepEqual(r.map(p => p.sessions), [4, 8, 10])
  assert.equal(r[2].id, 'p10', 'شناسه‌ی نامعتبر ساخته می‌شود')
  assert.equal('validWeeks' in r[1], false, 'مهلتِ استفاده دیگر نیست')
  assert.deepEqual(O.cleanPackages(null), [])
})

check('بسته‌ی آموزشی: عنوان و سرفصل‌ها پاک‌سازی می‌شوند', () => {
  const [p] = O.cleanPackages([{ id: 'a', sessions: 8, price: 0, title: '  آموزش پایه  ' + 'ن'.repeat(80),
    topics: ['• استنس', '', 'کنترل سفید', 'کنترل سفید', 42, ...Array.from({ length: 12 }, (_, i) => 'مورد ' + i)] }])
  assert.equal(p.title.length, O.PACKAGE_TITLE_MAX)
  assert.ok(p.title.startsWith('آموزش پایه'))
  assert.deepEqual(p.topics.slice(0, 2), ['استنس', 'کنترل سفید'], 'نشانه‌ی اولِ سطر، خالی و تکراری بیرون')
  assert.equal(p.topics.length, O.PACKAGE_TOPICS_MAX)
  assert.deepEqual(O.cleanTopics('الف\n\n - ب '), ['الف', 'ب'], 'متنِ چندخطیِ textarea')
  const [bare] = O.cleanPackages([{ id: 'b', sessions: 4, price: 0, title: '   ', topics: ['  '] }])
  assert.equal('title' in bare, false); assert.equal('topics' in bare, false)
})

check('مشکل‌های پنل پیش از ذخیره', () => {
  assert.deepEqual(O.offeringsProblems([{ kind: 'group', minutes: 60, price: 0, groupMax: 4 }], [{ id: 'a', sessions: 8, price: 0 }]), [])
  const p = O.offeringsProblems([{ kind: 'online', minutes: 0, price: 0 }, { kind: 'group', minutes: 60, price: 0, groupMax: 1 }],
    [{ id: 'a', sessions: 1, price: 0 }])
  assert.equal(p.length, 3)
  assert.match(p[0], /۴۸۰/, 'ارقامِ فارسی در پیام')
  const over = O.offeringsProblems([{ kind: 'consult', minutes: 60, price: O.PRICE_MAX + 1 }],
    [{ id: 'a', sessions: 8, price: O.PRICE_MAX + 1 }, { id: 'b', sessions: 8, price: 0 }])
  assert.equal(over.length, 3, 'سقفِ مبلغ دو بار + بسته‌ی هم‌جلسه')
})

check('هر جلسه در بسته و درصدِ صرفه‌جویی', () => {
  const pkg = { id: 'a', sessions: 8, price: 4_000_000 }
  assert.deepEqual(O.packageUnit(pkg, 600_000), { perSession: 500_000, savePct: 16 }, '۱۶٫۷٪ رو به پایین')
  assert.deepEqual(O.packageUnit(pkg, 0), { perSession: 500_000, savePct: null }, 'جلسه‌ی تکی توافقی')
  assert.deepEqual(O.packageUnit(pkg, 450_000), { perSession: 500_000, savePct: null }, 'گران‌تر از تکی ⟵ بی‌ادعا')
  assert.equal(O.packageUnit({ ...pkg, price: 0 }, 600_000), null)
  assert.equal(O.packageUnit({ ...pkg, sessions: 0 }, 600_000), null, 'فیلدِ پاک‌شده ⟵ بی‌تقسیم بر صفر')
  assert.equal(O.packageUnit({ id: 'b', sessions: 3, price: 1_000_000 }, 0).perSession, 333_000, 'گرد به هزار تومان')
  assert.equal(O.packageUnit({ id: 'c', sessions: 10, price: 5_970_000 }, 600_000).savePct, null, '۰٫۵٪ ⟵ ادعا نه')
  assert.equal(O.packageUnit({ id: 'd', sessions: 10, price: 5_400_000 }, 600_000).savePct, 10)
})

check('پیوند به فرمِ درخواست و پیش‌پرکردن', () => {
  assert.equal(O.requestOfferParam({ kind: 'group' }), 'group')
  assert.equal(O.requestOfferParam({ sessions: 8 }), 'pkg-8')
  assert.deepEqual(O.offerPrefill('consult'), { kind: 'consult', message: '' })
  assert.deepEqual(O.offerPrefill('group'), { kind: 'class', message: 'درباره‌ی کلینیک گروهی: ' })
  assert.deepEqual(O.offerPrefill('pkg-8'), { kind: 'class', message: 'درباره‌ی بسته‌ی ۸ جلسه‌ای: ' })
  assert.equal(O.offerPrefill('pkg-99'), null)
  assert.equal(O.offerPrefill('<script>'), null)
  assert.equal(O.offerPrefill(null), null)
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
