/* آزمونِ بازگشتِ وجهِ لغوِ رزرو از درگاه — دقیقاً یک‌بار و ثبت‌شده.
       node scripts/test-refund-once.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const route = read('app/api/bookings/[id]/cancel/route.ts')
const lib = read('lib/finance/gateway-refund.ts')
const payping = read('lib/payments/payping.ts')

check('مسیرِ لغو ردیفِ دوم درج نمی‌کند و خودش درگاه را صدا نمی‌زند', () => {
  assert.ok(!route.includes(".from('refunds').insert"), 'ایندکسِ یکتا ردش می‌کرد و COMPLETED هیچ‌وقت ثبت نمی‌شد')
  assert.ok(!route.includes('refundPayment('))
  assert.ok(route.includes('if (refund > 0) await refundThroughGateway(b.id);'))
})

check('ردیفِ bh_cancel_booking با UPDATEِ شرطی برداشته می‌شود', () => {
  assert.ok(lib.includes(".update({ status: 'PROCESSING' })"))
  assert.ok(lib.includes(".eq('idempotency_key', `booking:${bookingId}`).eq('status', 'REQUESTED')"))
  assert.ok(lib.includes("if (!row) return 'not_mine'"), 'بازنده‌ی لغوِ هم‌زمان به درگاه نمی‌رود')
})

check('درگاه فقط پس از برداشتن صدا زده می‌شود', () => {
  assert.ok(lib.indexOf("status: 'PROCESSING'") < lib.indexOf('gateway.refundPayment('))
})

check('ردِ قطعیِ درگاه ردیف را به صفِ دستیِ ادمین برمی‌گرداند', () => {
  assert.ok(lib.includes(".update({ status: 'REQUESTED' }).eq('id', row.id).eq('status', 'PROCESSING')"))
  assert.ok(lib.includes('if (!r.ok && r.definitive) return release('))
})

check('جوابِ نامعلوم (تایم‌اوت/۵xx) به صفِ دستی نمی‌رود — واریزِ دوباره', () => {
  const unknown = lib.slice(lib.indexOf('if (!r.ok && r.definitive)'))
  const block = unknown.slice(unknown.indexOf('if (!r.ok) {'), unknown.indexOf("return 'unknown'"))
  assert.ok(block.length > 0, 'شاخه‌ی unknown باید باشد')
  assert.ok(!block.includes('release('), 'PROCESSING باید بماند')
  assert.ok(block.includes("'REFUND_GATEWAY_UNKNOWN'"))
  assert.ok(lib.includes("r = { ok: false, definitive: false,"), 'استثنا هم نامعلوم است، نه رد')
  assert.ok(payping.includes('AbortSignal.timeout('), 'بی‌تایم‌اوت، لغو تا ابد آویزان می‌ماند')
  assert.ok(payping.includes("catch { return { ok: false, definitive: false,"))
  assert.ok(/definitive = r.status >= 400 && r.status < 500 && j !== null/.test(payping), '۵xx قطعی نیست')
})

check('ادمین PROCESSING را می‌بیند و هشدار می‌گیرد', () => {
  const payouts = read('app/api/admin/finance/payouts/route.ts')
  const stats = read('app/api/admin/stats/route.ts')
  assert.ok(payouts.includes("r.status === 'PROCESSING'") && payouts.includes('پنل درگاه را ببینید'))
  assert.ok(stats.includes("countOf('refunds', { col: 'status', val: ['REQUESTED', 'PROCESSING'] })"))
})

check('موفقیتِ درگاه با bh_complete_refund ثبت می‌شود', () => {
  assert.ok(lib.includes("rpc('bh_complete_refund'"))
  assert.ok(lib.includes("status: 'COMPLETED'"), 'اگر تابع نشد، دستکم ردیف قابلِ پرداخت دیده نشود')
})

check('mockِ جایگزین «بازگشت انجام شد» ثبت نمی‌کند', () => {
  assert.ok(lib.includes('if (gateway.name !== pay.provider) return release('))
})

check('پی‌پینگ بازپرداختِ جزئی را با برگشتِ کل انجام نمی‌دهد', () => {
  assert.ok(lib.includes('paidAmount: Number(pay.amount)'))
  assert.ok(payping.includes('input.paidAmount == null || input.amount !== input.paidAmount'))
  assert.ok(payping.indexOf('input.amount !== input.paidAmount') < payping.indexOf('/v3/pay/reverse'))
  assert.ok(payping.includes("if (r.status === 200) return { ok: true"), 'فقط ۲۰۰ موفقیت است')
})

console.log(`\n  ${count} بررسی گذشت`)
