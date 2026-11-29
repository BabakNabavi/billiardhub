/* آزمونِ وضعیتِ یکپارچه‌ی نقش (lib/roles/state) — npx tsx scripts/test-role-state.mjs
   سناریوی اصلی همان حسابی است که باگ را نشان داد: داور و باشگاه‌دار از ستون افتاده‌اند
   ولی پروفایلِ منتشرشده/باشگاهِ تأییدشده دارند و درخواستِ قدیمیِ باشگاه‌دار «رد» است. */
import { inferMissingRoles, buildRoleStates } from '../lib/roles/state.ts'

let pass = 0, fail = 0
const t = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ← ' + extra}`) }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const base = {
  columns: { primaryRole: 'admin', secondaryRoles: ['manufacturer', 'player', 'technician', 'seller', 'admin'] },
  requests: [
    { role: 'player', status: 'approved' }, { role: 'referee', status: 'approved' },
    { role: 'manufacturer', status: 'approved' }, { role: 'seller', status: 'approved' },
    { role: 'technician', status: 'approved' }, { role: 'coach', status: 'approved' },
    { role: 'club_owner', status: 'rejected', rejection_note: 'info_wrong' },
  ],
  locked: [],
  profiles: [
    { kind: 'technician', status: 'approved' }, { kind: 'coach', status: 'rejected' },
    { kind: 'manufacturer', status: 'approved' }, { kind: 'player', status: 'approved' },
    { kind: 'referee', status: 'approved' }, { kind: 'seller', status: 'approved' },
  ],
  clubs: [{ verificationStatus: 'verified' }],
}

console.log('― سناریوی حسابِ واقعی ―')
const missing = inferMissingRoles(base)
t('داور و باشگاه‌دار به ستون برمی‌گردند', eq(missing, ['referee', 'club_owner']), JSON.stringify(missing))
t('مربی (پروفایلِ ردشده) ترمیم نمی‌شود', !missing.includes('coach'))

const healed = { ...base, columns: { primaryRole: 'admin', secondaryRoles: [...base.columns.secondaryRoles, ...missing] } }
const st = Object.fromEntries(buildRoleStates(healed).map(s => [s.role, s]))
t('داور فعال است', st.referee.held && st.referee.status === 'active')
t('باشگاه‌دار فعال است، نه «رد شده» (ردِ قدیمی وضعیت را عوض نمی‌کند)', st.club_owner.held && st.club_owner.status === 'active', st.club_owner.status)
t('مربی: «پروفایل منتشر نیست»', !st.coach.held && st.coach.status === 'profile_hidden', st.coach.status)
t('ترمیم ایدمپوتنت', eq(inferMissingRoles(healed), ['coach'].filter(() => false)))
t('هیچ نقشی «اصلی» نیست وقتی اصلی admin است', buildRoleStates(healed).every(s => !s.primary))

console.log('― برداشتن نباید ترمیم شود ―')
const selfRevoked = {
  ...base,
  columns: { primaryRole: 'admin', secondaryRoles: ['player'] },
  requests: [{ role: 'referee', status: 'rejected', rejection_note: 'نقش با درخواست خود کاربر برداشته شد (پروفایل پنهان شد)' }],
  profiles: [{ kind: 'referee', status: 'rejected' }], clubs: [],
}
t('پروفایلِ پنهان‌شده ⟵ ترمیم نمی‌شود', !inferMissingRoles(selfRevoked).includes('referee'))
t('وضعیت: حذف‌شده', buildRoleStates(selfRevoked).find(s => s.role === 'referee').status === 'revoked_self')

const adminLocked = { ...base, columns: { primaryRole: 'user', secondaryRoles: [] }, locked: [{ role: 'referee' }], clubs: [] }
t('قفلِ مدیریت ⟵ حتی با پروفایلِ منتشرشده ترمیم نمی‌شود', !inferMissingRoles(adminLocked).includes('referee'))
t('وضعیت: برداشته‌شده توسط مدیریت', buildRoleStates(adminLocked).find(s => s.role === 'referee').status === 'revoked_admin')

console.log('― وضعیتِ تاریخچه فقط برای نقشِ نگرفته ―')
const fresh = { columns: { primaryRole: 'user', secondaryRoles: [] }, locked: [], profiles: [], clubs: [],
  requests: [{ role: 'coach', status: 'pending' }, { role: 'seller', status: 'rejected', rejection_note: 'info_wrong' }] }
const f = Object.fromEntries(buildRoleStates(fresh).map(s => [s.role, s]))
t('در انتظار', f.coach.status === 'pending' && f.coach.label === 'در انتظار تأیید')
t('ردِ معمولی', f.seller.status === 'rejected')
t('بی‌سابقه', f.referee.status === 'none' && f.referee.label === '')
t('باشگاهِ در انتظار تأیید ترمیم نمی‌شود', !inferMissingRoles({ ...fresh, clubs: [{ verificationStatus: 'pending' }] }).includes('club_owner'))

console.log('― نقشِ اصلی ―')
const prim = buildRoleStates({ ...healed, columns: { primaryRole: 'referee', secondaryRoles: ['player'] } })
t('داورِ اصلی: برچسب «نقش اصلی»', prim.find(s => s.role === 'referee').label === 'نقش اصلی')

console.log(fail ? `\n❌ ${pass} قبول · ${fail} رد` : `\n✅ ${pass} قبول`)
process.exit(fail ? 1 : 0)
