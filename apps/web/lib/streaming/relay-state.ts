import 'server-only'

/* ─────────────────────────────────────────────────────────────
   «رله همین حالا کدام کانال‌ها را پخش می‌کند؟» (آذرِ ۱۴۰۵)

   ── مشکلی که این را ساخت ──
   «زنده» در دیتابیس را فقط مرورگرِ باشگاه‌دار خاموش می‌کرد (onEnded در
   lib/live/browser-publish). اگر همان لحظه سایت در حالِ ری‌استارت بود، صفحه بسته
   شد یا گوشی قفل شد، کانال تا ۳ دقیقه (بی‌تصویر) یا ۱۲ ساعت «زنده» می‌ماند:
   صفحه‌ی اصلی و نوارِ بالا «زنده» نشان می‌دادند و «پخش» دوباره با «این کانال
   هم‌اکنون از دستگاه دیگری پخش می‌شود» رد می‌شد. مالک ۱۲ آذر از تستِ واقعی دید.

   رله حقیقت را می‌داند. روی همین سرور است و `/internal/sessions` فقط از
   127.0.0.1 در دسترس است (nginx فقط `/live-relay` را جلو می‌برد).

   ⚠️ null = «نمی‌دانیم» (رله روی این ماشین نیست — مثلاً لپ‌تاپِ توسعه — یا پاسخ
   نداد). در آن حالت هیچ پخشی بسته نمی‌شود؛ همان رفتارِ قبلی.
   ───────────────────────────────────────────────────────────── */

const INTERNAL = (process.env.RELAY_INTERNAL_URL || 'http://127.0.0.1:4100').replace(/\/$/, '')

export async function relayChannels(): Promise<Set<string> | null> {
  if (!process.env.LIVE_RELAY_URL) return null
  try {
    const r = await fetch(`${INTERNAL}/internal/sessions`, { cache: 'no-store', signal: AbortSignal.timeout(1500) })
    if (!r.ok) { warnOnce(`HTTP ${r.status}`); return null }
    const j = await r.json() as { channels?: unknown }
    return Array.isArray(j.channels) ? new Set(j.channels.map(String)) : null
  } catch (e) { warnOnce(e instanceof Error ? e.message : String(e)); return null }
}

/* رله‌ی ناپیدا یعنی این پاک‌سازی بی‌صدا کار نمی‌کند — یک‌بار در لاگ گفته شود */
let warned = false
function warnOnce(why: string) {
  if (warned) return
  warned = true
  console.warn('[streaming] relay internal sessions unreachable:', why)
}

/* ── کدام کانال از مرورگر (از راهِ رله) زنده شد ──
   کانالِ دستی ممکن است از OBS/دوربینِ سالن هم مستقیم به آروان برود؛ آن پخش هرگز در
   رله نیست و نباید به‌خاطرِ «رله ندارد» بسته شود. پس فقط کانالی که خودِ سایت برایش
   نشستِ مرورگر صادر کرده این‌جا علامت می‌خورد. در حافظه است: با ری‌استارتِ سایت پاک
   می‌شود و آن‌وقت تصمیم به سنجشِ تصویر (hasPicture) برمی‌گردد. */
const browserChannels = new Map<string, number>()

export function markBrowserSession(channelId: string): void { browserChannels.set(channelId, Date.now()) }
export function isBrowserChannel(channelId: string): boolean { return browserChannels.has(channelId) }
export function clearBrowserChannel(channelId: string): void { browserChannels.delete(channelId) }
