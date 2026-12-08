export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, rpc, actorFromRequest, ownsClub, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { computeRefund, bookingStartsAt, canCancelAt } from '@/lib/finance/cancellation';
import { refundThroughGateway } from '@/lib/finance/gateway-refund';
import { notifyBookingCancelled } from '@/lib/notify';

/* کنسلی رزرو — کاربر صاحب رزرو، مالک باشگاه یا ادمین.
   مبلغ بازپرداخت طبق سیاست متمرکز محاسبه و کل اثر مالی اتمیک ثبت می‌شود. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'احراز هویت الزامی است' }, { status: 401 });

  const { data: row } = await sb().from('bookings')
    .select('id,"userId","clubId","bookingDate","timeSlots",final_amount,payment_status,booking_status')
    .eq('id', id).maybeSingle();
  if (!row) return NextResponse.json({ message: 'رزرو یافت نشد' }, { status: 404 });

  const b = row as {
    id: string; userId: string; clubId: string; bookingDate: string; timeSlots: string | null;
    final_amount: number; payment_status: string; booking_status: string;
  };

  const admin = await can(actor.id, 'bookings');
  const owner = await ownsClub(actor.id, b.clubId);
  if (b.userId !== actor.id && !owner && !admin) {
    return NextResponse.json({ message: 'دسترسی مجاز نیست' }, { status: 403 });
  }
  if (b.booking_status === 'CANCELLED') return NextResponse.json({ message: 'این رزرو قبلا کنسل شده است' }, { status: 409 });
  if (b.booking_status === 'COMPLETED') return NextResponse.json({ message: 'رزرو انجام‌شده قابل کنسل نیست' }, { status: 409 });

  /* طبق قوانین: لغو فقط تا ۲ ساعت پیش از شروع. ادمین مستثناست. */
  const startsAt = bookingStartsAt(b.bookingDate, b.timeSlots);
  if (!admin && !owner && !canCancelAt(startsAt)) {
    return NextResponse.json({ message: 'مهلت لغو گذشته است؛ رزرو تنها تا ۲ ساعت پیش از زمان شروع قابل لغو است' }, { status: 409 });
  }

  /* ── مهلت باشگاه‌دار ──
     مالک تا امروز هیچ محدودیتی نداشت و می‌توانست رزرو پرداخت‌شده را
     حتی یک دقیقه پیش از شروع لغو کند. برای مشتری‌ای که پول داده و
     خودش را رسانده، آن یعنی از دست دادن کل برنامه‌اش.

     چهار ساعت مرز منطقی است: باشگاه‌دار زودتر می‌داند میزش خراب شده
     یا مشکلی هست، و مشتری هنوز فرصت برنامه‌ریزی دوباره دارد. */
  const OWNER_CANCEL_HOURS = 4;
  if (owner && !admin) {
    const hoursLeft = (startsAt.getTime() - Date.now()) / 3_600_000;
    if (hoursLeft < OWNER_CANCEL_HOURS) {
      return NextResponse.json({
        message: hoursLeft < 0
          ? 'زمان این رزرو گذشته است و دیگر قابل لغو نیست'
          : 'لغو از سوی باشگاه تنها تا ۴ ساعت پیش از شروع رزرو ممکن است، برای موارد اضطراری با پشتیبانی تماس بگیرید',
      }, { status: 409 });
    }
  }

  const body = await req.json().catch(() => ({}));
  const reason = String(body?.reason || '').slice(0, 300) || 'کنسل توسط کاربر';

  /* بازپرداخت فقط برای رزرو پرداخت‌شده؛ ادمین می‌تواند مبلغ را override کند */
  let refund = 0, policyLabel = 'رزرو پرداخت نشده بود';
  if (b.payment_status === 'PAID') {
    const decision = computeRefund(b.final_amount, bookingStartsAt(b.bookingDate, b.timeSlots));
    refund = decision.refundAmount; policyLabel = decision.label;
    if (admin && typeof body?.refundAmount === 'number') {
      refund = Math.max(0, Math.min(Math.round(body.refundAmount), b.final_amount));
      policyLabel = 'مبلغ دستی ادمین';
    }
  }

  const { data, error } = await rpc<Record<string, unknown>>('bh_cancel_booking', {
    p_booking_id: b.id, p_refund: refund, p_reason: reason,
  });
  if (error) {
    if (/does not exist|schema cache|function/i.test(error.message || '')) {
      return NextResponse.json({ message: 'سیستم مالی هنوز راه‌اندازی نشده است' }, { status: 503 });
    }
    console.error('[bookings/:id/cancel] db error:', error.message);
    return NextResponse.json({ message: 'خطا در کنسل رزرو' }, { status: 500 });
  }

  /* بازگشتِ خودکار از درگاه. ردیفِ بازپرداخت را خودِ `bh_cancel_booking`
     ساخته است؛ این‌جا فقط برداشته می‌شود — و در دو لغوِ هم‌زمان فقط یکی
     برش می‌دارد. اگر درگاه نشد، REQUESTED می‌ماند تا ادمین دستی واریز کند. */
  if (refund > 0) await refundThroughGateway(b.id);

  audit({ actorId: actor.id, actorRole: admin ? 'admin' : owner ? 'club_owner' : 'user',
          action: 'BOOKING_CANCELLED', entityType: 'booking', entityId: b.id,
          newValue: { refund, policy: policyLabel, reason }, ip: clientIp(req) ?? undefined });

  /* اطلاع‌رسانی لغو — بی‌صدا */
  /* اولویتِ «چه کسی»: خودِ رزروکننده، بعد مالکِ باشگاه، بعد ادمین. مالک
     خودش لغو کرده را می‌داند و پیامک نمی‌گیرد؛ کاربر و ادمین باشگاه‌دار را
     خبر می‌کنند. */
  const by = b.userId === actor.id ? 'user' : owner ? 'owner' : 'admin';
  void notifyBookingCancelled(b.id, refund, { by, wasPaid: b.payment_status === 'PAID' })
    .catch(() => { /* بی‌صدا */ });

  return NextResponse.json({ ...(data ?? {}), refundAmount: refund, policy: policyLabel });
}

/* پیش‌نمایش سیاست کنسلی بدون اجرای آن */
/* ⚠️ تا آبان ۱۴۰۵ این پیش‌نمایش هیچ احراز هویتی نداشت: با شناسه‌ی هر رزرو،
   مبلغ و درصد بازپرداختش برای هر کسی خوانده می‌شد. حالا همان سه نفری که لغو
   می‌توانند، و بقیه ۴۰۴ می‌گیرند تا وجود رزرو هم لو نرود. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'احراز هویت الزامی است' }, { status: 401 });
  const { data } = await sb().from('bookings')
    .select('"userId","clubId","bookingDate","timeSlots",final_amount,payment_status').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ message: 'رزرو یافت نشد' }, { status: 404 });
  const b = data as { userId: string; clubId: string; bookingDate: string; timeSlots: string | null; final_amount: number; payment_status: string };
  if (b.userId !== actor.id && !(await ownsClub(actor.id, b.clubId)) && !(await can(actor.id, 'bookings'))) {
    return NextResponse.json({ message: 'رزرو یافت نشد' }, { status: 404 });
  }
  if (b.payment_status !== 'PAID') return NextResponse.json({ refundAmount: 0, refundPercent: 0, label: 'رزرو پرداخت نشده است' });
  return NextResponse.json(computeRefund(b.final_amount, bookingStartsAt(b.bookingDate, b.timeSlots)));
}
