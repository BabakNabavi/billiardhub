/* ویرایشِ صفحه‌ی بی‌صاحب توسطِ مدیر (دی ۱۴۰۵):
   lib/geo/parse-coords و lib/business/page-edit — خالص، بی‌شبکه و بی‌دیتابیس.
   اجرا: node scripts/test-claimable-edit.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8')
const url = src => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText).toString('base64')

const G = await import(url(read('lib/geo/parse-coords.ts')))
const P = await import(url(read('lib/business/page-edit.ts')))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

check('مختصات از لینکِ گوگل، نشان، بلد، ویز و متنِ ساده', () => {
  const cases = [
    ['https://www.google.com/maps/place/X/@35.7012,51.4123,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.70155!4d51.41301', 35.70155, 51.41301],
    ['https://www.google.com/maps/@35.7012,51.4123,15z', 35.7012, 51.4123],
    ['https://www.google.com/maps?q=35.7,51.4', 35.7, 51.4],
    ['https://neshan.org/maps/routing/car/destination/35.7219,51.3347', 35.7219, 51.3347],
    ['https://balad.ir/location?latitude=35.75&longitude=51.41&zoom=17', 35.75, 51.41],
    ['https://waze.com/ul?ll=35.7,51.4&navigate=yes', 35.7, 51.4],
    ['۳۵٫۷۰۱۲، ۵۱٫۴۱۲۳', 35.7012, 51.4123],
    ['35.7012 51.4123', 35.7012, 51.4123],
  ]
  for (const [s, lat, lng] of cases) {
    const r = G.parseCoords(s)
    assert.equal(r.ok, true, s)
    assert.equal(r.lat, lat, s); assert.equal(r.lng, lng, s)
    assert.equal(r.outsideIran, false, s)
  }
})

check('لینکِ کوتاه، متنِ بی‌عدد، صفر و صفر و عددِ بیرون از بازه رد می‌شوند', () => {
  assert.equal(G.parseCoords('https://maps.app.goo.gl/AbCdEf').reason, 'short-link')
  assert.equal(G.parseCoords('https://nshn.ir/abc').reason, 'short-link')
  assert.equal(G.parseCoords('تهران، خیابان ولیعصر').reason, 'not-found')
  assert.equal(G.parseCoords('').reason, 'empty')
  assert.equal(G.parseCoords('0, 0').reason, 'out-of-range')
  assert.equal(G.parseCoords('135.1, 51.4').reason, 'out-of-range')
  /* جابه‌جاییِ عرض و طول پذیرفته می‌شود ولی هشدار می‌گیرد */
  const swapped = G.parseCoords('51.4123, 35.7012')
  assert.equal(swapped.ok, true); assert.equal(swapped.outsideIran, true)
})

const E = { photo: 'https://x/storage/v1/object/public/club-media/a.webp', cover: 'https://x/storage/v1/object/public/club-media/b.webp',
  gallery: ['https://x/storage/v1/object/public/club-media/g1.webp', 'https://x/storage/v1/object/public/club-media/g2.webp'],
  description: 'پاراگراف اول\n\nپاراگراف دوم', phone: '02112345678', address: 'تهران، خیابان آزادی', latitude: 35.7, longitude: 51.4 }

check('باشگاه: ستون‌ها رفت و برگشت می‌شوند؛ بی‌مختصات یعنی صفر', () => {
  const patch = P.clubPatchOf(E)
  assert.deepEqual(P.editableOf('club', patch), { ...E, cover: '' })
  const none = P.clubPatchOf({ ...E, latitude: null, longitude: null })
  assert.equal(none.latitude, 0); assert.equal(none.longitude, 0)
  assert.equal(P.editableOf('club', none).latitude, null)
  assert.equal(P.clubPatchOf({ ...E, photo: '', phone: '' }).logo, null)
})

check('فروشگاه: بنر و تلفنِ اول عوض می‌شود، بقیه و فیلدهای دیگر دست نمی‌خورند', () => {
  const prev = { title: 'فروشگاه', banners: ['old1', 'old2'], phones: ['111', '222'], instagram: 'shop',
    gallery: [{ id: 'keep', url: E.gallery[0], caption: 'ویترین' }] }
  const d = P.profileDataOf('seller', prev, E, () => 'new')
  assert.deepEqual(d.banners, [E.cover, 'old2'])
  assert.deepEqual(d.phones, [E.phone, '222'])
  assert.equal(d.contactPhone, E.phone)
  assert.equal(d.instagram, 'shop'); assert.equal(d.title, 'فروشگاه')
  assert.deepEqual(d.gallery, [{ id: 'keep', url: E.gallery[0], caption: 'ویترین' }, { id: 'new', url: E.gallery[1], caption: '' }])
  assert.equal(d.latitude, '35.7'); assert.equal(d.longitude, '51.4')
  assert.deepEqual(P.editableOf('seller', d), E)
  const cleared = P.profileDataOf('seller', d, { ...E, cover: '', latitude: null, longitude: null }, () => 'n')
  assert.deepEqual(cleared.banners, ['old2']); assert.equal(cleared.latitude, '')
})

check('مربی و داور: عکس، کاور، معرفی و خلاصه‌ی کوتاه؛ بازیکن: scene و intro', () => {
  for (const kind of ['coach', 'referee']) {
    const d = P.profileDataOf(kind, { firstNameFa: 'علی', grades: ['a'] }, E, () => 'id')
    assert.equal(d.photo, E.photo); assert.equal(d.coverImage, E.cover)
    assert.equal(d.fullBio, E.description); assert.equal(d.shortBio, 'پاراگراف اول')
    assert.equal(d.firstNameFa, 'علی'); assert.deepEqual(d.grades, ['a'])
    assert.deepEqual(P.editableOf(kind, d), { ...E, address: '', latitude: null, longitude: null })
  }
  const p = P.profileDataOf('player', { name: 'رضا', bio: ['قدیمی'] }, E, () => 'id')
  assert.equal(p.scene, E.cover); assert.equal(p.intro, E.description); assert.deepEqual(p.bio, ['قدیمی'])
  assert.equal(P.editableOf('player', p).phone, '')
})

check('خلاصه‌ی کوتاه حداکثر ۱۶۰ نویسه', () => {
  const long = 'الف'.repeat(200)
  assert.ok([...P.shortOf(long)].length <= 160)
  assert.ok(P.shortOf(long).endsWith('…'))
})

check('هر نوع برچسبِ عکس و معرفی دارد؛ نقشه فقط باشگاه و فروشگاه', () => {
  for (const k of ['club', 'coach', 'seller', 'referee', 'player']) {
    const s = P.EDIT_SUPPORT[k]
    assert.ok(s.photo && s.gallery && s.description)
    assert.equal(s.map, k === 'club' || k === 'seller')
  }
})

console.log(`\n  نتیجه: ${count} موفق — بی‌شبکه و بی‌نوشتن در دیتابیس`)
