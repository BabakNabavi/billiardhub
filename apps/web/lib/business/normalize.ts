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
