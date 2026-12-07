export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { chatMissing } from '@/lib/coach/messages';

/* ─────────────────────────────────────────────────────────────
   «گفتگوهای اخیر» برای ادمینِ تأیید مربیان (آذرِ ۱۴۰۵، فازِ ۲-۷).
       GET /api/admin/coach-chats
       GET /api/admin/coach-chats?probe=1   فقط «مهاجرت اجرا شده؟» — کارت پیش از آن پنهان است

   فقط فهرست: درخواست‌هایی که پیام دارند، تازه‌ترین اول. متنِ پیام‌ها را خودِ
   گفت‌وگو (api/coach/requests/[id]/messages) با همین کلید به ادمین می‌دهد —
   فقط خواندن. پیش از مهاجرتِ ۱۲۰ `unavailable`.
   ───────────────────────────────────────────────────────────── */

const LIMIT = 30;

export async function GET(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
  if (!(await can(actor.id, 'coaches'))) return NextResponse.json({ message: 'دسترسی مجاز نیست' }, { status: 403 });

  if (req.nextUrl.searchParams.get('probe') === '1') {
    const { error } = await sb().from('coach_requests').select('last_msg_at').limit(1);
    if (error && !chatMissing(error)) console.error('[admin/coach-chats] probe:', error.message);
    return NextResponse.json({ unavailable: chatMissing(error) }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const { data, error } = await sb().from('coach_requests')
    .select('id,coach_id,user_id,status,last_msg_at,last_msg_by')
    .not('last_msg_at', 'is', null)
    .order('last_msg_at', { ascending: false }).limit(LIMIT);
  if (chatMissing(error)) return NextResponse.json({ unavailable: true, chats: [] }, { headers: { 'Cache-Control': 'no-store' } });
  if (error) {
    console.error('[admin/coach-chats]', error.message);
    return NextResponse.json({ message: 'خواندن گفتگوها انجام نشد' }, { status: 500 });
  }
  const rows = (data ?? []) as { id: string; coach_id: string; user_id: string; status: string; last_msg_at: string; last_msg_by: string }[];

  const coachIds = [...new Set(rows.map(r => r.coach_id))];
  const userIds = [...new Set(rows.map(r => r.user_id))];
  const [cs, us] = await Promise.all([
    coachIds.length
      ? sb().from('profiles').select('id,slug,fn:data->>firstNameFa,ln:data->>lastNameFa').in('id', coachIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? sb().from('users').select('id,"firstName","lastName"').in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (cs.error) console.error('[admin/coach-chats] coaches:', cs.error.message);
  if (us.error) console.error('[admin/coach-chats] users:', us.error.message);
  const coaches = new Map(((cs.data ?? []) as { id: string; slug: string; fn: string | null; ln: string | null }[])
    .map(c => [c.id, { name: `${c.fn ?? ''} ${c.ln ?? ''}`.trim() || 'مربی', slug: c.slug }]));
  const users = new Map(((us.data ?? []) as { id: string; firstName: string | null; lastName: string | null }[])
    .map(u => [u.id, `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || 'شاگرد']));

  return NextResponse.json({
    chats: rows.map(r => ({
      id: r.id,
      coachName: coaches.get(r.coach_id)?.name ?? 'مربی',
      coachSlug: coaches.get(r.coach_id)?.slug ?? '',
      studentName: users.get(r.user_id) ?? 'شاگرد',
      status: r.status,
      lastAt: r.last_msg_at,
      lastBy: r.last_msg_by,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
