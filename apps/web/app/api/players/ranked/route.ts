export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { loadRankedMembers } from '@/lib/rankings/ranked-members';

/* اعضای رنکینگی برای صفحه‌ی /players — عمومی و فقط‌خواندنی.
   منطق و دلیلِ تطبیق در lib/rankings/ranked-members است. */
export async function GET() {
  try {
    const members = await loadRankedMembers();
    return NextResponse.json(
      { members },
      { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
    );
  } catch (err) {
    console.error(err);
    /* ۵۰۳ نه ۲۰۰ِ خالی: کلاینت «بی‌عضوِ رنکینگی» را از «خواندن نشد» جدا می‌فهمد */
    return NextResponse.json({ members: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
