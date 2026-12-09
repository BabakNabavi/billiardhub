/* ─────────────────────────────────────────────────────────────
   Coach profile store (client-side prototype — localStorage).
   Shared by: /dashboard/coach (form), /admin/coaches (review),
   and /coaches/[id] (public profile, by slug).
   ───────────────────────────────────────────────────────────── */
import { provinceOfCity } from './iran-geo'
import type { CoachGrade } from './coach/meta'
import type { CoachOffering, CoachPackage } from './coach/offerings'
import type { CityRef } from './coach/cities'

/* ثابت‌ها و توابعِ خالص در lib/coach/meta‌اند (بی لودرِ استان/شهر)؛ این‌جا فقط
   دوباره صادر می‌شوند تا واردکننده‌های قدیمی دست نخورند. */
export {
  GRADES, DISCIPLINES, COACH_GENDERS, badgeFromGrades, certificationLines, disciplineLabel, coachingSinceYear,
  type CoachGrade, type CoachGender,
} from './coach/meta'
/* ── عضویت آلبوم ──
   `album` نام آلبوم است، نه شناسه — و نام آلبوم‌ها جدا در
   `albums` اعلام می‌شود (پایین‌تر). آن نسخه‌ی خیلی قدیمی که
   `albums: {id, imageIds[]}` داشت فقط در حافظه‌ی مرورگر بود و
   می‌توانست به عکس حذف‌شده اشاره کند؛ با «نام روی رسانه + فهرست
   نام‌ها» نه آلبوم یتیم ممکن است نه آلبومی که مجبور باشد عکس کسی
   را بدزدد تا وجود داشته باشد. */
export interface CoachMedia  { id: string; url: string; caption: string; album?: string }
/* `url` نشانی خود فایل در Storage است، نه محتوا: پروفایل در
   localStorage هم می‌نشیند و ویدیوی درون‌خطی آن را می‌ترکاند.
   خالی‌بودنش یعنی ردیف قدیمی که فقط بندانگشتی داشت. */
export interface CoachVideo  { id: string; url?: string; thumbnail: string; title: string; duration: string; album?: string }

export interface CoachProfile {
  slug: string
  firstNameFa: string; lastNameFa: string
  firstNameEn: string; lastNameEn: string
  province: string
  city: string
  /** شهرهای دیگرِ محلِ تدریس، جز `city` (lib/coach/cities) */
  extraCities?: CityRef[]
  disciplines: string[]                 // discipline keys (snooker/pocket/highball/carom)
  /* ── برای فیلترهای فهرست (آذرِ ۱۴۰۵) ── همه اختیاری: پروفایل‌های قدیمی ندارندشان */
  gender?: 'male' | 'female' | ''
  teachesWomen?: boolean                // «آموزش به بانوان»
  studentLevels?: string[]              // کلیدهای REQUEST_LEVELS (beginner/intermediate/advanced)
  coachingSince?: string                // سالِ شمسیِ شروعِ مربیگری
  /** «معتبر تا»ِ کارتِ مربیگری، شمسی `YYYY/MM` — عمومی فقط پس از تأییدِ مدرک (lib/coach/credential) */
  credentialValidUntil?: string
  /** انواعِ دیگرِ کلاس و بسته‌ها، فقط نمایش (lib/coach/offerings) — جلسه‌ی خصوصی همان ستون‌های مبلغ و مدت است */
  offerings?: CoachOffering[]
  packages?: CoachPackage[]
  shortBio: string
  fullBio: string
  grades: CoachGrade[]                  // selected coaching grades + year received
  /* ── چرا نام آلبوم‌ها جدا هم ذخیره می‌شود ──
     ⚠️ اول فقط `media.album` بود و آلبوم از روی رسانه‌ها ساخته
     می‌شد. نتیجه‌اش دو ایراد بود که کاربر هر دو را دید: آلبوم خالی
     اصلا نمی‌توانست وجود داشته باشد، پس ساخت آلبوم مجبور بود یکی
     از عکس‌های موجود را داخلش بیندازد — «عکس تصاویر خودبه‌خود آمد
     داخلش». و چون آلبوم شیء مستقلی نبود، جایی نبود که رسانه‌ی تازه
     مستقیم داخلش برود.

     حالا نام‌ها این‌جا اعلام می‌شوند و عضویت همچنان روی خود رسانه
     است؛ پس آلبوم خالی ممکن است و آلبوم یتیم — که ایراد نسخه‌ی
     قدیمی بود — همچنان ناممکن. */
  albums?: string[]
  gallery: CoachMedia[]
  videos: CoachVideo[]
  phone: string; whatsapp: string; instagram: string; telegram: string
  photo: string                         // profile photo (data URL) — shown as the avatar
  coverImage: string                    // background / cover photo (data URL)
  certificate: { name: string; url: string } | null
  status: 'pending' | 'approved' | 'rejected'
  verified: boolean                     // blue check (admin grants — only with certificate)
  freeCoach: boolean                    // «مربی آزاد» (no certificate)
  submittedAt: string
  ownerId: string                       // کلید مالکیت = user.id (همیشه موجود؛ phone اختیاری است)
  ownerPhone: string                    // شماره‌ی مالک — فقط fallback رکوردهای قدیمی
}

const KEY = 'bh_coach_profiles'

export function getCoachProfiles(): Record<string, CoachProfile> {
  if (typeof window === 'undefined') return {}
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, CoachProfile>
    // پروفایل‌های قدیمی province/ownerId ندارند ⇒ بک‌فیل می‌شوند
    for (const p of Object.values(all)) {
      if (!p.province && p.city) p.province = provinceOfCity(p.city)
      if (p.ownerId == null) p.ownerId = ''
    }
    return all
  } catch { return {} }
}

export function getCoachProfile(slug: string): CoachProfile | null {
  return getCoachProfiles()[slug] ?? null
}

export function listCoachProfiles(): CoachProfile[] {
  return Object.values(getCoachProfiles()).sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1))
}

export function saveCoachProfile(p: CoachProfile) {
  const all = getCoachProfiles()
  // one profile per owner — drop older entries by the same owner under a different slug
  for (const k of Object.keys(all)) {
    if (k === p.slug) continue
    const o = all[k]
    if (!o) continue
    if ((p.ownerId && o.ownerId === p.ownerId) || (p.ownerPhone && o.ownerPhone === p.ownerPhone)) delete all[k]
  }
  all[p.slug] = p
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // storage quota exceeded — last resort: keep only this profile
    // (re-throws if even a single profile is too large, handled by the caller)
    localStorage.setItem(KEY, JSON.stringify({ [p.slug]: p }))
  }
}

export function updateCoachProfile(slug: string, patch: Partial<CoachProfile>) {
  const all = getCoachProfiles()
  const cur = all[slug]
  if (!cur) return
  all[slug] = { ...cur, ...patch }
  localStorage.setItem(KEY, JSON.stringify(all))
}

/* «پروفایل من» — مبنا user.id (همیشه موجود)؛ شماره fallback رکوردهای قدیمی است.
   بدون این، پروفایلی که با شماره‌ی خالی ذخیره شده بود دیگر پیدا نمی‌شد. */
export function findCoachByOwner(
  owner: string | { id?: string; phone?: string } | null | undefined,
): CoachProfile | null {
  if (!owner) return null
  const keys = (typeof owner === 'string' ? [owner] : [owner.id, owner.phone]).filter(Boolean) as string[]
  if (!keys.length) return null
  return listCoachProfiles().find(p =>
    (p.ownerId && keys.includes(p.ownerId)) || (p.ownerPhone && keys.includes(p.ownerPhone)),
  ) ?? null
}

/* رکورد قدیمی بی‌صاحب (بدون ownerId و ownerPhone) — امن برای تصاحب کاربر فعلی. */
export function findUnclaimedCoach(): CoachProfile | null {
  return listCoachProfiles().find(p => !p.ownerId && !p.ownerPhone) ?? null
}
