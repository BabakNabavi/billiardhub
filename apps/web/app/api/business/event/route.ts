export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sb, rpc, actorFromRequest } from '@/lib/finance/db';
import { ipOf } from '@/lib/auth/rate-limit';
import { BIZ_KINDS, BIZ_EVENTS, BOT_UA } from '@/lib/business/events';

/* ─────────────────────────────────────────────────────────────
   POST /api/business/event — شمارِ بازدید و کلیکِ صفحه‌ی کسب‌وکار (آذرِ ۱۴۰۵).

   همان قواعدِ /api/coach/views، چون آن‌جا آزموده شده:
   · فقط از جاوااسکریپتِ مرورگر می‌آید (components/business/BizTracker)؛ ربات‌های
     بی‌JS اصلاً نمی‌رسند و User-Agentِ ربات‌های شناخته‌شده هم کنار می‌رود.
   · هر نشانی برای هر (صفحه، رویداد) روزی یک‌بار؛ سقفِ روزانه برای هر نشانی.
   · بازدید/کلیکِ خودِ صاحبِ صفحه، صفحه‌ی نمایشی و صفحه‌ی منتشرنشده شمرده نمی‌شود.
   · بی‌صدا: همیشه ۲۰۴. پیش از مهاجرتِ ۱۲۲ rpc خطا می‌دهد و فقط لاگ می‌شود.
   ───────────────────────────────────────────────────────────── */

/* «شروعِ ثبت‌نام»: صفحه‌ی ثبت‌نام پس از ارسالِ موفقِ کدِ پیامکی می‌فرستد —
   هر نشانی روزی یک‌بار، همان قواعدِ بالا */
const SiteBody = z.object({ kind: z.literal('site'), event: z.literal('register_start') });

const Body = z.object({
  kind: z.enum(BIZ_KINDS),
  id: z.string().trim().min(1).max(80),
  event: z.enum(BIZ_EVENTS),
});

const seen = new Set<string>();
const perIp = new Map<string, number>();
const PER_IP_MAX = 200;
const SEEN_MAX = 100_000;
let seenDay = '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const done = () => new NextResponse(null, { status: 204 });
const tehranDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });

/** صاحب و شناسه‌ی واقعی؛ null یعنی شمرده نشود */
async function ownerOf(kind: string, ref: string): Promise<{ id: string; owner: string } | null> {
  if (kind === 'club') {
    const col = UUID.test(ref) ? 'id' : 'slug';
    const { data, error } = await sb().from('clubs').select('id,"ownerId","isActive",is_demo').eq(col, ref).maybeSingle();
    if (error) { console.error('[business/event] club:', error.message); return null; }
    const c = data as { id: string; ownerId: string; isActive: boolean; is_demo: boolean | null } | null;
    return c && c.isActive && !c.is_demo ? { id: c.id, owner: c.ownerId } : null;
  }
  const { data, error } = await sb().from('profiles').select('id,owner_id,status,is_demo')
    .eq('kind', kind).eq('slug', ref).maybeSingle();
  if (error) { console.error('[business/event] profile:', error.message); return null; }
  const p = data as { id: string; owner_id: string; status: string; is_demo: boolean | null } | null;
  return p && p.status === 'approved' && !p.is_demo ? { id: p.id, owner: p.owner_id } : null;
}

export async function POST(req: NextRequest) {
  if (BOT_UA.test(req.headers.get('user-agent') ?? '')) return done();
  const raw = await req.json().catch(() => null);

  const day = tehranDay();
  if (day !== seenDay || seen.size > SEEN_MAX) { seen.clear(); perIp.clear(); seenDay = day; }
  const ip = ipOf(req);
  const used = perIp.get(ip) ?? 0;
  if (used >= PER_IP_MAX) return done();

  if (SiteBody.safeParse(raw).success) {
    const k = `${ip}|site|register_start`;
    if (seen.has(k)) return done();
    seen.add(k); perIp.set(ip, used + 1);
    const { error } = await rpc('bh_business_event', { p_kind: 'site', p_entity: '', p_event: 'register_start' });
    if (error) console.error('[business/event] register_start:', error.message);
    return done();
  }

  const parsed = Body.safeParse(raw);
  if (!parsed.success) return done();
  const { kind, id, event } = parsed.data;
  const key = `${ip}|${kind}|${id}|${event}`;
  if (seen.has(key)) return done();

  const ent = await ownerOf(kind, id);
  if (!ent) return done();
  if (actorFromRequest(req)?.id === ent.owner) return done();

  seen.add(key);
  perIp.set(ip, used + 1);
  const { error } = await rpc('bh_business_event', { p_kind: kind, p_entity: ent.id, p_event: event });
  if (error) console.error('[business/event] count:', error.message);
  return done();
}
