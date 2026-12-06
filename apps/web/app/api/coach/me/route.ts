export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership';
import { sb } from '@/lib/finance/db';

/* ─────────────────────────────────────────────────────────────
   «پروفایلِ مربی دارم؟» — برای برچسبِ «ساخت/ویرایش پروفایل» در داشبوردِ اصلی
   (آذرِ ۱۴۰۵).

   پیش‌تر از localStorage (نمونه‌ی اولیه‌ی coach-store) خوانده می‌شد: روی گوشیِ
   تازه یا پس از پاک‌شدنِ حافظه‌ی مرورگر، مربیِ پروفایل‌دار «ساخت پروفایل»
   می‌دید. `?mine=1`ِ مسیرِ پروفایل‌ها کلِ ردیف را با گالری می‌آورد — برای یک
   برچسب سنگین است؛ این‌جا فقط نامک.
   ───────────────────────────────────────────────────────────── */

export async function GET(req: NextRequest) {
  const actor = await actorOf(req);
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 });
  const { data, error } = await sb().from('profiles')
    .select('slug').eq('kind', 'coach').eq('owner_id', actor.id).eq('is_demo', false).limit(1);
  if (error) {
    console.error('[coach/me]', error.message);
    return NextResponse.json({ message: 'خواندن اطلاعات انجام نشد' }, { status: 500 });
  }
  const row = ((data ?? []) as { slug: string | null }[])[0];
  return NextResponse.json({ hasProfile: !!row, slug: row?.slug ?? null }, { headers: { 'Cache-Control': 'no-store' } });
}
