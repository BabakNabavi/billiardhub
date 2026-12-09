/* ─────────────────────────────────────────────────────────────
   فیلترهای فهرستِ مربیان — منطقِ خالص (آذرِ ۱۴۰۵).

   استان، شهر، امتیاز، فقط تیک‌دار، جنسیتِ مربی، «آموزش به بانوان» و سطحِ
   شاگرد. فیلترِ قیمت عمداً نیست (تصمیمِ مالک): بعضی مربی‌ها قیمت را عمومی
   نمی‌کنند و فیلتر آن‌ها را بی‌دلیل بیرون می‌انداخت.

   ── گزینه‌های استان و شهر از خودِ مربی‌ها ──
   این فیلتر ورودیِ کاربر نیست (قاعده‌ی ۴ِ CLAUDE.md) و فهرستِ ۳۱ استان و
   ۱۱۰۰ شهر، بیشترش «نتیجه‌ای نیست» می‌ساخت و ۱۸ کیلوبایت داده‌ی جغرافیا را
   در باندلِ گوشی می‌کشید. فقط شهرهایی که واقعاً مربی دارند می‌آیند.
   ───────────────────────────────────────────────────────────── */

import type { CoachCardData } from './list-card'

export interface CoachFilters {
  discipline: string        // 'all' یا کلیدِ رشته
  province: string          // '' ⟵ همه
  city: string              // '' ⟵ همه
  minRating: number         // 0 ⟵ همه
  verifiedOnly: boolean
  gender: '' | 'male' | 'female'
  teachesWomen: boolean
  level: string             // '' ⟵ همه
}

export const EMPTY_FILTERS: CoachFilters = {
  discipline: 'all', province: '', city: '', minRating: 0,
  verifiedOnly: false, gender: '', teachesWomen: false, level: '',
}

export const RATING_STEPS = [
  { value: 0, label: 'همه' },
  { value: 4, label: '۴ به بالا' },
  { value: 4.5, label: '۴٫۵ به بالا' },
] as const

/** تعدادِ فیلترهای روشنِ پنل (رشته جداست — تبِ خودش را دارد) */
export function activeFilterCount(f: CoachFilters): number {
  return [f.province, f.city, f.minRating > 0, f.verifiedOnly, f.gender, f.teachesWomen, f.level].filter(Boolean).length
}

export function matchesFilters(c: CoachCardData, f: CoachFilters): boolean {
  if (f.discipline !== 'all' && !c.disciplines.includes(f.discipline)) return false
  /* چند شهری (آذرِ ۱۴۰۵): مربی در هر کدام از شهرها/استان‌هایش پیدا می‌شود */
  if (f.province && c.province !== f.province && !c.provinces.includes(f.province)) return false
  if (f.city && !c.cities.includes(f.city)) return false
  /* امتیاز بی‌نظر صفر است؛ فیلترِ امتیاز یعنی «دست‌کم یک نظر و میانگینِ بالا» */
  if (f.minRating > 0 && (c.ratingCount === 0 || c.ratingAvg < f.minRating)) return false
  if (f.verifiedOnly && !c.verified) return false
  if (f.gender && c.gender !== f.gender) return false
  /* مربیِ خانم به بانوان آموزش می‌دهد، حتی اگر تیکِ جدا نزده باشد */
  if (f.teachesWomen && !(c.teachesWomen || c.gender === 'female')) return false
  if (f.level && !c.levels.includes(f.level)) return false
  return true
}

const faSort = (a: string, b: string) => a.localeCompare(b, 'fa')

/** استان‌هایی که مربی دارند */
export function provinceOptions(cards: readonly CoachCardData[]): string[] {
  return [...new Set(cards.flatMap(c => [c.province, ...c.provinces]).filter(Boolean))].sort(faSort)
}

/** شهرهای (استانِ انتخاب‌شده‌ی) مربی‌ها — یکتا، چون نامِ شهر بینِ استان‌ها تکرار می‌شود */
export function cityOptions(cards: readonly CoachCardData[], province: string): string[] {
  const out = new Set<string>()
  for (const c of cards) c.cities.forEach((city, i) => {
    if (city && (!province || (c.provinces[i] || (i === 0 ? c.province : '')) === province)) out.add(city)
  })
  return [...out].sort(faSort)
}
