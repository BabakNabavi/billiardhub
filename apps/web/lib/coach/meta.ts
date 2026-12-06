/* ─────────────────────────────────────────────────────────────
   ثابت‌ها و توابعِ خالصِ مربی — بی localStorage و بی لودرِ استان/شهر.

   ── چرا جدا از coach-store ──
   coach-store برای بک‌فیلِ استان `lib/iran-geo` را می‌آورد (≈۱۸ کیلوبایت
   JSON). فهرستِ مربیان و صفحه‌های شهری فقط همین ثابت‌ها را لازم دارند و
   نباید آن داده را در باندلِ گوشیِ ضعیف بکشند (آذرِ ۱۴۰۵). coach-store همین‌ها
   را دوباره صادر می‌کند تا واردکننده‌های قدیمی دست نخورند.
   ───────────────────────────────────────────────────────────── */

export interface CoachGrade { key: string; label: string; year: string }

/* Coaching grades — ordered from the first (entry) certificate upward. */
/* ⚠️ `color` برای نردبانِ درجه‌ها (`GradeLadder`) است. بدونش رنگ از
   `dots` ساخته می‌شد و دو پله‌ی هم‌نقطه — «توجیهی» و «درجه ۳» —
   یک رنگ می‌گرفتند. همان نردبانِ معناییِ داور: هرچه بالاتر، گرم‌تر. */
export const GRADES: { key: string; label: string; dots: number; color: string }[] = [
  { key: 'orientation', label: 'توجیهی',                            dots: 1, color: '#64748b' },
  { key: 'd3',          label: 'درجه ۳',                            dots: 1, color: '#16A34A' },
  { key: 'd2',          label: 'درجه ۲',                            dots: 2, color: '#15803D' },
  { key: 'd1',          label: 'درجه ۱',                            dots: 2, color: '#C2410C' },
  { key: 'asiaC',       label: 'C آسیایی',                          dots: 3, color: '#B45309' },
  { key: 'asiaB',       label: 'B آسیایی',                          dots: 3, color: '#8F6531' },
  { key: 'asiaA',       label: 'A آسیایی',                          dots: 4, color: '#C7A66A' },
  { key: 'wpbsa1',      label: 'WPBSA Level 1',                     dots: 4, color: '#94A3B8' },
  { key: 'wpbsa2',      label: 'WPBSA Level 2 (1st4sport Certificate)', dots: 5, color: '#4F46E5' },
  { key: 'wpbsa3',      label: 'WPBSA Level 3 Advance Coach',       dots: 5, color: '#7C3AED' },
]

/* ⚠️ کارامبول (سه‌کوشن) آذرِ ۱۴۰۵ اضافه شد: سبکِ کارتش از قبل بود ولی مربیِ
   سه‌کوشن نمی‌توانست ثبت‌نام کند. CHECKِ رشته‌ی `coach_requests` هم باید
   همین کلید را بپذیرد (مهاجرتِ ۱۱۹) — کلیدِ تازه یعنی مهاجرتِ تازه. */
export const DISCIPLINES: { key: string; label: string; color: string }[] = [
  { key: 'snooker',  label: 'اسنوکر',       color: '#7C3AED' },
  { key: 'pocket',   label: 'پاکت بیلیارد', color: '#8F6531' },
  { key: 'highball', label: 'هی‌بال',       color: '#C2410C' },
  { key: 'carom',    label: 'کارامبول',     color: '#15803D' },
]

export function disciplineLabel(key: string): string {
  return DISCIPLINES.find(d => d.key === key)?.label ?? key
}

/* ── جنسیتِ مربی و سطحِ شاگرد ──
   برای فیلترهای فهرست («مربی خانم»، «آموزش به بانوان»، «مناسبِ مبتدی»).
   کلیدهای سطح همان کلیدهای فرمِ درخواست‌اند (lib/coach/request-options) تا
   «سطحِ شما» در درخواست و «سطح‌هایی که می‌پذیرم» در پروفایل یک زبان باشند. */
export const COACH_GENDERS = [
  { key: 'male', label: 'آقا' },
  { key: 'female', label: 'خانم' },
] as const
export type CoachGender = typeof COACH_GENDERS[number]['key']

/* Highest selected grade → the badge shown on the profile («درجه مربیگری»). */
export function badgeFromGrades(grades: CoachGrade[]): { label: string; dots: number } | null {
  let bestIdx = -1
  let best: CoachGrade | null = null
  for (const g of grades) {
    const idx = GRADES.findIndex(x => x.key === g.key)
    if (idx > bestIdx) { bestIdx = idx; best = g }
  }
  const meta = GRADES[bestIdx]
  return best && meta ? { label: best.label, dots: meta.dots } : null
}

/* Certifications list for the profile: «درجه ۲ آسیایی — ۱۳۹۸» style, highest first. */
export function certificationLines(grades: CoachGrade[]): string[] {
  return [...grades]
    .sort((a, b) => GRADES.findIndex(x => x.key === b.key) - GRADES.findIndex(x => x.key === a.key))
    /* ── چرا جداکننده‌های دوجهته ──
       برچسب درجه می‌تواند حرف لاتین داشته باشد («A آسیایی») و سال با
       ارقام فارسی نوشته می‌شود. در بند راست‌به‌چپ، الگوریتم دوجهته این
       دو را با هم قاطی می‌کرد و سال وسط خود برچسب می‌افتاد — کاربر
       «۱۴۰۳» را بین «آسیایی» و «A» می‌دید.

       U+2068/U+2069 (FSI/PDI) هر تکه را جدا می‌کنند: هیچ‌کدام روی
       ترتیب دیگری اثر نمی‌گذارد و خط‌تیره سر جایش بینشان می‌ماند.
       داخل خود رشته گذاشته شده‌اند تا هرجا این متن رندر شود درست
       بماند، نه فقط جایی که کامپوننت یادش باشد «isolate» بدهد. */
    .map(g => (g.year ? `⁨${g.label}⁩ — ⁨${g.year}⁩` : g.label))
}

/* ارقام فارسی/عربی ⟵ لاتین. `Number('۱۳۹۸')` برابرِ NaN است. */
const latinDigits = (s: string) =>
  s.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))

/** سالِ (شمسیِ) معتبر یا null — بازه‌ی منطقی، نه هر عددی */
function jYear(v: unknown): number | null {
  const n = Number(latinDigits(String(v ?? '').trim()))
  return Number.isInteger(n) && n >= 1300 && n <= 1500 ? n : null
}

/** «مربیگری از سالِ …»: سالی که خودِ مربی گفته، وگرنه قدیمی‌ترین سالِ درجه‌هایش.
 *  null یعنی هیچ سالِ واقعی‌ای ثبت نشده — عددِ ساختگی ساخته نمی‌شود. */
export function coachingSinceYear(p: { coachingSince?: unknown; grades?: { year?: unknown }[] | null }): number | null {
  const own = jYear(p.coachingSince)
  if (own) return own
  const years = (Array.isArray(p.grades) ? p.grades : []).map(g => jYear(g?.year)).filter((n): n is number => n !== null)
  return years.length ? Math.min(...years) : null
}
