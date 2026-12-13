export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership';
import { sb, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { publicDisplayName } from '@/lib/public-name';
import { isValidSlug } from '@/lib/slug';
import { underDailyReviewLimit, DAILY_REVIEW_LIMIT_MSG } from '@/lib/reviews/limit';

/* امتیاز و نظر باشگاه.

   ── ضد تقلب، سه لایه ──
   ۱) هر کاربر فقط یک نظر برای هر باشگاه (UNIQUE در دیتابیس)
   ۲) سقفِ روزانه‌ی نظرِ تازه برای هر حساب (`lib/reviews/limit.ts`)
   ۳) مالک باشگاه به باشگاه خودش امتیاز نمی‌دهد

   ⚠️ تا آذرِ ۱۴۰۵ لایه‌ی دوم «رزروِ قطعی یا ۱۴ روز عضویت» بود. به
   خواستِ مالکِ سایت باز شد: هر کاربرِ واردشده نظر می‌دهد. نظرِ
   نامناسب را ادمین با DELETE ?reviewId برمی‌دارد.

   میانگین در `clubs.ratingAvg` با تریگر نگه داشته می‌شود، پس این مسیر
   خودش چیزی محاسبه نمی‌کند. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  let isOwner = false;
  if (actor) {
    const { data: own } = await sb().from('clubs').select('"ownerId"').eq('id', clubId).maybeSingle();
    isOwner = (own as { ownerId?: string } | null)?.ownerId === actor.id;
  }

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
    canReview: !!actor && !mine && !isOwner,
    signedIn: !!actor,
    isOwner,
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

  /* لایه‌ی ۲ — فقط نظرِ تازه سقف دارد؛ ویرایشِ نظرِ ثبت‌شده آزاد است */
  const { data: had } = await sb().from('club_reviews')
    .select('id').eq('club_id', clubId).eq('user_id', actor.id).maybeSingle();
  if (!had && !(await underDailyReviewLimit(actor.id))) {
    return NextResponse.json({ message: DAILY_REVIEW_LIMIT_MSG, code: 'daily_limit' }, { status: 429 });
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
