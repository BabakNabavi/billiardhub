import {
  User, BarChart3, GraduationCap, Scale, Wrench, ShoppingBag, Factory, Store, type LucideIcon,
} from 'lucide-react'

/* ─────────────────────────────────────────────────────────────
   متادیتای نقش‌ها برای صفحه‌ی «مدیریت نقش‌ها» (کارت‌ها، مرحله‌ی مدرک، بورد).
   از `app/profile/role/page.tsx` بیرون آمد تا کارت و بورد از یک منبع بخوانند.
   ───────────────────────────────────────────────────────────── */

export type RoleValue =
  | 'user' | 'player' | 'coach' | 'referee'
  | 'technician' | 'seller' | 'manufacturer' | 'club_owner'

export interface RoleMeta {
  value: RoleValue
  label: string
  icon: string          // tabler webfont class (مرحله‌ی مدرک و چیپ‌ها)
  /* ⚠️ `LucideIcon` نه `ElementType`: بعد از افزودن react-three-fiber، فضای‌نامِ
     سراسریِ JSX با عناصرِ three گسترش می‌یابد و `ElementType` عام آن‌قدر پهن
     می‌شود که پراپ‌هایش به `never` می‌رسند. */
  Icon: LucideIcon      // کارت‌های نقش
  color: string
  description: string
  requiresDoc: boolean
  docHint: string
}

export const ROLES: RoleMeta[] = [
  { value: 'user',         label: 'کاربر عادی',     icon: 'ti-user',             Icon: User,          color: '#64748b', description: 'مشاهده و رزرو میز',        requiresDoc: false, docHint: '' },
  { value: 'player',       label: 'بازیکن رنکینگی', icon: 'ti-chart-bar',        Icon: BarChart3,     color: '#C7A66A', description: 'رنکینگ ملی بیلیارد',        requiresDoc: true,  docHint: 'کارت عضویت فدراسیون یا گواهی رتبه‌بندی ملی' },
  { value: 'coach',        label: 'مربی',            icon: 'ti-school',           Icon: GraduationCap, color: '#a78bfa', description: 'تدریس و آموزش بیلیارد',     requiresDoc: true,  docHint: 'مدرک مربیگری فدراسیون' },
  { value: 'referee',      label: 'داور',            icon: 'ti-scale',            Icon: Scale,         color: '#f59e0b', description: 'داوری مسابقات رسمی',        requiresDoc: true,  docHint: 'کارت داوری فدراسیون' },
  { value: 'technician',   label: 'خدمات فنی',       icon: 'ti-tool',             Icon: Wrench,        color: '#06b6d4', description: 'تعمیر و نگهداری تجهیزات',  requiresDoc: false, docHint: '' },
  { value: 'seller',       label: 'فروشنده',         icon: 'ti-shopping-bag',     Icon: ShoppingBag,   color: '#f97316', description: 'فروش تجهیزات بیلیارد',      requiresDoc: true,  docHint: 'جواز کسب یا صفحه فروشگاه رسمی' },
  { value: 'manufacturer', label: 'تولیدکننده',      icon: 'ti-building-factory', Icon: Factory,       color: '#ef4444', description: 'تولید تجهیزات بیلیارد',     requiresDoc: true,  docHint: 'جواز تولید یا گواهی ثبت برند' },
  { value: 'club_owner',   label: 'باشگاه‌دار',      icon: 'ti-building-store',   Icon: Store,         color: '#3b82f6', description: 'مدیریت باشگاه بیلیارد',    requiresDoc: true,  docHint: 'جواز کسب باشگاه یا مجوز اماکن ورزشی' },
]

export const ROLE_MAP = Object.fromEntries(ROLES.map(r => [r.value, r])) as Record<RoleValue, RoleMeta>

export function toFarsiDigits(n: number | string): string {
  return String(n).replace(/\d/g, d => ('۰۱۲۳۴۵۶۷۸۹'[+d] ?? d))
}

export function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}
