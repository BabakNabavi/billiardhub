/* نامِ کسب‌وکار برای سنجشِ «صفحه‌ی تکراری» — منطقِ خالص (آزمون: scripts/test-business-growth.mjs) */

/* ── نام برای سنجشِ تکراری ──
   «باشگاه بیلیارد آرتین»، «بیلیارد آرتين» و «آرتین» یک باشگاه‌اند. حرف‌های
   عربی/فارسی یکی، نیم‌فاصله و فاصله و نشانه‌ها حذف، و واژه‌های عمومیِ صنف کنار
   می‌روند تا فقط هسته‌ی نام بماند. */
const GENERIC = /(باشگاه|بیلیارد|بیليارد|اسنوکر|فروشگاه|تجهیزات|مربی|استاد|club|billiard|snooker|shop|store|coach)/gi
export function normalizeName(raw: string): string {
  return String(raw ?? '').toLowerCase()
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/[أإآ]/g, 'ا')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(GENERIC, '')
    .replace(/[\s‌‍\-_.،,()«»"'0-9۰-۹]/g, '')
}

/** نامِ نمایشیِ پروفایل از دادهٔ jsonbِ هر نوع — فروشگاه title، بازیکن name، بقیه نام و نام خانوادگی */
export function displayNameOf(kind: string, d: Record<string, unknown>): string {
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  if (kind === 'seller') return s(d.title) || s(d.name)
  if (kind === 'player') return s(d.name) || `${s(d.firstNameFa)} ${s(d.lastNameFa)}`.trim()
  return `${s(d.firstNameFa)} ${s(d.lastNameFa)}`.trim() || s(d.name)
}
