/* ─────────────────────────────────────────────────────────────
   کارت‌های فهرستِ مربیان، سمتِ سرور (آذرِ ۱۴۰۵) — /coaches و صفحه‌های شهری.

   پروفایل‌های پیش از ذخیره‌ی استان فقط \`city\` دارند؛ فیلترِ استان آن‌ها را
   پنهان می‌کرد. استان این‌جا با \`provinceOfCity\` پر می‌شود (قاعده‌ی ۲ِ
   CLAUDE.md) — فقط سرور: لودرِ استان/شهر (~۱۰۰KB) نباید به باندلِ کلاینتِ
   فهرست برود. تازه‌سازیِ مرورگر استانِ همین‌جا را نگه می‌دارد (CoachesClient).

   حلقه‌ی استوری هم همین‌جا (lib/coach/stories). خواندنش هم‌زمان با پروفایل‌ها
   شروع می‌شود (نه پشتِ سرش) و بعد از رسیدنِ پروفایل‌ها فقط ۸۰۰ میلی‌ثانیه
   صبر دارد: کندی یا خطایش فقط حلقه را نمی‌آورد، فهرست را نگه نمی‌دارد.
   ───────────────────────────────────────────────────────────── */

import 'server-only'
import { loadPublicProfiles } from '../profiles/public-list'
import { provinceOfCity } from '../iran-geo'
import { toCoachCards, type CoachCardData } from './list-card'
import { liveOwnerKeys, ownsLiveStory } from './stories'
import { TIMED_OUT, withTimeout } from '../seo/timeout'
import type { RemoteProfile } from '../profiles/client'
import type { CoachProfile } from '../coach-store'

export function withProvince(cards: CoachCardData[]): CoachCardData[] {
  return cards.map(c => {
    const province = c.province || (c.city ? provinceOfCity(c.city) : '')
    /* استانِ شهرهای دیگرِ تدریس هم (چند شهری، آذرِ ۱۴۰۵) */
    const provinces = c.cities.map((city, i) => c.provinces[i] || (i === 0 ? province : provinceOfCity(city)))
    return { ...c, province, provinces }
  })
}

/** نامک‌هایی که صاحبشان الان استوری دارد — خطا یا دیرکرد ⟵ هیچ */
async function storySlugs(keysP: Promise<ReadonlySet<string>>, rows: readonly RemoteProfile<CoachProfile>[]): Promise<Set<string>> {
  try {
    const keys = await withTimeout(keysP, 800)
    if (keys === TIMED_OUT) { console.error('[coaches] stories timed out'); return new Set() }
    return new Set(rows.filter(r => ownsLiveStory(keys, r.ownerId)).map(r => r.slug))
  } catch (e) {
    console.error('[coaches] stories', e instanceof Error ? e.message : e)
    return new Set()
  }
}

/** null ⟵ خواندن نشد (صفحه حالتِ خطای خودش را نشان می‌دهد) */
export async function loadCoachCards(): Promise<CoachCardData[] | null> {
  const keysP = liveOwnerKeys() // reject نمی‌شود؛ رها شدنش (rows === null) بی‌خطر است
  const rows = await loadPublicProfiles<CoachProfile>('coach')
  if (!rows) return null
  const live = await storySlugs(keysP, rows.filter(r => !r.isDemo))
  return withProvince(toCoachCards(rows)).map(c => (live.has(c.slug) ? { ...c, hasStory: true } : c))
}
