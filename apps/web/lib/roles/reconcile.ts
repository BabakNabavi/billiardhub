import 'server-only'
import { sb, audit } from '@/lib/finance/db'
import { roleColumnsOf, lockedRolesOf } from './revoke'
import { addRoleTo, type RoleColumns } from './revoke-logic'
import { inferMissingRoles, type StateInput } from './state'

/* ─────────────────────────────────────────────────────────────
   ترمیمِ ناسازگاریِ نقش با ردپای عمومی — منطقش در state.ts است.

   کاربری که پروفایلِ داورِ منتشرشده یا باشگاهِ تأییدشده دارد ولی نقشش از
   ستون افتاده، در پنلش داور/باشگاه‌دار نیست و کارتِ نقشش «رد شده» می‌خورد.
   این‌جا همان نقش به ستون برمی‌گردد. فقط وقتی که قفلِ مدیریت نباشد و پروفایل
   *منتشر* باشد (برداشتنِ کاربر/مدیریت پروفایل را پنهان می‌کند، پس هیچ‌وقت
   این مسیر برداشتن را خنثی نمی‌کند). ایدمپوتنت: بار دوم چیزی برای ترمیم نیست.

   هرگز throw نمی‌کند — خواندنِ صفحه‌ی نقش‌ها نباید به‌خاطر ترمیم بشکند.
   ───────────────────────────────────────────────────────────── */

export interface RoleSnapshot {
  columns: RoleColumns
  locked: { role: string }[]
  profiles: { kind: string; status: string }[]
  clubs: { verificationStatus: string }[]
  /** نقش‌هایی که همین الان به ستون برگردانده شدند */
  repaired: string[]
}

export async function loadRoleSnapshot(userId: string): Promise<Omit<RoleSnapshot, 'repaired'> | null> {
  const columns = await roleColumnsOf(userId)
  if (!columns) return null
  const [locked, profs, clubs] = await Promise.all([
    /* ⚠️ خطای خواندنِ قفل *نباید* به «قفلی نیست» تبدیل شود: ترمیم نقشِ برداشته‌شده‌ی مدیریت را
       برمی‌گرداند. بگذار throw کند — reconcileRoles آن را «ترمیم نکن» می‌کند. */
    lockedRolesOf(userId),
    sb().from('profiles').select('kind,status').eq('owner_id', userId).eq('is_demo', false),
    sb().from('clubs').select('"verificationStatus"').eq('ownerId', userId),
  ])
  if (profs.error) throw new Error(`profiles: ${profs.error.message}`)
  if (clubs.error) throw new Error(`clubs: ${clubs.error.message}`)
  return {
    columns,
    locked,
    profiles: (profs.data ?? []) as { kind: string; status: string }[],
    clubs: (clubs.data ?? []) as { verificationStatus: string }[],
  }
}

export async function reconcileRoles(userId: string, requests: StateInput['requests']): Promise<RoleSnapshot | null> {
  try {
    const snap = await loadRoleSnapshot(userId)
    if (!snap) return null
    const missing = inferMissingRoles({ ...snap, requests })
    if (!missing.length) return { ...snap, repaired: [] }

    /* ── خواندنِ تازه درست پیش از نوشتن ──
       برداشتن/تغییرِ نقشِ اصلی/تأییدِ ادمین ممکن است بین خواندنِ اول و این‌جا رسیده باشد؛
       از عکسِ کهنه نمی‌نویسیم. ستون و قفل دوباره خوانده و نیاز دوباره سنجیده می‌شود، و
       نوشتن فقط وقتی انجام می‌شود که `primaryRole` هنوز همان باشد (۰ ردیف ⟵ رد، دفعه‌ی بعد). */
    const fresh = await loadRoleSnapshot(userId)
    if (!fresh) return { ...snap, repaired: [] }
    const now = inferMissingRoles({ ...fresh, requests })
    if (!now.length) return { ...fresh, repaired: [] }

    let columns = fresh.columns
    for (const r of now) columns = addRoleTo(columns, r)

    const { data: wrote, error } = await sb().from('users').update({
      primaryRole: columns.primaryRole, secondaryRoles: columns.secondaryRoles,
      updatedAt: new Date().toISOString(),
    }).eq('id', userId).eq('primaryRole', fresh.columns.primaryRole).select('id')
    if (error) {
      console.error('[roles/reconcile] write', error.message)
      return { ...fresh, repaired: [] }
    }
    if (!wrote?.length) return { ...fresh, repaired: [] }
    void audit({
      actorId: userId, actorRole: 'system', action: 'ROLES_RECONCILED',
      entityType: 'user', entityId: userId,
      newValue: { added: now, before: fresh.columns, after: columns },
    })
    return { ...fresh, columns, repaired: now }
  } catch (e) {
    console.error('[roles/reconcile]', e)
    return null
  }
}
