export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sb, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { bustProfileCaches } from '@/lib/profiles/cache-bust';
import { revalidateHomeFeatured } from '@/lib/home-featured';
import { clubCompleteness, sellerCompleteness, coachBizCompleteness, refereeCompleteness, playerCompleteness, INCOMPLETE_BELOW, type BusinessKind } from '@/lib/business/completeness';
import { displayNameOf } from '@/lib/business/normalize';
import { createClaimablePage, findDuplicates, missingSchema, NOT_READY, PUBLIC_PATH, STATUS_FA } from '@/lib/business/claim';

/* ─────────────────────────────────────────────────────────────
   گزارشِ کسب‌وکارها برای مدیر (آذرِ ۱۴۰۵) — کلیدِ «businesses».

   GET  ⟵ همه‌ی باشگاه‌ها، مربیان و فروشگاه‌های واقعی (بی نمایشی) با وضعیت،
          درصدِ تکمیل، موارد ناقص، صاحب و آمارِ ۳۰ روز؛ کسانی که نقشِ کسب‌وکار
          گرفته‌اند ولی هنوز صفحه نساخته‌اند؛ قیفِ ثبت‌نام؛ درخواست‌های مالکیت.
   POST ⟵ ساختِ صفحه‌ی بی‌صاحب برای کسب‌وکاری که هنوز در سایت نیست.

   ⚠️ همه‌ی عددها واقعی‌اند. آمارِ مهاجرتِ ۱۲۲ اگر هنوز نباشد `null` می‌رود و
   صفحه «—» می‌نویسد، نه صفر.
   ───────────────────────────────────────────────────────────── */

const DAY = 86_400_000;
const tehranDay = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });
const BIZ_ROLES = ['club_owner', 'coach', 'seller', 'referee', 'player'];
const PROFILE_KINDS = ['coach', 'seller', 'referee', 'player'];
const COMPLETENESS: Record<string, (d: Row) => { score: number; items: { label: string; done: boolean }[] }> = {
  coach: coachBizCompleteness, seller: sellerCompleteness, referee: refereeCompleteness, player: playerCompleteness,
};
const FALLBACK_NAME: Record<string, string> = { coach: 'مربی', seller: 'فروشگاه', referee: 'داور', player: 'بازیکن' };
type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

async function guard(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return { err: NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 }) };
  if (!(await can(actor.id, 'businesses'))) return { err: NextResponse.json({ message: 'دسترسی مجاز نیست' }, { status: 403 }) };
  return { actor };
}

export async function GET(req: NextRequest) {
  const g = await guard(req);
  if (g.err) return g.err;
  const now = Date.now();
  const since30 = tehranDay(now - 29 * DAY);

  const [clubsR, profR, evR, cvR, usersR, rrR, claimsR] = await Promise.all([
    sb().from('clubs').select('*').eq('is_demo', false).order('createdAt', { ascending: false }).limit(2000),
    sb().from('profiles').select('*').in('kind', PROFILE_KINDS).eq('is_demo', false).order('created_at', { ascending: false }).limit(4000),
    sb().from('business_events_daily').select('kind,entity_id,event,count').gte('day', since30).limit(50000),
    sb().from('profile_views_daily').select('profile_id,views').gte('day', since30).limit(50000),
    sb().from('users').select('id,"createdAt"').gte('createdAt', new Date(now - 182 * DAY).toISOString()).limit(20000),
    sb().from('role_requests').select('user_id,role,status,created_at').in('role', BIZ_ROLES).in('status', ['draft', 'pending', 'approved']).limit(5000),
    sb().from('business_claims').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(200),
  ]);
  if (clubsR.error || profR.error) {
    console.error('[admin/businesses] read:', clubsR.error?.message ?? profR.error?.message);
    return NextResponse.json({ message: 'خواندن کسب‌وکارها انجام نشد' }, { status: 500 });
  }
  const eventsReady = !evR.error;
  if (evR.error && !missingSchema(evR.error.message)) console.error('[admin/businesses] events:', evR.error.message);

  /* آمارِ ۳۰ روز برای هر صفحه */
  const stat = new Map<string, Record<string, number>>();
  const bump = (id: string, ev: string, n: number) => {
    const m = stat.get(id) ?? {}; m[ev] = (m[ev] ?? 0) + n; stat.set(id, m);
  };
  for (const e of (evR.data ?? []) as { entity_id: string; event: string; count: number }[]) bump(e.entity_id, e.event, e.count);
  if (!cvR.error) for (const v of (cvR.data ?? []) as { profile_id: string; views: number }[]) bump(v.profile_id, 'view', v.views);

  const clubs = (clubsR.data ?? []) as Row[];
  const profs = (profR.data ?? []) as Row[];

  /* نام و شماره‌ی صاحب — فقط برای مدیرِ دارای همین کلید، برای پیگیریِ پروفایل‌های ناقص */
  const ownerIds = [...new Set([...clubs.map(c => str(c.ownerId)), ...profs.map(p => str(p.owner_id))].filter(Boolean))];
  const rrUsers = [...new Set(((rrR.data ?? []) as Row[]).map(r => str(r.user_id)))];
  const allIds = [...new Set([...ownerIds, ...rrUsers])];
  const people = new Map<string, { name: string; phone: string }>();
  for (let i = 0; i < allIds.length; i += 300) {
    const { data } = await sb().from('users').select('id,"firstName","lastName",phone').in('id', allIds.slice(i, i + 300));
    for (const u of (data ?? []) as Row[]) {
      people.set(str(u.id), { name: `${str(u.firstName)} ${str(u.lastName)}`.trim() || 'بی‌نام', phone: str(u.phone) });
    }
  }

  const rows = [
    ...clubs.map(c => {
      const comp = clubCompleteness(c);
      const status = c.isActive === false ? 'inactive' : c.verificationStatus === 'rejected' ? 'rejected' : 'active';
      return {
        kind: 'club' as BusinessKind, id: str(c.id), slug: str(c.slug) || str(c.id), name: str(c.name), city: str(c.city),
        status, verified: c.verificationStatus === 'verified', claimable: c.claimable === true,
        score: comp.score, missing: comp.items.filter(i => !i.done).map(i => i.label),
        createdAt: str(c.createdAt), ownerId: str(c.ownerId),
      };
    }),
    ...profs.map(p => {
      const kind = p.kind as BusinessKind;
      const d = (p.data ?? {}) as Row;
      const comp = COMPLETENESS[kind]!(d);
      const status = p.status === 'approved' ? 'active' : p.status === 'rejected' ? 'rejected' : 'pending';
      return {
        kind, id: str(p.id), slug: str(p.slug), city: str(d.city),
        name: displayNameOf(kind, d) || FALLBACK_NAME[kind] || 'پروفایل',
        status, verified: p.verified === true, claimable: p.claimable === true,
        score: comp.score, missing: comp.items.filter(i => !i.done).map(i => i.label),
        createdAt: str(p.created_at), ownerId: str(p.owner_id),
      };
    }),
  ].map(r => ({
    ...r,
    href: `${PUBLIC_PATH[r.kind]}/${encodeURIComponent(r.slug)}`,
    owner: r.claimable ? null : people.get(r.ownerId) ?? null,
    stats: (() => {
      const s = stat.get(r.id) ?? {};
      /* بازدیدِ مربی از ۱۱۹ همیشه هست؛ بقیه فقط پس از ۱۲۲ */
      const viewsKnown = r.kind === 'coach' ? !cvR.error : eventsReady;
      return {
        views: viewsKnown ? s.view ?? 0 : null,
        call: eventsReady ? s.call ?? 0 : null,
        map: eventsReady ? s.map ?? 0 : null,
        social: eventsReady ? (s.social ?? 0) + (s.website ?? 0) : null,
        request: eventsReady ? s.request ?? 0 : null,
        share: eventsReady ? s.share ?? 0 : null,
      };
    })(),
  })).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  /* نقشِ کسب‌وکار گرفته ولی صفحه‌ای نساخته — همان «ثبت‌نام کرده ولی تکمیل نکرده» */
  const hasPage = new Set(rows.filter(r => !r.claimable).map(r => `${r.kind}|${r.ownerId}`));
  const roleKind: Record<string, BusinessKind> = { club_owner: 'club', coach: 'coach', seller: 'seller', referee: 'referee', player: 'player' };
  const seen = new Set<string>();
  const noPage = ((rrR.data ?? []) as Row[])
    .map(r => ({ kind: roleKind[str(r.role)]!, userId: str(r.user_id), at: str(r.created_at) }))
    .filter(r => r.kind && !hasPage.has(`${r.kind}|${r.userId}`))
    .filter(r => { const k = `${r.kind}|${r.userId}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .map(r => ({ ...r, person: people.get(r.userId) ?? null }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));

  /* قیف و روندِ ماهانه — شمارِ واقعی از جدول‌ها */
  const monthOf = (iso: string) => new Date(iso).toLocaleDateString('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', timeZone: 'Asia/Tehran' });
  const months: { key: string; users: number; club: number; coach: number; seller: number; referee: number; player: number }[] = [];
  const mIdx = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const k = monthOf(new Date(now - i * 30.4 * DAY).toISOString());
    if (!mIdx.has(k)) { mIdx.set(k, months.length); months.push({ key: k, users: 0, club: 0, coach: 0, seller: 0, referee: 0, player: 0 }); }
  }
  for (const u of (usersR.data ?? []) as Row[]) { const i = mIdx.get(monthOf(str(u.createdAt))); if (i !== undefined) months[i]!.users++; }
  for (const r of rows) { if (r.claimable || !r.createdAt) continue; const i = mIdx.get(monthOf(r.createdAt)); if (i !== undefined) months[i]![r.kind]++; }

  const since30Iso = new Date(now - 30 * DAY).toISOString();
  const real = rows.filter(r => !r.claimable);
  const funnel = {
    registerStart: eventsReady
      ? ((evR.data ?? []) as { kind: string; event: string; count: number }[]).filter(e => e.kind === 'site' && e.event === 'register_start').reduce((s, e) => s + e.count, 0)
      : null,
    registered: usersR.error ? null : ((usersR.data ?? []) as Row[]).filter(u => str(u.createdAt) >= since30Iso).length,
    businessRole: new Set(((rrR.data ?? []) as Row[]).filter(r => str(r.created_at) >= since30Iso).map(r => `${r.role}|${r.user_id}`)).size,
    pageCreated: real.filter(r => r.createdAt >= since30Iso).length,
    profileComplete: real.filter(r => r.createdAt >= since30Iso && r.score >= 80).length,
  };

  /* درخواست‌های مالکیت با نامِ صفحه و درخواست‌دهنده */
  const claimsReady = !claimsR.error;
  const claimRows = ((claimsR.data ?? []) as Row[]);
  const cUsers = [...new Set(claimRows.map(c => str(c.user_id)).filter(id => !people.has(id)))];
  if (cUsers.length) {
    const { data } = await sb().from('users').select('id,"firstName","lastName",phone').in('id', cUsers);
    for (const u of (data ?? []) as Row[]) people.set(str(u.id), { name: `${str(u.firstName)} ${str(u.lastName)}`.trim() || 'بی‌نام', phone: str(u.phone) });
  }
  const byId = new Map(rows.map(r => [r.id, r]));
  /* درخواست‌دهنده‌ای که خودش پروفایلِ همان نوع را دارد — تأییدش ممکن نیست؛ پیشاپیش نشان داده می‌شود */
  const ownKey = new Map(profs.filter(p => p.claimable !== true).map(p => [`${str(p.kind)}|${str(p.owner_id)}`, p]));
  const claims = claimRows.map(c => ({
    id: str(c.id), kind: str(c.kind), entityId: str(c.entity_id), note: str(c.note), createdAt: str(c.created_at),
    page: byId.get(str(c.entity_id)) ? { name: byId.get(str(c.entity_id))!.name, href: byId.get(str(c.entity_id))!.href, city: byId.get(str(c.entity_id))!.city } : null,
    person: people.get(str(c.user_id)) ?? null,
    conflict: (() => {
      const p = ownKey.get(`${str(c.kind)}|${str(c.user_id)}`);
      return p ? { href: `${PUBLIC_PATH[str(c.kind) as BusinessKind]}/${encodeURIComponent(str(p.slug))}`, status: STATUS_FA[str(p.status)] ?? str(p.status) } : null;
    })(),
  }));

  return NextResponse.json({
    rows, noPage, months, funnel, claims,
    ready: { events: eventsReady, claims: claimsReady },
    incompleteBelow: INCOMPLETE_BELOW,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

const NewBody = z.object({
  kind: z.enum(['club', 'coach', 'seller', 'referee', 'player']),
  name: z.string().trim().min(2, 'نام را کامل بنویسید').max(120),
  lastName: z.string().trim().max(60).optional(),
  province: z.string().trim().min(1, 'استان را انتخاب کنید').max(80),
  city: z.string().trim().min(1, 'شهر را انتخاب کنید').max(80),
  address: z.string().trim().max(400).optional(),
  phone: z.string().trim().max(40).optional(),
  /** با وجودِ صفحه‌ی هم‌نامِ غیرقابل‌ادعا (مثلاً شعبه‌ی دیگر) باز هم بساز */
  force: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.err) return g.err;
  const parsed = NewBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: parsed.error.issues[0]?.message ?? 'اطلاعات نامعتبر است' }, { status: 400 });
  const b = parsed.data;
  if (b.kind === 'club' && !b.address) return NextResponse.json({ message: 'آدرس باشگاه لازم است' }, { status: 400 });

  const fullName = b.kind === 'club' || b.kind === 'seller' ? b.name : `${b.name} ${b.lastName ?? ''}`.trim();
  const dups = await findDuplicates(b.kind, fullName, b.city);
  if (dups.length && !b.force) {
    return NextResponse.json({
      message: 'صفحه‌ای با همین نام در همین شهر هست؛ اگر کسب‌وکارِ دیگری است دوباره با «بساز با وجودِ تکراری» ثبت کنید',
      code: 'duplicate', duplicates: dups.map(d => ({ ...d, href: `${PUBLIC_PATH[d.kind]}/${encodeURIComponent(d.slug || d.id)}` })),
    }, { status: 409 });
  }

  try {
    const page = await createClaimablePage(b, g.actor!.id);
    if (b.kind === 'club') revalidateHomeFeatured(); else bustProfileCaches(b.kind);
    void audit({
      actorId: g.actor!.id, actorRole: 'admin', action: 'BUSINESS_PAGE_CREATED',
      entityType: b.kind, entityId: page.id, newValue: { name: fullName, city: b.city }, ip: clientIp(req) ?? undefined,
    });
    return NextResponse.json({ ok: true, id: page.id, href: `${PUBLIC_PATH[b.kind]}/${encodeURIComponent(page.slug || page.id)}` }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (missingSchema(msg)) return NextResponse.json({ message: NOT_READY }, { status: 503 });
    console.error('[admin/businesses] create:', msg);
    return NextResponse.json({ message: 'ساخت صفحه انجام نشد' }, { status: 500 });
  }
}
