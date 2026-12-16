/* ─────────────────────────────────────────────────────────────
   مختصات از متنی که مدیر می‌چسباند (دی ۱۴۰۵): «۳۵٫۷۰، ۵۱٫۴۱»، یا لینکِ کاملِ
   گوگل مپ، نشان، بلد و ویز. مدیر پشتِ میز است و «موقعیتِ فعلی» به کارش نمی‌آید؛
   جای کسب‌وکار را روی نقشه پیدا می‌کند و لینکش را می‌چسباند.

   لینکِ کوتاه (maps.app.goo.gl، nshn.ir، …) مختصات ندارد و بازکردنش از سرور
   یعنی درخواست به سرویسِ بیرونی؛ پس پیامِ روشن برمی‌گردد: «لینکِ کامل را بچسبانید».
   ───────────────────────────────────────────────────────────── */

export type CoordsResult =
  | { ok: true; lat: number; lng: number; outsideIran: boolean }
  | { ok: false; reason: 'empty' | 'short-link' | 'not-found' | 'out-of-range' }

const SHORT_HOSTS = /(?:^|\/\/)(?:maps\.app\.goo\.gl|goo\.gl|g\.co|nshn\.ir|balad\.ir\/p\/|waze\.com\/ul\/h)/i

const toLatinDigits = (s: string) => s
  .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[٫]/g, '.').replace(/[،٬]/g, ',')

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)'
/* ترتیب مهم است: الگوی صریح‌تر اول. هر الگو [عرض, طول] برمی‌گرداند */
const PATTERNS: RegExp[] = [
  new RegExp(`!3d${NUM}!4d${NUM}`),                                   // گوگل: نقطه‌ی خودِ مکان
  new RegExp(`[?&]latitude=${NUM}&longitude=${NUM}`),                  // بلد
  new RegExp(`[?&](?:q|query|ll|destination|daddr|center|sll)=${NUM}(?:,|%2C)\\s*${NUM}`, 'i'),
  new RegExp(`@${NUM},${NUM}`),                                        // گوگل: مرکزِ نقشه
  new RegExp(`/${NUM},${NUM}(?:[/?#]|$)`),                             // نشان: /destination/lat,lng
  new RegExp(`^\\s*${NUM}\\s*[,\\s]\\s*${NUM}\\s*$`),                 // «۳۵.۷، ۵۱.۴»
]

export function parseCoords(raw: string): CoordsResult {
  const s = toLatinDigits(String(raw ?? '')).trim()
  if (!s) return { ok: false, reason: 'empty' }
  for (const re of PATTERNS) {
    const m = s.match(re)
    if (!m) continue
    const lat = Number(m[1]), lng = Number(m[2])
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
      return { ok: false, reason: 'out-of-range' }
    }
    /* ایران تقریباً عرض ۲۵ تا ۴۰ و طول ۴۴ تا ۶۴؛ بیرونش احتمالاً جابه‌جاییِ عرض و طول است */
    const outsideIran = !(lat >= 24 && lat <= 40.5 && lng >= 43.5 && lng <= 63.5)
    return { ok: true, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, outsideIran }
  }
  return { ok: false, reason: SHORT_HOSTS.test(s) ? 'short-link' : 'not-found' }
}

export const COORDS_ERROR: Record<Exclude<CoordsResult, { ok: true }>['reason'], string> = {
  empty: '',
  'short-link': 'این لینک کوتاه است و مختصات ندارد؛ آن را در مرورگر باز کنید و لینک کامل نوار آدرس را بچسبانید',
  'not-found': 'مختصاتی در این متن پیدا نشد؛ لینک کامل نقشه یا دو عدد عرض و طول را بچسبانید',
  'out-of-range': 'این عددها مختصات معتبری نیستند',
}
