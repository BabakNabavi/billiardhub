/* آزمونِ آلبومِ عکسِ مسابقه (lib/clubs/tournament-album) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-tournament-album.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8')
const js = ts.transpileModule(read('lib/clubs/tournament-album.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
const A = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const CLUB = '11111111-2222-3333-4444-555555555555'
const TID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const PREFIX = 'https://billiardhub.net/storage/v1/object/public/club-media/'
const url = n => `${PREFIX}clubs/${CLUB}/tournaments/${TID}/p${n}abcd.jpg`
const T = { id: TID, title: 'جام زمستان' }
let seq = 0
const mk = () => `i${++seq}`
const NOW = '2026-12-08T10:00:00.000Z'

check('نشانی فقط از پوشه‌ی همین باشگاه و همین مسابقه', () => {
  assert.ok(A.isTournamentPhotoUrl(url(1), PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(url(1).replace(CLUB, '99999999-2222-3333-4444-555555555555'), PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(url(1).replace(TID, 'ffffffff-bbbb-cccc-dddd-eeeeeeeeeeee'), PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl('data:image/jpeg;base64,AAAA', PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(url(1).replace('https://billiardhub.net', 'https://evil.example'), PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(`${PREFIX}clubs/${CLUB}/tournaments/${TID}/../x.jpg`, PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(`${PREFIX}clubs/${CLUB}/tournaments/${TID}/a/b.jpg`, PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(url(1).replace('.jpg', '.svg'), PREFIX, CLUB, TID))
  assert.ok(!A.isTournamentPhotoUrl(url(1), '', CLUB, TID), 'پیشوندِ خالی یعنی هیچ نشانی‌ای پذیرفته نشود')
})

check('آلبومِ تازه ساخته می‌شود و آلبوم‌های دیگر دست‌نخورده می‌مانند', () => {
  const other = { id: 'a1', name: 'گالری', createdAt: 'x', items: [{ id: 'z', dataUrl: 'data:1' }] }
  const weird = { something: 'unknown' }
  const r = A.addTournamentPhotos([other, weird], T, [url(1), url(2)], NOW, mk)
  assert.equal(r.ok, true)
  assert.equal(r.albums.length, 3)
  assert.deepEqual(r.albums[0], other)
  assert.deepEqual(r.albums[1], weird)
  assert.equal(r.albums[2].tournamentId, TID)
  assert.equal(r.albums[2].name, 'جام زمستان')
  assert.deepEqual(r.photos.map(p => p.url), [url(1), url(2)])
})

check('نشانیِ تکراری دوبار اضافه نمی‌شود', () => {
  const first = A.addTournamentPhotos(null, T, [url(1), url(1)], NOW, mk)
  assert.equal(first.photos.length, 1)
  const again = A.addTournamentPhotos(first.albums, T, [url(1), url(2)], NOW, mk)
  assert.equal(again.photos.length, 2)
  assert.equal(again.albums.length, 1)
})

check('آلبومِ عادیِ هم‌نام برداشته نمی‌شود — شاید عکس‌های دیگری دارد', () => {
  const old = { id: 'a9', name: 'جام زمستان', createdAt: 'x', items: [{ id: 'o', dataUrl: 'data:old' }] }
  const r = A.addTournamentPhotos([old], T, [url(3)], NOW, mk)
  assert.equal(r.albums.length, 2)
  assert.deepEqual(r.albums[0], old)
  assert.equal(r.albums[1].tournamentId, TID)
  assert.deepEqual(r.photos.map(p => p.url), [url(3)])
})

check('صفحه‌ی مسابقه فقط نشانیِ وب می‌گیرد، نه base64ِ چندمگابایتی', () => {
  const r = A.addTournamentPhotos(null, T, [url(1)], NOW, mk)
  r.albums[0].items.push({ id: 'b64', dataUrl: 'data:image/jpeg;base64,AAAA' })
  assert.deepEqual(A.tournamentPhotos(r.albums, TID).map(p => p.url), [url(1)])
})

check('ستونِ خراب (نه آرایه، نه خالی) نوشته نمی‌شود', () => {
  assert.equal(A.albumsCorrupt({ a: 1 }), true)
  assert.equal(A.albumsCorrupt('x'), true)
  assert.equal(A.albumsCorrupt(null), false)
  assert.equal(A.albumsCorrupt([]), false)
  assert.deepEqual(A.addTournamentPhotos({ a: 1 }, T, [url(1)], NOW, mk), { ok: false, reason: 'corrupt' })
})

check('سقفِ آلبوم رعایت می‌شود', () => {
  const urls = Array.from({ length: A.TOURNAMENT_ALBUM_MAX }, (_, i) => url(i + 100))
  const full = A.addTournamentPhotos(null, T, urls, NOW, mk)
  assert.equal(full.ok, true)
  const over = A.addTournamentPhotos(full.albums, T, [url(999)], NOW, mk)
  assert.deepEqual(over, { ok: false, reason: 'full' })
  assert.deepEqual(A.addTournamentPhotos(null, T, [], NOW, mk), { ok: false, reason: 'empty' })
})

check('حذف؛ آلبومِ خالی‌شده برداشته می‌شود', () => {
  const r = A.addTournamentPhotos([{ id: 'a1', name: 'گالری', createdAt: 'x', items: [] }], T, [url(1), url(2)], NOW, mk)
  const [p1, p2] = r.photos
  const one = A.removeTournamentPhoto(r.albums, TID, p1.id)
  assert.equal(one.removed, true)
  assert.equal(one.removedUrl, url(1), 'فایلِ Storage هم پاک می‌شود')
  assert.deepEqual(one.photos.map(p => p.id), [p2.id])
  const none = A.removeTournamentPhoto(one.albums, TID, p2.id)
  assert.equal(none.albums.length, 1, 'فقط آلبومِ «گالری» می‌ماند')
  assert.equal(none.albums[0].id, 'a1')
  assert.equal(A.removeTournamentPhoto(none.albums, TID, 'nope').removed, false)
})

check('عکس‌های مسابقه‌ی دیگر قاطی نمی‌شوند', () => {
  const r = A.addTournamentPhotos(null, T, [url(1)], NOW, mk)
  assert.deepEqual(A.tournamentPhotos(r.albums, 'other-id'), [])
  assert.deepEqual(A.tournamentPhotos('garbage', TID), [])
})

/* ── مسیرِ API ── */
const route = read('app/api/tournaments/[id]/album/route.ts')
check('نوشتن فقط برای مالکِ باشگاه یا ادمینِ باشگاه‌ها', () => {
  assert.ok(route.includes("ownsClub(actor, t.club_id, 'clubs')"))
  assert.equal((route.match(/await editable\(req, id\)/g) ?? []).length, 2, 'هم POST هم DELETE')
})
check('هر نشانی پیش از ذخیره سنجیده می‌شود', () => {
  assert.ok(route.includes('parsed.data.urls.every(u => isTournamentPhotoUrl(u, prefix, t.club_id, t.id))'))
})
check('پیش‌نویس برای بقیه ۴۰۴ است', () => {
  assert.ok(/!VIEWABLE_STATUSES\.has\(t\.status\) && !canEdit/.test(route))
})

const srv = read('lib/clubs/tournament-album-server.ts')
check('نوشتنِ شرطی: هم‌زمانی تغییرِ دیگری را پاک نمی‌کند', () => {
  assert.ok(srv.includes("base.is('updatedAt', null) : base.eq('updatedAt', stamp)"))
  assert.ok(srv.includes(".select('id')") && srv.includes("return 'stale'"))
  assert.ok(route.includes('for (let attempt = 0; attempt < 3; attempt++)'))
  assert.ok(route.includes("fail('آلبوم هم‌زمان جای دیگری تغییر کرد؛ دوباره امتحان کنید', 409)"))
  assert.ok(route.includes('if (albumsCorrupt(snap.albums))'))
  /* گالریِ باشگاه هم همین ستون را می‌نویسد */
  const put = read('app/api/clubs/[id]/route.ts')
  assert.ok(put.includes("q.eq('updatedAt', guardStamp)") && put.includes("code: 'ALBUMS_STALE'"))
  assert.ok(put.includes('if (writesAlbums) (body as Record<string, unknown>).updatedAt = new Date().toISOString()'))
  const club = read('app/clubs/[id]/ClubProfileClient.tsx')
  assert.ok(club.includes('albumsIfUpdatedAt: stamp') && club.includes('if (r.status === 409)'))
})

check('خواندن از کش، فقط فهرستِ کوچک؛ هر نوشتن فوراً باطلش می‌کند', () => {
  assert.ok(srv.includes("['tournament-album', clubId, tournamentId]"))
  assert.ok(srv.includes('revalidateTag(clubAlbumsTag(clubId), { expire: 0 })'))
  assert.ok(route.includes('await loadTournamentAlbum(t.club_id, t.id)'))
  assert.ok(!route.includes("select('albums')"), 'GET کلِ ستون را نمی‌خواند')
  assert.ok(read('app/api/clubs/[id]/route.ts').includes('if (writesAlbums) revalidateClubAlbums(id)'))
})

check('حذف فایلِ Storage را هم پاک می‌کند، فقط از پوشه‌ی همین مسابقه', () => {
  assert.ok(route.includes('if (url && isTournamentPhotoUrl(url, prefix, t.club_id, t.id))'))
  assert.ok(route.includes('.remove([url.slice(prefix.length)])'))
})

/* ── صفحه ── */
const page = read('app/tournaments/[id]/page.tsx')
const ui = read('components/tournaments/TournamentAlbum.tsx')
const hook = read('hooks/use-tournament-album.ts')
check('صفحه‌ی مسابقه آلبوم را از سرور می‌آورد و پایینِ صفحه نشانش می‌دهد', () => {
  assert.ok(page.includes('initialAlbum={album}'))
  assert.ok(page.includes('loadAlbum(initial.clubId, initial.id)'))
  assert.ok(read('app/tournaments/[id]/TournamentPublicClient.tsx').includes('<TournamentAlbum '))
})
check('آپلود به همان پوشه‌ای می‌رود که سرور می‌پذیرد', () => {
  assert.ok(hook.includes('`clubs/${clubId}/tournaments/${tournamentId}/${name}`'))
  assert.ok(hook.includes('compressPhoto(f)'))
  assert.ok(ui.split('\n').length < 150, 'کامپوننت زیرِ ۱۵۰ خط')

})
check('بازدیدکننده آلبومِ خالی نمی‌بیند', () => {
  assert.ok(ui.includes("if (state === 'ready' && !photos.length && !canEdit) return null"))
})

console.log(`\n  ${count} بررسی گذشت`)
