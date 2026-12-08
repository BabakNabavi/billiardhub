import { unstable_cache, revalidateTag } from 'next/cache'
import { sb } from '@/lib/finance/db'
import { tournamentPhotos, type AlbumPhoto } from './tournament-album'

/* ─────────────────────────────────────────────────────────────
   خواندن و نوشتنِ `clubs.albums` برای آلبومِ مسابقه — سمتِ سرور.

   ── چرا کش ──
   `clubs.albums` همه‌ی آلبوم‌های باشگاه است و آلبوم‌های عادی عکسِ base64
   دارند: چند مگابایت برای هر بازدیدِ صفحه‌ی مسابقه، فقط برای چند نشانی.
   پس فقط نتیجه‌ی کوچک (فهرستِ نشانی‌ها) کش می‌شود، پنج دقیقه، و هر نوشتن
   از همین مسیر فوراً باطلش می‌کند.

   ── چرا نوشتنِ شرطی ──
   گالریِ باشگاه کلِ آرایه را PUT می‌کند و این مسیر هم. بی‌شرط، هرکدام
   که دیرتر برسد تغییرِ دیگری را بی‌صدا پاک می‌کند. `"updatedAt"` نسخه‌ی
   ردیف است: نوشتن فقط وقتی می‌نشیند که از خواندن تا حالا عوض نشده باشد.
   ───────────────────────────────────────────────────────────── */

export const clubAlbumsTag = (clubId: string) => `club-albums:${clubId}`

/** باطل‌کردنِ فوری — ویرایشگر بلافاصله صفحه را دوباره باز می‌کند */
export function revalidateClubAlbums(clubId: string) {
  revalidateTag(clubAlbumsTag(clubId), { expire: 0 })
}

/** عکس‌های آلبومِ یک مسابقه؛ خطای دیتابیس throw می‌شود و کش نمی‌شود */
export function loadTournamentAlbum(clubId: string, tournamentId: string): Promise<AlbumPhoto[]> {
  return unstable_cache(
    async () => {
      const { data, error } = await sb().from('clubs').select('albums').eq('id', clubId).maybeSingle()
      if (error) throw new Error(error.message)
      return tournamentPhotos((data as { albums?: unknown } | null)?.albums, tournamentId)
    },
    ['tournament-album', clubId, tournamentId],
    { revalidate: 300, tags: ['clubs', clubAlbumsTag(clubId)] },
  )()
}

export interface AlbumsSnapshot { albums: unknown; stamp: string | null }

/** آرایه‌ی کامل به‌همراهِ نسخه‌ی ردیف؛ null یعنی خوانده نشد */
export async function readAlbumsSnapshot(clubId: string): Promise<AlbumsSnapshot | null> {
  const { data, error } = await sb().from('clubs').select('albums,"updatedAt"').eq('id', clubId).maybeSingle()
  if (error || !data) {
    if (error) console.error('[tournament-album] read:', error.message)
    return null
  }
  const row = data as { albums?: unknown; updatedAt?: unknown }
  return { albums: row.albums, stamp: typeof row.updatedAt === 'string' ? row.updatedAt : null }
}

/** نوشتن فقط اگر ردیف از `stamp` به بعد عوض نشده باشد */
export async function writeAlbumsIfUnchanged(
  clubId: string, albums: unknown[], stamp: string | null,
): Promise<'ok' | 'stale' | 'error'> {
  const base = sb().from('clubs')
    .update({ albums, updatedAt: new Date().toISOString() }).eq('id', clubId)
  const { data, error } = await (stamp === null ? base.is('updatedAt', null) : base.eq('updatedAt', stamp))
    .select('id')
  if (error) {
    console.error('[tournament-album] write:', error.message)
    return 'error'
  }
  if (!(data ?? []).length) return 'stale'
  revalidateClubAlbums(clubId)
  return 'ok'
}
