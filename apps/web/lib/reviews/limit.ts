/* ─────────────────────────────────────────────────────────────
   سقفِ روزانه‌ی نظرِ تازه — مشترکِ باشگاه و مربی.

   ── چرا (آذرِ ۱۴۰۵) ──
   از این تاریخ هر کاربرِ واردشده می‌تواند به هر باشگاه و مربی نظر
   بدهد؛ دیگر رزرو یا تماسِ ثبت‌شده لازم نیست. سه چیز سرِ جایش می‌ماند:
   یک نظر برای هر کاربر (UNIQUE)، صاحبِ صفحه به خودش امتیاز نمی‌دهد، و
   ادمین هر نظری را برمی‌دارد. این سقف چهارمی است: یک حساب در یک روز
   نمی‌تواند به ده‌ها صفحه پشتِ سرِ هم امتیاز بدهد.

   فقط نظرِ *تازه* شمرده می‌شود؛ ویرایشِ نظرِ قبلی آزاد است.
   ───────────────────────────────────────────────────────────── */

import { sb } from '@/lib/finance/db'

export const DAILY_NEW_REVIEWS = 10

export const DAILY_REVIEW_LIMIT_MSG =
  'امروز به سقفِ ثبتِ نظر رسیده‌اید؛ لطفاً فردا دوباره تلاش کنید'

/** آیا این کاربر امروز هنوز می‌تواند نظرِ تازه بدهد؟ */
export async function underDailyReviewLimit(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const [club, profile] = await Promise.all([
    sb().from('club_reviews').select('id', { count: 'exact', head: true })
      .eq('user_id', userId).gt('created_at', since),
    sb().from('profile_reviews').select('id', { count: 'exact', head: true })
      .eq('user_id', userId).gt('created_at', since),
  ])
  if (club.error) console.error('[reviews] limit club:', club.error.message)
  if (profile.error) console.error('[reviews] limit profile:', profile.error.message)
  return (club.count ?? 0) + (profile.count ?? 0) < DAILY_NEW_REVIEWS
}
