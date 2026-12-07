export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership';
import { sb, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { sendServicePush } from '@/lib/push-server';
import {
  CHAT_CLOSED_MSG, CHAT_MAX, chatInsertError, chatMissing, chatOpen, cleanChatBody, type ChatRole,
} from '@/lib/coach/messages';

/* ─────────────────────────────────────────────────────────────
   گفت‌وگوی یک درخواستِ کلاس (آذرِ ۱۴۰۵، فازِ ۲-۷، مهاجرتِ ۱۲۰).
       GET  ?since=ISO   پیام‌ها (پس از since)؛ دیدنِ طرفِ خواننده ثبت می‌شود
       POST { body }     پیامِ تازه از شاگرد یا مربی

   دسترسی: همان شاگردِ درخواست، صاحبِ پروفایلِ مربی، و ادمینِ «تأیید مربیان»
   (فقط خواندن — برای اختلاف یا تخلف؛ هر بازکردن در audit_logs). برای بقیه ۴۰۴،
   تا وجودِ درخواست هم لو نرود. پیش از مهاجرت `unavailable: true` و رابط پنهان است.
   ───────────────────────────────────────────────────────────── */

const Id = z.string().uuid();
const Since = z.string().datetime({ offset: true });
/* سقفِ واقعی پس از پاک‌سازی سنجیده می‌شود (پایین) */
const PostBody = z.object({ body: z.string().max(CHAT_MAX * 2) });
const NO_STORE = { 'Cache-Control': 'no-store' };
const MSG_FAILED = 'انجام نشد؛ دوباره تلاش کنید';
const TOO_LONG = `پیام حداکثر ${CHAT_MAX.toLocaleString('fa-IR')} نویسه است`;

type Req = { id: string; coach_id: string; user_id: string; status: string };
type Access = { role: ChatRole | 'admin'; req: Req; coachOwner: string | null; coachName: string };
type UserRow = { id: string; phone: string | null; firstName: string | null; lastName: string | null };

const notFound = () => NextResponse.json({ message: 'این درخواست پیدا نشد' }, { status: 404 });
const failed = (where: string, e: { message: string }) => {
  console.error(`[coach-chat] ${where}:`, e.message);
  return NextResponse.json({ message: MSG_FAILED }, { status: 500 });
};
const fullName = (u: { firstName: string | null; lastName: string | null } | null | undefined) =>
  `${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim();

async function access(actorId: string, id: string): Promise<Access | 'notfound' | { error: { message: string } }> {
  const { data, error } = await sb().from('coach_requests').select('id,coach_id,user_id,status').eq('id', id).maybeSingle();
  if (error) return { error };
  if (!data) return 'notfound';
  const req = data as Req;
  const { data: p, error: pErr } = await sb().from('profiles')
    .select('owner_id,fn:data->>firstNameFa,ln:data->>lastNameFa').eq('id', req.coach_id).maybeSingle();
  if (pErr) return { error: pErr };
  const prof = p as { owner_id: string | null; fn: string | null; ln: string | null } | null;
  const coachOwner = prof?.owner_id ?? null;
  const coachName = `${prof?.fn ?? ''} ${prof?.ln ?? ''}`.trim() || 'مربی';
  const base = { req, coachOwner, coachName };
  if (req.user_id === actorId) return { role: 'student', ...base };
  if (coachOwner && coachOwner === actorId) return { role: 'coach', ...base };
  if (await can(actorId, 'coaches')) return { role: 'admin', ...base };
  return 'notfound';
}

/* پوش به طرفِ دیگر. متنِ پیام در پوش نمی‌آید (صفحه‌ی قفلِ گوشی)؛ فقط نامِ فرستنده.
   کلیدِ اشتراک همان کلیدِ دایرکت است: شماره، وگرنه شناسه (api/social/push). */
async function pushOther(a: Access, sender: ChatRole) {
  const otherId = sender === 'coach' ? a.req.user_id : a.coachOwner;
  if (!otherId) return;
  const { data: us, error } = await sb().from('users').select('id,phone,"firstName","lastName"').in('id', [otherId, a.req.user_id]);
  if (error) console.error('[coach-chat] push users:', error.message);
  const people = new Map(((us ?? []) as UserRow[]).map(u => [u.id, u]));
  const from = sender === 'coach' ? a.coachName : fullName(people.get(a.req.user_id)) || 'شاگرد';
  await sendServicePush((people.get(otherId)?.phone || otherId).trim(), {
    title: `پیام تازه از ${from}`,
    body: 'برای دیدن پیام، درخواست را در بیلیارد هاب باز کنید',
    url: sender === 'coach' ? '/dashboard/coach-requests' : '/dashboard/coach',
    tag: `coach-chat-${a.req.id}`,
  });
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });
  const id = Id.safeParse((await ctx.params).id);
  if (!id.success) return notFound();
  const a = await access(actor.id, id.data);
  if (a === 'notfound') return notFound();
  if ('error' in a) return failed('access', a.error);

  const since = Since.safeParse(req.nextUrl.searchParams.get('since') ?? '');
  let q = sb().from('coach_request_messages').select('id,sender,body,created_at').eq('request_id', a.req.id);
  if (since.success) q = q.gt('created_at', since.data);
  const { data, error } = await q.order('created_at', { ascending: true }).limit(300);
  if (chatMissing(error)) return NextResponse.json({ unavailable: true }, { headers: NO_STORE });
  if (error) return failed('read', error);
  const rows = (data ?? []) as { id: string; sender: ChatRole; body: string; created_at: string }[];

  /* «دیدم» = آخرین پیامِ طرفِ دیگر که همین حالا رسید — ساعتِ دیتابیس، نه سرورِ برنامه،
     تا مقایسه با last_msg_at (همان ساعت) جابه‌جا نشود. ادمین چیزی را «ندیده» نمی‌کند. */
  if (a.role !== 'admin') {
    const lastOther = rows.filter(m => m.sender !== a.role).at(-1)?.created_at;
    if (lastOther) {
      const col = a.role === 'coach' ? 'coach_seen_at' : 'student_seen_at';
      const { error: sErr } = await sb().from('coach_requests').update({ [col]: lastOther }).eq('id', a.req.id);
      if (sErr) console.error('[coach-chat] seen:', sErr.message);
    }
  }

  let names: { coach: string; student: string } | undefined;
  if (a.role === 'admin') {
    const { data: u, error: uErr } = await sb().from('users').select('"firstName","lastName"').eq('id', a.req.user_id).maybeSingle();
    if (uErr) console.error('[coach-chat] admin names:', uErr.message);
    names = { coach: a.coachName, student: fullName(u as UserRow | null) || 'شاگرد' };
    /* فقط بازکردن، نه هر پرسشِ ۲۰ثانیه‌ای */
    if (!since.success) {
      void audit({
        actorId: actor.id, actorRole: 'admin', action: 'COACH_CHAT_VIEWED',
        entityType: 'coach_request', entityId: a.req.id, ip: clientIp(req) ?? undefined,
      });
    }
  }

  return NextResponse.json({
    role: a.role,
    status: a.req.status,
    canWrite: a.role !== 'admin' && chatOpen(a.req.status),
    messages: rows.map(m => ({ id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at })),
    ...(names ? { names } : {}),
  }, { headers: NO_STORE });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });
  const id = Id.safeParse((await ctx.params).id);
  if (!id.success) return notFound();
  const parsed = PostBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const long = parsed.error.issues.some(i => i.code === 'too_big');
    return NextResponse.json({ message: long ? TOO_LONG : 'درخواست نامعتبر است' }, { status: 400 });
  }
  const body = cleanChatBody(parsed.data.body);
  if (!body) return NextResponse.json({ message: 'پیام خالی است' }, { status: 400 });
  if ([...body].length > CHAT_MAX) return NextResponse.json({ message: TOO_LONG }, { status: 400 });

  const a = await access(actor.id, id.data);
  if (a === 'notfound') return notFound();
  if ('error' in a) return failed('access', a.error);
  if (a.role === 'admin') return NextResponse.json({ message: 'ادمین فقط گفت‌وگو را می‌خواند' }, { status: 403 });
  if (!chatOpen(a.req.status)) return NextResponse.json({ message: CHAT_CLOSED_MSG, closed: true }, { status: 409 });

  const { data, error } = await sb().from('coach_request_messages')
    .insert({ request_id: a.req.id, sender: a.role, sender_user: actor.id, body })
    .select('id,sender,body,created_at').single();
  if (error) {
    const known = chatInsertError((error as { code?: string }).code);
    if (known) {
      return NextResponse.json({ message: known.message, ...(known.closed ? { closed: true } : {}) }, { status: known.status });
    }
    if (chatMissing(error)) return NextResponse.json({ unavailable: true, message: 'گفت‌وگو هنوز فعال نشده است' }, { status: 503 });
    return failed('insert', error);
  }
  const m = data as { id: string; sender: ChatRole; body: string; created_at: string };

  /* بی‌انتظار، مثلِ پوشِ درخواستِ تازه: پاسخ منتظرِ تحویلِ پوش نمی‌ماند (دکمه‌ی گیرکرده ⟵
     فرستادنِ دوباره)، و خطای پوش پیامِ ثبت‌شده را «ناموفق» نشان نمی‌دهد. */
  void pushOther(a, a.role).catch(e => console.error('[coach-chat] push:', e instanceof Error ? e.message : e));

  return NextResponse.json({ message: { id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at } }, { status: 201 });
}
