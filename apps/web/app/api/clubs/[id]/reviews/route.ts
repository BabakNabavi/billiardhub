export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership';
import { sb, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { publicDisplayName } from '@/lib/public-name';
import { isValidSlug } from '@/lib/slug';
import { memberReviewCutoff, CLUB_REVIEW_RULE } from '@/lib/clubs/review-policy';

/* امتیاز و نظر باشگاه.

   ── ضد تقلب، سه لایه ──
   ۱) هر کاربر فقط یک نظر برای هر باشگاه (UNIQUE در دیتابیس)
   ۲) فقط کسی که واقعا در آن باشگاه رزرو قطعی داشته
   ۳) مالک باشگاه به باشگاه خودش امتیاز نمی‌دهد

   لایه‌ی دوم مهم‌ترین است: بدون آن هر حساب تازه‌ساخته می‌تواند به
   رقیب یک‌ستاره بدهد. با آن، هر نظر جعلی به یک رزرو پرداخت‌شده نیاز
   دارد — که هزینه‌ی تقلب را از صفر به مبلغ واقعی رزرو می‌برد.

   میانگین در `clubs.ratingAvg` با تریگر نگه داشته می‌شود، پس این مسیر
   خودش چیزی محاسبه نمی‌کند. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** آیا این کاربر واقعا در این باشگاه رزرو قطعی داشته؟ */
/* ── چه کسی حق نظر دادن دارد ──
   سیاست: یا از طریق سایت میزی در همان باشگاه رزرو کرده باشد — در
   *هر زمانی*، پس هیچ فیلتر تاریخی این‌جا نیست — یا عضو همان باشگاه
   باشد.

   ⚠️ نیمه‌ی دومش تا امروز نبود: فقط رزرو سنجیده می‌شد، پس عضوی که
   هیچ‌وقت از سایت رزرو نکرده بود نمی‌توانست نظر بدهد. */
/* ⚠️ «رزرو قطعی» یعنی confirmed **یا** completed: پس از پایانِ سانس،
   `bh_complete_booking` (مهاجرت ۰۴۱) وضعیت را completed می‌کند. پیش‌تر
   فقط confirmed شمرده می‌شد، پس درست همان کسی که بازی کرده بود — یعنی
   مناسب‌ترین نظردهنده — از روزِ بعد دیگر اجازه‌ی نظر نداشت. */
/* ⚠️ عضویت فقط پس از MEMBER_REVIEW_DAYS روز: عضویت را هر کسی بی‌واسطه
   می‌گیرد، پس بی این مرز یک حساب پشتِ سرِ هم به همه‌ی باشگاه‌ها امتیاز
   می‌داد. توضیحِ کامل در `lib/clubs/review-policy.ts`. */
async function canReviewClub(userId: string, clubId: string): Promise<boolean> {
  const [booked, member] = await Promise.all([
    sb().from('bookings').select('id', { count: 'exact', head: true })
      .eq('userId', userId).eq('clubId', clubId).in('status', ['confirmed', 'completed']),
    /* فقط تازه‌ترین عضویت: اگر ردیفِ عضویتِ قبلی جایی پاک نشده باشد،
       باشگاهِ قبلی با آن حقِ نظر نمی‌گیرد */
    sb().from('club_members').select('club_id,joined_at')
      .eq('user_id', userId).order('joined_at', { ascending: false }).limit(1),
  ]);
  if ((booked.count ?? 0) > 0) return true;
  if (member.error) console.error('[club_reviews] membership:', member.error.message);
  const last = ((member.data ?? []) as { club_id: string; joined_at: string | null }[])[0];
  if (!last || last.club_id !== clubId || !last.joined_at) return false;
  return new Date(last.joined_at).getTime() <= Date.parse(memberReviewCutoff());
}

/* GET — نظرهای عمومی یک باشگاه */
/* نامک یا شناسه ⟶ شناسه. `null` یعنی چنین باشگاهی نیست.

   ⚠️ صفحه‌ی عمومی با نامک باز می‌شود و همان را به این مسیر می‌دهد؛
   گارد «فقط UUID» یعنی نظرات هر باشگاهی روی نشانی عادی‌اش ۴۰۰
   می‌گرفت و بی‌صدا خالی می‌ماند. */
async function resolveClubId(raw: string): Promise<string | null> {
  if (UUID.test(raw)) return raw
  if (!isValidSlug(raw)) return null
  const { data } = await sb().from('clubs').select('id').eq('slug', raw).maybeSingle()
  return (data as { id?: string } | null)?.id ?? null
}
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const clubId = await resolveClubId(id)
  if (!clubId) return NextResponse.json({ message: 'باشگاه پیدا نشد' }, { status: 404 });

  const { data, error } = await sb().from('club_reviews')
    .select('id,user_id,rating,comment,created_at,updated_at')
    .eq('club_id', clubId).eq('is_hidden', false)
    .order('created_at', { ascending: false }).limit(100);

  if (error) return NextResponse.json({ reviews: [], summary: { avg: 0, count: 0, breakdown: {} } });

  const rows = (data ?? []) as {
    id: string; user_id: string; rating: number; comment: string | null;
    created_at: string; updated_at: string;
  }[];

  /* نام نویسنده لازم است ولی شماره و ایمیلش نه — فقط نام کوتاه */
  const ids = [...new Set(rows.map(r => r.user_id))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: us } = await sb().from('users')
      .select('id,"firstName","lastName","primaryRole","secondaryRoles"').in('id', ids);
    type U = { id: string; firstName?: string; lastName?: string; primaryRole?: string; secondaryRoles?: string[] };
    for (const u of (us ?? []) as U[]) {
      names.set(u.id, publicDisplayName(u, 'کاربر بیلیارد هاب'));
    }
  }

  /* توزیع ستاره‌ها — «۴.۲ از ۵» بدون توزیع، گمراه‌کننده است */
  const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of rows) breakdown[r.rating] = (breakdown[r.rating] ?? 0) + 1;

  const actor = await actorOf(req);
  const mine = actor ? rows.find(r => r.user_id === actor.id) ?? null : null;

  return NextResponse.json({
    reviews: rows.map(r => ({
      id: r.id,
      author: names.get(r.user_id) ?? 'کاربر',
      isMine: !!actor && r.user_id === actor.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
      edited: r.updated_at !== r.created_at,
    })),
    summary: {
      avg: rows.length ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 100) / 100 : 0,
      count: rows.length,
      breakdown,
    },
    /* آیا کاربر فعلی می‌تواند نظر بدهد — تا UI دکمه‌ی بی‌فایده نشان ندهد */
    /* ⚠️ با `clubId`، نه `id`ِ نشانی: صفحه با نامک باز می‌شود و نامک در
       ستونِ uuidِ `clubId` هیچ رزروی پیدا نمی‌کرد ⇒ دکمه‌ی نظر پنهان می‌ماند. */
    canReview: actor ? (mine ? false : await canReviewClub(actor.id, clubId)) : false,
    myReview: mine ? { id: mine.id, rating: mine.rating, comment: mine.comment } : null,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

/* POST { rating, comment } — ثبت یا ویرایش نظر خودم */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const clubId = await resolveClubId(id)
  if (!clubId) return NextResponse.json({ message: 'باشگاه پیدا نشد' }, { status: 404 });

  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });

  const { data: club } = await sb().from('clubs').select('id,"ownerId"').eq('id', clubId).maybeSingle();
  const c = club as { id: string; ownerId: string } | null;
  if (!c) return NextResponse.json({ message: 'باشگاه یافت نشد' }, { status: 404 });

  /* لایه‌ی ۳ */
  if (c.ownerId === actor.id) {
    return NextResponse.json({ message: 'به باشگاه خودتان نمی‌توانید امتیاز بدهید' }, { status: 403 });
  }

  /* لایه‌ی ۲ — ویرایشِ نظرِ ثبت‌شده آزاد است، حتی اگر عضویت تمام شده باشد */
  const { data: had } = await sb().from('club_reviews')
    .select('id').eq('club_id', clubId).eq('user_id', actor.id).maybeSingle();
  if (!had && !(await canReviewClub(actor.id, clubId))) {

    return NextResponse.json({
      message: CLUB_REVIEW_RULE,
      code: 'no_booking',
    }, { status: 403 });
  }

  const b = await req.json().catch(() => ({}));
  const rating = Math.round(Number(b?.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ message: 'امتیاز باید بین ۱ تا ۵ باشد' }, { status: 400 });
  }
  const comment = String(b?.comment ?? '').trim().slice(0, 1000) || null;

  /* لایه‌ی ۱ — UNIQUE؛ ارسال دوباره یعنی ویرایش، نه نظر جدید */
  const { data, error } = await sb().from('club_reviews')
    .upsert({
      club_id: clubId, user_id: actor.id, rating, comment,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'club_id,user_id' })
    .select('id').single();

  if (error) {
    console.error('[club_reviews] upsert:', error.message);
    return NextResponse.json({ message: 'ثبت نظر انجام نشد' }, { status: 500 });
  }

  void audit({
    actorId: actor.id, actorRole: actor.role, action: 'CLUB_REVIEWED',
    entityType: 'club', entityId: clubId, newValue: { rating }, ip: clientIp(req) ?? undefined,
  });

  return NextResponse.json({ ok: true, id: (data as { id: string }).id }, { status: 201 });
}

/* DELETE — حذف نظر خودم (یا هر نظری، توسط ادمین) */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const clubId = await resolveClubId(id)
  if (!clubId) return NextResponse.json({ message: 'باشگاه پیدا نشد' }, { status: 404 });

  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });

  const target = req.nextUrl.searchParams.get('reviewId');
  const admin = await can(actor.id, 'clubs');

  let q = sb().from('club_reviews').delete().eq('club_id', clubId);
  if (admin && target && UUID.test(target)) q = q.eq('id', target);
  else q = q.eq('user_id', actor.id);      // غیرادمین فقط نظر خودش

  const { error } = await q;
  if (error) return NextResponse.json({ message: 'حذف انجام نشد' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
