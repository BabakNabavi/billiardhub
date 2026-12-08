/* آزمونِ قفلِ هویتِ تأییدشده در پنلِ ادمین — بی‌دیتابیس (متنِ کد).
       node scripts/test-identity-lock.mjs

   قاعده (خواستِ مالک، آذرِ ۱۴۰۵): پس از احراز هویت، نام، نام خانوادگی، کد ملی
   و تاریخ تولد ثابت‌اند — نه کاربر می‌تواند عوضشان کند، نه ادمین. */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const route = read('app/api/admin/users/route.ts')
const dialog = read('components/admin/UserDetailDialog.tsx')
const verify = read('app/api/auth/verify/national-id/route.ts')
const profile = read('app/api/users/profile/route.ts')

check('فیلدهای قفل همان‌هایی‌اند که استعلام می‌نویسد', () => {
  assert.match(route, /const IDENTITY_LOCKED = \['firstName', 'lastName', 'national_id', 'birth_date'\] as const/)
  for (const k of ['firstName', 'lastName', 'birth_date: birthDate', 'national_id_verified: true']) assert.ok(verify.includes(k), k)
})

check('سرور: ادمین فیلدِ هویتیِ حسابِ تأییدشده را عوض نمی‌کند (۴۰۳ پیش از ذخیره)', () => {
  const lock = route.indexOf('if (prev.national_id_verified === true && lockedNow.length)')
  assert.ok(lock > 0)
  assert.ok(lock < route.indexOf(".update(patch).eq('id', userId)"), 'قفل باید پیش از update باشد')
  assert.match(route.slice(lock, lock + 300), /status: 403/)
  /* ستونِ پرچم در ردیفِ «پیش» خوانده می‌شود */
  assert.match(route, /'national_id', 'national_id_verified',/)
})

check('فرمِ ادمین: همان چهار فیلد برای حسابِ تأییدشده خاموش است', () => {
  assert.match(dialog, /const IDENTITY_KEYS = new Set\(\['firstName', 'lastName', 'national_id', 'birth_date'\]\)/)
  assert.match(dialog, /locked=\{u\.national_id_verified === true && IDENTITY_KEYS\.has\(f\.key\)\}/)
  assert.match(dialog, /disabled=\{locked\}/)
})

check('کاربر هم از پیش نمی‌توانست این‌ها را عوض کند', () => {
  assert.match(profile, /const blocked = \['firstName', 'lastName', 'nationalId', 'national_id', 'birthDate', 'birth_date'/)
})

console.log(`\n${count} آزمون گذشت`)
