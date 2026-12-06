/* آزمونِ «معتبر تا»ِ کارتِ مربیگری (lib/coach/credential + قاعده‌ی private-fields) —
   بی‌دیتابیس، بی‌شبکه، بی‌وابستگی.
       node scripts/test-coach-credential.mjs */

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

const jalali = compile('lib/jalali.ts')
const C = await import(compile('lib/coach/credential.ts', { '../jalali': jalali }))
const P = await import(compile('lib/profiles/private-fields.ts'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

check('قالب: فقط YYYY/MM شمسی', () => {
  assert.deepEqual(C.parseValidUntil('1406/12'), { y: 1406, m: 12 })
  assert.deepEqual(C.parseValidUntil(' 1405/01 '), { y: 1405, m: 1 })
  for (const bad of ['1406/13', '1406/00', '1406/1', '06/12', '1406-12', '1406/', '/12', '', null, 1406, '۱۴۰۶/۱۲']) {
    assert.equal(C.parseValidUntil(bad), null, String(bad))
  }
  assert.equal(C.formatValidUntil(1406, 3), '1406/03')
  assert.equal(C.validUntilLabel('1406/12'), 'اسفند ۱۴۰۶')
  assert.equal(C.validUntilLabel('bad'), '')
})

check('وضعیت: تا پایانِ همان ماه معتبر؛ همین ماه و ماهِ بعد «رو به پایان»', () => {
  const now = { y: 1405, m: 9 }
  assert.equal(C.credentialState('1405/08', now), 'expired')
  assert.equal(C.credentialState('1404/12', now), 'expired')
  assert.equal(C.credentialState('1405/09', now), 'expiring')
  assert.equal(C.credentialState('1405/10', now), 'expiring')
  assert.equal(C.credentialState('1405/11', now), 'valid')
  assert.equal(C.credentialState('1406/01', { y: 1405, m: 12 }), 'expiring', 'از سال عبور می‌کند')
  assert.equal(C.credentialState('', now), null)
})

check('امروزِ شمسی به وقتِ تهران (سرور UTC است)', () => {
  /* ۱۶ آذر ۱۴۰۵ = ۷ دسامبر ۲۰۲۶؛ ۲۲:۰۰ UTCِ ۲۰ مارس ۲۰۲۷ در تهران بامدادِ ۱ فروردین ۱۴۰۶ است */
  assert.deepEqual(C.jalaliNowTehran(new Date('2026-12-07T08:00:00Z')), { y: 1405, m: 9 })
  assert.deepEqual(C.jalaliNowTehran(new Date('2027-03-20T22:00:00Z')), { y: 1406, m: 1 })
  assert.deepEqual(C.validYearOptions({ y: 1405, m: 9 }), [1404, 1405, 1406, 1407, 1408, 1409, 1410, 1411])
})

check('تغییرِ تاریخ، شماره یا تصویرِ کارت ⟵ بررسیِ دوباره', () => {
  const existing = { licenseNumber: '12345', data: { credentialValidUntil: '1406/12', certificate: { url: 'https://x/a.jpg' } } }
  const same = { credentialValidUntil: '1406/12', certificate: { name: 'a', url: 'https://x/a.jpg' } }
  assert.equal(C.coachCredentialChanged(existing, same, '12345'), false, 'بی‌تغییر')
  assert.equal(C.coachCredentialChanged(existing, same, undefined), false, 'ویرایشِ درجا شماره نمی‌فرستد')
  assert.equal(C.coachCredentialChanged(existing, { ...same, credentialValidUntil: '1408/12' }, '12345'), true, 'تمدیدِ ادعایی')
  assert.equal(C.coachCredentialChanged(existing, { ...same, credentialValidUntil: undefined }, '12345'), true, 'حذفِ تاریخ')
  assert.equal(C.coachCredentialChanged(existing, same, '99999'), true, 'شماره‌ی دیگر')
  assert.equal(C.coachCredentialChanged(existing, { ...same, certificate: { url: 'https://x/b.jpg' } }, '12345'), true, 'مدرکِ دیگر')
  assert.equal(C.coachCredentialChanged({ licenseNumber: null, data: {} }, {}, ''), false, 'null و خالی یکی‌اند')
})

check('صفحه‌ی عمومی: تاریخ فقط پس از تأییدِ مدرک', () => {
  const row = { slug: 'c', licenseVerified: false, licenseNumber: '12345', data: { credentialValidUntil: '1406/12', certificate: { url: 'u' }, city: 'تهران' } }
  const hidden = P.withoutPrivateFields(row, { keepOwnerId: true })
  assert.equal(hidden.data.credentialValidUntil, undefined, 'تأییدنشده پنهان')
  assert.equal(hidden.licenseNumber, undefined, 'شماره خصوصی')
  assert.equal(hidden.data.certificate, undefined, 'تصویرِ مدرک خصوصی')
  assert.equal(hidden.data.city, 'تهران')
  const shown = P.withoutPrivateFields({ ...row, licenseVerified: true }, { keepOwnerId: true })
  assert.equal(shown.data.credentialValidUntil, '1406/12', 'تأییدشده دیده می‌شود')
  assert.equal(shown.licenseNumber, undefined, 'شماره همچنان خصوصی')
  assert.equal(row.data.credentialValidUntil, '1406/12', 'ورودی دست نمی‌خورد')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
