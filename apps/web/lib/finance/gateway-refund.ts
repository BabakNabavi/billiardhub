/* ─────────────────────────────────────────────────────────────
   بازگشتِ خودکارِ وجهِ رزرو از درگاه — دقیقاً یک‌بار.

   ── دو ایرادِ نسخه‌ی قبل (آذرِ ۱۴۰۵) ──
   ۱) ردیفِ بازپرداخت را خودِ `bh_cancel_booking` با کلیدِ یکتای
      `booking:<id>` می‌سازد. مسیرِ لغو بعدش یک ردیفِ *دوم* درج می‌کرد که
      ایندکسِ یکتای `refunds_booking_active_uidx` همیشه ردش می‌کرد. پس
      وقتی درگاه پول را برمی‌گرداند، چیزی COMPLETED نمی‌شد: بازپرداخت در
      «دستورِ پرداختِ» ادمین REQUESTED می‌ماند و خطرِ واریزِ دوباره بود.
   ۲) دو لغوِ هم‌زمان (دوبار زدن) هر دو به درگاه می‌رفتند؛ تابعِ دیتابیس
      برای دومی بی‌خطا همان رزروِ لغوشده را برمی‌گرداند.

   ── حالا ──
   ردیفِ همان تابع با یک UPDATEِ شرطی از REQUESTED به PROCESSING برداشته
   می‌شود؛ فقط یک درخواست برنده است و فقط او درگاه را صدا می‌زند. اگر
   درگاه *قطعاً* رد کرد، ردیف به REQUESTED برمی‌گردد تا ادمین دستی واریز
   کند. اگر جواب روشن نبود (تایم‌اوت، ۵xx)، PROCESSING می‌ماند: شاید پول
   برگشته باشد و واریزِ دستی یعنی پرداختِ دوباره.

   ── درگاهِ ناهمخوان ──
   `getPaymentProvider` اگر درگاه تنظیم نباشد به mock برمی‌گردد و mock
   همیشه «موفق» می‌گوید. پس فقط وقتی درگاه صدا زده می‌شود که همان درگاهی
   باشد که پول را گرفته؛ وگرنه «بازگشت انجام شد» ثبت می‌شد بی‌آنکه ریالی
   برگشته باشد.
   ───────────────────────────────────────────────────────────── */

import { sb, rpc, audit } from './db'
import { getPaymentProvider } from '../payments'
import type { RefundResult } from '../payments/provider'

/** completed: درگاه برگرداند · manual: می‌ماند برای ادمین · not_mine: درخواستِ دیگری برداشت
 *  · unknown: درگاه جوابِ روشن نداد — PROCESSING می‌ماند تا ادمین پیش از واریز، پنلِ درگاه را ببیند */
export type GatewayRefundOutcome = 'completed' | 'manual' | 'not_mine' | 'unknown'

interface RefundRow { id: string; amount: number; payment_id: string | null; reason: string | null }
interface PayRow {
  id: string; provider: string; amount: number
  provider_authority: string | null; provider_ref_id: string | null
}

export async function refundThroughGateway(bookingId: string): Promise<GatewayRefundOutcome> {
  const { data: claimed, error: claimErr } = await sb().from('refunds')
    .update({ status: 'PROCESSING' })
    .eq('idempotency_key', `booking:${bookingId}`).eq('status', 'REQUESTED')
    .select('id,amount,payment_id,reason')
  if (claimErr) {
    console.error('[gateway-refund] claim failed:', claimErr.message)
    return 'manual'
  }
  const row = ((claimed ?? []) as RefundRow[])[0]
  if (!row) return 'not_mine'

  /* هر شکستی ردیف را به صفِ دستیِ ادمین برمی‌گرداند */
  const release = async (why: string): Promise<GatewayRefundOutcome> => {
    const { error } = await sb().from('refunds')
      .update({ status: 'REQUESTED' }).eq('id', row.id).eq('status', 'PROCESSING')
    if (error) console.error('[gateway-refund] release failed:', error.message)
    console.warn(`[gateway-refund] ${bookingId} left for manual refund: ${why}`)
    return 'manual'
  }

  if (!row.payment_id) return release('no payment row')
  const { data: payData, error: payErr } = await sb().from('payments')
    .select('id,provider,amount,provider_authority,provider_ref_id')
    .eq('id', row.payment_id).maybeSingle()
  if (payErr || !payData) return release(payErr?.message ?? 'payment not found')
  const pay = payData as PayRow

  const gateway = getPaymentProvider(pay.provider)
  if (gateway.name !== pay.provider) return release(`gateway ${pay.provider} not configured`)

  let r: RefundResult
  try {
    r = await gateway.refundPayment({
      paymentId: pay.id,
      authority: pay.provider_authority ?? undefined,
      refId: pay.provider_ref_id ?? undefined,
      amount: Number(row.amount),
      paidAmount: Number(pay.amount),
      reason: row.reason ?? undefined,
    })
  } catch (e) {
    r = { ok: false, definitive: false, message: e instanceof Error ? e.message : 'gateway threw' }
  }
  if (!r.ok && r.definitive) return release(r.message ?? 'gateway refused')
  if (!r.ok) {
    /* شاید برگشته باشد، شاید نه. برگرداندن به REQUESTED یعنی ادمین دستی هم
       بپردازد و کاربر دوبار پول بگیرد؛ پس PROCESSING می‌ماند و «دستورِ
       پرداخت» آن را با هشدار نشان می‌دهد. */
    console.error(`[gateway-refund] ${bookingId} outcome unknown: ${r.message ?? ''}`)
    void audit({
      action: 'REFUND_GATEWAY_UNKNOWN', entityType: 'refund', entityId: row.id,
      newValue: { bookingId, provider: pay.provider, message: r.message ?? null },
    })
    return 'unknown'
  }

  /* پول برگشته است؛ از این‌جا ردیف نباید دیگر «قابلِ پرداخت» دیده شود */
  const reference = r.providerRef ?? `gateway:${pay.provider}`
  const { error: doneErr } = await rpc('bh_complete_refund', {
    p_refund_id: row.id, p_reference: reference, p_admin: null,
  })
  if (doneErr) {
    console.error('[gateway-refund] complete failed after gateway refund:', doneErr.message)
    const now = new Date().toISOString()
    const { error: e1 } = await sb().from('refunds')
      .update({ status: 'COMPLETED', provider_ref: reference, completed_at: now }).eq('id', row.id)
    const { error: e2 } = await sb().from('bookings').update({ refund_status: 'COMPLETED' }).eq('id', bookingId)
    if (e1 || e2) console.error('[gateway-refund] fallback update failed:', e1?.message, e2?.message)
    void audit({
      action: 'REFUND_GATEWAY_UNRECORDED', entityType: 'refund', entityId: row.id,
      newValue: { bookingId, reference, error: doneErr.message, refundRow: e1?.message ?? 'ok', booking: e2?.message ?? 'ok' },
    })
  }
  return 'completed'
}
