export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { sb, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { bustProfileCaches } from '@/lib/profiles/cache-bust';
import { revalidateHomeFeatured } from '@/lib/home-featured';
import { PUBLIC_PATH, missingSchema, NOT_READY } from '@/lib/business/claim';
import { displayNameOf } from '@/lib/business/normalize';
import {
  DESCRIPTION_MAX, EDIT_SUPPORT, GALLERY_MAX, clubPatchOf, editableOf, imageUrlsOf, profileDataOf, type PageEdit,
} from '@/lib/business/page-edit';
import type { BusinessKind } from '@/lib/business/completeness';

/* ─────────────────────────────────────────────────────────────
   ویرایشِ صفحه‌ی بی‌صاحب توسطِ مدیر (دی ۱۴۰۵) — کلیدِ «businesses».

   GET   ?kind=&id=  ⟵ فرمِ فعلیِ صفحه
   PATCH {kind, id, edit} ⟵ عکس، کاور، گالری، توضیح، تلفن، آدرس، موقعیت

   ⚠️ فقط ردیفی که هنوز `claimable` است. صفحه‌ای که صاحب دارد مالِ صاحبش است و
   از این مسیر دست نمی‌خورد — نوشتن هم با `.eq('claimable', true)` است، پس اگر
   در همین لحظه مالکیت منتقل شده باشد هیچ نوشته نمی‌شود.
   نگاشتِ فیلدها: lib/business/page-edit.
   ───────────────────────────────────────────────────────────── */

type Row = Record<string, unknown>;
const KINDS = ['club', 'coach', 'seller', 'referee', 'player'] as const;
const ID = z.string().trim().min(1).max(64).regex(/^[0-9a-z-]+$/i);

/* تصویرِ تازه فقط از Storageِ خودِ سایت (uploadFile)؛ نشانیِ بیرونی پذیرفته نمی‌شود */
const STORAGE_URL = /^https?:\/\/[^/\s]+\/storage\/v1\/object\/public\/club-media\/[^\s]+$/i;

const Edit = z.object({
  photo: z.string().trim().max(600),
  cover: z.string().trim().max(600),
  gallery: z.array(z.string().trim().min(1).max(600)).max(GALLERY_MAX, `گالری حداکثر ${GALLERY_MAX} عکس دارد`),
  description: z.string().trim().max(DESCRIPTION_MAX, 'توضیح طولانی است'),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(400),
  latitude: z.number().gte(-90).lte(90).nullable(),
  longitude: z.number().gte(-180).lte(180).nullable(),
});
const Body = z.object({ kind: z.enum(KINDS), id: ID, edit: Edit });

async function guard(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return { err: NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 }) };
  if (!(await can(actor.id, 'businesses'))) return { err: NextResponse.json({ message: 'دسترسی مجاز نیست' }, { status: 403 }) };
  return { actor };
}

const NOT_CLAIMABLE = 'این صفحه صاحب دارد و فقط خودِ صاحبش می‌تواند ویرایشش کند';

/** ردیفِ بی‌صاحب، یا پاسخِ خطا */
async function loadRow(kind: BusinessKind, id: string): Promise<{ row: Row } | { res: NextResponse }> {
  const q = kind === 'club'
    ? sb().from('clubs').select('*').eq('id', id).maybeSingle()
    : sb().from('profiles').select('*').eq('id', id).eq('kind', kind).maybeSingle();
  const { data, error } = await q;
  if (error) {
    if (missingSchema(error.message)) return { res: NextResponse.json({ message: NOT_READY }, { status: 503 }) };
    console.error('[admin/businesses/page] read:', error.message);
    return { res: NextResponse.json({ message: 'خواندن صفحه انجام نشد' }, { status: 500 }) };
  }
  if (!data) return { res: NextResponse.json({ message: 'صفحه پیدا نشد' }, { status: 404 }) };
  const row = data as Row;
  if (row.claimable !== true) return { res: NextResponse.json({ message: NOT_CLAIMABLE }, { status: 409 }) };
  return { row };
}

const nameOf = (kind: BusinessKind, row: Row) =>
  kind === 'club' ? String(row.name ?? '') : displayNameOf(kind, (row.data ?? {}) as Row);
const hrefOf = (kind: BusinessKind, row: Row) => `${PUBLIC_PATH[kind]}/${encodeURIComponent(String(row.slug || row.id))}`;
const sourceOf = (kind: BusinessKind, row: Row): Row => (kind === 'club' ? row : (row.data ?? {}) as Row);

export async function GET(req: NextRequest) {
  const g = await guard(req);
  if (g.err) return g.err;
  const sp = req.nextUrl.searchParams;
  const kind = z.enum(KINDS).safeParse(sp.get('kind'));
  const id = ID.safeParse(sp.get('id'));
  if (!kind.success || !id.success) return NextResponse.json({ message: 'صفحه مشخص نیست' }, { status: 400 });
  const r = await loadRow(kind.data, id.data);
  if ('res' in r) return r.res;
  return NextResponse.json({
    kind: kind.data, id: id.data, name: nameOf(kind.data, r.row), href: hrefOf(kind.data, r.row),
    edit: editableOf(kind.data, sourceOf(kind.data, r.row)),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: NextRequest) {
  const g = await guard(req);
  if (g.err) return g.err;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: parsed.error.issues[0]?.message ?? 'اطلاعات نامعتبر است' }, { status: 400 });
  const { kind, id } = parsed.data;
  const sup = EDIT_SUPPORT[kind];

  /* فیلدی که این نوع ندارد خالی می‌شود، نه نوشته؛ مختصات یا هر دو یا هیچ‌کدام */
  const e: PageEdit = {
    ...parsed.data.edit,
    cover: sup.cover ? parsed.data.edit.cover : '',
    phone: sup.phone ? parsed.data.edit.phone : '',
    address: sup.address ? parsed.data.edit.address : '',
    latitude: sup.map && parsed.data.edit.latitude !== null && parsed.data.edit.longitude !== null ? parsed.data.edit.latitude : null,
    longitude: sup.map && parsed.data.edit.latitude !== null && parsed.data.edit.longitude !== null ? parsed.data.edit.longitude : null,
  };
  if (kind === 'club' && !e.address) return NextResponse.json({ message: 'آدرس باشگاه لازم است' }, { status: 400 });
  if ((e.latitude === 0 && e.longitude === 0)) return NextResponse.json({ message: 'مختصات معتبر نیست' }, { status: 400 });

  const r = await loadRow(kind, id);
  if ('res' in r) return r.res;
  const before = editableOf(kind, sourceOf(kind, r.row));

  /* هر تصویر یا همان است که صفحه داشت، یا فایلِ تازه‌ی Storageِ خودِ سایت */
  const known = new Set(imageUrlsOf(before));
  const bad = imageUrlsOf(e).find(u => !known.has(u) && !STORAGE_URL.test(u));
  if (bad) return NextResponse.json({ message: 'تصویر باید از همین فرم بارگذاری شود' }, { status: 400 });

  const now = new Date().toISOString();
  const write = kind === 'club'
    ? sb().from('clubs').update({ ...clubPatchOf(e), updatedAt: now }).eq('id', id).eq('claimable', true).select('id')
    : sb().from('profiles').update({
      data: profileDataOf(kind, (r.row.data ?? {}) as Row, e, () => crypto.randomUUID().slice(0, 12)),
      updated_at: now,
    }).eq('id', id).eq('kind', kind).eq('claimable', true).select('id');
  const { data: done, error } = await write;
  if (error) {
    console.error('[admin/businesses/page] write:', error.message);
    return NextResponse.json({ message: 'ذخیره انجام نشد' }, { status: 500 });
  }
  if (!(done ?? []).length) return NextResponse.json({ message: NOT_CLAIMABLE }, { status: 409 });

  if (kind === 'club') { revalidateTag('clubs', 'max'); revalidateHomeFeatured(); }
  else bustProfileCaches(kind);

  const changed = (Object.keys(e) as (keyof PageEdit)[]).filter(k => JSON.stringify(e[k]) !== JSON.stringify(before[k]));
  void audit({
    actorId: g.actor!.id, actorRole: 'admin', action: 'BUSINESS_PAGE_EDITED',
    entityType: kind, entityId: id, newValue: { fields: changed }, ip: clientIp(req) ?? undefined,
  });
  return NextResponse.json({ ok: true, href: hrefOf(kind, r.row), edit: e });
}
