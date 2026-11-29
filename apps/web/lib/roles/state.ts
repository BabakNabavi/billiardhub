/* ─────────────────────────────────────────────────────────────
   وضعیتِ یکپارچه‌ی نقش — منطقِ خالص (بی import از سرور/React).

   ── مشکلی که این را ساخت ──
   وضعیتِ یک نقش در سه جا زندگی می‌کند و صفحه‌ی «مدیریت نقش‌ها» هر سه را جدا
   و بی‌هماهنگی نشان می‌داد:
     ۱) ستون‌های `users.primaryRole/secondaryRoles` — «داشتنِ نقش»
     ۲) `role_requests` — تاریخچه (ردِ قدیمیِ «اطلاعات ناقص» هنوز آن‌جاست)
     ۳) `profiles` / `clubs` — ردپای عمومی (پروفایلِ داور، باشگاهِ تأییدشده)
   نتیجه: کسی که پروفایلِ داورِ منتشرشده و باشگاهِ تأییدشده داشت، داور و
   باشگاه‌دار در فهرستِ نقش‌هایش نبود، و باشگاه‌دارِ واقعی روی کارتِ نقش «رد
   شده» می‌خورد چون سالِ پیش یک‌بار درخواستش رد شده بود.

   ── قاعده ──
   ۱) «داشتن» = ستون. تاریخچه هرگز وضعیتِ نقشِ دارنده را عوض نمی‌کند.
   ۲) ناسازگاریِ قابلِ ترمیم: نقشی که ردپای تأییدشده‌ی زنده دارد ولی از ستون
      افتاده (پروفایلِ منتشرشده، باشگاهِ تأییدشده) و برداشته‌شده هم نیست ⟵ به
      ستون برمی‌گردد. برداشتن (کاربر یا مدیریت) پروفایل را پنهان می‌کند و
      ردیفِ تاریخچه با پیشوندِ ثابت می‌نویسد، پس هیچ‌وقت این ترمیم را فعال نمی‌کند.
   ۳) فقط وقتی نقش ندارد، از تاریخچه وضعیت می‌گیرد.
   ───────────────────────────────────────────────────────────── */

import { PROFILE_ROLES, revocationKindOf } from './revoke-logic'

/** نقش‌هایی که کاربر خودش می‌گیرد و می‌بیند (بی `user` و `admin`) */
export const MANAGED_ROLES = [
  'player', 'coach', 'referee', 'technician', 'seller', 'manufacturer', 'club_owner',
] as const

export type RoleStatus =
  | 'active' | 'pending' | 'rejected' | 'revoked_self' | 'revoked_admin' | 'profile_hidden' | 'none'

/** ردپای عمومیِ نقش: منتشرشده، هست ولی پنهان/ردشده/در انتظار، یا هیچ */
export type ProfileState = 'published' | 'hidden' | 'none'

export interface RoleStateView {
  role: string
  held: boolean
  primary: boolean
  status: RoleStatus
  /** متنِ برچسبِ کارت — خالی یعنی برچسبی لازم نیست */
  label: string
  profile: ProfileState
}

export interface StateInput {
  columns: { primaryRole: string; secondaryRoles: string[] }
  /** تازه‌ترین اول — همان ترتیبِ /api/roles/my */
  requests: { role: string; status: string; rejection_note?: string | null }[]
  locked: { role: string }[]
  profiles: { kind: string; status: string }[]
  clubs: { verificationStatus: string }[]
}

const CLUB_LIVE = ['verified', 'approved']

const owned = (c: StateInput['columns']) => new Set([c.primaryRole, ...c.secondaryRoles].filter(Boolean))

function profileStateOf(role: string, i: StateInput): ProfileState {
  if (role === 'club_owner') {
    if (i.clubs.some(c => CLUB_LIVE.includes(c.verificationStatus))) return 'published'
    return i.clubs.length ? 'hidden' : 'none'
  }
  if (!PROFILE_ROLES.includes(role)) return 'none'
  const mine = i.profiles.filter(p => p.kind === role)
  /* واژگانِ profiles.status: approved = منتشر؛ rejected = ردشده/پنهان (برداشتن هم همین را می‌نویسد)؛
     pending = در صف. اگر وضعیتِ «منتشر»ِ تازه‌ای آمد، این‌جا و در inferMissingRoles به‌روز شود. */
  if (mine.some(p => p.status === 'approved')) return 'published'
  return mine.length ? 'hidden' : 'none'
}

/**
 * نقش‌هایی که باید به ستون برگردند: ردپای تأییدشده‌ی زنده دارند، از ستون افتاده‌اند
 * و برداشته‌ی مدیریت هم نیستند. ترتیبِ خروجی همان ترتیبِ MANAGED_ROLES است.
 */
export function inferMissingRoles(i: StateInput): string[] {
  const has = owned(i.columns)
  const lockedSet = new Set(i.locked.map(l => l.role))
  return MANAGED_ROLES.filter(r =>
    !has.has(r) && !lockedSet.has(r) && profileStateOf(r, i) === 'published')
}

const LABEL: Record<RoleStatus, string> = {
  active: 'فعال',
  pending: 'در انتظار تأیید',
  rejected: 'رد شده',
  revoked_self: 'حذف‌شده',
  revoked_admin: 'برداشته‌شده توسط مدیریت',
  profile_hidden: 'پروفایل منتشر نیست',
  none: '',
}

/** وضعیتِ همه‌ی نقش‌ها — ورودی باید *پس از* ترمیم باشد (ستون‌های تازه) */
export function buildRoleStates(i: StateInput): RoleStateView[] {
  const has = owned(i.columns)
  const lockedSet = new Set(i.locked.map(l => l.role))

  return MANAGED_ROLES.map(role => {
    const held = has.has(role)
    const primary = i.columns.primaryRole === role
    const profile = profileStateOf(role, i)

    let status: RoleStatus
    if (held) status = 'active'
    else if (lockedSet.has(role)) status = 'revoked_admin'
    else {
      const latest = i.requests.find(r => r.role === role)
      if (!latest) status = profile === 'hidden' ? 'profile_hidden' : 'none'
      else if (latest.status === 'draft' || latest.status === 'pending') status = 'pending'
      else if (latest.status === 'rejected') {
        const kind = revocationKindOf(latest.rejection_note)
        status = kind === 'admin' ? 'revoked_admin' : kind === 'self' ? 'revoked_self' : 'rejected'
      } else status = profile === 'hidden' ? 'profile_hidden' : 'none'
    }

    return { role, held, primary, status, label: held && primary ? 'نقش اصلی' : LABEL[status], profile }
  })
}
