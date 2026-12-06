/* ─────────────────────────────────────────────────────────────
   گزینه‌های درخواستِ کلاس یا مشاوره از مربی — یک منبع برای فرمِ شاگرد،
   API و صندوقِ مربی (آذرِ ۱۴۰۵).

   ⚠️ کلیدها همان مقدارهای CHECKِ مهاجرتِ ۱۱۸ و ۱۱۹ (coach_requests) هستند؛
   افزودنِ گزینه یعنی مهاجرتِ تازه هم.
   ⚠️ رشته‌ها این‌جا نیستند: منبعشان DISCIPLINES در lib/coach-store است و
   آن فایل لودرِ استان/شهر را هم می‌آورد — فرمِ کلاینت نباید آن را در باندل
   بکشد. برچسبِ رشته از سرور به فرم و به `requestTitle` داده می‌شود.
   ───────────────────────────────────────────────────────────── */

export const REQUEST_KINDS = [
  { key: 'class', label: 'کلاس خصوصی' },
  { key: 'consult', label: 'مشاوره' },
] as const

export const REQUEST_LEVELS = [
  { key: 'beginner', label: 'مبتدی' },
  { key: 'intermediate', label: 'متوسط' },
  { key: 'advanced', label: 'حرفه‌ای' },
] as const

/* ⚠️ فقط برای نمایشِ ردیف‌های پیش از آذرِ ۱۴۰۵ — فرمِ تازه روز و ساعت می‌پرسد (پایین) */
export const REQUEST_TIMES = [
  { key: 'morning', label: 'صبح' },
  { key: 'afternoon', label: 'بعدازظهر' },
  { key: 'evening', label: 'شب' },
  { key: 'weekend', label: 'آخر هفته' },
] as const

/* ── روز و ساعتِ پیشنهادیِ شاگرد (آذرِ ۱۴۰۵، مهاجرتِ ۱۱۹) ──
   شاگرد زمان *تعیین* نمی‌کند (تصمیمِ مالک)؛ روزهای آزادش و یک بازه‌ی ساعت را
   پیشنهاد می‌دهد («شنبه و دوشنبه، ۱۷ تا ۲۰») و مربی تصمیم می‌گیرد.
   ترتیبِ هفته‌ی ایرانی، از شنبه. کلیدها همان CHECKِ مهاجرت‌اند. */
export const REQUEST_DAYS = [
  { key: 'sat', label: 'شنبه' },
  { key: 'sun', label: 'یکشنبه' },
  { key: 'mon', label: 'دوشنبه' },
  { key: 'tue', label: 'سه‌شنبه' },
  { key: 'wed', label: 'چهارشنبه' },
  { key: 'thu', label: 'پنجشنبه' },
  { key: 'fri', label: 'جمعه' },
] as const

/** بازه‌ی ساعتِ مجاز — همان CHECKِ مهاجرت (۶ صبح تا ۱۲ شب) */
export const REQUEST_HOUR_MIN = 6
export const REQUEST_HOUR_MAX = 24

export type RequestKind = typeof REQUEST_KINDS[number]['key']
export type RequestLevel = typeof REQUEST_LEVELS[number]['key']
export type RequestTime = typeof REQUEST_TIMES[number]['key']
export type RequestDay = typeof REQUEST_DAYS[number]['key']

/** همان کلیدهای مهاجرت — مرزِ API با این‌ها اعتبارسنجی می‌کند */
export const REQUEST_KIND_KEYS = REQUEST_KINDS.map(k => k.key) as [RequestKind, ...RequestKind[]]
export const REQUEST_LEVEL_KEYS = REQUEST_LEVELS.map(k => k.key) as [RequestLevel, ...RequestLevel[]]
export const REQUEST_TIME_KEYS = REQUEST_TIMES.map(k => k.key) as [RequestTime, ...RequestTime[]]
export const REQUEST_DAY_KEYS = REQUEST_DAYS.map(k => k.key) as [RequestDay, ...RequestDay[]]

/** سقفِ پیامِ شاگرد — همان CHECKِ مهاجرت */
export const REQUEST_MESSAGE_MAX = 300

const labelOf = (list: readonly { key: string; label: string }[], key: string) =>
  list.find(x => x.key === key)?.label ?? ''

export const kindLabel = (k: string) => labelOf(REQUEST_KINDS, k)
export const levelLabel = (k: string) => labelOf(REQUEST_LEVELS, k)
export const timeLabel = (k: string) => labelOf(REQUEST_TIMES, k)
export const dayLabel = (k: string) => labelOf(REQUEST_DAYS, k)

const faDigits = (n: number) => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d] ?? d)

/** «شنبه، دوشنبه · ساعت ۱۷ تا ۲۰» — خلاصه‌ی پیشنهادِ شاگرد برای صندوقِ مربی و «درخواست‌های من».
 *  ردیفِ قدیمی (فقط صبح/عصر/…) با همان برچسب‌های قبلی. خالی ⟵ رشته‌ی خالی. */
export function scheduleText(r: { days?: readonly string[] | null; hourFrom?: number | null; hourTo?: number | null; availability?: readonly string[] | null }): string {
  /* ترتیبِ هفته، نه ترتیبِ کلیک */
  const days = REQUEST_DAYS.filter(d => r.days?.includes(d.key)).map(d => d.label)
  const hours = r.hourFrom != null && r.hourTo != null ? `ساعت ${faDigits(r.hourFrom)} تا ${faDigits(r.hourTo)}` : ''
  const legacy = (r.availability ?? []).map(timeLabel).filter(Boolean)
  return [days.join('، '), hours, legacy.join('، ')].filter(Boolean).join(' · ')
}

/** «کلاس خصوصی اسنوکر» — عنوانِ درخواست در پیامک و صندوقِ مربی.
 *  ⚠️ متغیرِ `{1}`ِ پیامکِ coach_request همین است؛ مقدارهای ممکنش (۲ نوع × ۳ رشته
 *  یا بی‌رشته) در docs/sms-patterns.md برای ملی‌پیامک فهرست شده‌اند. */
export function requestTitle(kind: string, disciplineLabel: string): string {
  return [kindLabel(kind) || 'درخواست', disciplineLabel].filter(Boolean).join(' ')
}
