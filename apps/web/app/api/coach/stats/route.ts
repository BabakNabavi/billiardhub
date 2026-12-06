export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership';
import { sb } from '@/lib/finance/db';

/* ─────────────────────────────────────────────────────────────
   آمارِ پنلِ مربی (آذرِ ۱۴۰۵): بازدیدِ پروفایل و شمارِ درخواست در ۳۰ روزِ
   اخیر، و میانه‌ی زمانِ پاسخ («تماس گرفتم» منهای زمانِ درخواست) در ۹۰ روز.

   میانه، نه میانگین: یک درخواستِ فراموش‌شده‌ی دوهفته‌ای میانگین را بی‌معنا
   می‌کرد. بازدید از جدولِ مهاجرتِ ۱۱۹ است؛ پیش از اجرای آن `views` = null
   و پنل «هنوز در دسترس نیست» می‌گوید، نه صفر (صفرِ ساختگی دروغ است).
   ───────────────────────────────────────────────────────────── */

const DAY = 24 * 60 * 60 * 1000;
const tehranDay = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export async function GET(req: NextRequest) {
  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });
  const noStore = { headers: { 'Cache-Control': 'no-store' } };

  const { data: ps, error: pErr } = await sb().from('profiles').select('id')
    .eq('kind', 'coach').eq('owner_id', actor.id).eq('is_demo', false);
  if (pErr) { console.error('[coach/stats] profiles:', pErr.message); return NextResponse.json({ message: 'آمار خوانده نشد' }, { status: 500 }); }
  const ids = ((ps ?? []) as { id: string }[]).map(p => p.id);
  if (!ids.length) return NextResponse.json({ hasProfile: false }, noStore);

  const now = Date.now();
  const [views, reqs30, answered] = await Promise.all([
    sb().from('profile_views_daily').select('views').in('profile_id', ids).gte('day', tehranDay(now - 29 * DAY)),
    sb().from('coach_requests').select('id', { count: 'exact', head: true }).in('coach_id', ids)
      .gte('created_at', new Date(now - 30 * DAY).toISOString()),
    sb().from('coach_requests').select('created_at,contacted_at').in('coach_id', ids)
      .not('contacted_at', 'is', null).gte('created_at', new Date(now - 90 * DAY).toISOString()).limit(500),
  ]);
  if (reqs30.error) { console.error('[coach/stats] requests:', reqs30.error.message); return NextResponse.json({ message: 'آمار خوانده نشد' }, { status: 500 }); }
  if (answered.error) { console.error('[coach/stats] answered:', answered.error.message); return NextResponse.json({ message: 'آمار خوانده نشد' }, { status: 500 }); }
  /* جدولِ بازدید ممکن است هنوز نباشد (مهاجرتِ ۱۱۹) — بقیه‌ی آمار سرِ جایش */
  if (views.error) console.error('[coach/stats] views:', views.error.message);

  const minutes = ((answered.data ?? []) as { created_at: string; contacted_at: string }[])
    .map(r => (Date.parse(r.contacted_at) - Date.parse(r.created_at)) / 60_000)
    .filter(m => Number.isFinite(m) && m >= 0);
  const med = median(minutes);

  return NextResponse.json({
    hasProfile: true,
    views30: views.error ? null : ((views.data ?? []) as { views: number }[]).reduce((a, r) => a + (Number(r.views) || 0), 0),
    requests30: reqs30.count ?? 0,
    responseMedianMin: med === null ? null : Math.round(med),
    answered90: minutes.length,
  }, noStore);
}
