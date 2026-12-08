/* آزمونِ اعضای رنکینگی در صفحه‌ی /players و «دسته»ی روی کارت — بی‌دیتابیس.
       node scripts/test-players-ranked.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')

/* faDigits از players-data؛ همان پیاده‌سازی، بی‌وابستگی‌های آن فایل */
const src = read('lib/ranked-players.ts')
let js = ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
js = js.replace(/import \{ faDigits \} from '\.\/players-data';?/, "const faDigits = n => String(n).replace(/\\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);")
assert.ok(!/^import /m.test(js), 'import تازه‌ای در ranked-players آمده؛ آزمون را به‌روز کن')
const R = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const div = (sport, category, rank, gender = 'آقایان') => ({ sport, gender, category, rank })
const card = (over = {}) => ({
  id: 'siyavoshmozayani', name: 'سیاوش مزینی', nameEn: 'SIAVASH', discipline: 'snooker', city: 'تهران',
  country: 'ایران', national: false, gender: 'm', youth: false, tone: 'felt', scene: '', intro: '',
  bio: [], careerStart: '—', highlights: [], tournaments: [], albums: [], gallery: [], videos: [], tags: [], ...over,
})

check('دسته‌ی اصلی: برتر پیش از پیشکسوتان و دسته یک', () => {
  const d = R.primaryDivision([div('snooker', 'پیشکسوتان', 1), div('snooker', 'دسته برتر', 30), div('pocket', 'دسته یک', 2)])
  assert.equal(d.category, 'دسته برتر')
  assert.equal(R.primaryDivision([]), undefined)
})

check('در دسته‌ی برابر، رشته‌ی خودِ کارت مقدم است', () => {
  const both = [div('snooker', 'دسته برتر', 5), div('pocket', 'دسته برتر', 1)]
  assert.equal(R.primaryDivision(both, 'snooker').sport, 'snooker')
  assert.equal(R.primaryDivision(both, 'pool').sport, 'pocket')
  assert.equal(R.primaryDivision(both).rank, 1)
})

check('کارتِ پروفایل: «دسته برتر» — رشته فقط وقتی فرق دارد', () => {
  const m = { name: 'سیاوش مزینی', city: '', province: '', gender: 'm', divisions: [div('snooker', 'دسته برتر', 2)], playerSlug: 'siyavoshmozayani' }
  const p = R.withDivision(card(), m)
  assert.equal(p.division.label, 'دسته برتر')
  assert.equal(p.division.full, 'دسته برتر اسنوکر آقایان · رتبه‌ی ۲')
  assert.equal(p.href, undefined, 'کارتِ پروفایل باید به همان پروفایل برود')
  assert.equal(R.withDivision(card({ discipline: 'pool' }), m).division.label, 'دسته برتر اسنوکر')
})

check('عضوِ بی‌پروفایل: کارت به همان پیوندِ مستقیمِ /ranking می‌رود', () => {
  const m = { name: 'تیرداد آزادی پور', city: 'تهران', province: 'تهران', gender: 'm', divisions: [div('snooker', 'دسته برتر', 10)], playerSlug: null }
  const p = R.rankedMemberToPlayer(m)
  assert.equal(p.name, 'تیرداد آزادی پور')
  assert.equal(p.division.label, 'دسته برتر')
  const u = new URL(p.href, 'https://x')
  assert.equal(u.pathname, '/ranking')
  assert.deepEqual(Object.fromEntries(u.searchParams), { sport: 'snooker', gender: 'آقایان', cat: 'دسته برتر', name: 'تیرداد آزادی پور', rank: '10' })
  assert.equal(p.verified, undefined, 'تیکِ آبی فقط از ادمین (profiles.verified) است')
  assert.equal(p.nameEn, '')
})

check('عضوِ دو رشته‌ای در فیلترِ هر دو رشته دیده می‌شود', () => {
  const m = { name: 'صادق صولتی', city: '', province: '', gender: 'm', divisions: [div('pocket', 'دسته یک', 92), div('snooker', 'دسته برتر', 38)], playerSlug: null }
  const p = R.rankedMemberToPlayer(m)
  assert.equal(p.discipline, 'snooker')
  assert.deepEqual(p.disciplines.map(d => d.discipline).sort(), ['pool', 'snooker'])
  assert.deepEqual(p.disciplines.find(d => d.discipline === 'pool'), { discipline: 'pool', ageGroup: 'adult', division: 'first' })
  assert.equal(R.rankedMemberToPlayer({ ...m, divisions: [div('snooker', 'پیشکسوتان', 33)] }).disciplines[0].ageGroup, 'senior')
  assert.equal(R.rankedMemberToPlayer({ ...m, gender: 'f', divisions: [div('pocket', 'زیر ۲۱ سال', 3, 'بانوان')] }).youth, true)
  assert.equal(R.rankedMemberToPlayer({ ...m, divisions: [] }), null)
})

check('عضوی که پروفایل دارد ولی در فهرست نیامد ⟵ کارت به پروفایلش', () => {
  const p = R.rankedMemberToPlayer({ name: 'الف', city: '', province: '', gender: 'm', divisions: [div('snooker', 'دسته یک', 4)], playerSlug: 'alef' })
  assert.equal(p.id, 'alef')
  assert.equal(p.href, undefined)
})

/* ── سرور: فقط نامِ تأییدشده، نامِ تکراری هیچ، بی‌شناسه‌ی کاربر در پاسخ ── */
const server = read('lib/rankings/ranked-members.ts')
check('سرور: تطبیق فقط با حساب‌های national_id_verified و نامِ یکتا', () => {
  assert.match(server, /^import 'server-only'/)
  assert.match(server, /from\('users'\)\.select\('id,firstName,lastName,account_status,status_expires_at,is_platform_owner'\)\.eq\('national_id_verified', true\)/)
  /* حسابِ مسدود/حذف‌شده کارت نمی‌گیرد؛ نامِ دوباره در یک جدول هم نه */
  assert.match(server, /if \(BLOCKING\.has\(st\)\) blocked\.add\(String\(u\.id\)\)/)
  assert.match(server, /if \(!userId \|\| blocked\.has\(userId\) \|\| twice\.has\(k\)\) continue/)
  assert.match(server, /ownerOf\.set\(k, ownerOf\.has\(k\) \? null : String\(u\.id\)\)/)
  assert.match(server, /mergeIntoEmpty\(/)
  /* نامِ نمایشیِ پروفایل (خوداظهار) نباید مبنای تطبیق شود */
  assert.ok(!/data->>name|\.data\?\.name|select\('[^']*data/.test(server))
})

check('سرور: پاسخ شناسه‌ی کاربر ندارد و فقط پروفایلِ بازیکنِ تأییدشده را پیوند می‌دهد', () => {
  assert.match(server, /return \[\.\.\.found\.values\(\)\]\.map\(\(\{ userId, member \}\) => \(\{ \.\.\.member, playerSlug: slugOf\.get\(userId\) \?\? null \}\)\)/)
  assert.match(server, /\.eq\('kind', 'player'\)\.eq\('status', 'approved'\)/)
  assert.ok(!/userId: string;\s*\n?\s*name/.test(read('lib/ranked-players.ts')))
})

const page = read('app/players/page.tsx')
check('صفحه: کارت دسته را نشان می‌دهد و پیوندِ جایگزین را می‌پذیرد', () => {
  assert.match(page, /\{p\.division && <span className="pl-nat" title=\{p\.division\.full\}>\{p\.division\.label\}<\/span>\}/)
  assert.match(page, /<Link href=\{p\.href \?\? `\/players\/\$\{p\.id\}`\}/)
  assert.match(page, /fetchRankedMembers\(\)/)
  /* پیش از رسیدنِ فهرستِ سرور، کارتِ دوم برای صاحبِ پروفایل ساخته نمی‌شود */
  assert.match(page, /!m\.playerSlug \|\| \(remoteDone && !onPage\.has\(m\.playerSlug\)\)/)
})

console.log(`\n${count} آزمون گذشت`)
