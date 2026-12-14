/* ─────────────────────────────────────────────────────────────
   رویدادهای آماریِ صفحه‌ی کسب‌وکار (آذرِ ۱۴۰۵) — منطقِ خالص، مشترکِ مرورگر و سرور.
   جدول و تابع در مهاجرتِ ۱۲۲ (business_events_daily) است.
   ───────────────────────────────────────────────────────────── */

export const BIZ_KINDS = ['club', 'coach', 'seller'] as const
export type BizKind = (typeof BIZ_KINDS)[number]

export const BIZ_EVENTS = ['view', 'call', 'map', 'social', 'website'] as const
export type BizEvent = (typeof BIZ_EVENTS)[number]

export const BIZ_EVENT_LABEL: Record<BizEvent, string> = {
  view: 'بازدید', call: 'کلیک تماس', map: 'کلیک نقشه و مسیریابی', social: 'کلیک شبکه‌ی اجتماعی', website: 'کلیک وب‌سایت',
}

const MAP_HOSTS = /(^|\.)(google\.[a-z.]+|goo\.gl|neshan\.org|balad\.ir|waze\.com|openstreetmap\.org)$/i
const SOCIAL_HOSTS = /(^|\.)(instagram\.com|wa\.me|whatsapp\.com|t\.me|telegram\.me|eitaa\.com|rubika\.ir|ble\.ir|aparat\.com|youtube\.com|linkedin\.com|x\.com|twitter\.com)$/i

/** لینکِ کلیک‌شده چه رویدادی است؛ null یعنی شمرده نمی‌شود (لینکِ داخلی و …) */
export function classifyHref(href: string, siteHost: string): BizEvent | null {
  const h = href.trim()
  if (/^tel:/i.test(h) || /^sms:/i.test(h)) return 'call'
  if (/^geo:/i.test(h)) return 'map'
  let u: URL
  try { u = new URL(h) } catch { return null }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  const host = u.hostname.toLowerCase()
  if (host === siteHost.toLowerCase() || host.endsWith('.' + siteHost.toLowerCase())) return null
  if (MAP_HOSTS.test(host) && (host.startsWith('maps.') || /\/maps/.test(u.pathname) || !/google\./.test(host))) return 'map'
  if (SOCIAL_HOSTS.test(host)) return 'social'
  return 'website'
}

/* ربات‌های شناخته‌شده — بیشترشان JS اجرا نمی‌کنند، این‌جا تورِ دوم است */
export const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|whatsapp|telegram|curl|wget|python|httpclient|monitor/i
