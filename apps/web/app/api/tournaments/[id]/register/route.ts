export const dynamic = 'force-dynamic';
import { callbackOrigin } from '@/lib/site-url';
import { NextRequest, NextResponse } from 'next/server';
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership';
import { hitRateLimit, tooMany } from '@/lib/auth/rate-limit';
import { audit, clientIp, sb, rpc } from '@/lib/finance/db';
import { getTournament, registerForTournament, seatsLeft } from '@/lib/tournaments/server';
import { getPaymentProvider, hasRealGateway } from '@/lib/payments';
import { vpnPaymentBlock } from '@/lib/net/vpn';
import { notifyOrganizerOfRegistration } from '@/lib/notify';
import { promoteWaitlist } from '@/lib/tournaments/waitlist';

/* ثبت‌نام در مسابقه + شروع پرداخت.

   ترتیب کار عمدا همین است:
     ۱) هویت از نشست
     ۲) سفارش در دیتابیس ساخته می‌شود و مبلغ **همان‌جا** از جدول
        مسابقه خوانده و Snapshot می‌شود
     ۳) تازه بعد از آن به درگاه می‌رویم

   هر مبلغی که کلاینت بفرستد نادیده گرفته می‌شود. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REASON_FA: Record<string, string> = {
  not_found: 'مسابقه پیدا نشد',
  registration_closed: 'ثبت‌نام این مسابقه باز نیست',
  deadline_passed: 'مهلت ثبت‌نام تمام شده است',
  already_registered: 'شما قبلا در این مسابقه ثبت‌نام کرده‌اید',
  full: 'ظرفیت مسابقه تکمیل است',
  server_error: 'ثبت‌نام انجام نشد',
};

/* ── آزادکردنِ ثبت‌نامی که هرگز به درگاه نرسید ──
   همان UPDATEِ شرط‌دارِ کالبک (EXPIRED/FAILED فقط اگر هنوز در انتظار
   است) با یک قیدِ بیشتر: `provider_authority IS NULL`. ردیفِ تکراریِ همین
   کاربر ممکن است از تلاشِ قبلی شناسه‌ی درگاه داشته باشد و در تبِ دیگری
   همین حالا در حالِ پرداخت باشد؛ آن یکی دست نمی‌خورد و مهلتِ عادی‌اش را
   می‌گذراند. صندلی آزاد شد ⟵ نفرِ اولِ صفِ انتظار. */
async function releaseUnsent(registrationId: string, tournamentId: string): Promise<boolean> {
  const { data, error } = await sb().from('tournament_registrations')
    .update({ status: 'EXPIRED', payment_status: 'FAILED', updated_at: new Date().toISOString() })
    .eq('id', registrationId).eq('status', 'PENDING_PAYMENT').neq('payment_status', 'PAID')
    .is('provider_authority', null)
    .select('id');
  if (error) { console.error('[tournaments/register] release failed:', error.message); return false; }
  const released = !!data && data.length > 0;
  if (released) void promoteWaitlist(tournamentId);
  return released;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ message: 'مسابقه پیدا نشد' }, { status: 404 });

  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });

  const rl = await hitRateLimit(req, { action: 'tournament_register', max: 10, windowSec: 600 }, actor.id);
  if (!rl.ok) return tooMany(rl.retryAfterSec);

  const t = await getTournament(id);
  if (!t) return NextResponse.json({ message: 'مسابقه پیدا نشد' }, { status: 404 });

  const body = await req.json().catch(() => ({}));

  /* مسابقه‌ی پولی با VPNِ روشن: پیش از گرفتنِ جا بگوییم، وگرنه ثبت‌نامِ در انتظارِ پرداخت
     می‌ماند و تلاشِ دوباره «قبلا ثبت‌نام کرده‌اید» می‌گرفت (lib/net/vpn) */
  if (Number(t.entry_fee) > 0) {
    const vpn = vpnPaymentBlock(req);
    if (vpn) return vpn;
  }
  /* نام نمایشی از پروفایل خوانده می‌شود؛ آنچه کلاینت می‌فرستد فقط
     برای نمایش است و روی مبلغ یا مالکیت اثری ندارد. */
  const { data: me } = await sb().from('users')
    .select('"firstName","lastName",phone').eq('id', actor.id).maybeSingle();
  const u = (me ?? {}) as { firstName?: string; lastName?: string; phone?: string };
  const playerName = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()
    || String(body?.playerName ?? '').slice(0, 120)
    || 'بازیکن';

  const out = await registerForTournament(id, actor.id, playerName, u.phone ?? '');
  if (!out.ok) {
    const msg = REASON_FA[out.reason ?? 'server_error'] ?? 'ثبت‌نام انجام نشد';
    const code = out.reason === 'full' ? 409
      : out.reason === 'already_registered' ? 409
      : out.reason === 'not_found' ? 404 : 400;
    return NextResponse.json({ message: msg, reason: out.reason }, { status: code });
  }

  void audit({
    actorId: actor.id, actorRole: actor.role, action: 'TOURNAMENT_REGISTERED',
    entityType: 'tournament_registration', entityId: out.registrationId ?? '',
    newValue: { tournamentId: id, amount: out.amount }, ip: clientIp(req) ?? undefined,
  });

  /* مسابقه‌ی رایگان — همان‌جا قطعی شد، درگاهی لازم نیست */
  if (out.free) {
    /* مسیر رایگان هیچ‌وقت از کالبک نمی‌گذرد، پس اگر خبردادن فقط
       آن‌جا باشد، برگزارکننده‌ی مسابقه‌ی رایگان هرگز خبردار نمی‌شود. */
    void notifyOrganizerOfRegistration(out.registrationId!).catch(() => { /* بی‌صدا */ });
    return NextResponse.json({
      ok: true, free: true, registrationId: out.registrationId,
      message: 'ثبت‌نام شما قطعی شد',
    });
  }

  /* ── پرداخت ──
     عمدا `hasRealGateway()` پرسیده می‌شود، نه `isConfigured()`:
     رجیستری درگاه وقتی چیزی تنظیم نباشد به mock برمی‌گردد و mock
     همیشه «پیکربندی‌شده» است. تکیه بر آن یعنی اعلام «پرداخت موفق»
     بدون جابه‌جایی ریالی — همان اشتباهی که این ماژول قبلا داشت. */
  if (!hasRealGateway()) {
    /* صادقانه: سفارش ساخته شد ولی درگاه فعال نیست. هیچ رسید ساختگی
       صادر نمی‌شود و ثبت‌نام در PENDING_PAYMENT می‌ماند. */
    return NextResponse.json({
      ok: false, pendingPayment: true, registrationId: out.registrationId,
      amount: out.amount,
      message: 'پرداخت آنلاین هنوز فعال نشده است، ثبت‌نام شما در انتظار پرداخت ثبت شد؛ برای هماهنگی با باشگاه تماس بگیرید',
    }, { status: 503 });
  }

  const provider = getPaymentProvider();
  const origin = callbackOrigin();
  const pay = await provider.createPayment({
    paymentId: out.registrationId!,
    amount: out.amount ?? 0,
    description: `ثبت‌نام در ${t.title}`,
    callbackUrl: `${origin}/api/tournaments/callback/${provider.name}`,
    mobile: u.phone,
  });

  if (!pay.ok || !pay.redirectUrl) {
    /* ⚠️ کاربر هرگز به درگاه نرفت، ولی ثبت‌نام در PENDING_PAYMENT می‌ماند و
       صندلی را پانزده دقیقه نگه می‌داشت — پنلِ باشگاه «۲ ثبت‌نام در انتظار
       پرداخت» نشان می‌داد برای کسانی که اصلاً پرداختی شروع نکرده بودند. */
    const released = await releaseUnsent(out.registrationId!, id);
    console.error('[tournaments/register] gateway refused:', pay.message);
    /* «صندلی نگه داشته نشد» فقط وقتی واقعاً آزاد شد — ردیفی که از تلاشِ قبلی
       شناسه‌ی درگاه دارد تا پایانِ مهلتِ خودش می‌ماند. */
    const gw = `درگاه پرداخت درخواست را نپذیرفت${pay.message ? `: «${pay.message}»` : ''}.`;
    return NextResponse.json({
      message: released
        ? `${gw} ثبت‌نامی انجام نشد و صندلی‌ای برایتان نگه داشته نشد؛ کمی بعد دوباره تلاش کنید`
        : `${gw} کمی بعد دوباره تلاش کنید`,
    }, { status: 502 });
  }

  /* ⚠️ اگر ذخیره‌ی شناسه‌ی درگاه نشد، کاربر **نباید** به درگاه برود.
     بازگشت فقط همین شناسه‌ی ذخیره‌شده را معتبر می‌داند؛ پرداختی که
     شناسه‌اش این‌جا ننشسته، پس از کسرِ پول قابلِ تأیید نیست. پیش‌تر
     نتیجه‌ی این UPDATE اصلا خوانده نمی‌شد. */
  /* ⚠️ شرط‌دار: درخواستِ هم‌زمانِ دیگری (دو بار زدنِ دکمه) ممکن است همین ردیف
     را پس از شکستِ درگاهش آزاد کرده و صندلی را به صفِ انتظار داده باشد.
     ذخیره‌ی بی‌شرط ردیفِ EXPIRED را دوباره INITIATED می‌کرد و کاربر برای
     صندلی‌ای که دیگر مالِ او نبود پول می‌داد — و پولش به بازپرداخت می‌افتاد. */
  const { data: saved, error: saveErr } = await sb().from('tournament_registrations').update({
    payment_status: 'INITIATED', provider: provider.name,
    provider_authority: pay.authority ?? null, updated_at: new Date().toISOString(),
  }).eq('id', out.registrationId).eq('status', 'PENDING_PAYMENT').neq('payment_status', 'PAID')
    .select('id');
  if (!saveErr && pay.authority && (!saved || saved.length === 0)) {
    return NextResponse.json({ message: 'ثبت‌نام هم‌زمان دیگری در جریان بود؛ صفحه را تازه کنید و دوباره تلاش کنید', reason: 'concurrent' }, { status: 409 });
  }
  if (saveErr || !pay.authority) {
    console.error('[tournaments/register] authority not saved:', saveErr?.message ?? 'no authority');
    /* کاربر به درگاه فرستاده نمی‌شود، پس پولی جابه‌جا نمی‌شود — صندلی آزاد */
    await releaseUnsent(out.registrationId!, id);
    return NextResponse.json({ message: 'اتصال به درگاه انجام نشد؛ دوباره تلاش کنید' }, { status: 502 });
  }

  return NextResponse.json({
    ok: true, registrationId: out.registrationId, amount: out.amount,
    redirectUrl: pay.redirectUrl,
  });
}

/* وضعیت ظرفیت — برای نمایش در صفحه */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ message: 'مسابقه پیدا نشد' }, { status: 404 });
  const t = await getTournament(id);
  if (!t) return NextResponse.json({ message: 'مسابقه پیدا نشد' }, { status: 404 });

  /* وضعیتِ ثبت‌نامِ خودِ کاربر (اگر وارد شده) — صفحه‌ی ثبت‌نام با آن
     «قبلا ثبت‌نام کرده‌اید» را نشان می‌دهد. پیش‌تر این از فهرستی در
     localStorage می‌آمد که بعد از انصراف دروغ می‌شد. پاسخ no-store است،
     پس شخصی‌بودنش مشکلی نمی‌سازد. */
  const actor = await actorOf(req);
  let myStatus: string | null = null;
  if (actor) {
    const { data: mine } = await sb().from('tournament_registrations')
      .select('status').eq('tournament_id', id).eq('user_id', actor.id).maybeSingle();
    myStatus = (mine as { status?: string } | null)?.status ?? null;
  }

  return NextResponse.json({
    seatsLeft: await seatsLeft(id),
    maxPlayers: t.max_players,
    entryFee: t.entry_fee,
    status: t.status,
    myStatus,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

/* ── لغو ثبت‌نام توسط خود بازیکن ───────────────────────────────
   تا امروز راهی نبود: بازیکن پول می‌داد و برای انصراف باید به
   باشگاه زنگ می‌زد — کاری که برای رزرو میز از اول خودکار بود.

   قاعده و مهلت در تابع دیتابیس است (مهاجرت ۰۷۴)، نه این‌جا: اگر
   بررسی سمت برنامه باشد، دو درخواست هم‌زمان می‌توانند از آن رد
   شوند و صندلی دوبار آزاد شود. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ message: 'مسابقه پیدا نشد' }, { status: 404 });

  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });

  const registrationId = req.nextUrl.searchParams.get('registrationId') ?? '';
  if (!UUID.test(registrationId)) {
    return NextResponse.json({ message: 'شناسه‌ی ثبت‌نام معتبر نیست' }, { status: 400 });
  }

  const { data, error } = await rpc<{
    ok: boolean; reason?: string; refunded?: number; hoursLeft?: number;
  }>('bh_tournament_self_cancel', { p_registration: registrationId, p_user: actor.id });

  if (error || !data?.ok) {
    const msg = data?.reason === 'too_late'
      ? 'مهلت انصراف گذشته است — تا ۴ ساعت پیش از پایان ثبت‌نام امکان‌پذیر بود'
      : data?.reason === 'bracket_drawn' ? 'جدول قرعه‌کشی شده و جایگاه‌ها قطعی‌اند'
      : data?.reason === 'not_yours' ? 'این ثبت‌نام متعلق به شما نیست'
      : 'لغو ثبت‌نام انجام نشد';
    return NextResponse.json({ message: msg, reason: data?.reason }, { status: 400 });
  }

  void audit({
    actorId: actor.id, actorRole: actor.role, action: 'TOURNAMENT_SELF_CANCELLED',
    entityType: 'tournament_registration', entityId: registrationId,
    newValue: { refunded: data.refunded ?? 0 }, ip: clientIp(req) ?? undefined,
  });

  /* صندلی آزاد شد ⇒ نفر اول صف انتظار بالا می‌آید */
  const promoted = await promoteWaitlist(id);

  return NextResponse.json({
    ok: true, refunded: data.refunded ?? 0, promoted,
    message: (data.refunded ?? 0) > 0
      ? 'ثبت‌نام لغو شد، مبلغ طی روزهای آینده بازگردانده می‌شود'
      : 'ثبت‌نام لغو شد',
  });
}
