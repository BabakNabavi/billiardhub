/* ─────────────────────────────────────────────────────────────
   پیوندِ ویرایشِ پروفایلِ هر نقش — یک منبع برای منوی کاربر (دسکتاپ و موبایل)
   و دکمه‌ی «ویرایش پروفایل» روی صفحه‌ی عمومیِ صاحبِ پروفایل (آذرِ ۱۴۰۵).

   پیش‌تر منو فقط «ویرایش پروفایل» داشت که به حسابِ کاربری (/profile/me) می‌رفت؛
   مربی آن را می‌زد و پروفایلِ مربیگری‌اش را پیدا نمی‌کرد.
   ───────────────────────────────────────────────────────────── */

/** `short` = برچسب داخلِ زیرمنوی «ویرایش پروفایل» (عنوانِ گروه «ویرایش» را تکرار نمی‌کند) */
export type ProfileEditLink = { role: string; href: string; label: string; short: string }

/** ترتیب همان ترتیبِ کارت‌های نقشِ داشبورد است */
export const PROFILE_EDIT_LINKS: readonly ProfileEditLink[] = [
  { role: 'club_owner', href: '/dashboard/club', label: 'مدیریت باشگاه', short: 'باشگاه' },
  { role: 'player', href: '/dashboard/player', label: 'ویرایش پروفایل بازیکن', short: 'پروفایل بازیکن' },
  { role: 'coach', href: '/dashboard/coach', label: 'ویرایش پروفایل مربی', short: 'پروفایل مربی' },
  { role: 'referee', href: '/referees/dashboard', label: 'ویرایش پروفایل داور', short: 'پروفایل داور' },
  { role: 'seller', href: '/dashboard/seller', label: 'ویرایش فروشگاه', short: 'فروشگاه' },
  { role: 'technician', href: '/dashboard/technician', label: 'ویرایش پروفایل خدمات فنی', short: 'پروفایل خدمات فنی' },
  { role: 'manufacturer', href: '/dashboard/manufacturer', label: 'ویرایش پروفایل تولیدکننده', short: 'پروفایل تولیدکننده' },
]

/** پیوندهای ویرایشِ نقش‌های کاربر */
export function profileEditLinks(roles: readonly (string | undefined | null)[]): ProfileEditLink[] {
  const set = new Set(roles.filter(Boolean))
  return PROFILE_EDIT_LINKS.filter(l => set.has(l.role))
}

/** نشانیِ پنلِ یک نقش */
export const editHrefOf = (role: string) => PROFILE_EDIT_LINKS.find(l => l.role === role)?.href ?? '/dashboard'

/** برچسبِ فارسیِ نقش — منوی موبایل نامِ انگلیسیِ نقش را نشان می‌داد */
export const ROLE_LABEL: Record<string, string> = {
  admin: 'ادمین سیستم', user: 'کاربر', player: 'بازیکن رنکینگی', coach: 'مربی', referee: 'داور',
  club_owner: 'باشگاه‌دار', seller: 'فروشنده', manufacturer: 'تولیدکننده', installer: 'متخصص نصب',
  technician: 'خدمات فنی',
}
