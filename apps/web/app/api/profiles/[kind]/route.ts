export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest } from '@/lib/finance/db';
import { can, PROFILE_KIND_KEY } from '@/lib/admin/permissions';
import { checkProfileData } from '@/lib/profiles/validate';
import { withoutPrivateFields } from '@/lib/profiles/private-fields';
import { lockState, requeueAfterRegrant, LOCKED_MESSAGE } from '@/lib/roles/revoke';
import { bustProfileCaches } from '@/lib/profiles/cache-bust';
import { isValidSlug } from '@/lib/slug';
import { findDuplicates, PUBLIC_PATH } from '@/lib/business/claim';
import { displayNameOf } from '@/lib/business/normalize';
import {
  PROFILE_KINDS, getProfileByOwner, getProfileBySlug, listProfiles, saveProfile, managerNameOf, initialStatus,
  MAX_DOC_BYTES, LicenseUploadError, type ProfileKind,
} from '@/lib/profiles/server';

/* پروفایل‌های نقش‌ها — فروشگاه، تولیدکننده و بقیه.
   GET  ?slug=  یک پروفایل | ?mine=1 پروفایل خودم | بدون هیچ‌کدام: فهرست
   POST ذخیره‌ی پروفایل خودم (ساخت یا به‌روزرسانی) */

const kindOf = (v: string): ProfileKind | null =>
  (PROFILE_KINDS as string[]).includes(v) ? (v as ProfileKind) : null;

const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);

/* نامِ مدیر: lib/profiles/server.managerNameOf (مشترک با رندرِ سرورِ صفحه‌ی پروفایل) */


export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string }> }) {
  const kind = kindOf((await ctx.params).kind);
  if (!kind) return NextResponse.json({ message: 'نوع پروفایل نامعتبر است' }, { status: 400 });

  const { searchParams } = new URL(req.url);
  const slug = searchParams.get('slug');
  const mine = searchParams.get('mine') === '1';

  if (mine) {
    const actor = actorFromRequest(req);
    if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
    /* ⚠️ خطا باید ۵۰۰ برگردد، نه ۲۰۰ با profile خالی: کلاینت
       ۲۰۰+null را «پروفایل ندارد» می‌فهمد و پنل روی آن رسانه‌ی
       خالی می‌نویسد. */
    try {
      const p = await getProfileByOwner(kind, actor.id);
      return NextResponse.json({ profile: p }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return NextResponse.json({ message: 'خواندن پروفایل انجام نشد' }, { status: 500 });
    }
  }

  const ownerId = searchParams.get('ownerId');
  if (ownerId) {
    /* ⚠️ فقط تأییدشده. این مسیر بدونِ ورود هم پاسخ می‌دهد، پس
       نباید پروفایلِ تأییدنشده‌ی کسی را لو بدهد. */
    try {
      /* ⚠️ فقط همان چهار فیلدی که مصرف‌کننده لازم دارد. این شاخه
         بدونِ ورود پاسخ می‌دهد؛ برگرداندنِ کلِ ردیف یعنی شماره و
         فایلِ پروانه‌ی کسب هم برای همه باز است. */
      const p = await getProfileByOwner(kind, ownerId);
      const d = (p?.data ?? {}) as Record<string, unknown>;
      const str_ = (v: unknown) => (typeof v === 'string' ? v : '');
      return NextResponse.json(
        {
          profile: p && p.status === 'approved'
            ? { slug: p.slug, data: { title: str_(d.title), name: str_(d.name), city: str_(d.city), logo: str_(d.logo) } }
            : null,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    } catch {
      return NextResponse.json({ message: 'خواندن پروفایل انجام نشد' }, { status: 500 });
    }
  }

  if (slug) {
    const p = await getProfileBySlug(kind, slug);
    if (!p) return NextResponse.json({ message: 'پیدا نشد' }, { status: 404 });
    const actor = actorFromRequest(req);
    /* پروفایل تأییدنشده را فقط صاحبش و ادمین می‌بینند */
    if (p.status !== 'approved') {
      const allowed = !!actor && (actor.id === p.ownerId || (await can(actor.id, PROFILE_KIND_KEY[kind] ?? 'access')));
      if (!allowed) return NextResponse.json({ message: 'پیدا نشد' }, { status: 404 });
    }
    /* ── چرا سرور «مالک بودن» را می‌گوید ──
       صفحه‌ی عمومی دکمه‌های ویرایش را بر اساس مقایسه‌ی
       `user.id === ownerId` در مرورگر نشان می‌داد. آن مقایسه به
       هیدریت استور لاگین و شکل کاربر ذخیره‌شده بند است و بی‌صدا
       شکست می‌خورد — کاربر لاگین بود و دکمه‌ها را نمی‌دید.
       این پرچم از خود کوکی نشست می‌آید: یک منبع، همان منبعی که
       مسیر ذخیره هم با آن تصمیم می‌گیرد. */
    const isMine = !!actor && actor.id === p.ownerId;
    /* پروفایلِ نمایشی را ادمین ساخته — نامِ او «مدیر» نیست (خواستِ مالک) */
    const managerName = p.isDemo ? '' : await managerNameOf(kind, p.ownerId);
    /* ⚠️ کامل فقط برای صاحبش (ویرایشِ درجا کلِ پروفایل را دوباره ذخیره می‌کند و نسخه‌ی
       ناقص فیلدهایش را پاک می‌کرد). بقیه بی‌شماره‌ی شخصی، پروانه و مدرک — هیچ صفحه‌ی
       عمومی‌ای نشانشان نمی‌دهد و تا آذرِ ۱۴۰۵ برای هر بازدیدکننده‌ای برمی‌گشتند.
       پنل‌های ادمین مسیرِ خودشان را دارند (/api/admin/profiles). */
    const profile = isMine ? p : withoutPrivateFields(p, { keepOwnerId: true });
    return NextResponse.json({ profile, isMine, managerName }, { headers: { 'Cache-Control': 'no-store' } });
  }

  /* ── فهرست کامل برای پنل‌ها ──
     پنل باشگاه می‌خواهد هر مربی‌ای که ثبت‌نام کرده را ببیند، نه فقط
     تأییدشده‌ها: تا امروز فهرست «افزودن مربی» خالی بود و باشگاه‌دار
     فکر می‌کرد وصل نیست، در حالی که فقط هیچ پروفایلی هنوز تأیید نشده
     بود. تأییدنشده‌ها فقط برای کاربر واردشده برگردانده می‌شوند و با
     `status` می‌آیند تا رابط بتواند نشانشان کند. */
  if (searchParams.get('all') === '1') {
    const actor = actorFromRequest(req);
    if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
    try {
      const all = await listProfiles(kind, {});
      /* پنلِ باشگاه فقط نام و شهر و معرفی را می‌خواند — هر کاربرِ واردشده‌ای این فهرست را
         می‌گیرد، پس بی‌فیلدِ خصوصی (lib/profiles/private-fields) */
      return NextResponse.json(
        { profiles: all.filter(p => p.status !== 'rejected').map(p => withoutPrivateFields(p, { keepOwnerId: true })) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    } catch {
      return NextResponse.json({ message: 'خطا در دریافت پروفایل‌ها' }, { status: 500 });
    }
  }

  try {
    const all = await listProfiles(kind, { status: 'approved', strict: true });
    /* فهرستِ عمومی — بی‌فیلدِ خصوصی (lib/profiles/private-fields) */
    return NextResponse.json(
      { profiles: all.map(p => withoutPrivateFields(p, { keepOwnerId: true })) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ message: 'خطا در دریافت پروفایل‌ها' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ kind: string }> }) {
  const kind = kindOf((await ctx.params).kind);
  if (!kind) return NextResponse.json({ message: 'نوع پروفایل نامعتبر است' }, { status: 400 });

  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });

  /* ساختن پروفایل نقش را خودکار می‌دهد (پایین‌تر)؛ نقشی که مدیریت برداشته
     نباید از این راه برگردد — نه ساخت، نه ویرایشِ همان پروفایلِ پنهان */
  /* «نامعلوم» ذخیره را نمی‌بندد (اختلالِ لحظه‌ای نباید فرمِ همه را بشکند) ولی نقش
     هم نمی‌دهد — پایین‌تر دوباره پرسیده می‌شود */
  const lock = await lockState(actor.id, kind);
  if (lock === 'locked') {
    return NextResponse.json({ message: LOCKED_MESSAGE }, { status: 403 });
  }

  const b = await req.json().catch(() => ({}));
  const data = b?.data && typeof b.data === 'object' && !Array.isArray(b.data)
    ? b.data as Record<string, unknown> : null;
  if (!data) return NextResponse.json({ message: 'بدنه‌ی پروفایل خالی است' }, { status: 400 });

  /* ── مرز اندازه ──
     `data` یک jsonb آزاد است و تا امروز هرچه می‌رسید می‌نشست. شکلش
     برای هر نقش فرق دارد، پس این‌جا شکل سنجیده نمی‌شود؛ چیزی سنجیده
     می‌شود که هر شکلی باید رعایتش کند: اندازه، عمق و تعداد.
     پاک‌سازی محتوایی (نام آلبوم، رسانه‌ی خراب) سر جای خودش در
     `saveProfile` است. */
  /* ⚠️ نام مدیر مشتق است؛ اگر مرورگر بفرستدش باید دور ریخته شود،
     وگرنه همان فیلدِ آزادی می‌شود که قرار بود نباشد. */
  delete data.managerName;

  const bad = checkProfileData(data);
  if (bad) return NextResponse.json({ message: bad }, { status: 400 });

  const slug = str(b?.slug, 80).toLowerCase();
  if (slug && !isValidSlug(slug)) return NextResponse.json({ message: 'نامک فقط حروف انگلیسی، عدد و خط تیره (۲ تا ۶۰ کاراکتر)' }, { status: 400 });
  /* نامک اختیاری است: خالی ⟵ saveProfile نامکِ فعلی را نگه می‌دارد یا خودکارِ یکتا می‌سازد */

  /* جواز کسب — عوض‌شدنش تأیید قبلی را باطل می‌کند (در PATCH ادمین دوباره بررسی می‌شود) */
  const licenseNumber = b?.licenseNumber !== undefined ? str(b.licenseNumber, 60) : undefined;
  /* ⚠️ data:URL بریده نمی‌شود: ۶۰۰ نویسه‌ی اولِ عکسِ مدرک در ستون می‌نشست و ادمین
     عکسِ شکسته می‌دید. saveProfile آن را به Storage می‌برد (offloadLicense). */
  const rawLicense = typeof b?.licenseUrl === 'string' ? b.licenseUrl.trim() : '';
  /* base64 یک‌سوم بزرگ‌تر است؛ ۶۴ برای سرآیندِ data: */
  if (rawLicense.startsWith('data:') && rawLicense.length > Math.ceil(MAX_DOC_BYTES * 4 / 3) + 64) {
    return NextResponse.json({ message: 'حجم فایل مدرک بیش از حد است' }, { status: 413 });
  }
  const licenseUrl = b?.licenseUrl === undefined ? undefined
    : rawLicense.startsWith('data:') ? rawLicense : str(b.licenseUrl, 600);

  /* ── صفحه‌ی تکراری (آذرِ ۱۴۰۵) — همان قاعده‌ی /api/clubs ──
     فقط در ساختِ *اول*ِ مربی و فروشگاه: اگر مدیر صفحه‌ی همین کسب‌وکار را پیش‌تر
     ساخته (claimable، هم‌نام در همان شهر)، صفحه‌ی دوم ساخته نمی‌شود و کاربر به
     «درخواست مالکیت» روی همان صفحه فرستاده می‌شود. هم‌نامِ صاحب‌دار جلوی ثبت را
     نمی‌گیرد (دو مربیِ هم‌نام در یک شهر ممکن است). ویرایشِ پروفایلِ موجود هرگز. */
  if (kind === 'coach' || kind === 'seller' || kind === 'referee' || kind === 'player') {
    const { data: mine } = await sb().from('profiles').select('id').eq('kind', kind).eq('owner_id', actor.id).limit(1);
    if (!(mine ?? []).length) {
      const name = displayNameOf(kind, data).slice(0, 120);
      const dup = (await findDuplicates(kind, name, str(data.city, 80))).find(d => d.claimable);
      if (dup) {
        return NextResponse.json({
          message: kind === 'seller'
            ? 'صفحه‌ی این فروشگاه پیش‌تر در سایت ساخته شده است. اگر صاحب آن هستید، از همان صفحه «درخواست مالکیت» بدهید'
            : 'صفحه‌ی شما پیش‌تر در سایت ساخته شده است. از همان صفحه «درخواست مالکیت» بدهید تا در اختیارتان قرار بگیرد',  // مربی، داور، بازیکن
          code: 'claimable_exists',
          href: `${PUBLIC_PATH[kind]}/${encodeURIComponent(dup.slug || dup.id)}`,
        }, { status: 409 });
      }
    }
  }

  try {
    /* ⚠️ فقط برای مربی، و فقط وقتی واقعا عدد آمده باشد.
       `Number(null)` صفر است و `Number(true)` یک — یعنی یک کلاینت
       شلخته می‌توانست مبلغ ذخیره‌شده‌ی مربی را با `null` صفر کند، و
       نقش‌های دیگر هم ستونی را می‌نوشتند که به آن‌ها ربطی ندارد. */
    const numOr = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const sp = kind === 'coach' ? numOr(b?.sessionPrice) : undefined;
    const sm = kind === 'coach' ? numOr(b?.sessionMin) : undefined;
    const saved = await saveProfile({
      kind, ownerId: actor.id, slug, data,
      ...(sp !== undefined ? { sessionPrice: sp } : {}),
      ...(sm !== undefined ? { sessionMin: sm } : {}),
      ...(licenseNumber !== undefined ? { licenseNumber } : {}),
      ...(licenseUrl !== undefined ? { licenseUrl } : {}),
    });
    bustProfileCaches(kind);
    /* ── ساختن پروفایل یعنی داشتن آن نقش ──
       تا امروز این مسیر فقط پروفایل را ذخیره می‌کرد و به نقش کاربر
       دست نمی‌زد. نتیجه‌اش باگی بود که کاربر این‌طور دیدش: فروشگاه
       را ساخت، پنلش کار کرد، **بعد از خروج و ورود دوباره نقش و
       پنل ناپدید شدند** — در حالی که فروشگاه در صفحه‌ی فروشگاه‌ها و
       صفحه‌ی اصلی دیده می‌شد.

       دلیلش این بود که پنل به حالت کلاینت تکیه داشت، ولی ورود
       دوباره نقش‌ها را از دیتابیس می‌خواند و آن‌جا خبری از `seller`
       نبود. در دیتابیس هم دیده شد: `role_requests` ردیف `pending`
       داشت ولی `secondaryRoles` کاربر خالی آن نقش بود.

       این‌جا همان قاعده‌ی `/api/roles/request` تکرار می‌شود: نقش
       داده می‌شود تا کاربر بتواند کارش را شروع کند. امن است چون هر
       چیزی که می‌سازد صف تأیید خودش را دارد و تا تأیید، روی سایت
       نشان تأییدشده نمی‌گیرد.

       `primaryRole` فقط وقتی جابه‌جا می‌شود که کاربر هنوز نقش
       معناداری ندارد — وگرنه ساختن فروشگاه، باشگاه‌داری‌اش را از
       دستش درمی‌آورد. */
    try {
      const { data: u } = await sb().from('users')
        .select('"primaryRole","secondaryRoles"').eq('id', actor.id).maybeSingle();
      const cur = (u ?? {}) as { primaryRole?: string; secondaryRoles?: string[] };
      const owned = [cur.primaryRole, ...(cur.secondaryRoles ?? [])].filter(Boolean);
      /* قفل دوباره درست پیش از دادنِ نقش: ذخیره و بارگذاریِ عکس چند ثانیه طول
         می‌کشد و برداشتنِ مدیریت در همین فاصله نباید خنثی شود */
      if (!owned.includes(kind) && await lockState(actor.id, kind) === 'free') {
        const roles = [...new Set([...(cur.secondaryRoles ?? []), kind])].filter(Boolean);
        const promote = !cur.primaryRole || cur.primaryRole === 'user';
        await sb().from('users').update({
          secondaryRoles: roles,
          ...(promote ? { primaryRole: kind } : {}),
          updatedAt: new Date().toISOString(),
        }).eq('id', actor.id);
        /* پروفایلی که حذفِ نقش پنهانش کرده بود، با برگشتنِ نقش به صفِ بررسی
           برمی‌گردد — ویرایش وضعیت را عوض نمی‌کند. ردِ محتوایی دست نمی‌خورد. */
        if (saved.status === 'rejected' && await requeueAfterRegrant(actor.id, kind)) saved.status = initialStatus(kind);
      }
    } catch (roleErr) {
      /* نقش ندادن نباید ذخیره‌ی پروفایل را بشکند؛ لاگ می‌شود و
         کاربر می‌تواند از مسیر «نقش‌ها» هم بگیردش. */
      console.error('[profiles] grant role failed:', roleErr);
    }

    return NextResponse.json({ profile: saved }, { status: 201 });
  } catch (e) {
    if (e instanceof LicenseUploadError) {
      return NextResponse.json({ message: e.message }, { status: 503 });
    }
    const msg = e instanceof Error ? e.message : '';
    if (/does not exist|schema cache/i.test(msg)) {
      return NextResponse.json({ message: 'جدول پروفایل‌ها هنوز ساخته نشده (مایگریشن ۰۰۸ اجرا نشده)' }, { status: 503 });
    }
    if (/duplicate key/i.test(msg)) {
      return NextResponse.json({ message: 'این نامک قبلا استفاده شده است' }, { status: 409 });
    }
    console.error('save profile failed:', msg);
    return NextResponse.json({ message: 'ذخیره‌ی پروفایل انجام نشد' }, { status: 500 });
  }
}
