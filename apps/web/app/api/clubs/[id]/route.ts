export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSupabaseServer } from '@/lib/supabase-server';
import { sessionFromRequest } from '@/lib/auth/session';
import { notifyClubApproved, notifyClubRejected } from '@/lib/notify';
import { audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { checkProfileData } from '@/lib/profiles/validate';
import { isUUID, isValidSlug } from '@/lib/slug';
import { shapeClub } from '@/lib/clubs/public-club';
import { revalidateHomeFeatured } from '@/lib/home-featured';
import { revalidateClubAlbums } from '@/lib/clubs/tournament-album-server';
import { lockState, LOCKED_MESSAGE } from '@/lib/roles/revoke';

const CORS = {
  'Vary': 'Origin',
  'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  /* نامک همیشه با حروفِ کوچک است (isValidSlug)؛ همان نرمال‌سازیِ رندرِ سرور
     (lib/clubs/public-club) — وگرنه /clubs/ArtaClub روی سرور پیدا و در
     مرورگر «پیدا نشد» می‌شد */
  const id = isUUID(rawId) ? rawId : rawId.trim().toLowerCase();
  const supabase = getSupabaseServer();
  const { data, error } = isUUID(id)
    ? await supabase.from('clubs').select('*').eq('id', id).single()
    : await supabase.from('clubs').select('*').eq('slug', id).single();

  if (error || !data) {
    return NextResponse.json({ message: 'باشگاه یافت نشد' }, { status: 404, headers: CORS });
  }
  /* `hasActiveStory` ستون نیست — از تاریخ انقضا ساخته می‌شود تا هیچ‌وقت
     کهنه نماند. صفحه‌ی باشگاه رینگ استوری را از همین می‌خواند. */
  const row = data as Record<string, unknown>;
  /* ── مالکیت را سرور می‌گوید ──
     ⚠️ صفحه‌ی باشگاه تا امروز فقط `user.id === club.ownerId` را از
     `localStorage` می‌سنجید. همان چیزی که در پروفایل‌ها باگ شد:
     حافظه‌ی محلی می‌تواند کهنه یا پاک باشد و آن‌وقت صاحب باشگاه
     دکمه‌هایش را نمی‌بیند. پاسخ کوکی قطعی است. */
  const actor = sessionFromRequest(req);
  const isMine = !!actor && String(actor.id ?? '') === String(row.ownerId ?? '');

  /* ── ⚠️ نشت اطلاعات بانکی ──
     این مسیر کل ردیف را برمی‌گرداند و بدون هیچ احراز هویتی خوانده
     می‌شود. یعنی هرکس با یک درخواست ساده شماره‌ی شبا، شماره‌ی کارت و
     نام صاحب حساب را می‌دید — روی سرور زنده تأیید شد، نه فرضی.
     (فهرست عمومی `/api/clubs` از همان اول ستون‌ها را انتخاب می‌کرد؛
     فقط همین مسیر تکی `*` می‌گرفت.)

     پس فیلدهای حساس فقط برای مالک و ادمین می‌مانند. صفحه‌ی عمومی
     هیچ‌کدامشان را نمی‌خواند. */
  const isAdminReq = !!actor && (await can(actor.id, 'clubs'));
  /* حذفِ فیلدهای حساس، فیلترِ دعوت‌های پذیرفته‌نشده و پرچم‌ها — همان تابعی
     که رندرِ سرورِ صفحه‌ی باشگاه هم می‌خواند (lib/clubs/public-club) */
  return NextResponse.json(shapeClub(row, { isMine, privileged: isMine || isAdminReq }), { headers: CORS });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const payload = sessionFromRequest(req);
  if (!payload) {
    return NextResponse.json({ message: 'احراز هویت الزامی است' }, { status: 401, headers: CORS });
  }

  const userId = payload.id;
  /* ⚠️ از دیتابیس، نه از ادعای توکن: ویرایش باشگاه دیگران یعنی
     انتشار، تأیید مجوز و بازنویسی نشانی. ادمینی که دسترسی‌اش
     برداشته شده تا پایان عمر توکن هنوز `role:'admin'` دارد. */
  const isAdmin = await can(userId, 'clubs');

  const { data: club } = await getSupabaseServer().from('clubs').select('ownerId,slug,is_demo').eq('id', id).single();
  if (!club) return NextResponse.json({ message: 'باشگاه یافت نشد' }, { status: 404, headers: CORS });

  if (!isAdmin && club.ownerId !== userId) {
    return NextResponse.json({ message: 'شما مجاز به ویرایش این باشگاه نیستید' }, { status: 403, headers: CORS });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ message: 'بدنه‌ی درخواست نامعتبر است' }, { status: 400, headers: CORS });
  }

  /* ── مرز اندازه ──
     همان مرزی که برای `profiles.data` نوشته شد. این ردیف هم ستون‌های
     jsonb آزاد دارد (`albums` که عکس‌های base64 نگه می‌دارد،
     `coaches`، `clubStats` و حالا `galleryVideos`) و تا امروز هرچه
     می‌رسید مستقیم می‌نشست. */
  const tooBig = checkProfileData(body);
  if (tooBig) return NextResponse.json({ message: tooBig }, { status: 400, headers: CORS });

  /* فیلدهای «اعتماد» فقط سرورساید نوشته می‌شوند: تأیید جواز از مسیر
     استعلام اماکن (verify-license) و تأیید شبا از استعلام بانکی.
     پیش‌تر بدنه‌ی خام مستقیم UPDATE می‌شد و مالک باشگاه می‌توانست
     verificationStatus خودش را 'verified' کند — که از فاز ۳ به بعد
     یعنی گرفتن نقش تأییدشده‌ی باشگاه‌دار و سهمیه‌ی ۴تایی آگهی.
     ادمین همچنان می‌تواند این فیلدها را تغییر دهد. */
  if (!isAdmin) {
    for (const k of [
      'verificationStatus', 'licenseVerified', 'licenseCheckedAt', 'licenseNumber',
      'ibanVerified', 'ibanOwnerName', 'ownerId', 'id', 'createdAt',
      /* انتشار هم دست ادمین است؛ وگرنه مالک می‌توانست خودش باشگاه
         تأییدنشده را در فهرست عمومی بنشاند. */
      'isActive',
    ]) {
      if (Object.prototype.hasOwnProperty.call(body, k)) delete (body as Record<string, unknown>)[k];
    }
  }

  /* ── نشانی اختصاصی: قالبش سمت سرور هم بررسی می‌شود ──────────────
     مرورگر ورودی را پاک می‌کند، ولی یک درخواست دستی می‌تواند هر چیزی
     بفرستد. نشانی بدقالب یعنی مسیر `/clubs/<slug>` که یا باز نمی‌شود
     یا با شناسه‌ی UUID اشتباه گرفته می‌شود. یکتایی را ایندکس
     `clubs_slug_uniq` (مهاجرت ۰۶۶) تضمین می‌کند. */
  if (Object.prototype.hasOwnProperty.call(body, 'slug')) {
    const raw = String(body.slug ?? '').trim().toLowerCase();

    /* ── یک‌بار ثبت، بعد قفل ──
       نشانی اختصاصی جایی است که باشگاه لینکش را همه‌جا پخش می‌کند:
       اینستاگرام، کارت ویزیت، پیامک به اعضا. عوض‌کردنش یعنی همه‌ی
       آن لینک‌ها ۴۰۴ می‌شوند و کسی هم خبردار نمی‌شود. پس فقط تا
       وقتی خالی است نوشتنی می‌ماند.

       ادمین مستثناست: اشتباه تایپی یا نشانی توهین‌آمیز باید از یک
       جایی قابل اصلاح باشد. فرستادنِ همان مقدارِ فعلی هم خطا نیست،
       چون فرم کل ردیف را PATCH می‌کند و بدون این استثنا هر ذخیره‌ی
       عادی رد می‌شد. */
    /* ⚠️ هر دو سر باید یکسان نرمال شوند. `raw` پایین‌حرف و trim شده
       است ولی مقدارِ ذخیره‌شده لزوما نه — مسیرِ ساختِ باشگاه slug را
       خام می‌نوشت. مقایسه‌ی نرمال‌نشده یعنی باشگاهی با یک حرفِ بزرگ
       در نشانی، از این به بعد روی **هر** ذخیره ۴۰۹ می‌گرفت و چون فیلد
       قفل است هیچ راهی هم برای اصلاحش نداشت. */
    const current = String((club as { slug?: string | null }).slug ?? '').trim().toLowerCase();
    if (!isAdmin && current && raw !== current) {
      return NextResponse.json(
        { message: 'آدرس اختصاصی پس از ثبت اولیه قابل تغییر نیست، برای اصلاح با پشتیبانی تماس بگیرید' },
        { status: 409, headers: CORS });
    }

    if (!raw) {
      /* خالی ⇒ NULL، نه رشته‌ی تهی: چند NULL با ایندکس یکتا مشکلی
         ندارند ولی دو رشته‌ی خالی با هم برخورد می‌کنند. */
      (body as Record<string, unknown>).slug = null;
    } else if (!isValidSlug(raw) || isUUID(raw)) {
      return NextResponse.json(
        { message: 'آدرس اختصاصی نامعتبر است — فقط حروف انگلیسی کوچک، عدد و خط تیره' },
        { status: 400, headers: CORS });
    } else {
      (body as Record<string, unknown>).slug = raw;
    }
  }

  /* ── آدرس: خروجی استعلام است، نه ورودی کاربر ────────────────────
     مسیر /api/address/postal-code خودش آن را می‌نویسد. اگر از این‌جا
     هم نوشتنی بماند، همان آدرس رسمی با یک درخواست دستی قابل تغییر
     است و دیگر معلوم نیست چه چیزی استعلام شده و چه چیزی تایپ.
     توضیحات تکمیلی جای خودش را دارد (addressNote). */
  if (!isAdmin && Object.prototype.hasOwnProperty.call(body, 'address')) {
    delete (body as Record<string, unknown>).address;
  }

  /* ── نام مدیر: نوشتنی نیست، مشتق است ─────────────────────────────
     «نام مدیر» باید همان نام و نام خانوادگی احرازشده‌ی موقع ثبت‌نام
     باشد. تا امروز یک فیلد آزاد متنی در داشبورد بود، یعنی باشگاه
     می‌توانست زیر نام هر کسی معرفی شود در حالی که استعلام‌ها به نام
     شخص دیگری گرفته شده. قفل UI به‌تنهایی کافی نیست — هر درخواست
     دستی هم باید رد شود، پس مقدار را از رکورد کاربر مالک بازمی‌نویسیم
     و هرچه از مرورگر آمده دور می‌ریزیم. */
  if (Object.prototype.hasOwnProperty.call(body, 'managerName')) {
    delete (body as Record<string, unknown>).managerName;
  }
  {
    const { data: owner } = await getSupabaseServer()
      .from('users').select('"firstName","lastName"').eq('id', club.ownerId).maybeSingle();
    const o = owner as { firstName?: string; lastName?: string } | null;
    const verified = `${o?.firstName ?? ''} ${o?.lastName ?? ''}`.trim();
    /* اگر کاربر هنوز نام ثبت نکرده، مقدار قبلی دست‌نخورده می‌ماند —
       بازنویسی با رشته‌ی خالی یعنی پاک کردن داده‌ی درست. */
    /* باشگاهِ نمایشی: مالک خودِ ادمین است — نامش روی باشگاه نوشته نمی‌شود */
    if ((club as { is_demo?: boolean }).is_demo === true) (body as Record<string, unknown>).managerName = '';
    else if (verified) (body as Record<string, unknown>).managerName = verified;
  }

  /* تأیید ادمین = انتشار. رد کردن = برداشتن از فهرست عمومی.
     این دو تا امروز از هم جدا بودند و «تأیید شده» هیچ اثری روی دیده‌شدن
     باشگاه نداشت. */
  const decision = isAdmin && typeof body.verificationStatus === 'string'
    ? String(body.verificationStatus) : null;

  /* مقدار ناشناخته را همین‌جا رد می‌کنیم تا به‌جای خطای ۵۰۰ از سمت
     قید دیتابیس، پیام روشن برگردد. */
  if (decision && !['pending', 'verified', 'approved', 'rejected', 'unverified'].includes(decision)) {
    return NextResponse.json(
      { message: 'وضعیت تأیید نامعتبر است' }, { status: 400, headers: CORS });
  }

  /* ── وضعیت فعلی، پیش از تصمیم ──
     لازم است چون «تأیید تازه» با «جابه‌جایی بین دو حالت منتشرشده»
     فرق دارد و اثرهای جانبی فقط مال اولی‌اند. */
  let prevStatus = '';
  if (decision) {
    /* خواندنِ ناموفق نباید «منتشرنشده» تفسیر شود: «برداشتنِ تیک» روی باشگاهِ
       منتشرشده آن‌وقت انتشارِ تازه حساب می‌شد — پیامکِ «تأیید شد»، و
       `isActive = true` روی باشگاهی که ادمین غیرفعالش کرده بود. */
    const { data: prev, error: prevErr } = await getSupabaseServer()
      .from('clubs').select('"verificationStatus"').eq('id', id).maybeSingle();
    if (prevErr) {
      console.error('[clubs/:id] prev status:', prevErr.message);
      return NextResponse.json(
        { message: 'وضعیت فعلی باشگاه خوانده نشد؛ دوباره تلاش کنید' }, { status: 503, headers: CORS });
    }
    prevStatus = String((prev as { verificationStatus?: string } | null)?.verificationStatus ?? '');
  }
  const wasPublished = prevStatus === 'verified' || prevStatus === 'approved';

  /* ادمین محدود باید کلید درست را داشته باشد — تا امروز هر ادمینی
     می‌توانست وضعیت هر باشگاهی را عوض کند.
     ⚠️ فقط «برداشتن/گذاشتن تیک روی باشگاه *از قبل* منتشرشده» با
     کلید `verified` هم می‌شود؛ انتشار، رد، و برگرداندن به صف کار
     `clubs` است. */
  if (decision) {
    const badge = wasPublished && (decision === 'verified' || decision === 'approved');
    const allowed = (await can(userId, 'clubs')) || (badge && await can(userId, 'verified'));
    if (!allowed) {
      return NextResponse.json(
        { message: 'دسترسی مجاز نیست' }, { status: 403, headers: CORS });
    }
  }

  if (decision) {
    /* هر دو «تأیید» باشگاه را منتشر می‌کنند؛ تفاوتشان فقط تیک آبی است.
       `approved` یعنی کارت در فهرست دیده شود ولی چون مدرکی بررسی
       نشده، نشان تأیید نگیرد. */
    if (decision === 'verified' || decision === 'approved') {
      /* مالکی که مدیریت نقشِ باشگاه‌دارش را برداشته، باشگاهِ منتشرشده نمی‌گیرد —
         اول نقش از «کاربران» بازگردانده شود (lib/roles/revoke) */
      if (!wasPublished && await lockState(String(club.ownerId), 'club_owner') !== 'free') {
        return NextResponse.json(
          { message: 'نقش باشگاه‌دارِ مالک این باشگاه توسط مدیریت برداشته شده است؛ اول نقش را از بخش کاربران بازگردانید' },
          { status: 409, headers: CORS });
      }
      /* ── چرا شرطی ──
         جابه‌جایی بین `verified` و `approved` فقط تیک را عوض می‌کند.
         بی‌قید `isActive = true` گذاشتن یعنی برداشتن تیک از باشگاهی
         که ادمین قبلا غیرفعالش کرده بود، بی‌صدا دوباره منتشرش
         می‌کرد. */
      if (!wasPublished) {
        body.isActive = true;
        body.rejectionReason = null;    // رد قبلی دیگر معتبر نیست
      }
    } else if (decision === 'rejected') {
      body.isActive = false;
      /* علت رد اجباری است: بدون آن مالک فقط می‌بیند «رد شد» و
         نمی‌داند چه چیزی را باید اصلاح کند. */
      const reason = String(body.rejectionReason ?? '').trim();
      if (!reason) {
        return NextResponse.json(
          { message: 'برای رد کردن، علت را بنویسید' }, { status: 400, headers: CORS });
      }
      body.rejectionReason = reason.slice(0, 500);
    }
    /* «چه کسی و کی بررسی کرد» مال خود بررسی است. عوض‌کردن تیک
       باشگاهی که قبلا بررسی شده، بررسی تازه نیست و نباید رد آن
       بررسی را پاک کند. */
    const badgeOnly = wasPublished && (decision === 'verified' || decision === 'approved');
    if (!badgeOnly) {
      body.reviewedAt = new Date().toISOString();
      body.reviewedBy = userId;
    }
  }

  /* ارسال دوباره پس از اصلاح: مالک که باشگاه ردشده را ویرایش می‌کند،
     دوباره به صف بررسی می‌رود. بدون این، باشگاه ردشده تا ابد ردشده
     می‌ماند و راهی برای بازبینی وجود ندارد. */
  let resubmitted = false;
  if (!isAdmin) {
    const { data: cur } = await getSupabaseServer()
      .from('clubs').select('"verificationStatus","submissionCount"').eq('id', id).maybeSingle();
    const c = cur as { verificationStatus?: string; submissionCount?: number } | null;
    if (c?.verificationStatus === 'rejected') {
      /* ارسالِ دوباره همان «برگشتنِ نقش» است — برای نقشِ قفل‌شده بسته */
      if (await lockState(userId, 'club_owner') !== 'free') {
        return NextResponse.json({ message: LOCKED_MESSAGE }, { status: 403, headers: CORS });
      }
      body.verificationStatus = 'pending';
      body.rejectionReason = null;
      body.submissionCount = (c.submissionCount ?? 1) + 1;
      resubmitted = true;
    }
  }

  /* ── حساب تأییدشده پس از تأیید قفل است ──────────────────────────
     شبا و کارت و نام دارنده و نام بانک، خروجی استعلام‌اند نه ورودی
     کاربر. تا امروز فقط تغییر شبا تأیید را باطل می‌کرد و بقیه آزاد
     بودند: یعنی می‌شد شبای تأییدشده را نگه داشت و «نام صاحب حساب» را
     به هر چیزی عوض کرد، و کارت را هم همین‌طور. نتیجه‌اش حسابی بود که
     تیک «تأییدشده» داشت ولی نامش با آنچه استعلام گفته یکی نبود.

     حالا هر تغییر در این چهار فیلد تأیید را باطل می‌کند، مگر تغییری
     که خود مسیر استعلام انجام می‌دهد (آن مسیر مستقیم به دیتابیس
     می‌نویسد و از این‌جا رد نمی‌شود). */
  if (!isAdmin) {
    const { data: cur } = await getSupabaseServer()
      .from('clubs').select('iban,"bankCard","ibanOwnerName","bankName","ibanVerified"')
      .eq('id', id).maybeSingle();
    const before = (cur ?? {}) as Record<string, unknown>;

    if (before.ibanVerified) {
      const norm = (v: unknown) => String(v ?? '').replace(/[\s-]/g, '');
      const changed = (['iban', 'bankCard', 'ibanOwnerName', 'bankName'] as const)
        .filter(k => Object.prototype.hasOwnProperty.call(body, k) && norm(body[k]) !== norm(before[k]));

      if (changed.length > 0) {
        /* باطل‌کردن، نه رد کردن: کاربر حق دارد حسابش را عوض کند —
           فقط باید دوباره استعلام بگیرد. */
        body.ibanVerified = false;
        body.ibanOwnerName = null;
        body.bankCardVerified = false;
        console.info('[clubs/:id] تأیید حساب باطل شد — تغییر در:', changed.join(','));
      }
    }
  }

  /* ── فهرست مربیان از این‌جا نوشته نمی‌شود ────────────────────────
     نوشتن کل ستون یعنی هر ردیفی که فرستنده ندیده بود بی‌صدا حذف
     شود — و «ندیدم» از «حذفش کردم» قابل تشخیص نیست. مسیر
     `PATCH /api/clubs/:id/coaches` نیت را صریح می‌گیرد و همان یک
     تغییر را می‌زند. */
  if (Object.prototype.hasOwnProperty.call(body, 'coaches')) {
    return NextResponse.json(
      { message: 'فهرست مربیان از این مسیر تغییر نمی‌کند؛ از /api/clubs/:id/coaches استفاده کنید' },
      { status: 400, headers: CORS });
  }

  /* ── آلبوم‌ها: نوشتنِ شرطی (آذرِ ۱۴۰۵) ──
     گالری کلِ آرایه‌ی `albums` را می‌فرستد و آلبومِ مسابقه
     (/api/tournaments/:id/album) هم همین ستون را می‌نویسد. بی‌شرط، هرکدام
     دیرتر برسد تغییرِ دیگری را بی‌صدا پاک می‌کند. `"updatedAt"` نسخه‌ی ردیف
     است: کلاینتی که `albumsIfUpdatedAt` می‌فرستد فقط وقتی می‌نویسد که ردیف
     از دیدنش تا حالا عوض نشده باشد؛ وگرنه ۴۰۹ و نسخه‌ی تازه را می‌گیرد. */
  const albumsGuard = (body as Record<string, unknown>).albumsIfUpdatedAt;
  delete (body as Record<string, unknown>).albumsIfUpdatedAt;
  const writesAlbums = Object.prototype.hasOwnProperty.call(body, 'albums');
  const guardStamp = writesAlbums && typeof albumsGuard === 'string' && albumsGuard.length <= 40
    ? albumsGuard : null;
  if (writesAlbums) (body as Record<string, unknown>).updatedAt = new Date().toISOString();

  const doUpdate = (payload: Record<string, unknown>) => {
    const q = getSupabaseServer().from('clubs').update(payload).eq('id', id);
    return (guardStamp ? q.eq('updatedAt', guardStamp) : q).select().single();
  };

  let { data: updated, error } = await doUpdate(body);

  /* ── ستونی که هنوز مهاجرتش اجرا نشده ─────────────────────────────
     دیپلوی و مهاجرت هم‌زمان نیستند: کد تازه ممکن است پیش از اجرای SQL
     روی سرور بنشیند. بدون این، *کل* ذخیره‌ی اطلاعات باشگاه با یک ستون
     نبوده می‌شکست — یعنی یک فیلد نو، فرمی را که تا امروز کار می‌کرده
     از کار می‌انداخت.

     فقط فیلدهای واقعا اختیاری این‌طور کنار گذاشته می‌شوند؛ هر ستون
     ناشناخته‌ی دیگری همان خطای قبلی را می‌دهد تا بی‌صدا گم نشود. */
  const OPTIONAL_COLUMNS = [
    'postalCode', 'addressNote',
    /* مهاجرت ۰۶۵ — محتوای نمایشی باشگاه */
    'coaches', 'albums', 'clubStats',
    /* مهاجرت ۰۸۸ — ویدیوهای گالری (جدا از `videos` معرفی باشگاه) */
    'galleryVideos',
  ];
  if (error && /does not exist|PGRST204/i.test(`${error.message} ${error.code ?? ''}`)) {
    const dropped = OPTIONAL_COLUMNS.filter(
      k => Object.prototype.hasOwnProperty.call(body, k) && error!.message.includes(k));
    if (dropped.length > 0) {
      console.error('[clubs/:id] ستون‌های بدون مهاجرت کنار گذاشته شدند:', dropped.join(','));
      const trimmed = { ...body } as Record<string, unknown>;
      for (const k of dropped) delete trimmed[k];
      ({ data: updated, error } = await doUpdate(trimmed));
    }
  }

  if (error && guardStamp && error.code === 'PGRST116') {
    return NextResponse.json(
      { message: 'آلبوم‌ها هم‌زمان جای دیگری تغییر کرده‌اند؛ نسخه‌ی تازه را بارگذاری کردیم — دوباره امتحان کنید', code: 'ALBUMS_STALE' },
      { status: 409, headers: CORS });
  }
  if (error) {
    console.error('[clubs/:id] update error:', error.message);
    return NextResponse.json({ message: 'به‌روزرسانی باشگاه انجام نشد' }, { status: 500, headers: CORS });
  }
  if (writesAlbums) revalidateClubAlbums(id);

  /* اعلان و رد ممیزی — بی‌صدا، چون شکست پیامک نباید تصمیم ادمین را
     برگرداند. تا امروز هیچ‌کدام از این دو وجود نداشت. */
  /* ── چرا `!wasPublished` ──
     «باشگاه شما تأیید شد» فقط یک‌بار معنا دارد. بدون این شرط، هر
     اعطای تیک به باشگاهی که ماه‌ها پیش منتشر شده بود دوباره همان
     پیامک را می‌فرستاد. */
  /* ── «تأیید بدون تیک آبی» هم انتشار است ──
     تا آذرِ ۱۴۰۵ فقط `verified` پیامک و ممیزی داشت؛ باشگاهی که با `approved`
     منتشر می‌شد بی‌خبر می‌ماند و ردی هم از تصمیم نبود. متنِ ۹ («تأیید شد و
     از این پس در سایت نمایش داده می‌شود») درباره‌ی تیک چیزی نمی‌گوید و برای
     هر دو درست است. */
  const publishes = decision === 'verified' || decision === 'approved';
  if (publishes && !wasPublished) {
    void notifyClubApproved(id).catch(() => { /* بی‌صدا */ });
    void audit({
      actorId: userId, actorRole: 'admin', action: 'CLUB_APPROVED',
      entityType: 'club', entityId: id, newValue: { badge: decision === 'verified' },
      ip: clientIp(req) ?? undefined,
    });
  } else if (wasPublished && publishes && decision !== prevStatus) {
    /* فقط تیک عوض شد — نه انتشار، نه پیامک. ولی همچنان یک تصمیم
       ادمین است و باید ردش بماند. */
    void audit({
      actorId: userId, actorRole: 'admin', action: 'CLUB_BADGE_CHANGED',
      entityType: 'club', entityId: id,
      newValue: { from: prevStatus, to: decision }, ip: clientIp(req) ?? undefined,
    });
  } else if (decision === 'rejected') {
    /* ردِ دوباره‌ی باشگاهی که همین حالا ردشده است (زبانه‌ی کهنه، فراخوانِ
       دوباره) ممیزی می‌شود ولی پیامکِ دوم نمی‌فرستد */
    if (prevStatus !== 'rejected') {
      void notifyClubRejected(id, String(body.rejectionReason ?? '')).catch(() => { /* بی‌صدا */ });
    }
    void audit({
      actorId: userId, actorRole: 'admin', action: 'CLUB_REJECTED',
      entityType: 'club', entityId: id,
      newValue: { reason: body.rejectionReason }, ip: clientIp(req) ?? undefined,
    });
  } else if (resubmitted) {
    void audit({
      actorId: userId, actorRole: 'club_owner', action: 'CLUB_RESUBMITTED',
      entityType: 'club', entityId: id, ip: clientIp(req) ?? undefined,
    });
  }

  /* HTMLِ سرورِ صفحه‌ی باشگاه از کشِ ۶۰ثانیه‌ای می‌آید (lib/clubs/public-club) */
  revalidateTag('clubs', 'max');
  revalidateHomeFeatured();
  return NextResponse.json({ ...updated, resubmitted }, { headers: CORS });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const payload = sessionFromRequest(req);
  if (!payload) {
    return NextResponse.json({ message: 'احراز هویت الزامی است' }, { status: 401, headers: CORS });
  }

  const userId = payload.id;
  /* حذف باشگاه بازگشت‌ناپذیر است؛ ادعای توکن برایش کافی نیست. */
  const isAdmin = await can(userId, 'clubs');

  const { data: club } = await getSupabaseServer().from('clubs').select('ownerId').eq('id', id).single();
  if (!club) return NextResponse.json({ message: 'باشگاه یافت نشد' }, { status: 404, headers: CORS });

  if (!isAdmin && club.ownerId !== userId) {
    return NextResponse.json({ message: 'شما مجاز به حذف این باشگاه نیستید' }, { status: 403, headers: CORS });
  }

  const { error } = await getSupabaseServer().from('clubs').delete().eq('id', id);
  if (error) {
    console.error('[clubs/:id] delete error:', error.message);
    return NextResponse.json({ message: 'حذف باشگاه انجام نشد' }, { status: 500, headers: CORS });
  }

  revalidateTag('clubs', 'max');
  revalidateHomeFeatured();
  return NextResponse.json({ success: true }, { headers: CORS });
}
