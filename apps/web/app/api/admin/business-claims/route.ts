export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sb, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { bustProfileCaches } from '@/lib/profiles/cache-bust';
import { revalidateHomeFeatured } from '@/lib/home-featured';
import { transferOwnership, ownProfileOf, KIND_LABEL, STATUS_FA } from '@/lib/business/claim';

/* PATCH {id, action: approve|reject, reason?} — بررسیِ درخواستِ مالکیت (کلیدِ «businesses»).
   تأیید: مالکیت منتقل می‌شود (lib/business/claim) و بقیه‌ی درخواست‌های بازِ همان
   صفحه خودکار رد می‌شوند. اگر صفحه در این فاصله صاحب گرفته باشد، تأیید انجام نمی‌شود. */

const Body = z.object({
  id: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional(),
});

export async function PATCH(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
  if (!(await can(actor.id, 'businesses'))) return NextResponse.json({ message: 'دسترسی مجاز نیست' }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: 'درخواست نامعتبر است' }, { status: 400 });
  const { id, action, reason } = parsed.data;

  const { data, error } = await sb().from('business_claims').select('*').eq('id', id).maybeSingle();
  if (error) { console.error('[admin/business-claims] read:', error.message); return NextResponse.json({ message: 'خواندن درخواست انجام نشد' }, { status: 500 }); }
  const c = data as { id: string; kind: 'club' | 'coach' | 'seller' | 'referee' | 'player'; entity_id: string; user_id: string; status: string } | null;
  if (!c) return NextResponse.json({ message: 'درخواست پیدا نشد' }, { status: 404 });
  if (c.status !== 'pending') return NextResponse.json({ message: 'این درخواست پیش‌تر بررسی شده است' }, { status: 409 });

  const stamp = { reviewed_by: actor.id, reviewed_at: new Date().toISOString() };
  if (action === 'reject') {
    await sb().from('business_claims').update({ status: 'rejected', reject_reason: reason || null, ...stamp }).eq('id', id).eq('status', 'pending');
    void audit({ actorId: actor.id, actorRole: 'admin', action: 'BUSINESS_CLAIM_REJECTED', entityType: c.kind, entityId: c.entity_id, newValue: { claim: id, reason }, ip: clientIp(req) ?? undefined });
    return NextResponse.json({ ok: true });
  }

  /* درخواست‌دهنده از قبل پروفایلی از همین نوع دارد ⟵ انتقال ممکن نیست (profiles_owner_uniq) */
  const own = await ownProfileOf(c.kind, c.user_id);
  if (own) {
    return NextResponse.json({
      message: `این کاربر از قبل یک پروفایل ${KIND_LABEL[c.kind]} دارد (نشانی ${own.slug}، ${STATUS_FA[own.status] ?? own.status}). هر حساب فقط یک پروفایل از هر نوع می‌تواند داشته باشد؛ درخواست را رد کنید یا اول پروفایل قبلی را تعیین تکلیف کنید`,
      code: 'has_own_profile',
    }, { status: 409 });
  }

  const moved = await transferOwnership(c.kind, c.entity_id, c.user_id);
  if (!moved) return NextResponse.json({ message: 'انتقال مالکیت انجام نشد؛ شاید صفحه پیش‌تر صاحب گرفته است' }, { status: 409 });
  await sb().from('business_claims').update({ status: 'approved', ...stamp }).eq('id', id);
  await sb().from('business_claims').update({ status: 'rejected', reject_reason: 'مالکیت به درخواست دیگری داده شد', ...stamp })
    .eq('kind', c.kind).eq('entity_id', c.entity_id).eq('status', 'pending');
  if (c.kind === 'club') revalidateHomeFeatured(); else bustProfileCaches(c.kind);
  void audit({ actorId: actor.id, actorRole: 'admin', action: 'BUSINESS_CLAIM_APPROVED', entityType: c.kind, entityId: c.entity_id, newValue: { claim: id, owner: c.user_id }, ip: clientIp(req) ?? undefined });
  return NextResponse.json({ ok: true });
}
