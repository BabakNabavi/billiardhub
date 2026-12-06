export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sb, rpc, actorFromRequest } from '@/lib/finance/db';
import { ipOf } from '@/lib/auth/rate-limit';

/* ─────────────────────────────────────────────────────────────
   شمارِ بازدیدِ پروفایلِ مربی — برای آمارِ پنلِ خودش (آذرِ ۱۴۰۵).

   مرورگر هر پروفایل را روزی یک‌بار می‌فرستد (components/coach/useCoachViewBeacon)؛
   این‌جا هم همان «یک‌بار در روز برای هر نشانی» در حافظه سنجیده می‌شود تا یک
   اسکریپت با پاک‌کردنِ localStorage عدد را بالا نبرد. بازدیدِ خودِ مالک و
   پروفایلِ نمایشی شمرده نمی‌شود. فقط با JS می‌آید، پس بیشترِ ربات‌ها بیرون‌اند.

   بی‌صداست: خطا ۲۰۴ برمی‌گرداند — شمارنده نباید هیچ‌وقت صفحه را آزار دهد.
   جدول و تابع در مهاجرتِ ۱۱۹‌اند؛ پیش از اجرای آن، rpc خطا می‌دهد و فقط لاگ می‌شود.
   ───────────────────────────────────────────────────────────── */

const Body = z.object({ slug: z.string().trim().min(1).max(80) });

/* «این نشانی امروز این پروفایل را دیده؟» — یک سرور و یک پروسه، پس Map کافی است.
   روزانه خالی می‌شود و سقف دارد تا حافظه بی‌حد رشد نکند. */
const seen = new Set<string>();
/* سقفِ روزانه‌ی هر نشانی: آدمِ واقعی روزی چند ده پروفایل می‌بیند، نه صدها —
   بیشتر از این یعنی اسکریپت، و نه شمرده می‌شود نه پرس‌وجوی دیتابیس می‌سازد */
const perIp = new Map<string, number>();
const PER_IP_MAX = 60;
let seenDay = '';
const SEEN_MAX = 50_000;

const done = () => new NextResponse(null, { status: 204 });
const tehranDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });


export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return done();

  const day = tehranDay();
  if (day !== seenDay || seen.size > SEEN_MAX) { seen.clear(); perIp.clear(); seenDay = day; }
  /* ipOf: آخرین عضوِ XFF که nginx خودش می‌چسباند — عضوِ اول دستِ کلاینت است و
     با هدرِ تصادفی هر بار «نشانیِ تازه» می‌ساخت */
  const ip = ipOf(req);
  const used = perIp.get(ip) ?? 0;
  if (used >= PER_IP_MAX) return done();

  const { data, error } = await sb().from('profiles')
    .select('id,owner_id,is_demo,status').eq('kind', 'coach').eq('slug', parsed.data.slug).maybeSingle();
  if (error) { console.error('[coach/views] profile:', error.message); return done(); }
  const p = data as { id: string; owner_id: string; is_demo: boolean | null; status: string } | null;
  if (!p || p.is_demo || p.status !== 'approved') return done();
  if (actorFromRequest(req)?.id === p.owner_id) return done();

  const key = `${ip}|${p.id}`;
  if (seen.has(key)) return done();
  seen.add(key);
  perIp.set(ip, used + 1);

  const { error: rErr } = await rpc('bh_profile_view', { p_profile: p.id });
  if (rErr) console.error('[coach/views] count:', rErr.message);
  return done();
}
