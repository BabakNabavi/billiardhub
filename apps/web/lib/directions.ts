/* ─────────────────────────────────────────────────────────────
   لینکِ مسیریابی در چهار اپ: گوگل مپ، نشان، بلد، ویز (آذرِ ۱۴۰۵، خواستِ مالک).
   پیش‌تر دکمه‌ی «مسیریابی» مستقیم به گوگل می‌رفت؛ کاربرِ ایرانی بیشتر نشان و بلد دارد.

   قالب‌ها در مرورگر آزموده شده‌اند (۱۸ آذرِ ۱۴۰۵):
   • نشان:  /maps/routing/car/destination/{lat},{lng} ⟵ پنلِ مسیریابی با مقصدِ پرشده
             /maps/search/{متن} ⟵ جست‌وجوی نشانی
   • بلد:   /location?latitude=…&longitude=…&zoom=… ⟵ نقطه‌ی انتخاب‌شده روی نقشه.
             جست‌وجوی متنی با لینک کار نکرد، پس بلد فقط وقتی مختصات هست.
   • ویز و گوگل: قالبِ مستندِ خودشان (waze.com/ul، maps/dir/?api=1).
   ───────────────────────────────────────────────────────────── */

export type DirectionsApp = 'google' | 'neshan' | 'balad' | 'waze'

export type DirectionsTarget = { lat?: number | null; lng?: number | null; address?: string | null }

export const DIRECTIONS_LABEL: Record<DirectionsApp, string> = {
  google: 'گوگل مپ',
  neshan: 'نشان',
  balad: 'بلد',
  waze: 'ویز (Waze)',
}

const okCoord = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n !== 0

/** مختصاتِ معتبر، یا null */
export function coordsOf(t: DirectionsTarget): { lat: number; lng: number } | null {
  return okCoord(t.lat) && okCoord(t.lng) && Math.abs(t.lat) <= 90 && Math.abs(t.lng) <= 180
    ? { lat: t.lat, lng: t.lng } : null
}

/** لینکِ هر اپ؛ اپی که برای این مقصد لینکِ درستی ندارد حذف می‌شود */
export function directionsLinks(t: DirectionsTarget): { app: DirectionsApp; href: string }[] {
  const c = coordsOf(t)
  const addr = (t.address ?? '').trim()
  if (c) {
    const ll = `${c.lat},${c.lng}`
    return [
      { app: 'google', href: `https://www.google.com/maps/dir/?api=1&destination=${ll}` },
      { app: 'neshan', href: `https://neshan.org/maps/routing/car/destination/${ll}` },
      { app: 'balad', href: `https://balad.ir/location?latitude=${c.lat}&longitude=${c.lng}&zoom=17` },
      { app: 'waze', href: `https://waze.com/ul?ll=${ll}&navigate=yes` },
    ]
  }
  if (!addr) return []
  const q = encodeURIComponent(addr)
  return [
    { app: 'google', href: `https://www.google.com/maps/dir/?api=1&destination=${q}` },
    { app: 'neshan', href: `https://neshan.org/maps/search/${q}` },
    { app: 'waze', href: `https://waze.com/ul?q=${q}&navigate=yes` },
  ]
}
