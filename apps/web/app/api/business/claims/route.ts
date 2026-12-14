export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sb, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { missingSchema, NOT_READY, ownProfileOf, KIND_LABEL, PUBLIC_PATH, STATUS_FA } from '@/lib/business/claim';

/* ─────────────────────────────────────────────────────────────
   «این صفحه مالِ من است» (آذرِ ۱۴۰۵) — درخواستِ مالکیتِ صفحه‌ی ساخته‌ی مدیر.

   GET  ?kind=&id=  ⟵ وضعیتِ همین کاربر برای این صفحه (برای دکمه‌ی صفحه)
   POST {kind,id,note} ⟵ ثبتِ درخواست؛ تأیید یا رد با مدیر است
        (/api/admin/business-claims). فقط صفحه‌ای که هنوز claimable است.

   سقف: هر حساب حداکثر سه درخواستِ باز در یک زمان — راهِ پرکردنِ صفِ مدیر نیست.
   ───────────────────────────────────────────────────────────── */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Kind = z.enum(['club', 'coach', 'seller', 'referee', 'player']);
const MAX_OPEN = 3;

async function pageOf(kind: string, id: string): Promise<{ owner: string; claimable: boolean } | null | 'not_ready'> {
  const q = kind === 'club'
    ? sb().from('clubs').select('"ownerId",claimable').eq('id', id).maybeSingle()
    : sb().from('profiles').select('owner_id,claimable').eq('id', id).eq('kind', kind).maybeSingle();
  const { data, error } = await q;
  if (error) { if (missingSchema(error.message)) return 'not_ready'; console.error('[business/claims] page:', error.message); return null; }
  const r = data as { ownerId?: string; owner_id?: string; claimable?: boolean } | null;
  return r ? { owner: String(r.ownerId ?? r.owner_id ?? ''), claimable: r.claimable === true } : null;
}

export async function GET(req: NextRequest) {
  const kind = Kind.safeParse(req.nextUrl.searchParams.get('kind'));
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!kind.success || !UUID.test(id)) return NextResponse.json({ message: 'درخواست نامعتبر است' }, { status: 400 });
  const actor = actorFromRequest(req);
  const page = await pageOf(kind.data, id);
  if (page === 'not_ready' || !page) return NextResponse.json({ claimable: false, signedIn: !!actor, isOwner: false, mine: null });
  let mine: string | null = null;
  if (actor) {
    const { data } = await sb().from('business_claims').select('status')
      .eq('kind', kind.data).eq('entity_id', id).eq('user_id', actor.id)
      .order('created_at', { ascending: false }).limit(1);
    mine = ((data ?? []) as { status: string }[])[0]?.status ?? null;
  }
  /* صاحبِ فعلیِ صفحه‌ی بی‌صاحب همان مدیرِ سازنده است — دکمه‌ی درخواست برایش بی‌معناست (آزمونِ چرخه، آذرِ ۱۴۰۵) */
  return NextResponse.json({ claimable: page.claimable, signedIn: !!actor, isOwner: !!actor && actor.id === page.owner, mine }, { headers: { 'Cache-Control': 'no-store' } });
}

const Body = z.object({ kind: Kind, id: z.string().regex(UUID), note: z.string().trim().max(1000).optional() });

export async function POST(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: 'درخواست نامعتبر است' }, { status: 400 });
  const { kind, id, note } = parsed.data;

  const page = await pageOf(kind, id);
  if (page === 'not_ready') return NextResponse.json({ message: NOT_READY }, { status: 503 });
  if (!page) return NextResponse.json({ message: 'صفحه پیدا نشد' }, { status: 404 });
  if (!page.claimable) return NextResponse.json({ message: 'این صفحه صاحب دارد و درخواست مالکیت نمی‌پذیرد' }, { status: 409 });
  if (page.owner === actor.id) return NextResponse.json({ message: 'این صفحه همین حالا در اختیار شماست' }, { status: 409 });

  /* هر حساب فقط یک پروفایل از هر نوع — پیش از ثبت گفته می‌شود، نه هنگامِ تأیید */
  const own = await ownProfileOf(kind, actor.id);
  if (own) {
    return NextResponse.json({
      message: `شما از قبل یک صفحه‌ی ${KIND_LABEL[kind]} در سایت دارید (${STATUS_FA[own.status] ?? own.status}). هر حساب فقط یک صفحه‌ی ${KIND_LABEL[kind]} می‌تواند داشته باشد؛ اگر این صفحه هم مال شماست، با پشتیبانی تماس بگیرید تا یکی شوند`,
      code: 'has_own_profile', href: `${PUBLIC_PATH[kind]}/${encodeURIComponent(own.slug)}`,
    }, { status: 409 });
  }

  const { count } = await sb().from('business_claims').select('id', { count: 'exact', head: true })
    .eq('user_id', actor.id).eq('status', 'pending');
  if ((count ?? 0) >= MAX_OPEN) {
    return NextResponse.json({ message: 'چند درخواست بررسی‌نشده دارید؛ پس از بررسیِ آن‌ها دوباره تلاش کنید' }, { status: 429 });
  }

  const { error } = await sb().from('business_claims').insert({ kind, entity_id: id, user_id: actor.id, note: note || null });
  if (error) {
    if (/duplicate|unique/i.test(error.message)) return NextResponse.json({ message: 'درخواست شما ثبت شده و در حال بررسی است' }, { status: 409 });
    if (missingSchema(error.message)) return NextResponse.json({ message: NOT_READY }, { status: 503 });
    console.error('[business/claims] insert:', error.message);
    return NextResponse.json({ message: 'ثبت درخواست انجام نشد' }, { status: 500 });
  }
  void audit({ actorId: actor.id, actorRole: actor.role, action: 'BUSINESS_CLAIM_REQUESTED', entityType: kind, entityId: id, ip: clientIp(req) ?? undefined });
  return NextResponse.json({ ok: true }, { status: 201 });
}
