export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb } from '@/lib/finance/db';
import { cronForbidden } from '@/lib/cron-guard';
import { notifyPattern } from '@/lib/sms-server';

/* ─────────────────────────────────────────────────────────────
   «کلاس با مربی چطور بود؟» — یک پیامک به شاگرد، یک تا سه روز پس از اینکه
   مربی «تماس گرفتم» را زد (آذرِ ۱۴۰۵).

   چرا این بازه: نظر دادن تا ۲۴ ساعت پس از تماس بسته است
   (api/profiles/[kind]/[slug]/reviews)؛ پیش از آن پیامک به صفحه‌ای می‌برد که
   «هنوز نمی‌توانید» می‌گوید. بیش از سه روز هم یعنی شاگرد کلاس را از یاد برده.

   ── یک‌بار، نه بیشتر ──
   اول `review_asked_at` با شرطِ «هنوز خالی» پر می‌شود و فقط ردیف‌هایی که همین
   اجرا پرشان کرد پیامک می‌گیرند — دو اجرای هم‌زمان یک شاگرد را دو بار خبر نمی‌کنند.
   شاگردی که از قبل نظر نوشته، علامت می‌خورد ولی پیامک نمی‌گیرد.

   ── فقط ساعتِ بیداری ──
   کرونِ شبانه‌ی سرور (cron-tick.sh) ساعتِ ۴ بامداد اجرا می‌شود؛ پیامکِ آن ساعت
   آزار است. بیرون از ۱۰ تا ۲۰ به وقتِ تهران هیچ کاری نمی‌کند — زمان‌بندش باید
   یک خطِ جدا در crontab باشد (مثلاً ۱۷:۳۰ به وقتِ تهران).

   ستون در مهاجرتِ ۱۱۹ است؛ پیش از اجرای آن «skipped» برمی‌گردد.
   ───────────────────────────────────────────────────────────── */

const H = 60 * 60 * 1000;

function tehranHour(): number {
  const h = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', hour: 'numeric', hourCycle: 'h23' }).format(new Date());
  return Number(h);
}

export async function GET(req: NextRequest) {
  const bad = cronForbidden(req);
  if (bad) return NextResponse.json({ message: bad.message }, { status: bad.status });

  const hour = tehranHour();
  if (hour < 10 || hour >= 20) return NextResponse.json({ skipped: 'quiet-hours', hour });

  const now = Date.now();
  const stamp = new Date(now).toISOString();
  /* علامت‌زدنِ اتمی — همان ردیف‌هایی که این اجرا برداشت */
  const { data, error } = await sb().from('coach_requests')
    .update({ review_asked_at: stamp })
    .is('review_asked_at', null)
    .not('contacted_at', 'is', null)
    .lt('contacted_at', new Date(now - 24 * H).toISOString())
    .gt('contacted_at', new Date(now - 72 * H).toISOString())
    .in('status', ['contacted', 'closed'])
    .select('id,coach_id,user_id');
  if (error) {
    if (/review_asked_at/.test(error.message) || error.code === '42703' || error.code === 'PGRST204') {
      return NextResponse.json({ skipped: 'migration-119' });
    }
    console.error('[cron/coach-review-ask]', error.message);
    return NextResponse.json({ message: 'اجرا نشد' }, { status: 500 });
  }
  const rows = (data ?? []) as { id: string; coach_id: string; user_id: string }[];
  if (!rows.length) return NextResponse.json({ asked: 0 });

  const userIds = [...new Set(rows.map(r => r.user_id))];
  const coachIds = [...new Set(rows.map(r => r.coach_id))];
  const [users, coaches, reviews] = await Promise.all([
    sb().from('users').select('id,phone,"firstName","lastName"').in('id', userIds),
    sb().from('profiles').select('id,fn:data->>firstNameFa,ln:data->>lastNameFa').in('id', coachIds),
    sb().from('profile_reviews').select('profile_id,user_id').in('user_id', userIds).in('profile_id', coachIds),
  ]);
  if (users.error || coaches.error || reviews.error) {
    console.error('[cron/coach-review-ask] lookup', users.error?.message ?? coaches.error?.message ?? reviews.error?.message);
    return NextResponse.json({ message: 'اجرا نشد' }, { status: 500 });
  }
  type U = { id: string; phone: string | null; firstName: string | null; lastName: string | null };
  type C = { id: string; fn: string | null; ln: string | null };
  const u = new Map(((users.data ?? []) as U[]).map(x => [x.id, x]));
  const c = new Map(((coaches.data ?? []) as C[]).map(x => [x.id, x]));
  const done = new Set(((reviews.data ?? []) as { profile_id: string; user_id: string }[]).map(r => `${r.profile_id}|${r.user_id}`));

  /* یک پیامک برای هر شاگرد نزدِ هر مربی، حتی اگر چند درخواستِ تماس‌گرفته داشت */
  const sent = new Set<string>();
  let asked = 0;
  for (const r of rows) {
    const key = `${r.coach_id}|${r.user_id}`;
    if (done.has(key) || sent.has(key)) continue;
    sent.add(key);
    const student = u.get(r.user_id);
    const coach = c.get(r.coach_id);
    const studentName = `${student?.firstName ?? ''} ${student?.lastName ?? ''}`.trim() || 'کاربر';
    const coachName = `${coach?.fn ?? ''} ${coach?.ln ?? ''}`.trim() || 'مربی';
    notifyPattern(student?.phone, 'coach_review_ask', [studentName, coachName]);
    asked++;
  }
  return NextResponse.json({ asked, marked: rows.length });
}
