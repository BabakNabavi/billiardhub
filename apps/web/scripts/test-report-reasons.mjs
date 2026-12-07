/* آزمونِ دلیل‌های گزارشِ تخلف (lib/moderation/reasons) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-report-reasons.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(ROOT, rel), 'utf8')
const js = ts.transpileModule(read('lib/moderation/reasons.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
const M = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const COACH = M.COACH_REPORT_REASONS
const CLUB = M.CLUB_REPORT_REASONS
const DECLARED = new Map(M.REPORT_REASONS.map(r => [r.code, r.label]))
/* ملی‌پیامک این واژه‌ها را حتی در مقدارِ متغیر رد می‌کند (docs/sms-patterns.md).
   «تخلف»: آذرِ ۱۴۰۵ — اپراتور فیلترش کرده، متنِ ۵۱۳۱۷۷ به همین دلیل ارسال نمی‌شد. */
const FILTERED = ['کلاهبرداری', 'خلاف', 'تخلف']

check('مربی و باشگاه فهرستِ خودشان را می‌گیرند، بقیه فهرستِ آگهی', () => {
  assert.equal(M.reportReasonsFor('coach'), COACH)
  assert.equal(M.reportReasonsFor('club'), CLUB)
  /* `targetType` از بدنه‌ی درخواست می‌آید — نامِ prototype نباید تابع برگرداند */
  for (const t of ['product', 'user', 'media', 'ad', '', 'toString', '__proto__', 'constructor']) {
    assert.equal(M.reportReasonsFor(t), M.REPORT_REASONS, `نوعِ «${t}»`)
  }
})

check('فهرستِ باشگاه: بی‌دلیلِ آگهی و مربی، کدِ یکتا، «موارد دیگر» آخر، برچسبِ امن برای متغیر', () => {
  assert.equal(new Set(CLUB.map(r => r.code)).size, CLUB.length)
  assert.equal(CLUB.at(-1).code, 'other')
  const AD_ONLY = ['fake', 'sold', 'price', 'duplicate', 'scam', 'illegal']
  assert.ok(!CLUB.some(r => AD_ONLY.includes(r.code) || r.code.startsWith('coach_')), 'کدِ آگهی/مربی در فهرستِ باشگاه')
  assert.ok(!M.REPORT_REASONS.some(r => r.code.startsWith('club_')), 'کدِ باشگاه در فهرستِ آگهی')
  for (const r of CLUB) {
    assert.ok(!/آگهی|کالا|معامله|مربی|شاگرد/.test(r.label), `دلیلِ نامربوط در فهرستِ باشگاه: ${r.label}`)
    for (const w of FILTERED) assert.ok(!r.label.includes(w), `واژه‌ی فیلترشده «${w}»: ${r.label}`)
    /* مقدارِ متغیرِ پیامک: بی‌پرانتز و بی‌ویرگول */
    assert.ok(!/[()،,]/.test(r.label), `نشانه‌ی ناامن در برچسب: ${r.label}`)
  }
})

check('فهرستِ مربی: بی‌دلیلِ آگهی، کدِ یکتا، «موارد دیگر» آخر', () => {
  assert.equal(new Set(COACH.map(r => r.code)).size, COACH.length)
  assert.equal(COACH.at(-1).code, 'other')
  const AD_ONLY = ['fake', 'sold', 'price', 'duplicate', 'scam', 'illegal']
  assert.ok(!COACH.some(r => AD_ONLY.includes(r.code)), 'کدِ ویژه‌ی آگهی در فهرستِ مربی')
  assert.ok(!M.REPORT_REASONS.some(r => r.code.startsWith('coach_')), 'کدِ مربی در فهرستِ آگهی')
  for (const r of COACH) {
    assert.ok(!/آگهی|کالا|معامله/.test(r.label), `دلیلِ آگهی در فهرستِ مربی: ${r.label}`)
  }
  for (const r of [...COACH, ...M.REPORT_REASONS]) {
    for (const w of FILTERED) assert.ok(!r.label.includes(w), `واژه‌ی فیلترشده «${w}»: ${r.label}`)
  }
})

check('زبانه‌ی کهنه: دلیلِ فهرستِ دیگر شناخته می‌شود، کدِ بی‌معنا نه', () => {
  assert.equal(M.reportReasonOfOtherList('coach', 'sold'), true)
  assert.equal(M.reportReasonOfOtherList('product', 'coach_conduct'), true)
  assert.equal(M.reportReasonOfOtherList('coach', 'coach_conduct'), false)
  assert.equal(M.reportReasonOfOtherList('coach', 'nonsense'), false)
  assert.equal(M.reportReasonOfOtherList('club', 'sold'), true)
  assert.equal(M.reportReasonOfOtherList('product', 'club_booking'), true)
  assert.equal(M.reportReasonOfOtherList('club', 'club_booking'), false)
  assert.equal(M.reportReasonOfOtherList('club', 'contact'), false)
})

check('کدِ مشترک همان برچسبِ اعلام‌شده را دارد', () => {
  for (const r of [...COACH, ...CLUB]) {
    if (DECLARED.has(r.code)) assert.equal(r.label, DECLARED.get(r.code), `کدِ ${r.code}`)
  }
})

check('پیامک فقط مقدارِ اعلام‌شده می‌گیرد — دلیلِ تازه‌ی مربی ⇒ نزدیک‌ترینِ اعلام‌شده', () => {
  for (const r of [...COACH, ...CLUB, ...M.REPORT_REASONS]) {
    const sms = M.reportLabel(r.code)
    assert.ok([...DECLARED.values()].includes(sms), `مقدارِ اعلام‌نشده در پیامک: ${sms}`)
  }
  /* فوری‌ترین دلیل در پیامک با «موارد دیگر» یکی نشود */
  assert.equal(M.reportLabel('coach_conduct'), DECLARED.get('abuse'))
  assert.equal(M.reportLabel('coach_noshow'), 'موارد دیگر')
  assert.equal(M.reportLabel('club_staff'), DECLARED.get('abuse'))
  assert.equal(M.reportLabel('club_booking'), 'موارد دیگر')
  /* فهرستِ آگهی همان پیامکِ قبلی را می‌فرستد */
  for (const r of M.REPORT_REASONS) assert.equal(M.reportLabel(r.code), r.label)
})

check('دلیل‌های تازه‌ی مربی و باشگاه در سندِ تیکتِ ملی‌پیامک هستند', () => {
  const doc = readFileSync(join(ROOT, '../../docs/sms-patterns.md'), 'utf8')
  for (const r of [...COACH, ...CLUB]) if (!DECLARED.has(r.code)) assert.ok(doc.includes(r.label), `در docs/sms-patterns.md نیست: ${r.label}`)
})

check('متنِ تازه‌ی report_created: بی «تخلف» و فهرستِ کاملِ متغیرِ ۱ هر برچسب را دارد', () => {
  /* autocrlf=true: سند ممکن است با CRLF روی دیسک باشد */
  const doc = readFileSync(join(ROOT, '../../docs/sms-patterns.md'), 'utf8').replace(/\r\n/g, '\n')
  const sec = doc.slice(doc.indexOf('## ۱۴)'), doc.indexOf('## ۱۵)'))
  const body = /```\n([\s\S]*?)```/.exec(sec)?.[1] ?? ''
  assert.ok(body.includes('{0}') && body.includes('{1}'), 'متنِ بخشِ ۱۴ پیدا نشد')
  for (const w of FILTERED) assert.ok(!body.includes(w), `واژه‌ی فیلترشده در متنِ پیامک: ${w}`)
  const full = doc.slice(doc.indexOf('### دلیلِ گزارش — فهرستِ کامل'))
  const list = (/```\n([\s\S]*?)```/.exec(full)?.[1] ?? '').trim().split('\n')
  const all = [...new Set([...M.REPORT_REASONS, ...COACH, ...CLUB].map(r => r.label))]
  assert.deepEqual([...list].sort(), [...all].sort(), 'فهرستِ کامل با برچسب‌های کد یکی نیست')
})

check('سرور و دکمه از همان فهرستِ نوع می‌خوانند', () => {
  const route = read('app/api/reports/route.ts')
  assert.ok(route.includes('reportReasonsFor(targetType).find('), 'سرور دلیل را با فهرستِ همان نوع می‌سنجد')
  assert.ok(route.includes('reasonLabel: reportLabel(reason.code)'), 'پیامک برچسبِ امن می‌گیرد')
  assert.ok(read('components/ReportButton.tsx').includes('reportReasonsFor(targetType)'), 'دکمه فهرستِ نوع را نشان می‌دهد')
  assert.ok(read('app/clubs/[id]/ClubProfileClient.tsx').includes('targetType="club"'), 'صفحه‌ی باشگاه دکمه‌ی گزارش با نوعِ club دارد')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
