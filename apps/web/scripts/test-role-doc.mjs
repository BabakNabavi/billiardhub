/* آزمونِ مدرکِ درخواستِ نقش (lib/roles/doc-ref) و مدرکِ پنلِ مربی — بی‌دیتابیس.
       node scripts/test-role-doc.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')
const js = ts.transpileModule(read('lib/roles/doc-ref.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
const D = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const ME = '0b5e7c2a-1111-4222-8333-944455556666'
const OTHER = '9f9f9f9f-1111-4222-8333-944455556666'
const ORIGIN = 'https://billiardhub.net'

check('مسیرِ خصوصی‌ای که خودِ آپلود برمی‌گرداند پذیرفته می‌شود', () => {
  /* همان شکلی که /api/upload می‌سازد: documents/roles/<user>/<role>-<ts>.<ext> */
  assert.equal(D.acceptDocRef(`documents/roles/${ME}/coach-1765123456789.pdf`, ME, ORIGIN),
    `documents/roles/${ME}/coach-1765123456789.pdf`)
  assert.ok(D.acceptDocRef(`documents/roles/${ME}/coach-1765123456789.jpg`, ME, ORIGIN))
})

check('مدرکِ پوشه‌ی کاربرِ دیگر پذیرفته نمی‌شود', () => {
  assert.equal(D.acceptDocRef(`documents/roles/${OTHER}/coach-1.pdf`, ME, ORIGIN), null)
  assert.equal(D.acceptDocRef(`documents/roles/${ME}/../x.pdf`, ME, ORIGIN), null)
  assert.equal(D.acceptDocRef(`documents/clubs/${ME}/x.pdf`, ME, ORIGIN), null)
})

check('Storageِ عمومیِ خودمان پذیرفته است؛ میزبانِ «supabase»دار و مسیرِ نسبی نه', () => {
  assert.ok(D.acceptDocRef(`${ORIGIN}/storage/v1/object/public/club-media/x.jpg`, ME, ORIGIN))
  assert.equal(D.acceptDocRef(`${ORIGIN}/storage/v1/object/sign/bh-private/x.pdf`, ME, ORIGIN), null)
  assert.equal(D.acceptDocRef('https://abc.supabase.co/storage/v1/object/public/x.jpg', ME, ORIGIN), null)
  assert.equal(D.acceptDocRef('/uploads/doc.jpg', ME, ORIGIN), null)
})

check('دورزدن‌های بازبینی: میزبانِ جعلی، userinfo، بک‌اسلش، تب، ..', () => {
  for (const bad of [
    'https://supabase.evil.example/x',
    'https://supabase@evil.example/x',
    '/\\evil.example/x',
    '/\t/evil.example/x',
    `${ORIGIN}.evil.example/storage/v1/object/public/x.jpg`,
    `${ORIGIN}@evil.example/storage/v1/object/public/x.jpg`,
    `${ORIGIN}/storage/v1/object/public/club-media/../../admin`,
    `${ORIGIN}/storage/v1/object/public/club-media\\x.jpg`,
    `${ORIGIN}/storage/v1/object/public/club-media/a b.jpg`,
    'javascript:alert(1)',
    `${ORIGIN}/storage/v1/object/public/%2e%2e/%2E%2e/x`,
    `${ORIGIN}/storage/v1/object/public/club-media%5cx.jpg`,
  ]) assert.equal(D.acceptDocRef(bad, ME, ORIGIN), null, bad)
  /* مبدأِ نامعتبر هیچ نشانی‌ای را باز نمی‌کند */
  assert.equal(D.acceptDocRef('https://x/storage/v1/object/public/a.jpg', ME, ''), null)
})

check('ویدیو مدرک نیست', () => {
  assert.equal(D.acceptDocRef(`documents/roles/${ME}/coach-1.mp4`, ME, ORIGIN), null)
  assert.equal(D.acceptDocRef(`documents/roles/${ME}/coach-1.webm`, ME, ORIGIN), null)
})

check('مسیرِ خصوصیِ مدرکِ پروفایل فقط برای همان نوع و همان مالک', () => {
  const dir = D.profileDocDir('coach', ME)
  assert.equal(dir, `documents/profiles/coach/${ME}/`)
  assert.ok(D.isOwnProfileDocPath(dir + '1765-0.pdf', 'coach', ME))
  assert.ok(!D.isOwnProfileDocPath(dir + '1765-0.pdf', 'coach', OTHER))
  assert.ok(!D.isOwnProfileDocPath(dir + '1765-0.pdf', 'referee', ME))
  assert.ok(!D.isOwnProfileDocPath(dir + '../x.pdf', 'coach', ME))
  assert.ok(!D.isOwnProfileDocPath(dir + 'sub/x.pdf', 'coach', ME))
})

check('هر دو مسیرِ نقش از همان تابع و همان SUPABASE_URL می‌خوانند', () => {
  for (const p of ['app/api/roles/request/route.ts', 'app/api/roles/submit/route.ts']) {
    const s = read(p)
    assert.ok(s.includes('acceptDocRef(b.docUrl, actor.id, SUPABASE_URL)'), p)
    assert.ok(!s.includes('process.env.NEXT_PUBLIC_SUPABASE_URL'), p)
    assert.ok(!s.includes("message: 'نشانی مدرک معتبر نیست'"), p)
  }
  assert.ok(read('app/api/roles/request/route.ts').includes("if (docUrl && !o.doc_url)"), 'مدرکِ تازه روی ردیفِ باز گم نشود')
})

check('ادمین مدرکِ خصوصی را با لینکِ امضاشده باز می‌کند — اجازه پیش از خواندن', () => {
  const api = read('app/api/admin/role-doc/route.ts')
  const get = api.slice(api.indexOf('export async function GET'))
  assert.ok(get.indexOf('canAny(actor.id, REVIEW_KEYS)') > 0)
  assert.ok(get.indexOf('canAny(actor.id, REVIEW_KEYS)') < get.indexOf('await roleTarget(id)'), '۴۰۴/۴۰۳ وجودِ شناسه را لو ندهد')
  assert.ok(api.includes('isOwnRoleDocPath(ref,') && api.includes('isOwnProfileDocPath(ref,'))
  assert.ok(api.includes('if (!t.owned(t.ref))'))
  assert.ok(!/NextResponse\.json\(\{ url: ref \}/.test(api), 'نشانیِ ذخیره‌شده بی‌امضا برنمی‌گردد')
  const open = read('lib/admin/open-doc.ts')
  assert.ok(open.includes("ref.startsWith('documents/roles/')") && open.includes("ref.startsWith('documents/profiles/')"))
  assert.ok(open.includes("if (!/^https:\\/\\//i.test(ref)) return"), 'فقط https مستقیم باز می‌شود')
  assert.ok(read('components/admin/ReviewDetails.tsx').includes('openAdminDoc('))
  const roles = read('app/admin/roles/page.tsx')
  assert.ok(roles.includes("openAdminDoc('role', req.id"))
  assert.ok(!roles.includes('href={req.doc_url}'), 'لینکِ مستقیم به /admin/documents/… ۴۰۴ می‌داد')
})

check('مدرکِ پنلِ مربی دیگر ۶۰۰ نویسه بریده نمی‌شود', () => {
  const route = read('app/api/profiles/[kind]/route.ts')
  assert.ok(route.includes("rawLicense.startsWith('data:') ? rawLicense : str(b.licenseUrl, 600)"))
  assert.ok(route.includes('Math.ceil(MAX_DOC_BYTES * 4 / 3) + 64'))
})

check('offloadLicense: data: خام نمی‌نشیند، PDF خصوصی، شکستِ آپلود مدرکِ قبلی را پاک نمی‌کند', () => {
  const srv = read('lib/profiles/server.ts')
  const fn = srv.slice(srv.indexOf('export async function offloadLicense'), srv.indexOf('/** هر data:URL درون داده'))
  assert.ok(fn.includes("if (/^https:\\/\\//.test(up)) return { ok: true, value: up }"), 'ورودیِ برگشتیِ uploadDataUrl data: است')
  assert.ok(fn.includes('.from(PRIVATE_BUCKET).upload(path'), 'کارت نام و کدِ ملی دارد')
  assert.ok(!fn.includes('getPublicUrl'), 'PDF لینکِ عمومی نمی‌گیرد')
  assert.ok(fn.includes("console.error('[profiles] license pdf upload failed:'"))
  assert.ok(fn.includes("if (v.startsWith('data:')) return { ok: true, value: null }"))
  assert.ok(fn.includes('isOwnPublicUrl(v,') && fn.includes('isOwnProfileDocPath(v, kind, ownerId)'))
  assert.ok(!fn.includes('v.slice(0, 600)'), 'نشانیِ دلخواه دیگر ذخیره نمی‌شود')
  assert.ok(srv.includes('if (!r.ok) throw new LicenseUploadError()'), 'شکستِ آپلود هیچ‌چیز نمی‌نویسد — data و license_url جفت می‌مانند')
  assert.ok(srv.includes('o?.certificate?.url ?? o?.licenseFile?.url'), 'مدرکِ تولیدکننده هم دوباره آپلود نشود')
  assert.ok(read('app/api/profiles/[kind]/route.ts').includes('if (e instanceof LicenseUploadError)'))
  assert.ok(srv.includes('lic === certUrl(existing.data) && isStoredLicense(existing.licenseUrl)'), 'PDFِ تکراری دوباره آپلود نشود')
})

check('عکسِ مدرک پیش از آپلود کوچک می‌شود و PDFِ بزرگ در هر چهار پنل از اول گفته می‌شود', () => {
  assert.ok(read('app/profile/role/page.tsx').includes('await compressPhoto(picked)'))
  assert.ok(read('lib/profiles/doc-limit.ts').includes('MAX_INLINE_DOC_BYTES = 2 * 1024 * 1024'))
  for (const p of ['app/dashboard/coach/page.tsx', 'app/dashboard/manufacturer/page.tsx',
    'app/dashboard/seller/page.tsx', 'app/referees/dashboard/page.tsx']) {
    assert.ok(/if \(docTooBig\((file|f)\)\)/.test(read(p)), p)
  }
})

console.log(`\n  ${count} بررسی گذشت`)
