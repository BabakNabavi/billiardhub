export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, rpc, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { priceBooking, hoursOfRange, bookingReference, surchargeOf, sanitizeDiscountRules, type PricedTable } from '@/lib/finance/pricing';
import { bookingStartsAt } from '@/lib/finance/cancellation';
import { closureState, isDateClosed, closedHours, BOOKING_HORIZON_DAYS, lastBookableDate } from '@/lib/booking/closure';
import { hoursOutsideWorking, dayHoursLabel } from '@/lib/booking/working-hours';
import { toFaDigits } from '@/lib/jalali';
import { z } from 'zod';
import { vpnPaymentBlock } from '@/lib/net/vpn';

/* ⚠️ Zod روی مرز — قاعده‌ی پروژه. تا امروز این مسیر **هیچ** اعتبارسنجیِ
   ساختاری نداشت و فقط `!clubId` را چک می‌کرد، در حالی که مسیرِ پول
   است: `tableId` مستقیم `String()` می‌شد و به تابعِ دیتابیس
   می‌رفت، و `playerCount` بی‌سقف در ضریبِ مبلغ می‌نشست. */
const BookingInput = z.object({
  clubId: z.string().min(1).max(64),
  tableId: z.union([z.string().min(1).max(64), z.number()]),
  tableType: z.string().max(40).nullish(),
  startTime: z.string().min(1).max(40),
  endTime: z.string().min(1).max(40),
  /* سقف همان ۸ی است که رابط می‌دهد؛ مقدارِ بیرونِ بازه بریده می‌شود
     نه رد، تا کلاینتِ قدیمی با مقدارِ غایب نشکند. */
  playerCount: z.coerce.number().int().catch(1).optional(),
});

/* رزرو پرداخت‌نشده پس از این مدت آزاد می‌شود.
   ۱۵ دقیقه: کاربر باید فرصتِ رفتن به درگاه، وارد کردن رمز دوم و
   برگشتن را داشته باشد. رهاکردنِ صریح (انصراف پشتِ درگاه) دیگر منتظرِ
   این مهلت نمی‌ماند — کالبک همان لحظه اسلات را آزاد می‌کند. */
const HOLD_MINUTES = 15;

/* ثبت رزرو موقت:
   ۱) قیمت روی سرور بازمحاسبه می‌شود (مبلغ ارسالی کلاینت ملاک نیست)
   ۲) رزرو و قفل ساعت‌ها در یک تراکنش اتمیک ⇒ دابل‌بوکینگ ممکن نیست
   ۳) رزرو با مهلت ۱۵ دقیقه ساخته می‌شود و پرداخت‌نشده خودکار آزاد می‌گردد */
export async function POST(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'احراز هویت الزامی است' }, { status: 401 });
  /* هر رزرو مستقیم به درگاه می‌رود (payments/create)؛ هشدارِ VPN پیش از گرفتنِ ساعت،
     نه بعد از آن — وگرنه ساعت گرفته و دوباره آزاد می‌شد */
  const vpn = vpnPaymentBlock(req);
  if (vpn) return vpn;

  const parsed = BookingInput.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ message: 'درخواست رزرو معتبر نیست' }, { status: 400 });
  }
  const { clubId, tableId, tableType, startTime, endTime, playerCount } = parsed.data;
  /* زمان‌سنجی: «انتقال به درگاه دیر است» — اندازه در لاگِ سرور */
  const t0 = Date.now();

  const start = new Date(startTime), end = new Date(endTime);
  if (isNaN(+start) || isNaN(+end) || end <= start) {
    return NextResponse.json({ message: 'بازه‌ی زمانی معتبر نیست' }, { status: 400 });
  }
  const bookingDate = start.toISOString().slice(0, 10);
  /* ⚠️ از **مدت** حساب می‌شود نه از ساعتِ پایان. نسخه‌ی قبلی
     `hoursBetween(start.getUTCHours(), end.getUTCHours())` بود و برای
     آخرین اسلاتِ روز می‌شکست: کلاینت برای ساعتِ ۲۳ پایانِ `T24:00:00Z`
     می‌سازد که به روزِ بعد ۰۰:۰۰ می‌رود، پس `endHour` صفر می‌شد و
     `for (h = 23; h < 0; h++)` هرگز اجرا نمی‌شد — آرایه‌ی خالی و ۴۰۰.
     یعنی ساعتِ ۲۳ که `/api/bookings/slots` عمدا پیشنهادش می‌دهد،
     **هرگز قابلِ رزرو نبود**. */
  const range = hoursOfRange(start, end);
  if (!range.ok) {
    return NextResponse.json({
      message: range.reason === 'overnight'
        ? 'رزرو نمی‌تواند از نیمه‌شب عبور کند'
        : 'بازه‌ی زمانی معتبر نیست',
    }, { status: 400 });
  }
  const hours = range.hours;
  /* ساعت‌ها به وقت ایران تفسیر می‌شوند — همان مبنایی که سیاست لغو با آن کار می‌کند */
  if (bookingStartsAt(bookingDate, hours.join(',')).getTime() < Date.now() - 60_000) {
    return NextResponse.json({ message: 'امکان رزرو در گذشته وجود ندارد' }, { status: 400 });
  }

  /* ── افق رزرو: دو هفته ──
     بدون سقف، کسی می‌توانست ساعتی را شش ماه بعد بگیرد و آن ساعت تا
     آن روز برای بقیه بسته می‌ماند — در حالی که نه باشگاه می‌داند
     شش ماه بعد باز است، نه قیمتش همان است.

     دو هفته با تقویم پنل باشگاه‌دار هم یکی است، پس چیزی که آن‌جا
     دیده می‌شود دقیقا همان چیزی است که قابل رزرو است. */
  /* ⚠️ **روز** مقایسه می‌شود نه لحظه. نسخه‌ی قبلی
     `bookingStartsAt(...) > now + ۱۴ روز` بود، ولی تقویمِ کلاینت کلِ
     روزِ چهاردهم را باز می‌گذارد. یعنی ساعتِ ۱۲ ظهر، رزروِ ساعتِ ۲۰ی
     روزِ آخر `now + 14d + 8h` می‌شد و رد می‌گشت — بعد از اینکه کاربر
     میز و روز و ساعت را انتخاب کرده و دکمه را زده بود. همان کلاسِ
     باگِ ساعتِ ۲۳: مرزِ روز با مرزِ لحظه سنجیده شده بود.
     `lastBookableDate()` از «امروزِ تهران» می‌شمارد؛ تقویمِ صفحه‌ی
     رزرو همین تابع را می‌خواند و پنلِ باشگاه‌دار (`iranDate(14)` در
     مسیرِ schedule) همان تاریخ را می‌دهد. */
  if (bookingDate > lastBookableDate()) {
    return NextResponse.json({
      message: `رزرو حداکثر تا ${BOOKING_HORIZON_DAYS} روز آینده ممکن است`,
    }, { status: 400 });
  }

  /* ── «رزرو امروز بسته است» ──
     باشگاه‌دار می‌تواند فقط روز جاری را ببندد و روزهای آینده باز
     بمانند. «امروز» به وقت تهران حساب می‌شود؛ با UTC از ۲۰:۳۰ به بعد
     «فردا»ی سرور شروع می‌شد و قفل پیش از نیمه‌شب محلی برداشته می‌شد. */
  /* باشگاه و میز مستقل‌اند — هم‌زمان خوانده می‌شوند، نه پشتِ‌هم (کندیِ «رفتن به درگاه») */
  const [{ data: clubFlags, error: clubErr }, { data: tableRow }] = await Promise.all([
    sb().from('clubs').select('*').eq('id', clubId).maybeSingle(),
    /* ستون‌ها با * خوانده می‌شوند نه با نام: تا وقتی مهاجرت ۰۳۶ اجرا
       نشده، نام‌بردن از reservationClosed کل کوئری را خطا می‌کرد و
       نتیجه‌اش «این میز ثبت نشده» بود — یعنی هیچ رزروی انجام نمی‌شد. */
    sb().from('tables').select('*').eq('id', tableId).maybeSingle(),
  ]);
  /* خطای خواندنِ باشگاه ≠ «باشگاه قیدی ندارد». بی این گارد، یک اختلالِ لحظه‌ای
     در دیتابیس ساعتِ کاری و بستنِ رزرو را با هم دور می‌زد (هر دو به پیش‌فرضِ باز
     می‌افتادند) و رزروِ ساعتِ ۸ِ باشگاهِ ۱۰ صبح پذیرفته می‌شد. */
  if (clubErr) {
    console.error('[bookings] club read:', clubErr.message);
    return NextResponse.json(
      { message: 'خطای موقت در خواندن اطلاعات باشگاه؛ لطفا چند لحظه بعد دوباره تلاش کنید' },
      { status: 503 },
    );
  }
  const flags = (clubFlags ?? {}) as { closeTodayReservations?: boolean; reserveClosedUntil?: string | null };
  const closure = closureState({
    closeToday: flags.closeTodayReservations,
    closedUntil: flags.reserveClosedUntil,
  });

  if (closure.always) {
    return NextResponse.json(
      { message: 'رزرو آنلاین این باشگاه بسته است، لطفا مستقیم با باشگاه تماس بگیرید' },
      { status: 409 },
    );
  }
  if (isDateClosed(bookingDate, closure)) {
    return NextResponse.json(
      { message: 'رزرو آنلاین این باشگاه برای این تاریخ بسته است، لطفا روز دیگری انتخاب کنید' },
      { status: 409 },
    );
  }

  /* بستن موقت ممکن است فقط چند ساعت اول روز را ببندد — پس تاریخ باز
     است ولی همان ساعت‌ها نه. بدون این بررسی، کاربر می‌توانست ساعتی را
     رزرو کند که باشگاه‌دار بسته بود. */
  const blockedHours = closedHours(bookingDate, closure);
  if (blockedHours.length > 0) {
    const clash = hours.filter(h => blockedHours.includes(h));
    if (clash.length > 0) {
      return NextResponse.json(
        { message: 'بعضی از ساعت‌های انتخابی در بازه‌ای هستند که باشگاه رزرو را بسته است' },
        { status: 409 },
      );
    }
  }

  /* ── ساعتِ کاریِ باشگاه ──
     تا آذرِ ۱۴۰۵ این‌جا پرسیده نمی‌شد و فهرستِ ساعت‌ها هم ثابتِ ۸ تا ۲۳ بود:
     باشگاهی که ۱۰ صبح باز می‌شود ساعتِ ۸ را رزرو می‌گرفت. این مرجعِ نهایی است —
     صفحه فقط ساعت‌های مجاز را نشان می‌دهد، ولی درخواستِ دستی یا صفحه‌ی کهنه‌ی
     مرورگر از همین‌جا رد می‌شود. هر خانه باید *کاملش* در ساعتِ کاری باشد؛
     قاعده و دادهِ نامعلوم در lib/booking/working-hours. */
  const workingHours = (clubFlags as { workingHours?: unknown } | null)?.workingHours;
  const outside = hoursOutsideWorking(workingHours, bookingDate, hours);
  if (outside.length > 0) {
    const day = dayHoursLabel(workingHours, bookingDate);
    return NextResponse.json({
      message: day?.closed && !day.hasSpill
        ? 'باشگاه در این روز تعطیل است؛ لطفا روز دیگری انتخاب کنید'
        : day
          ? `ساعت کاری باشگاه در این روز: ${toFaDigits(day.text)}؛ ساعت‌های انتخابی بیرون از آن است`
          : 'ساعت‌های انتخابی بیرون از ساعت کاری باشگاه است',
    }, { status: 409 });
  }

  /* ── قیمت‌گذاری سروری: میز باید واقعا در همین باشگاه ثبت شده باشد ── */
  const t = tableRow as {
    id: string; clubId: string; pricePerHour: number | string; isActive?: boolean;
    reservationClosed?: boolean;
    discountRules?: unknown; morningDiscount?: number | null;
    playerSurchargeEnabled?: boolean | null;
    playerSurchargePercent?: number | null;
    playerSurchargeFrom?: number | null;
  } | null;

  if (!t || t.clubId !== clubId) {
    return NextResponse.json({ message: 'این میز در باشگاه ثبت نشده است؛ رزرو ممکن نیست' }, { status: 400 });
  }
  if (t.isActive === false) {
    return NextResponse.json({ message: 'این میز در حال حاضر غیرفعال است' }, { status: 409 });
  }
  /* قفل سطح میز. پنهان‌کردنش در UI کافی نیست — شناسه‌ی میز از
     مرورگر می‌آید و یک درخواست دستی می‌توانست همان میز را رزرو کند. */
  if (t.reservationClosed === true) {
    return NextResponse.json({ message: 'رزرو این میز در حال حاضر بسته است' }, { status: 409 });
  }
  const pricePerHour = Math.round(Number(t.pricePerHour) || 0);
  if (pricePerHour <= 0) {
    return NextResponse.json({ message: 'برای این میز قیمتی ثبت نشده است؛ با باشگاه تماس بگیرید' }, { status: 409 });
  }
  const priced: PricedTable = {
    id: t.id, pricePerHour,
    morningDiscount: t.morningDiscount ?? null,
    /* ⚠️ هنگامِ **خواندن** هم پاک‌سازی می‌شود، نه فقط هنگامِ نوشتن:
       ردیف‌هایی که پیش از این نسخه ذخیره شده‌اند خام‌اند، و یک عنصرِ
       null در آرایه `slotDiscountPct` را با TypeError می‌شکست. GETِ
       میزها هم همین را برمی‌گرداند، پس قیمتِ صفحه و سرور یکی می‌ماند. */
    discountRules: sanitizeDiscountRules(t.discountRules),
  };

  /* قواعد تخفیف و تنظیم بازیکن اضافه‌ی باشگاه */
  /* همان ردیفِ `clubFlags` (همان پرس‌وجو، همان درخواست) — خواندنِ دوباره
     فقط یک رفت‌وبرگشتِ دیگر به دیتابیس پیش از رفتن به درگاه بود */
  const club = (clubFlags ?? null) as Record<string, unknown> | null;
  if (!priced.discountRules && Array.isArray(club?.discountRules)) {
    priced.discountRules = club!.discountRules as PricedTable['discountRules'];
  }

  /* تنظیم میز مقدم است؛ اگر میز نداشت از باشگاه ارث می‌برد */
  const breakdown = priceBooking(
    /* ⚠️ سقف لازم است و باید **همان ۸ی** باشد که رابط می‌دهد
       (دکمه‌ی + در صفحه‌ی رزرو روی ۸ قفل است). بدونِ سقف، درخواستِ
       دست‌سازی با تعدادِ بازیکنِ یک‌میلیون ضریبی حدودِ ۱۵۰٬۰۰۰ می‌ساخت
       و مبلغی نجومی در bookings و ledger_entries و کمیسیون می‌نشست.
       سرور مبلغ را خودش حساب می‌کند، پس این تنها ورودیِ مالیِ
       بی‌حدِ این مسیر بود. */
    hours, priced, Math.min(8, Math.max(1, Number(playerCount) || 1)),
    surchargeOf(t as unknown as Record<string, unknown>, club),
  );

  const tRead = Date.now();
  /* ── ساخت اتمیک: اگر یکی از ساعت‌ها گرفته شده باشد، کل تراکنش برمی‌گردد ── */
  const { data, error } = await rpc<Record<string, unknown>>('bh_create_booking', {
    p_user_id: actor.id, p_club_id: clubId, p_table_id: String(tableId),
    p_table_type: tableType ?? null, p_date: bookingDate, p_hours: hours,
    p_base: breakdown.baseAmount, p_discount: breakdown.discountAmount, p_final: breakdown.finalAmount,
    p_reference: bookingReference(), p_ttl_minutes: HOLD_MINUTES,
  });

  if (error) {
    const m = error.message || '';
    if (/booking_slots_unique|duplicate key/i.test(m)) {
      return NextResponse.json({ message: 'این ساعت‌ها هم‌اکنون رزرو شده‌اند؛ لطفا بازه‌ی دیگری انتخاب کنید' }, { status: 409 });
    }
    if (/does not exist|schema cache|function/i.test(m)) {
      return NextResponse.json({ message: 'سیستم رزرو هنوز راه‌اندازی نشده است (مایگریشن دیتابیس اجرا نشده)' }, { status: 503 });
    }
    console.error('[bookings] create error:', m);
    return NextResponse.json({ message: 'خطا در ثبت رزرو' }, { status: 500 });
  }

  const booking = (data ?? {}) as Record<string, unknown>;
  console.info(`[timing] booking.create read=${tRead - t0}ms rpc=${Date.now() - tRead}ms total=${Date.now() - t0}ms`);
  audit({
    actorId: actor.id, actorRole: actor.role, action: 'BOOKING_CREATED',
    entityType: 'booking', entityId: String(booking.id ?? ''),
    newValue: { amount: breakdown.finalAmount, hours }, ip: clientIp(req) ?? undefined,
  });

  return NextResponse.json({ ...booking, breakdown, holdMinutes: HOLD_MINUTES }, { status: 201 });
}
