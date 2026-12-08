export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest } from '@/lib/finance/db';
import { can, canAny, REVIEW_KEYS, PROFILE_KIND_KEY } from '@/lib/admin/permissions';
import { getSupabaseServer } from '@/lib/supabase-server';
import { PRIVATE_BUCKET } from '@/lib/supabase-config';
import { isOwnRoleDocPath, isOwnProfileDocPath } from '@/lib/roles/doc-ref';

/* بازکردنِ مدرکِ خصوصی برای ادمین — لینکِ امضاشده‌ی کوتاه‌عمر، همان الگوی
   `/api/clubs/:id/license-doc`.

   ?id=<role_request>   مدرکِ صفحه‌ی انتخابِ نقش (`documents/roles/<user>/…`)
   ?profile=<profile>   PDFِ کارت/پروانه‌ی پروفایل (`documents/profiles/<kind>/<owner>/…`)

   دسترسی همانِ مسیرِ بررسی است: کلیدِ «نقش‌ها» یا کلیدِ همان نوعِ پروفایل.
   اجازه پیش از خواندنِ ردیف سنجیده می‌شود تا ۴۰۴/۴۰۳ وجودِ شناسه را لو ندهد.
   مسیرِ ذخیره‌شده هم دوباره سنجیده می‌شود: فقط پوشه‌ی خودِ همان کاربر. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_TTL_SEC = 120;
const NO_STORE = { 'Cache-Control': 'no-store' };

const fail = (message: string, status: number) => NextResponse.json({ message }, { status, headers: NO_STORE });

interface Target { ref: string; kindKey: string | undefined; owned: (ref: string) => boolean }

async function roleTarget(id: string): Promise<Target | null | 'error'> {
  const { data, error } = await sb().from('role_requests')
    .select('role,user_id,doc_url').eq('id', id).maybeSingle();
  if (error) return 'error';
  if (!data) return null;
  const r = data as { role: string | null; user_id: string | null; doc_url: string | null };
  return {
    ref: String(r.doc_url ?? '').trim(),
    kindKey: PROFILE_KIND_KEY[String(r.role ?? '')],
    owned: ref => isOwnRoleDocPath(ref, String(r.user_id ?? '')),
  };
}

async function profileTarget(id: string): Promise<Target | null | 'error'> {
  const { data, error } = await sb().from('profiles')
    .select('kind,owner_id,license_url').eq('id', id).maybeSingle();
  if (error) return 'error';
  if (!data) return null;
  const p = data as { kind: string | null; owner_id: string | null; license_url: string | null };
  return {
    ref: String(p.license_url ?? '').trim(),
    kindKey: PROFILE_KIND_KEY[String(p.kind ?? '')],
    owned: ref => isOwnProfileDocPath(ref, String(p.kind ?? ''), String(p.owner_id ?? '')),
  };
}

export async function GET(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return fail('احراز هویت الزامی است', 401);
  if (!(await canAny(actor.id, REVIEW_KEYS))) return fail('دسترسی مجاز نیست', 403);

  const sp = req.nextUrl.searchParams;
  const profileId = sp.get('profile');
  const id = profileId ?? sp.get('id') ?? '';
  if (!UUID.test(id)) return fail('شناسه نامعتبر است', 400);

  const t = profileId ? await profileTarget(id) : await roleTarget(id);
  if (t === 'error') return fail('درخواست خوانده نشد', 500);
  if (!t) return fail('یافت نشد', 404);

  const roleKey = t.kindKey;
  if (!(await can(actor.id, 'roles')) && !(roleKey && await can(actor.id, roleKey))) {
    return fail('دسترسی مجاز نیست', 403);
  }

  if (!t.ref) return fail('مدرکی بارگذاری نشده است', 404);
  if (!t.owned(t.ref)) return fail('مسیر مدرک معتبر نیست', 400);

  const { data: signed, error: signErr } = await getSupabaseServer().storage
    .from(PRIVATE_BUCKET).createSignedUrl(t.ref, SIGNED_TTL_SEC);
  if (signErr || !signed?.signedUrl) {
    console.error('[admin/role-doc] sign error:', signErr?.message);
    return fail('دسترسی به مدرک ممکن نشد', 500);
  }
  return NextResponse.json({ url: signed.signedUrl, expiresInSec: SIGNED_TTL_SEC }, { headers: NO_STORE });
}
