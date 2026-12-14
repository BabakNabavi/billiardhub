/* آزمونِ رشدِ کسب‌وکارها (آذرِ ۱۴۰۵) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-business-growth.mjs
   درصدِ تکمیلِ باشگاه و فروشگاه، نامِ تکراری، دسته‌بندیِ کلیک‌ها، قاعده‌ی ایندکسِ
   باشگاه، و چند قفلِ منبعی (مهاجرت، دسترسی، ثبت‌نامِ کوتاه). */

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

const coachUrl = url(read('lib/coach/completeness.ts'))
const B = await import(url(read('lib/business/completeness.ts').replace("'../coach/completeness'", `'${coachUrl}'`)))
const N = await import(url(read('lib/business/normalize.ts')))
const E = await import(url(read('lib/business/events.ts')))
const I = await import(url(read('lib/seo/indexable.ts')))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

check('وزن‌های باشگاه و فروشگاه هر کدام ۱۰۰ و کلیدها یکتا', () => {
  for (const f of [B.clubCompleteness, B.sellerCompleteness]) {
    const { items } = f({})
    assert.equal(items.reduce((s, i) => s + i.weight, 0), 100)
    assert.equal(new Set(items.map(i => i.key)).size, items.length)
  }
})

check('باشگاهِ کامل ۱۰۰، خالی صفر، null نمی‌ترکاند', () => {
  const full = {
    images: ['a', 'b', 'c'], logo: 'l', description: 'ب'.repeat(B.DESC_MIN), phone: '021',
    workingHours: { saturday: { open: '09:00', close: '23:00', isOpen: true } },
    latitude: 35.7, longitude: 51.4, snookerTables: 2, licenseDocumentUrl: 'x', iban: 'IR..', ibanVerified: true,
  }
  assert.equal(B.clubCompleteness(full).score, 100)
  assert.equal(B.clubCompleteness({}).score, 0)
  assert.equal(B.clubCompleteness({ images: null, workingHours: null, description: null }).score, 0)
})

check('ساعتِ همه‌روز-بسته پر حساب نمی‌شود؛ مختصاتِ صفر یعنی «روی نقشه نیست»', () => {
  const closed = { saturday: { open: '09:00', close: '23:00', isOpen: false } }
  const hours = i => i.items.find(x => x.key === 'hours').done
  assert.equal(hours(B.clubCompleteness({ workingHours: closed })), false)
  assert.equal(B.clubCompleteness({ latitude: 0, longitude: 0 }).items.find(x => x.key === 'map').done, false)
  assert.equal(B.clubCompleteness({ iban: 'IR', ibanVerified: false }).items.find(x => x.key === 'bank').done, false, 'شبای تأییدنشده نه')
})

check('هر موردِ باشگاه به تبی می‌برد که در پنل هست', () => {
  const tabs = read('app/dashboard/club/page.tsx').match(/type TabKey = ([^;]+);/)[1]
  for (const i of B.clubCompleteness({}).items) assert.ok(tabs.includes(`'${i.place}'`), i.place)
})

check('هر موردِ فروشگاه به فیلدی می‌برد که در فرم شناسه دارد', () => {
  const page = read('app/dashboard/seller/page.tsx')
  for (const i of B.sellerCompleteness({}).items) assert.ok(page.includes(`id="${i.place}"`), i.place)
})

check('نامِ تکراری: حرفِ عربی، نیم‌فاصله و واژه‌ی صنفی فرقی نمی‌سازد', () => {
  assert.equal(N.normalizeName('باشگاه بیلیارد آرتین'), N.normalizeName('آرتين'))
  assert.equal(N.normalizeName('فروشگاه‌ تجهیزات کیو‌مستر'), N.normalizeName('کیومستر'))
  assert.notEqual(N.normalizeName('آرتین'), N.normalizeName('آرتا'))
  assert.equal(N.normalizeName('باشگاه بیلیارد'), '', 'نامِ فقط-صنفی خالی می‌شود و سنجیده نمی‌شود')
})

check('کلیک‌ها درست دسته می‌شوند و لینکِ داخلی شمرده نمی‌شود', () => {
  const c = h => E.classifyHref(h, 'billiardhub.net')
  assert.equal(c('tel:09120000000'), 'call')
  assert.equal(c('https://www.google.com/maps/dir/?api=1&destination=1,2'), 'map')
  assert.equal(c('https://neshan.org/maps/routing/car/destination/1,2'), 'map')
  assert.equal(c('https://balad.ir/location?latitude=1'), 'map')
  assert.equal(c('https://instagram.com/x'), 'social')
  assert.equal(c('https://wa.me/98912'), 'social')
  assert.equal(c('https://example.ir'), 'website')
  assert.equal(c('/clubs/x'), null)
  assert.equal(c('https://billiardhub.net/shop'), null)
  assert.equal(c('https://www.google.com/search?q=x'), 'website', 'جست‌وجوی گوگل نقشه نیست')
})

check('رباتِ شناخته‌شده کنار می‌رود، مرورگرِ واقعی نه', () => {
  assert.ok(E.BOT_UA.test('Mozilla/5.0 (compatible; Googlebot/2.1)'))
  assert.ok(E.BOT_UA.test('Mozilla/5.0 HeadlessChrome/120'))
  assert.ok(!E.BOT_UA.test('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'))
})

check('ایندکسِ باشگاه: فقط نام و آدرس ⟵ نه؛ با تلفن، عکس، متن یا میز ⟵ بله', () => {
  const base = { isActive: true, is_demo: false, verificationStatus: 'approved', name: 'آرتین', address: 'تهران، خیابان انقلاب، پلاک ۱' }
  assert.equal(I.isIndexableClub(base), false)
  assert.equal(I.isIndexableClub({ ...base, phone: '021' }), true)
  assert.equal(I.isIndexableClub({ ...base, snookerTables: 3 }), true)
  assert.equal(I.isIndexableClub({ ...base, images: ['x'] }), true)
  assert.equal(I.isIndexableClub({ ...base, phone: '021', is_demo: true }), false)
  assert.equal(I.isIndexableClub({ ...base, phone: '021', verificationStatus: 'rejected' }), false)
})

check('مهاجرتِ ۱۲۲ فقط افزودنی است و شمارنده فقط با service_role', () => {
  const m = read('../../supabase/migrations/122_business_growth.sql').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.ok(!/\bDROP\b|\bTRUNCATE\b|(?<!ON )\bDELETE\b|(?<!DO )\bUPDATE\b/i.test(m), "هیچ حذف یا تغییرِ ردیفی (جز upsertِ شمارنده و قیدِ ON DELETE)")
  assert.ok(/GRANT EXECUTE ON FUNCTION public\.bh_business_event\(text, text, text\) TO service_role/.test(m))
  assert.ok(/REVOKE ALL ON FUNCTION public\.bh_business_event/.test(m))
  assert.ok(/business_claims_one_open[\s\S]*WHERE status = 'pending'/.test(m), 'یک درخواستِ باز برای هر کاربر و صفحه')
})

check('دسترسی‌ها: گزارش و تأییدِ مالکیت کلیدِ «businesses» می‌خواهند', () => {
  assert.ok(read('app/api/admin/businesses/route.ts').includes("can(actor.id, 'businesses')"))
  assert.ok(read('app/api/admin/business-claims/route.ts').includes("can(actor.id, 'businesses')"))
  assert.ok(read('lib/admin/permissions.ts').includes("key: 'businesses'"))
  const cl = read('lib/business/claim.ts')
  assert.ok(cl.includes(".eq('claimable', true)"), 'فقط صفحه‌ی بی‌صاحب منتقل می‌شود')
  assert.ok(read('app/api/business/completeness/route.ts').includes("row.ownerId !== actor.id && !(await can(actor.id, 'clubs'))"))
})

check('ثبت‌نامِ کوتاه: نامِ انگلیسی و معرفیِ کاملِ مربی دیگر اجباری نیست', () => {
  const p = read('app/dashboard/coach/page.tsx')
  assert.ok(!p.includes("e.firstNameEn = 'الزامی'") && !p.includes("e.fullBio     = 'الزامی'"))
  assert.ok(p.includes("e.firstNameFa = 'الزامی'") && p.includes("e.city        = 'الزامی'"), 'ضروری‌ها سرِ جایشان')
  assert.ok(read('app/clubs/new/page.tsx').includes('<details className="club-more"'))
})

check('تکراری برای مربی و فروشگاه: فقط ساختِ اول، فقط صفحه‌ی بی‌صاحب', () => {
  const r = read('app/api/profiles/[kind]/route.ts')
  assert.ok(r.includes("kind === 'coach' || kind === 'seller'"))
  assert.ok(r.includes(".eq('owner_id', actor.id).limit(1)") && r.includes('if (!(mine ?? []).length)'), 'ویرایشِ پروفایلِ موجود سنجیده نمی‌شود')
  assert.ok(r.includes('.find(d => d.claimable)'), 'هم‌نامِ صاحب‌دار جلوی ثبت را نمی‌گیرد')
  assert.ok(r.indexOf("code: 'claimable_exists'") < r.indexOf('const saved = await saveProfile('), 'پیش از ذخیره')
  for (const d of ['app/dashboard/coach/page.tsx', 'app/dashboard/seller/page.tsx']) {
    assert.ok(read(d).includes('res.claimHref'), `${d} به صفحه‌ی درخواستِ مالکیت می‌برد`)
  }
  assert.ok(read('lib/profiles/client.ts').includes("j.href.startsWith('/')"), 'فقط نشانیِ داخلی')
})

check('داور و بازیکن: وزن‌ها ۱۰۰، خالی صفر، نامِ هر نوع از فیلدِ خودش', () => {
  for (const f of [B.refereeCompleteness, B.playerCompleteness]) {
    const { items, score } = f({})
    assert.equal(items.reduce((s, i) => s + i.weight, 0), 100)
    assert.equal(score, 0)
  }
  assert.equal(B.playerCompleteness({ bio: ['ب'.repeat(B.DESC_MIN)] }).items.find(i => i.key === 'bio').done, true, 'bioِ بازیکن آرایه است')
  assert.equal(N.displayNameOf('player', { name: 'علی رضایی' }), 'علی رضایی')
  assert.equal(N.displayNameOf('referee', { firstNameFa: 'سارا', lastNameFa: 'احمدی' }), 'سارا احمدی')
  assert.equal(N.displayNameOf('seller', { title: 'کیو' }), 'کیو')
})

check('کلیکِ دکمه‌ی غیرلینکی با data-biz-event شمرده می‌شود و بر نشانی مقدم است', () => {
  assert.equal(E.asBizEvent('request'), 'request')
  assert.equal(E.asBizEvent('share'), 'share')
  assert.equal(E.asBizEvent('hack'), null)
  const t = read('components/business/BizTracker.tsx')
  assert.ok(t.indexOf("closest?.('[data-biz-event]')") < t.indexOf("closest?.('a[href]')"))
  assert.ok(read('components/business-card/BusinessCardButton.tsx').includes('data-biz-event="share"'))
  assert.equal((read('app/coaches/[id]/CoachProfileClient.tsx').match(/data-biz-event="request"/g) ?? []).length, 2)
  assert.ok(read('components/coach/CoachOfferingsSection.tsx').includes('data-biz-event="request"'))
})

check('داور و بازیکن در همه‌ی چرخه: صفحه، آمار، مالکیت، تکراری', () => {
  assert.ok(read('app/referees/[id]/page.tsx').includes('<BizTracker kind="referee"') && read('app/referees/[id]/page.tsx').includes('<ClaimBanner kind="referee"'))
  assert.ok(read('app/players/[id]/layout.tsx').includes('<BizTracker kind="player"') && read('app/players/[id]/layout.tsx').includes('<ClaimBanner kind="player"'))
  assert.ok(read('lib/business/claim.ts').includes("referee: 'referee', player: 'player'"), 'نقشِ درست پس از تأییدِ مالکیت')
  for (const d of ['app/referees/dashboard/page.tsx', 'app/dashboard/player/page.tsx']) assert.ok(read(d).includes('res.claimHref'), d)
  const m = read('../../supabase/migrations/123_business_referee_player.sql').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.ok(!/\bDELETE\b|\bUPDATE\b|\bTRUNCATE\b|DROP TABLE|DROP COLUMN/i.test(m), 'فقط قیدها')
  for (const v of ["'referee'", "'player'", "'request'", "'share'", "'register_start'", "'club'"]) assert.ok(m.includes(v), v)
})

check('مالکیت: کسی که خودش پروفایلِ همان نوع را دارد، پیشاپیش رد می‌شود (profiles_owner_uniq)', () => {
  const cl = read('lib/business/claim.ts')
  assert.ok(cl.includes("if (kind === 'club') return null"), 'باشگاه قیدِ یک‌به‌یک ندارد')
  const post = read('app/api/business/claims/route.ts')
  assert.ok(post.indexOf('ownProfileOf(kind, actor.id)') < post.indexOf(".from('business_claims').insert("), 'پیش از ثبت')
  const pat = read('app/api/admin/business-claims/route.ts')
  assert.ok(pat.indexOf('ownProfileOf(c.kind, c.user_id)') < pat.indexOf('transferOwnership(c.kind'), 'پیش از انتقال')
  assert.ok(read('components/admin/business/ClaimsPanel.tsx').includes('!!c.conflict'), 'دکمه‌ی تأیید خاموش')
})

check('بنر: صاحبِ فعلی دکمه‌ی درخواست نمی‌بیند و متن روی گوشی فشرده نمی‌شود', () => {
  const b = read('components/business/ClaimBanner.tsx')
  assert.ok(b.includes('st.isOwner ?') && b.includes('flex-[1_1_16rem]'))
  assert.ok(read('app/api/business/claims/route.ts').includes('isOwner: !!actor && actor.id === page.owner'))
})

console.log(`\n  نتیجه: ${count} موفق — بی‌شبکه و بی‌نوشتن در دیتابیس`)
