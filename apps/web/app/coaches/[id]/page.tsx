import { CoachProfileClient } from './CoachProfileClient'
import { loadPublicProfile } from '@/lib/profiles/public-detail'
import { coachClubs, type CoachClub } from '@/lib/coach/clubs'
import { storiesOfOwner, type CoachStory } from '@/lib/coach/stories'
import { TIMED_OUT, withTimeout } from '@/lib/seo/timeout'
import type { CoachProfile } from '@/lib/coach-store'

/* ─────────────────────────────────────────────────────────────
   پوسته‌ی سرورِ پروفایل — پروفایلِ تأییدشده همراهِ HTML می‌آید تا صفحه
   بی‌اسکلت و بی‌پرش باز شود و عکسِ هیرو از همان HTML کشف شود
   (لایت‌هاوس، آذرِ ۱۴۰۵: CLS ۰٫۶۶ و ۲ تا ۳٫۵ ثانیه تأخیرِ شروعِ عکس).
   نبود/تأییدنشده/خطا ⟵ null: رفتارِ قبلی (مرورگر خودش می‌خواند).

   «باشگاه‌های محل تدریس» هم همین‌جا (lib/coach/clubs)، با مهلتِ کوتاه: کندیِ
   آن پرس‌وجو نباید بازشدنِ پروفایل را نگه دارد — دیر برسد، بخش نمی‌آید.

   ⚠️ `key`: جابه‌جایی بینِ دو پروفایل بی‌بارگذاریِ کامل همان نمونه‌ی
   کلاینت را نگه می‌داشت و state از پروفایلِ قبلی می‌ماند.
   ───────────────────────────────────────────────────────────── */

async function clubsOf(id: string, slug: string): Promise<CoachClub[]> {
  try {
    const r = await withTimeout(coachClubs(id, slug), 1000)
    if (r === TIMED_OUT) { console.error('[coach] clubs timed out'); return [] }
    return r
  } catch (e) {
    console.error('[coach] clubs', e instanceof Error ? e.message : e)
    return []
  }
}

/* استوری‌های زنده‌ی صاحبِ پروفایل ⟵ حلقه‌ی رنگیِ آواتار (lib/coach/stories)؛
   همان قاعده‌ی مهلت: دیر برسد، حلقه نمی‌آید */
async function storiesOf(ownerId: string): Promise<CoachStory[]> {
  try {
    const r = await withTimeout(storiesOfOwner(ownerId), 800)
    if (r === TIMED_OUT) { console.error('[coach] stories timed out'); return [] }
    return r
  } catch (e) {
    console.error('[coach] stories', e instanceof Error ? e.message : e)
    return []
  }
}

export default async function CoachProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const initial = await loadPublicProfile<CoachProfile>('coach', id)
  const real = initial && !initial.isDemo ? initial : null
  const [clubs, stories] = real
    ? await Promise.all([clubsOf(real.id, real.slug), storiesOf(real.ownerId)])
    : [[], []]
  return <CoachProfileClient key={id} initial={initial} clubs={clubs} stories={stories} />
}
