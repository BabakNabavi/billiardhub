/* ─────────────────────────────────────────────────────────────
   صفحه‌های شهریِ «مربی بیلیارد در {شهر}» — قاعده‌ی مشترک (آذرِ ۱۴۰۵).

   جست‌وجوی محلی («مربی اسنوکر تهران») بیشترِ جست‌وجوی مربی است و صفحه‌ی
   فهرستِ /coaches برای هر شهر جوابی جدا نداشت. هر شهری که دست‌کم یک مربیِ
   تأییدشده دارد، صفحه‌ی خودش را می‌گیرد؛ شهرِ بی‌مربی ۴۰۴ است، نه صفحه‌ی خالی
   (صفحه‌ی خالیِ ایندکس‌شده به اعتبارِ کلِ سایت می‌زند).

   نامِ شهر همان مقداری است که ProvinceCitySelect در پروفایل نوشته؛ نامِ
   تکراری بینِ استان‌ها (مثلاً فیروزآباد) یک صفحه است، با استانِ هر مربی روی کارت.
   ───────────────────────────────────────────────────────────── */

import type { CoachCardData } from './list-card'

export const coachCityPath = (city: string) => `/coaches/city/${encodeURIComponent(city)}`

/** مربی‌ای که در صفحه‌ی شهریِ این شهر می‌آید */
export const teachesIn = (c: CoachCardData, city: string) => c.cities.includes(city)

/** مربی‌ای که در صفحه‌ی شهری می‌آید — پروفایلِ نمایشی نه (نقشه‌ی سایت هم `not is_demo` است) */
export const cityPageCard = (c: CoachCardData) => !c.isDemo && !!c.city

/** شهرهایی که مربیِ واقعی دارند، با شمار — پرمربی‌ها اول */
export function citiesWithCoaches(cards: readonly CoachCardData[]): { city: string; count: number }[] {
  const m = new Map<string, number>()
  /* هر شهرِ تدریسِ مربی (چند شهری، آذرِ ۱۴۰۵) */
  for (const c of cards) if (cityPageCard(c)) for (const city of new Set(c.cities)) m.set(city, (m.get(city) ?? 0) + 1)
  return [...m.entries()]
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'fa'))
}

/** پارامترِ مسیر ⟵ نامِ شهر. نامِ فارسی گاهی دو بار کدگذاری می‌رسد. */
export function decodeCityParam(raw: string): string {
  let s = raw
  for (let i = 0; i < 2; i++) {
    try { const d = decodeURIComponent(s); if (d === s) break; s = d } catch { break }
  }
  return s.trim().slice(0, 60)
}
