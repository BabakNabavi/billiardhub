/* ─────────────────────────────────────────────────────────────
   Referee profile store (client-side prototype — localStorage).
   Shared by: /referees/dashboard (form), /admin/referees (review),
   and /referees/[id] (public profile, by slug).
   Mirrors coach-store, but the referee certificate is OPTIONAL (blue-tick only)
   (a referee can't submit without it) — so there is no «free» state.
   ───────────────────────────────────────────────────────────── */
import { provinceOfCity } from './iran-geo'

export interface RefereeGrade  { key: string; label: string; year: string }
/* ── عضویت آلبوم ──
   `album` نام آلبوم است، نه شناسه — و نام آلبوم‌ها جدا در
   `albums` اعلام می‌شود (پایین‌تر). آن نسخه‌ی خیلی قدیمی که
   `albums: {id, imageIds[]}` داشت فقط در حافظه‌ی مرورگر بود و
   می‌توانست به عکس حذف‌شده اشاره کند؛ با «نام روی رسانه + فهرست
   نام‌ها» نه آلبوم یتیم ممکن است نه آلبومی که مجبور باشد عکس کسی
   را بدزدد تا وجود داشته باشد. */
export interface RefereeMedia  { id: string; url: string; caption: string; album?: string }
/* `url` نشانی خود فایل است، نه محتوا — دلیلش در `coach-store` */
export interface RefereeVideo  { id: string; url?: string; thumbnail: string; title: string; duration: string; album?: string }

export interface RefereeProfile {
  slug: string
  firstNameFa: string; lastNameFa: string
  firstNameEn: string; lastNameEn: string
  province: string
  city: string
  disciplines: string[]                 // officiating disciplines (snooker/pocket/highball)
  shortBio: string
  fullBio: string
  grades: RefereeGrade[]                 // selected refereeing grades + year received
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
  gallery: RefereeMedia[]
  videos: RefereeVideo[]
  phone: string; whatsapp: string; instagram: string; telegram: string
  photo: string                          // profile photo (data URL) — shown as the avatar
  coverImage: string                     // background / cover photo (data URL)
  certificate: { name: string; url: string } | null   // optional; enables the blue-tick review
  status: 'pending' | 'approved' | 'rejected'
  verified: boolean                      // blue check (admin grants)
  submittedAt: string
  ownerId: string                        // کلید مالکیت = user.id (همیشه موجود؛ phone اختیاری است)
  ownerPhone: string                     // شماره‌ی مالک — فقط fallback رکوردهای قدیمی
}

/* Refereeing grades — ordered from the first (entry) certificate upward.
   Latin-labelled grades (ACBS / International) render via the .bh-latin class. */
export const GRADES: { key: string; label: string; dots: number; color: string; latin?: boolean }[] = [
  { key: 'orientation',   label: 'توجیهی',                             dots: 1, color: '#64748b' },
  { key: 'd3',            label: 'درجه ۳',                             dots: 1, color: '#16A34A' },
  { key: 'd2',            label: 'درجه ۲',                             dots: 2, color: '#16A34A' },
  { key: 'd1',            label: 'درجه ۱',                             dots: 3, color: '#C2410C' },
  /* ⚠️ «داور ملی» (`national`) از این فهرست برداشته شد. این تنها
     منبعِ درجه‌هاست، پس نه در فرمِ ثبت‌نام پیشنهاد می‌شود و نه در
     نمایش می‌آید. کلیدش عمدا دوباره استفاده نشود: پروفایل‌هایی که
     قبلا ثبتش کرده‌اند هنوز آن را در `grades` دارند و با برگشتنِ
     کلید، دوباره ظاهر می‌شوند. */
  { key: 'acbsSilver',    label: 'ACBS Silver Referee',                dots: 4, color: '#94A3B8', latin: true },
  { key: 'acbsGold',      label: 'ACBS Gold Referee',                  dots: 4, color: '#C7A66A', latin: true },
  { key: 'international', label: 'International Referee (WPBSA/IBSF)',  dots: 5, color: '#7C3AED', latin: true },
]

export const DISCIPLINES: { key: string; label: string; color: string }[] = [
  { key: 'snooker',  label: 'اسنوکر',       color: '#7C3AED' },
  { key: 'pocket',   label: 'پاکت بیلیارد', color: '#8F6531' },
  { key: 'highball', label: 'هی‌بال',       color: '#C2410C' },
]

const KEY = 'bh_referee_profiles'

export function getRefereeProfiles(): Record<string, RefereeProfile> {
  if (typeof window === 'undefined') return {}
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, RefereeProfile>
    for (const p of Object.values(all)) {
      if (!p.province && p.city) p.province = provinceOfCity(p.city)
      if (p.ownerId == null) p.ownerId = ''
    }
    return all
  } catch { return {} }
}

export function getRefereeProfile(slug: string): RefereeProfile | null {
  return getRefereeProfiles()[slug] ?? null
}

export function listRefereeProfiles(): RefereeProfile[] {
  return Object.values(getRefereeProfiles()).sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1))
}

export function saveRefereeProfile(p: RefereeProfile) {
  const all = getRefereeProfiles()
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

export function updateRefereeProfile(slug: string, patch: Partial<RefereeProfile>) {
  const all = getRefereeProfiles()
  const cur = all[slug]
  if (!cur) return
  all[slug] = { ...cur, ...patch }
  localStorage.setItem(KEY, JSON.stringify(all))
}

/* «پروفایل من» — مبنا user.id (همیشه موجود)؛ شماره fallback رکوردهای قدیمی است.
   بدون این، پروفایلی که با شماره‌ی خالی ذخیره شده بود دیگر پیدا نمی‌شد. */
export function findRefereeByOwner(
  owner: string | { id?: string; phone?: string } | null | undefined,
): RefereeProfile | null {
  if (!owner) return null
  const keys = (typeof owner === 'string' ? [owner] : [owner.id, owner.phone]).filter(Boolean) as string[]
  if (!keys.length) return null
  return listRefereeProfiles().find(p =>
    (p.ownerId && keys.includes(p.ownerId)) || (p.ownerPhone && keys.includes(p.ownerPhone)),
  ) ?? null
}

/* رکورد قدیمی بی‌صاحب (بدون ownerId و ownerPhone) — امن برای تصاحب کاربر فعلی. */
export function findUnclaimedReferee(): RefereeProfile | null {
  return listRefereeProfiles().find(p => !p.ownerId && !p.ownerPhone) ?? null
}

/* Highest selected grade → the badge shown on the profile («درجه داوری»). */
export function badgeFromGrades(grades: RefereeGrade[]): { label: string; dots: number; color: string } | null {
  let bestIdx = -1
  let best: RefereeGrade | null = null
  for (const g of grades) {
    const idx = GRADES.findIndex(x => x.key === g.key)
    if (idx > bestIdx) { bestIdx = idx; best = g }
  }
  const meta = GRADES[bestIdx]
  return best && meta ? { label: best.label, dots: meta.dots, color: meta.color } : null
}

/* Certifications list for the profile: «داور ملی — ۱۳۹۸» style, highest first. */
export function certificationLines(grades: RefereeGrade[]): string[] {
  return [...grades]
    /* ⚠️ کلیدی که `GRADES` نمی‌شناسد باید همین‌جا بیفتد. بدونِ این،
       درجه‌ی حذف‌شده‌ای که در پروفایل‌های قدیمی ذخیره مانده (مثل
       `national`) همچنان با برچسبِ ذخیره‌شده‌اش چاپ می‌شد — یعنی
       برداشتنش از `GRADES` فقط فرم را پاک می‌کرد، نه نمایش را.
       `findIndex` هم برای کلیدِ ناشناخته ۱- می‌دهد و ترتیب را به‌هم
       می‌ریخت. */
    .filter(g => GRADES.some(x => x.key === g.key))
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
    .map(g => (g.year ? `\u2068${g.label}\u2069 — \u2068${g.year}\u2069` : g.label))
}

export function disciplineLabel(key: string): string {
  return DISCIPLINES.find(d => d.key === key)?.label ?? key
}

export function isLatinGrade(key: string): boolean {
  return !!GRADES.find(g => g.key === key)?.latin
}
