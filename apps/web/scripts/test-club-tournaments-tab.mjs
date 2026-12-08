/* آزمونِ تبِ «مسابقات»ِ صفحه‌ی باشگاه — بی‌دیتابیس (متنِ کد).
       node scripts/test-club-tournaments-tab.mjs

   باگ (آذرِ ۱۴۰۵): صفحه‌ی باشگاهِ تازه با نامک باز می‌شد و `club.id` همان
   نامک بود؛ API شناسه‌ی غیرِ UUID را نادیده می‌گرفت و فیلتر را برمی‌داشت، پس
   تبِ مسابقاتِ باشگاهی که هنوز مسابقه‌ای نداشت همه‌ی مسابقه‌های سایت را
   نشان می‌داد. */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const route = read('app/api/tournaments/route.ts')
const client = read('app/clubs/[id]/ClubProfileClient.tsx')

check('API: clubIdِ غیرِ UUID دیگر به فهرستِ بی‌فیلتر نمی‌افتد', () => {
  assert.ok(!/listPublicTournaments\(\s*clubId\s*&&\s*UUID\.test\(clubId\)\s*\?\s*clubId\s*:\s*undefined\s*\)/.test(route),
    'الگوی قدیمی (نامک ⟵ undefined ⟵ همه‌ی مسابقه‌ها) برگشته')
  assert.match(route, /async function resolveClubId\(/)
})

check('API: نامک به شناسه ترجمه می‌شود؛ باشگاهِ ناشناخته ⟵ فهرستِ خالی', () => {
  const fn = route.slice(route.indexOf('async function resolveClubId('))
  assert.match(fn, /from\('clubs'\)\.select\('id'\)\.eq\('slug', slug\)/)
  const get = route.slice(route.indexOf('export async function GET'))
  assert.match(get, /if \(clubId !== undefined\) \{[\s\S]*?resolveClubId\(clubId\)[\s\S]*?if \(!filterId\) return NextResponse\.json\(\{ tournaments: \[\] \}/)
  assert.match(get, /listPublicTournaments\(filterId\)/)
})

check('کلاینت: فقط با UUIDِ باشگاه درخواست می‌دهد', () => {
  assert.match(client, /import \{ isUUID \} from '\.\.\/\.\.\/\.\.\/lib\/slug'/)
  assert.match(client, /const clubUuid = isUUID\(String\(club\.id \?\? ''\)\) \? String\(club\.id\) : ''/)
  assert.match(client, /if \(!clubUuid\) return;/)
  assert.match(client, /fetchTournaments\(clubUuid\)/)
  assert.ok(!/fetchTournaments\(String\(club\.id/.test(client))
})

console.log(`\n${count} آزمون گذشت`)
