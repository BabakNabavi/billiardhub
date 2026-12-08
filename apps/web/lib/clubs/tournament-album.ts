/* ─────────────────────────────────────────────────────────────
   آلبومِ عکسِ مسابقه — بی‌مهاجرت، داخلِ همان `clubs.albums`.

   ── چرا این‌جا و نه جدولِ تازه (آذرِ ۱۴۰۵) ──
   آلبوم‌های گالریِ باشگاه از قبل در `clubs.albums` (jsonb) هستند. آلبومِ
   مسابقه همان آلبوم است با یک فیلدِ اضافه، `tournamentId`؛ پس:
   - در گالریِ باشگاه خودبه‌خود یک آلبومِ عادی است،
   - در صفحه‌ی خودِ مسابقه همین آلبوم نشان داده می‌شود،
   - و هیچ تغییرِ اسکیمایی لازم ندارد.

   ── چرا نشانی و نه data:URL ──
   عکس‌های آلبومِ عادی base64 داخلِ همان ستون‌اند. عکسِ مسابقه به Storage
   می‌رود (`clubs/<club>/tournaments/<tournament>/…`) و فقط نشانی‌اش این‌جا
   می‌نشیند: صفحه‌ی مسابقه با `thumbUrl` بندانگشتیِ سبک می‌گیرد، نه چند
   مگابایت base64 روی گوشیِ ضعیف.

   ⚠️ این فایل import ندارد تا آزمون بی‌دیتابیس اجرایش کند.
   ⚠️ آلبوم‌های دیگر دست‌نخورده برمی‌گردند — حتی اگر شکلشان ناآشنا باشد.
   ⚠️ ستونی که آرایه نیست «خراب» است، نه «خالی»: نوشتنِ رویش یعنی پاک‌شدنِ
      هرچه آن‌جا بوده؛ پس هیچ نوشتنی انجام نمی‌شود.
   ───────────────────────────────────────────────────────────── */

export const TOURNAMENT_ALBUM_MAX = 60

export interface AlbumPhoto { id: string; url: string; caption: string }

interface StoredItem { id: string; dataUrl: string; name?: string; caption?: string }
interface StoredAlbum {
  id: string; name: string; createdAt: string; items: StoredItem[]; tournamentId?: string
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

const list = (raw: unknown): unknown[] => (Array.isArray(raw) ? raw : [])

/** ستونِ albums نه آرایه است نه خالی — دست به آن نمی‌زنیم */
export const albumsCorrupt = (raw: unknown): boolean => raw != null && !Array.isArray(raw)

/* فقط نشانیِ وب؛ data:URLِ base64 (که گالریِ باشگاه می‌تواند در همین آلبوم
   بگذارد) چند مگابایت است و جایش صفحه‌ی مسابقه نیست */
const isWebUrl = (u: string) => /^https?:\/\//i.test(u)

const itemsOf = (a: Record<string, unknown>): StoredItem[] =>
  list(a.items).filter((it): it is StoredItem =>
    isObj(it) && typeof it.id === 'string' && typeof it.dataUrl === 'string' && it.dataUrl !== '')

/** جای آلبومِ همین مسابقه در آرایه، یا -1 */
function indexOf(albums: unknown[], tournamentId: string): number {
  return albums.findIndex(a => isObj(a) && a.tournamentId === tournamentId)
}

/** عکس‌های آلبومِ یک مسابقه برای نمایش */
export function tournamentPhotos(raw: unknown, tournamentId: string): AlbumPhoto[] {
  const albums = list(raw)
  const at = indexOf(albums, tournamentId)
  if (at < 0) return []
  return itemsOf(albums[at] as Record<string, unknown>)
    .filter(it => isWebUrl(it.dataUrl))
    .map(it => ({ id: it.id, url: it.dataUrl, caption: String(it.caption ?? '') }))
}

/** فقط نشانیِ Storageِ خودمان، زیرِ پوشه‌ی همین باشگاه و همین مسابقه */
export function isTournamentPhotoUrl(
  url: unknown, storagePrefix: string, clubId: string, tournamentId: string,
): boolean {
  if (typeof url !== 'string' || !storagePrefix) return false
  const dir = `${storagePrefix}clubs/${clubId}/tournaments/${tournamentId}/`
  if (!url.startsWith(dir)) return false
  return /^[A-Za-z0-9_-]{4,80}\.(jpe?g|png|webp)$/i.test(url.slice(dir.length))
}

export type AddResult =
  | { ok: true; albums: unknown[]; photos: AlbumPhoto[] }
  | { ok: false; reason: 'full' | 'empty' | 'corrupt' }

/**
 * افزودنِ عکس به آلبومِ مسابقه؛ اگر آلبوم نبود ساخته می‌شود.
 * آلبومِ عادیِ هم‌نام عمداً «برداشته» نمی‌شود: شاید عکس‌های base64ِ
 * دیگری باشد که مالک نمی‌خواهد زیرِ مسابقه برود.
 */
export function addTournamentPhotos(
  raw: unknown,
  t: { id: string; title: string },
  urls: string[],
  now: string,
  makeId: () => string,
): AddResult {
  if (albumsCorrupt(raw)) return { ok: false, reason: 'corrupt' }
  const fresh = [...new Set(urls)]
  if (!fresh.length) return { ok: false, reason: 'empty' }

  const albums = [...list(raw)]
  const name = t.title.trim() || 'آلبوم مسابقه'
  let at = indexOf(albums, t.id)
  if (at < 0) {
    const created: StoredAlbum = { id: `t${makeId()}`, name, createdAt: now, items: [], tournamentId: t.id }
    albums.push(created)
    at = albums.length - 1
  }

  const album = albums[at] as Record<string, unknown>
  const items = itemsOf(album)
  const known = new Set(items.map(i => i.dataUrl))
  const added = fresh.filter(u => !known.has(u)).map(u => ({ id: makeId(), dataUrl: u, name: '', caption: '' }))
  if (items.length + added.length > TOURNAMENT_ALBUM_MAX) return { ok: false, reason: 'full' }

  /* اقلامِ ناآشنای همین آلبوم هم دست‌نخورده می‌مانند */
  albums[at] = { ...album, items: [...list(album.items), ...added] }
  return { ok: true, albums, photos: tournamentPhotos(albums, t.id) }
}

/** حذفِ یک عکس؛ آلبومی که خالی شود برداشته می‌شود تا در گالری آلبومِ تهی نماند */
export function removeTournamentPhoto(
  raw: unknown, tournamentId: string, itemId: string,
): { removed: boolean; albums: unknown[]; photos: AlbumPhoto[]; removedUrl: string | null } {
  const albums = [...list(raw)]
  const at = indexOf(albums, tournamentId)
  if (at < 0) return { removed: false, albums, photos: [], removedUrl: null }

  const album = albums[at] as Record<string, unknown>
  const before = list(album.items)
  const gone = before.find(it => isObj(it) && it.id === itemId) as Record<string, unknown> | undefined
  if (!gone) {
    return { removed: false, albums, photos: tournamentPhotos(albums, tournamentId), removedUrl: null }
  }
  const after = before.filter(it => it !== gone)
  if (after.length === 0) albums.splice(at, 1)
  else albums[at] = { ...album, items: after }
  return {
    removed: true, albums, photos: tournamentPhotos(albums, tournamentId),
    removedUrl: typeof gone.dataUrl === 'string' ? gone.dataUrl : null,
  }
}
