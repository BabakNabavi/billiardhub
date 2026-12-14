export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest } from '@/lib/finance/db';
import { can } from '@/lib/admin/permissions';
import { clubCompleteness } from '@/lib/business/completeness';

/* ─────────────────────────────────────────────────────────────
   GET /api/business/completeness?club=<id> — «کامل بودن پروفایل» یک باشگاه
   برای پنلِ خودش (آذرِ ۱۴۰۵).

   چرا سمتِ سرور: پنلِ باشگاه چند تبِ جدا دارد که هر کدام جدا ذخیره می‌کنند و
   شیءِ باشگاهِ پنل پس از ذخیره‌ی هر تب تازه نمی‌شود. پس عدد از ردیفِ تازه‌ی
   دیتابیس حساب می‌شود، نه از حافظه‌ی صفحه.

   فقط مالکِ باشگاه یا ادمینِ دارای کلیدِ «clubs».
   ───────────────────────────────────────────────────────────── */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });
  const id = req.nextUrl.searchParams.get('club') ?? '';
  if (!UUID.test(id)) return NextResponse.json({ message: 'شناسه‌ی باشگاه نامعتبر است' }, { status: 400 });

  const { data, error } = await sb().from('clubs')
    .select('"ownerId",images,logo,description,phone,"workingHours",latitude,longitude,' +
      '"snookerTables","pocketTables","highballTables","vipSnookerTables","vipPocketTables",' +
      '"licenseDocumentUrl",iban,"ibanVerified"')
    .eq('id', id).maybeSingle();
  if (error) {
    console.error('[business/completeness] club:', error.message);
    return NextResponse.json({ message: 'خواندن باشگاه انجام نشد' }, { status: 500 });
  }
  const row = data as (Record<string, unknown> & { ownerId?: string }) | null;
  if (!row) return NextResponse.json({ message: 'باشگاه یافت نشد' }, { status: 404 });
  if (row.ownerId !== actor.id && !(await can(actor.id, 'clubs'))) {
    return NextResponse.json({ message: 'دسترسی ندارید' }, { status: 403 });
  }
  return NextResponse.json(clubCompleteness(row), { headers: { 'Cache-Control': 'no-store' } });
}
