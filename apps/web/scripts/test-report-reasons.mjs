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

check('پیامکِ هشدار فقط «بخش» را می‌برد — شش مقدارِ ثابت، نوعِ ناشناخته ⇒ بی‌پیامک', () => {
  const S = M.REPORT_SMS_SECTIONS
  assert.deepEqual(Object.keys(S).sort(), ['ad', 'club', 'coach', 'media', 'product', 'user'])
  for (const t of Object.keys(S)) assert.equal(M.reportSmsSection(t), S[t])
  /* نوع از بدنه‌ی درخواست می‌آید — نامِ prototype مقدار ندهد */
  for (const t of ['', 'toString', '__proto__', 'constructor', 'hasOwnProperty', 'nonsense']) {
    assert.equal(M.reportSmsSection(t), null, `نوعِ «${t}»`)
  }
  for (const v of Object.values(S)) {
    for (const w of FILTERED) assert.ok(!v.includes(w), `واژه‌ی فیلترشده در بخش: ${v}`)
  }
  /* هر نوعی که سرور می‌پذیرد بخش دارد — وگرنه گزارشش بی‌صدا پیامک نمی‌گیرد */
  const targets = /const TARGETS = new Set\(\[([^\]]*)\]\)/.exec(read('app/api/reports/route.ts'))?.[1] ?? ''
  for (const t of targets.match(/'([a-z]+)'/g)?.map(x => x.slice(1, -1)) ?? []) {
    assert.ok(M.reportSmsSection(t), `نوعِ «${t}» بخشِ پیامک ندارد`)
  }
})

check('متنِ report_created در سند: یک متغیر، بی واژه‌ی فیلترشده، فهرستِ بخش همان کد', () => {
  /* autocrlf=true: سند ممکن است با CRLF روی دیسک باشد */
  const doc = readFileSync(join(ROOT, '../../docs/sms-patterns.md'), 'utf8').replace(/\r\n/g, '\n')
  const sec = doc.slice(doc.indexOf('## ۱۴)'), doc.indexOf('## ۱۵)'))
  const body = /```\n([\s\S]*?)```/.exec(sec)?.[1] ?? ''
  assert.ok(body.includes('{0}'), 'متنِ بخشِ ۱۴ پیدا نشد')
  assert.ok(!body.includes('{1}'), 'متغیرِ دوم (دلیل) را ملی‌پیامک نپذیرفت')
  assert.ok(!/دلیل/.test(body), '«متغیر دلیل مجاز نیست»')
  for (const w of FILTERED) assert.ok(!body.includes(w), `واژه‌ی فیلترشده در متنِ پیامک: ${w}`)
  const part = doc.slice(doc.indexOf('### بخش — `report_created`'))
  const list = (/```\n([\s\S]*?)```/.exec(part)?.[1] ?? '').trim().split('\n')
  assert.deepEqual([...list].sort(), Object.values(M.REPORT_SMS_SECTIONS).sort(), 'فهرستِ بخش در سند با کد یکی نیست')
  /* نمونه‌ی دکمه‌ی آزمایشِ پنل هم یکی از همین‌ها باشد */
  const sample = /report_created:\s*\[([^\]]*)\]/.exec(read('app/api/admin/sms/test/route.ts'))?.[1] ?? ''
  const args = sample.match(/'([^']*)'/g)?.map(x => x.slice(1, -1)) ?? []
  assert.equal(args.length, 1, 'نمونه‌ی آزمایش یک متغیر دارد')
  assert.ok(Object.values(M.REPORT_SMS_SECTIONS).includes(args[0]), `نمونه‌ی آزمایش در فهرست نیست: ${args[0]}`)
})

check('سرور و دکمه از همان فهرستِ نوع می‌خوانند', () => {
  const route = read('app/api/reports/route.ts')
  assert.ok(route.includes('reportReasonsFor(targetType).find('), 'سرور دلیل را با فهرستِ همان نوع می‌سنجد')
  assert.ok(route.includes('notifyReportCreated({ targetType })'), 'پیامک فقط نوع را می‌گیرد، نه عنوان و دلیل')
  assert.ok(read('components/ReportButton.tsx').includes('reportReasonsFor(targetType)'), 'دکمه فهرستِ نوع را نشان می‌دهد')
  assert.ok(read('app/clubs/[id]/ClubProfileClient.tsx').includes('targetType="club"'), 'صفحه‌ی باشگاه دکمه‌ی گزارش با نوعِ club دارد')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
