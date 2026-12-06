/* ─────────────────────────────────────────────────────────────
   اعتبارِ کارتِ مربیگری — «معتبر تا اسفند ۱۴۰۶» (آذرِ ۱۴۰۵، فازِ ۱-۶).

   کارتِ مربیگریِ فدراسیون تاریخ دارد و تمدید می‌شود؛ درجه‌ای که چند سال پیش
   گرفته شده و تمدید نشده، برای شاگرد همان اعتبار را ندارد.

   ── قاعده‌ی دیده‌شدن ──
   مقدار در `data.credentialValidUntil` (شمسی، `YYYY/MM` با رقمِ لاتین) است ولی
   فقط وقتی به بازدیدکننده می‌رسد که ادمین مدرک را تأیید کرده باشد
   (`license_verified`، lib/profiles/private-fields). هر تغییرِ تاریخ، شماره‌ی
   کارت یا تصویرِ مدرک آن تأیید را برمی‌دارد (lib/profiles/server) — پس «معتبر
   تا …»ِ روی پروفایل همیشه همانی است که ادمین روی خودِ کارت دیده.

   کارتِ منقضی روی صفحه‌ی عمومی چیزی نشان نمی‌دهد (نه برچسبِ «منقضی»): همان
   منطقِ نردبانِ درجه‌ها — مربی نباید با برچسبِ منفی جلوی شاگرد بایستد. خودِ
   مربی در پنلش یادآوری می‌بیند.

   ⚠️ نامِ کلید با `card` شروع نمی‌شود: private-fields هر کلیدی با آن پیشوند را
   خصوصی می‌داند و از صفحه‌ی عمومی برمی‌دارد.
   ───────────────────────────────────────────────────────────── */

import { J_MONTHS, toFaDigits, toJalali } from '../jalali'

const VALUE = /^(1[34]\d\d)\/(0[1-9]|1[0-2])$/

export interface YearMonth { y: number; m: number }

/** `'1406/12'` ⟵ {y: 1406, m: 12}؛ هر شکلِ دیگری null */
export function parseValidUntil(v: unknown): YearMonth | null {
  const m = typeof v === 'string' ? VALUE.exec(v.trim()) : null
  return m ? { y: Number(m[1]), m: Number(m[2]) } : null
}

export function formatValidUntil(y: number, m: number): string {
  return `${y}/${String(m).padStart(2, '0')}`
}

/** «اسفند ۱۴۰۶» */
export function validUntilLabel(v: unknown): string {
  const p = parseValidUntil(v)
  return p ? `${J_MONTHS[p.m - 1]} ${toFaDigits(p.y)}` : ''
}

/* یک‌بار ساخته می‌شود؛ ساختنِ Intl.DateTimeFormat در هر رندر روی گوشیِ ضعیف گران است */
const TEHRAN_DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'numeric', day: 'numeric' })

/** سال و ماهِ شمسیِ امروز به وقتِ تهران (سرور UTC است) */
export function jalaliNowTehran(now: Date = new Date()): YearMonth {
  const parts = TEHRAN_DATE.formatToParts(now)
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value)
  const [y, m] = toJalali(get('year'), get('month'), get('day'))
  return { y, m }
}

export type CredentialState = 'valid' | 'expiring' | 'expired'

/** «معتبر تا» یعنی تا پایانِ همان ماه. `expiring` ⟵ همین ماه یا ماهِ بعد تمام می‌شود */
export function credentialState(v: unknown, now: YearMonth = jalaliNowTehran()): CredentialState | null {
  const p = parseValidUntil(v)
  if (!p) return null
  const left = (p.y * 12 + p.m) - (now.y * 12 + now.m)
  return left < 0 ? 'expired' : left <= 1 ? 'expiring' : 'valid'
}

/** تاریخِ اعتبار، شماره یا تصویرِ کارت عوض شده؟ — اگر بله، سرور تأییدِ مدرک را برمی‌دارد
 *  (lib/profiles/server). `null` و رشته‌ی خالی یکی‌اند؛ شماره‌ای که این ذخیره نفرستاده
 *  (`undefined`، مثلِ ویرایشِ درجا) تغییر حساب نمی‌شود. */
export function coachCredentialChanged(
  existing: { data?: Record<string, unknown> | null; licenseNumber?: string | null },
  next: Record<string, unknown>,
  licenseNumber: string | null | undefined,
): boolean {
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const prev = existing.data ?? {}
  const certUrl = (d: Record<string, unknown>) => s((d.certificate as { url?: unknown } | null | undefined)?.url)
  if (s(prev.credentialValidUntil) !== s(next.credentialValidUntil)) return true
  if (certUrl(prev) !== certUrl(next)) return true
  return licenseNumber !== undefined && s(existing.licenseNumber) !== s(licenseNumber)
}

/** سال‌های انتخابی در فرم: پارسال تا شش سالِ بعد (کارتِ تازه‌تمدیدشده چند سال اعتبار دارد) */
export function validYearOptions(now: YearMonth = jalaliNowTehran()): number[] {
  return Array.from({ length: 8 }, (_, i) => now.y - 1 + i)
}
