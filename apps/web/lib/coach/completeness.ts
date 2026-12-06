/* ─────────────────────────────────────────────────────────────
   امتیازِ کامل‌بودنِ پروفایلِ مربی (آذرِ ۱۴۰۵، فازِ ۲-۸) — محاسبه‌ی خالص.

   الگو «امتیاز پروفایل»ِ Preply است: عکس، ویدیوی معرفی و معرفیِ نوشته بیشترین
   وزن را دارند. فقط چیزهایی شمرده می‌شوند که (۱) اختیاری‌اند — فیلدِ اجباری
   (نام، شهر، رشته، جنسیت) در هر پروفایلِ ثبت‌شده پر است و فقط عدد را باد
   می‌کرد — (۲) شاگرد واقعاً می‌بیندشان یا با آن‌ها فیلتر می‌کند، و (۳) راهِ
   انجامشان همین حالا در سایت هست.

   ── عمداً بیرون ──
   • مدرک: «مربی آزاد» انتخابی صریح است (پنل و نردبانِ درجه‌ها همین را
     می‌گویند)؛ امتیاز نباید او را «ناقص» بنامد. بخشِ ۶ و هشدارِ ثبت خودشان
     مدرک را می‌خواهند.
   • مبلغ جلسه: خالی یعنی «توافقی» — تصمیمِ مالک، نه جای خالی.
   • راه ارتباطی: درخواست از فرمِ سایت می‌آید.
   • بیو کوتاه: هیچ شاگردی نمی‌بیندش — کارتِ فهرست بیو ندارد و پروفایل فقط
     وقتی سراغش می‌رود که «معرفی کامل» (اجباری) خالی باشد.

   ⚠️ ورودی از jsonbِ سرور است و `safeRemote`ِ پنل شیء را به‌جای آرایه هم
   می‌پذیرد؛ هر آرایه با `Array.isArray` خوانده می‌شود تا کارت پنل را نخواباند.

   وزن‌ها جمعاً ۱۰۰ است (آزمون: scripts/test-coach-completeness.mjs).
   ───────────────────────────────────────────────────────────── */

/** کجا درستش کند: یکی از بخش‌های فرمِ پنل، یا رسانه‌ی صفحه‌ی پروفایل */
export type CompletenessPlace = 'photos' | 'about' | 'grades' | 'classes' | 'media'

export interface CompletenessItem {
  key: 'photo' | 'video' | 'fullBio' | 'experience' | 'gallery' | 'levels' | 'cover'
  label: string
  weight: number
  done: boolean
  place: CompletenessPlace
  /** پیشرفتِ موردِ شمارشی (نویسه‌ی معرفی، عکسِ گالری) — «۱۲۰ از ۲۰۰» */
  progress?: { have: number; need: number }
}

export interface CompletenessInput {
  photo?: unknown
  coverImage?: unknown
  fullBio?: unknown
  grades?: unknown
  coachingSince?: unknown
  studentLevels?: unknown
  gallery?: unknown
  videos?: unknown
}

/** «معرفی کامل» از این طول به بالا — حدودِ پنج سطر روی گوشی */
export const FULL_BIO_MIN = 200
export const GALLERY_MIN = 3

const filled = (s: unknown) => typeof s === 'string' && s.trim() !== ''
/* نویسه، نه واحدِ UTF-16 — حرفِ فارسی یکی است ولی شکلک دوتا */
export const bioChars = (s: unknown) => (typeof s === 'string' ? [...s.trim()].length : 0)
const count = (xs: unknown) => (Array.isArray(xs) ? xs.length : 0)
/* ردیفِ قدیمی فقط بندانگشتی داشت و نشانیِ فایل نه — آن رسانه پخش نمی‌شود */
const withUrl = (xs: unknown) =>
  Array.isArray(xs) ? xs.filter(x => filled((x as { url?: unknown } | null)?.url)).length : 0

export function coachCompleteness(p: CompletenessInput): { score: number; items: CompletenessItem[] } {
  const bio = bioChars(p.fullBio)
  const pics = withUrl(p.gallery)
  const items: CompletenessItem[] = [
    { key: 'photo', label: 'عکس پروفایل', weight: 20, done: filled(p.photo), place: 'photos' },
    { key: 'video', label: 'ویدیوی معرفی', weight: 20, done: withUrl(p.videos) > 0, place: 'media' },
    {
      key: 'fullBio', label: `معرفی کامل، دست‌کم ${FULL_BIO_MIN} نویسه`, weight: 25, place: 'about',
      done: bio >= FULL_BIO_MIN, progress: { have: Math.min(bio, FULL_BIO_MIN), need: FULL_BIO_MIN },
    },
    {
      key: 'experience', label: 'درجه مربیگری یا سال شروع', weight: 10, place: 'grades',
      done: count(p.grades) > 0 || filled(p.coachingSince),
    },
    {
      key: 'gallery', label: 'دست‌کم سه عکس در گالری', weight: 10, place: 'media',
      done: pics >= GALLERY_MIN, progress: { have: Math.min(pics, GALLERY_MIN), need: GALLERY_MIN },
    },
    { key: 'levels', label: 'سطح شاگردانی که می‌پذیرید', weight: 10, done: count(p.studentLevels) > 0, place: 'classes' },
    { key: 'cover', label: 'عکس کاور', weight: 5, done: filled(p.coverImage), place: 'photos' },
  ]
  return { score: items.reduce((s, i) => s + (i.done ? i.weight : 0), 0), items }
}
