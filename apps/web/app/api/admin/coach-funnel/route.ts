export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { buildFunnel } from '@/lib/coach/funnel';

/* ─────────────────────────────────────────────────────────────
   قیفِ درخواستِ مربیان برای ادمین (آذرِ ۱۴۰۵، فازِ ۱-۷).
       GET /api/admin/coach-funnel?days=30|90

   همان کلیدِ صفحه‌ی «تأیید مربیان» (`coaches`). محاسبه در lib/coach/funnel است؛
   این‌جا فقط خواندن و نام‌گذاری. بازدید از مهاجرتِ ۱۱۹ است — خطایش بقیه‌ی قیف
   را نمی‌خواباند و «—» نشان داده می‌شود، نه صفر.
   ───────────────────────────────────────────────────────────── */

const DAY = 24 * 60 * 60 * 1000;
const tehranDay = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });
const TOP = 50;
/* ⚠️ بی‌سقف نه (پاسخِ PostgREST خودش سقف دارد) و بی‌صدا هم نه: رسیدن به سقف یعنی عددها
   کم‌شمرده‌اند — پاسخ `truncated` می‌گیرد و کارت «ناقص» می‌نویسد. جمعِ SQLی (RPC) مهاجرت
   می‌خواهد؛ تا وقتی حجم به این‌جا نرسیده لازم نیست. */
const REQ_LIMIT = 5000;
const VIEW_LIMIT = 20000;

export async function GET(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
  if (!(await can(actor.id, 'coaches'))) return NextResponse.json({ message: 'دسترسی مجاز نیست' }, { status: 403 });

  const days = req.nextUrl.searchParams.get('days') === '90' ? 90 : 30;
  const now = Date.now();
  const [reqs, views] = await Promise.all([
    sb().from('coach_requests').select('coach_id,status,created_at,contacted_at')
      .gte('created_at', new Date(now - days * DAY).toISOString())
      .order('created_at', { ascending: false }).limit(REQ_LIMIT),
    sb().from('profile_views_daily').select('profile_id,views').gte('day', tehranDay(now - (days - 1) * DAY))
      .order('day', { ascending: false }).limit(VIEW_LIMIT),
  ]);
  if (reqs.error) {
    console.error('[admin/coach-funnel] requests:', reqs.error.message);
    return NextResponse.json({ message: 'خواندن درخواست‌ها انجام نشد' }, { status: 500 });
  }
  if (views.error) console.error('[admin/coach-funnel] views:', views.error.message);

  const f = buildFunnel(
    (reqs.data ?? []) as { coach_id: string; status: string; created_at: string; contacted_at: string | null }[],
    views.error ? null : (views.data ?? []) as { profile_id: string; views: number }[],
    now,
  );
  const top = f.coaches.slice(0, TOP);
  const names = new Map<string, { name: string; slug: string }>();
  if (top.length) {
    const { data, error } = await sb().from('profiles')
      .select('id,slug,fn:data->>firstNameFa,ln:data->>lastNameFa').in('id', top.map(c => c.coachId));
    if (error) console.error('[admin/coach-funnel] names:', error.message);
    for (const p of (data ?? []) as { id: string; slug: string; fn: string | null; ln: string | null }[]) {
      names.set(p.id, { name: `${p.fn ?? ''} ${p.ln ?? ''}`.trim() || 'مربی', slug: p.slug });
    }
  }

  return NextResponse.json({
    days,
    truncated: (reqs.data?.length ?? 0) >= REQ_LIMIT || (!views.error && (views.data?.length ?? 0) >= VIEW_LIMIT),
    total: f.total,
    coachCount: f.coaches.length,
    coaches: top.map(c => ({ ...c, name: names.get(c.coachId)?.name ?? 'مربی', slug: names.get(c.coachId)?.slug ?? '' })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
