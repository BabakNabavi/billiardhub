/* آزمونِ بازبینیِ پیامک‌ها (آذرِ ۱۴۰۵) — «پیامکی کم، زیاد یا اشتباه نرود».
   بی‌دیتابیس، بی‌شبکه:  node scripts/test-sms-audit.mjs

   سه دسته:
   ۱) هم‌خوانیِ کد، سند، نمونه‌ی آزمایشی و برچسبِ پنل برای هر الگو
   ۲) «یک‌بار برای هر رویداد» (lib/sms/once) و جاهایی که باید صدایش بزنند
   ۳) متنِ درست برای گیرنده‌ی درست (باشگاهِ بی‌تیک، جای رایگان، لغوِ بی‌بازپرداخت) */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
/* CRLF روی ویندوز — regexها با \n نوشته شده‌اند */
const read = rel => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n')
const load = async rel => {
  const js = ts.transpileModule(read(rel), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

/* ── ۱) هم‌خوانی ── */
const server = read('lib/sms-server.ts')
const PATTERNS = [...server.match(/export const PATTERNS = \[([\s\S]*?)\] as const/)[1]
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .matchAll(/'([a-z_]+)'/g)].map(m => m[1])

const doc = read('../../docs/sms-patterns.md')
const DOC = new Map([...doc.matchAll(/```\n((?:(?!```)[\s\S])*)```\n`([a-z_]+)` — args/g)]
  .map(([, body, key]) => [key, body]))

const sampleSrc = read('app/api/admin/sms/test/route.ts')
const SAMPLE = new Map([...sampleSrc.match(/const SAMPLE[^=]*= \{([\s\S]*?)\n\};/)[1]
  .matchAll(/^\s*([a-z_]+):\s*\[([^\]]*)\]/gm)]
  .map(([, key, arr]) => [key, [...arr.matchAll(/'[^']*'/g)].length]))

const labelSrc = read('app/admin/sms/page.tsx')
const LABELED = new Set([...labelSrc.match(/const LABEL[^=]*= \{([\s\S]*?)\n\}/)[1]
  .matchAll(/^\s*([a-z_]+):\s*\{ fa:/gm)].map(m => m[1]))

check('فهرستِ PATTERNS خوانده شد و تکراری ندارد', () => {
  assert.ok(PATTERNS.length >= 27, `فقط ${PATTERNS.length} الگو`)
  assert.equal(new Set(PATTERNS).size, PATTERNS.length)
  assert.ok(PATTERNS.includes('tournament_cancelled_no_refund'))
})

check('هر الگو: متن در سند، نمونه‌ی آزمایشی با همان تعدادِ متغیر، و برچسب در پنل', () => {
  for (const key of PATTERNS) {
    const body = DOC.get(key)
    assert.ok(body, `«${key}» در docs/sms-patterns.md نیست`)
    const vars = new Set([...body.matchAll(/\{(\d+)\}/g)].map(m => Number(m[1])))
    assert.ok(SAMPLE.has(key), `«${key}» نمونه‌ی آزمایشی ندارد`)
    assert.equal(SAMPLE.get(key), vars.size, `«${key}»: سند ${vars.size} متغیر، نمونه ${SAMPLE.get(key)}`)
    assert.ok(LABELED.has(key), `«${key}» در /admin/sms برچسب ندارد`)
  }
})

check('متنِ تازه‌ی ۱۲ب قواعدِ پنل را رعایت می‌کند', () => {
  const body = DOC.get('tournament_cancelled_no_refund')
  for (const l of body.trimEnd().split('\n')) assert.ok(!/\{\d+\}\s*$/.test(l), `متغیر آخرِ خط: ${l}`)
  assert.ok(/www\.billiardhub\.net\s*$/.test(body.trimEnd()))
  assert.ok(!/بازگردانده|بازپرداخت/.test(body), 'متنِ «بدون بازپرداخت» نباید وعده‌ی بازگشتِ پول بدهد')
  for (const w of ['کلاهبرداری', 'خلاف', 'تخلف']) assert.ok(!body.includes(w))
})

/* ── ۲) یک‌بار برای هر رویداد ── */
const once = await load('lib/sms/once.ts')

check('firstNotice: بارِ اول بله، تکرار نه، کلیدِ دیگر بله، پس از سی دقیقه دوباره بله', () => {
  const t0 = 1_000_000_000_000
  assert.equal(once.firstNotice('booking_confirmed:a', t0), true)
  assert.equal(once.firstNotice('booking_confirmed:a', t0 + 1), false)
  assert.equal(once.firstNotice('booking_confirmed:b', t0 + 2), true)
  assert.equal(once.firstNotice('booking_confirmed:a', t0 + 29 * 60_000), false)
  assert.equal(once.firstNotice('booking_confirmed:a', t0 + 31 * 60_000), true)
})

/* نسخه‌ی دوم از همان ماژول — مثلِ باندلِ جدای یک مسیرِ دیگر */
const again = await load('lib/sms/once.ts')
check('firstNotice: یک Map مشترک روی globalThis (باندلِ دو مسیر هم یکی را ببیند)', () => {
  const t = 2_000_000_000_000
  assert.equal(once.firstNotice('shared:x', t), true)
  assert.equal(again.firstNotice('shared:x', t + 1), false)
})

const notify = read('lib/notify.ts')
const fnBody = name => {
  const i = notify.indexOf(`export async function ${name}(`)
  assert.ok(i >= 0, `${name} پیدا نشد`)
  const j = notify.indexOf('\nexport ', i + 10)
  return notify.slice(i, j < 0 ? undefined : j)
}

check('رزروِ قطعی، لغوِ رزرو و واریزِ تسویه پیش از هر کاری firstNotice می‌پرسند', () => {
  for (const [fn, key] of [
    ['notifyBookingConfirmed', 'booking_confirmed:'],
    ['notifyBookingCancelled', 'booking_cancelled:'],
    ['notifySettlementPaid', 'settlement_paid:'],
  ]) {
    const body = fnBody(fn)
    const guard = body.indexOf(`firstNotice(\`${key}`)
    assert.ok(guard > 0, `${fn} بی‌گارد`)
    assert.ok(guard < body.indexOf('await '), `${fn}: گارد باید پیش از اولین await باشد`)
  }
})

check('تسویه: تکمیلِ دوباره‌ی تسویه‌ی COMPLETED پیامک نمی‌فرستد', () => {
  const r = read('app/api/admin/settlements/route.ts')
  const pre = r.indexOf('getSettlementStatus(')
  assert.ok(pre > 0 && pre < r.indexOf('completeSettlement('), 'وضعیت باید پیش از تکمیل خوانده شود')
  assert.ok(r.includes('st?.club_id && !alreadyDone)'), 'پیامک بی‌شرطِ «قبلاً تکمیل نشده»')
  assert.ok(r.includes('Number(st.amount) || 0, String(b.id))'), 'شناسه‌ی تسویه به firstNotice نمی‌رسد')
})

check('کمپینِ باشگاه: فقط درخواستی که وضعیت را اتمیک برداشت می‌فرستد', () => {
  const r = read('app/api/clubs/sms/callback/[provider]/route.ts')
  assert.ok(r.includes("const CLAIMED = '(PAID,SENDING,SENT)';"))
  const claim = r.indexOf(".not('status', 'in', CLAIMED).select('id')")
  assert.ok(claim > 0, 'برداشتنِ شرطی نیست')
  assert.ok(claim < r.indexOf('sendCampaign(c.id)'))
  assert.match(r, /if \(!claimErr && !\(claimed[^)]*\)\?\.length\) return done\(true/)
  /* ۲۰۲ِ پی‌پینگ به درخواستِ بازنده: نوشتنِ FAILED/CANCELED کمپینِ برداشته‌شده را برنگرداند */
  const writes = [...r.matchAll(/status: '(FAILED|CANCELED)'[\s\S]*?\.eq\('id', c\.id\)([^;]*);/g)]
  assert.equal(writes.length, 3, 'سه نوشتنِ شکست/انصراف')
  for (const w of writes) assert.ok(w[2].includes(".not('status', 'in', CLAIMED)"), `نوشتنِ ${w[1]} بی‌شرط`)
})

check('خواندنِ ناموفقِ کدهای متن «بی‌کد» کش نمی‌شود', () => {
  assert.match(server, /const \{ data, error \} = await sb\(\)\.from\('app_settings'\)/)
  assert.ok(server.includes('if (error) return cache?.map ?? {}'))
})

/* ── ۳) متنِ درست ── */
check('باشگاه: «تأیید بدون تیک آبی» هم پیامکِ تأیید می‌گیرد؛ ردِ دوباره پیامک ندارد', () => {
  const r = read('app/api/clubs/[id]/route.ts')
  assert.match(r, /const publishes = decision === 'verified' \|\| decision === 'approved';/)
  assert.match(r, /if \(publishes && !wasPublished\) \{\s*void notifyClubApproved\(id\)/)
  assert.match(r, /if \(prevStatus !== 'rejected'\) \{\s*void notifyClubRejected/)
  /* وضعیتِ قبلی خوانده نشد ⇒ ۵۰۳، نه «منتشرنشده» (برداشتنِ تیک ≠ انتشارِ تازه) */
  assert.match(r, /if \(prevErr\) \{[\s\S]{0,200}status: 503/)
})

check('صفِ انتظار: جای رایگان رسیدِ ۱۱ و خبرِ برگزارکننده، نه «پرداخت کنید»', () => {
  const body = fnBody('notifyWaitlistPromoted')
  const free = body.indexOf('if (!needsPayment) {')
  assert.ok(free > 0)
  const ret = body.indexOf('return', free)
  const branch = body.slice(free, ret)
  assert.ok(branch.includes('notifyTournamentRegistered(registrationId)'))
  assert.ok(branch.includes('notifyOrganizerOfRegistration(registrationId)'))
  assert.ok(body.indexOf("'waitlist_promoted'") > ret, 'متنِ ۱۳ فقط پس از شاخه‌ی رایگان')
})

check('لغوِ مسابقه: ۱۲ب فقط وقتی کدش ثبت است و خواندنِ بازپرداخت‌ها موفق بود', () => {
  const body = fnBody('notifyTournamentCancelled')
  assert.match(body, /registeredPatterns\(\['tournament_cancelled_no_refund'\]\)/)
  assert.match(body, /\.eq\('payment_status', 'REFUNDED'\)/)
  assert.match(body, /refunded && !refunded\.has\(uid\) && noRefundReady\s*\? 'tournament_cancelled_no_refund' : 'tournament_cancelled'/)
})

console.log(`\n${count} آزمون گذشت`)
