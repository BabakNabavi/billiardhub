/* ─────────────────────────────────────────────────────────────
   موضوع‌های تیکتِ «تماس با ما» — منبعِ واحد برای فرم (کلاینت) و
   /api/contact (سرور).

   ⚠️ پیش‌تر دو فهرستِ جدا بود و فرم «مشاوره» را نشان می‌داد که سرور
   نمی‌پذیرفت: کاربر کلِ فرم را پر می‌کرد و «موضوع نامعتبر است» می‌گرفت.

   این فایل هیچ import ندارد تا هم در کامپوننتِ کلاینت و هم در Route
   Handler بی‌خطر باشد (verification-lock از next/server می‌خواند).
   ───────────────────────────────────────────────────────────── */

/** موضوعِ تیکتی که پیامِ قفلِ کد پستی/اطلاعات بانکی به آن می‌فرستد */
export const LOCK_SUBJECTS = {
  postal: 'درخواست تغییر کد پستی',
  bank: 'درخواست ویرایش اطلاعات بانکی',
} as const

/** اسپانسری و رسانه — کارت‌های «همکاری با ما» در درباره ما و تماس با ما (آذرِ ۱۴۰۵) */
export const PARTNER_SUBJECT = 'اسپانسری و حمایت'
export const PRESS_SUBJECT = 'رسانه و مطبوعات'
export const COOP_SUBJECT = 'همکاری'

/** رویدادی که کارت‌های «تماس به تفکیکِ نیاز» با آن موضوعِ فرم را عوض می‌کنند */
export const CONTACT_SUBJECT_EVENT = 'bh:contact-subject'

/** نشانیِ فرمِ تماس با موضوعِ از پیش انتخاب‌شده — شیءِ href تا فاصله و حروفِ فارسی رمز شوند */
export const contactHref = (subject: string) => ({ pathname: '/contact', query: { subject }, hash: 'form' })

/* «تبلیغات» این‌جا نیست — فرمِ خودش را در /advertise دارد.
   دو موضوعِ قفل پیش از «سایر» می‌آیند تا کاربرِ قفل‌شده زود پیدایشان کند. */
export const CONTACT_SUBJECTS = [
  'پشتیبانی', COOP_SUBJECT, PARTNER_SUBJECT, PRESS_SUBJECT, 'پیشنهاد و انتقاد',
  LOCK_SUBJECTS.postal, LOCK_SUBJECTS.bank,
  'سایر',
] as const

export type ContactSubject = (typeof CONTACT_SUBJECTS)[number]

export const isContactSubject = (s: string): s is ContactSubject =>
  (CONTACT_SUBJECTS as readonly string[]).includes(s)
