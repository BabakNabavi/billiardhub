import 'server-only'
import { unstable_cache } from 'next/cache'
import { sb } from '@/lib/finance/db'
import { categoryPlayersOf, mergeIntoEmpty, type RankingsStructure } from '@/lib/rankings-store'
import { nameKey } from '@/lib/rankings/server-read'
import { BLOCKING, effectiveStatus, type AccountStatus } from '@/lib/enforcement/policy'
import type { RankDivision, RankedMember } from '@/lib/ranked-players'

/* ─────────────────────────────────────────────────────────────
   اعضای سایت که در جدولِ رسمیِ رنکینگ‌اند — برای صفحه‌ی /players.

   صفحه‌ی بازیکنان فقط پروفایلِ بازیکنِ تأییدشده را نشان می‌داد، پس عضوی که
   رنکینگی بود ولی پروفایلِ بازیکن نساخته بود (یا مربی/فروشنده بود) آن‌جا
   نبود. تطبیق همان قاعده‌ی آواتارِ رنکینگ است (server-read): فقط نامِ
   تأییدشده‌ی ثبت‌احوال (national_id_verified)، و دو حسابِ تأییدشده با یک
   نام ⟵ هیچ‌کدام. نامِ نمایشیِ پروفایل خوداظهار است و تطبیق نمی‌شود —
   وگرنه هر کسی با پروفایلی به نامِ «سیاوش مزینی» دسته‌ی او را می‌گرفت.

   از `mergeIntoEmpty` رد می‌شود (مثلِ جست‌وجو): رتبه از ترتیب، و ردیفِ بیرون
   از ظرفیتِ دسته که /ranking نشان نمی‌دهد این‌جا هم نیست.
   پاسخ شناسه‌ی کاربر ندارد — فقط آنچه جدولِ عمومیِ رنکینگ هم دارد.
   ───────────────────────────────────────────────────────────── */

const GENDER: Record<string, 'm' | 'f'> = { 'آقایان': 'm', 'بانوان': 'f' }

/* کش ۲ دقیقه: تأییدِ هویت یا ذخیره‌ی جدول در ادمین حداکثر همین‌قدر دیر می‌رسد */
export const loadRankedMembers = unstable_cache(async (): Promise<RankedMember[]> => {
  const [boardRes, usersRes] = await Promise.all([
    sb().from('app_settings').select('value').eq('key', 'rankings_board').maybeSingle(),
    sb().from('users').select('id,firstName,lastName,account_status,status_expires_at,is_platform_owner').eq('national_id_verified', true),
  ])
  if (boardRes.error) throw new Error(`[ranked-members] board: ${boardRes.error.message}`)
  if (usersRes.error) throw new Error(`[ranked-members] users: ${usersRes.error.message}`)

  /* کلیدِ نام ⟵ شناسه‌ی کاربر؛ نامِ تکراری ⟵ null. حسابِ مسدود/حذف‌شده هم در
     شمارشِ تکرار می‌ماند (محافظه‌کارانه) ولی کارت نمی‌گیرد: «عضوِ سایت است» را
     برای کسی که رفته یا کنار گذاشته شده عمومی نمی‌گوییم. */
  type U = { id?: string | null; firstName?: string | null; lastName?: string | null; account_status?: string | null; status_expires_at?: string | null; is_platform_owner?: boolean | null }
  const ownerOf = new Map<string, string | null>()
  const blocked = new Set<string>()
  for (const u of (usersRes.data ?? []) as U[]) {
    const k = nameKey(`${u.firstName ?? ''}${u.lastName ?? ''}`)
    if (!k || !u.id) continue
    ownerOf.set(k, ownerOf.has(k) ? null : String(u.id))
    const st = effectiveStatus({ status: (u.account_status ?? 'active') as AccountStatus, expiresAt: u.status_expires_at ?? null, isOwner: u.is_platform_owner === true })
    if (BLOCKING.has(st)) blocked.add(String(u.id))
  }
  if (!ownerOf.size) return []

  const board = mergeIntoEmpty((boardRes.data?.value ?? null) as RankingsStructure | null)
  /* یک نام دوبار در یک جدول ⟵ دو نفرِ هم‌نام؛ نمی‌دانیم کدام عضوِ ماست */
  const twice = new Set<string>()
  for (const genders of Object.values(board)) for (const cats of Object.values(genders)) for (const rows of Object.values(cats)) {
    const seen = new Set<string>()
    for (const p of rows) {
      const k = p.name.trim() ? nameKey(p.name) : ''
      if (!k) continue
      if (seen.has(k)) twice.add(k)
      seen.add(k)
    }
  }
  const found = new Map<string, { userId: string; member: Omit<RankedMember, 'playerSlug'> }>()
  for (const [sport, genders] of Object.entries(board)) {
    for (const [gender, cats] of Object.entries(genders)) {
      for (const category of Object.keys(cats)) {
        for (const p of categoryPlayersOf(board, sport, gender, category)) {
          const k = nameKey(p.name)
          const userId = ownerOf.get(k)
          if (!userId || blocked.has(userId) || twice.has(k)) continue
          const division: RankDivision = { sport, gender, category, rank: p.rank }
          const hit = found.get(k)
          if (hit) { hit.member.divisions.push(division); continue }
          found.set(k, {
            userId,
            member: { name: p.name.trim(), city: p.city ?? '', province: p.province ?? '', gender: GENDER[gender] ?? 'm', divisions: [division] },
          })
        }
      }
    }
  }
  if (!found.size) return []

  const { data: profiles, error } = await sb().from('profiles')
    .select('slug,owner_id')
    .eq('kind', 'player').eq('status', 'approved')
    .in('owner_id', [...new Set([...found.values()].map(f => f.userId))])
  if (error) throw new Error(`[ranked-members] profiles: ${error.message}`)
  const slugOf = new Map<string, string>()
  for (const r of (profiles ?? []) as { slug?: string | null; owner_id?: string | null }[]) {
    if (r.owner_id && r.slug && !slugOf.has(r.owner_id)) slugOf.set(r.owner_id, r.slug)
  }

  return [...found.values()].map(({ userId, member }) => ({ ...member, playerSlug: slugOf.get(userId) ?? null }))
}, ['ranked-members'], { revalidate: 120 })
