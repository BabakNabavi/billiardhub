/* ─────────────────────────────────────────────────────────────
   شهرهای محلِ تدریسِ مربی (آذرِ ۱۴۰۵، خواستِ مالک).

   بسیاری از مربی‌ها در چند شهر درس می‌دهند و فرم فقط یک شهر می‌گرفت.
   `city`/`province`ِ پروفایل همان شهرِ اصلی می‌ماند (فیلترها، نقشه‌ی سایت و
   داده‌ی قدیمی به آن تکیه دارند) و بقیه در `extraCities` می‌نشینند.

   نمایش: کارت و سربرگِ پروفایل فقط سه شهرِ اول؛ همه‌ی شهرها در بخشِ
   «درباره»ی صفحه‌ی مربی.
   ───────────────────────────────────────────────────────────── */

export type CityRef = { province: string; city: string }

/** سقفِ ذخیره — فقط سپرِ داده‌ی خراب، نه محدودیتِ واقعی برای مربی */
export const EXTRA_CITIES_MAX = 40
/** چند شهر روی کارت و سربرگ */
export const CARD_CITIES = 3

const s = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '')

/** شکلِ امن؛ تکراری‌ها و شهرِ اصلی حذف می‌شوند، ترتیبِ مربی حفظ می‌شود */
export function cleanExtraCities(raw: unknown, primaryCity = ''): CityRef[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>([primaryCity.trim()].filter(Boolean))
  const out: CityRef[] = []
  for (const x of raw) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const city = typeof x === 'string' ? s(x) : s(o.city)
    if (!city || seen.has(city)) continue
    seen.add(city)
    out.push({ province: typeof x === 'string' ? '' : s(o.province), city })
    if (out.length >= EXTRA_CITIES_MAX) break
  }
  return out
}

/** همه‌ی شهرها، اصلی اول */
export function allCities(primaryCity: string, extra: unknown): string[] {
  const p = primaryCity.trim()
  return [...(p ? [p] : []), ...cleanExtraCities(extra, p).map(c => c.city)]
}

/** «تهران، شیراز، مشهد» — سه شهرِ اول */
export const cardCitiesLabel = (cities: readonly string[]) => cities.slice(0, CARD_CITIES).join('، ')
