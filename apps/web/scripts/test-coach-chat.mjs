/* آزمونِ گفت‌وگوی درخواستِ کلاس (lib/coach/messages + مهاجرتِ ۱۲۰) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-coach-chat.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(ROOT, rel), 'utf8')
const js = ts.transpileModule(read('lib/coach/messages.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
const M = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
const SQL = read('../../supabase/migrations/120_coach_request_messages.sql')

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

check('فقط درخواستِ باز پیام می‌گیرد — همان شرطِ تریگر', () => {
  assert.equal(M.chatOpen('new'), true)
  assert.equal(M.chatOpen('contacted'), true)
  assert.equal(M.chatOpen('closed'), false)
  assert.equal(M.chatOpen('cancelled'), false)
  assert.match(SQL, /st NOT IN \('new','contacted'\)/)
})

check('سقف و طرف‌ها همان CHECKِ مهاجرت', () => {
  assert.match(SQL, new RegExp(`BETWEEN 1 AND ${M.CHAT_MAX}\\)`))
  assert.match(SQL, /sender IN \('coach','student'\)/)
  for (const code of ['BH431', 'BH432', 'BH433']) {
    assert.ok(SQL.includes(`'${code}'`), `کدِ ${code} در مهاجرت`)
    assert.ok(M.chatInsertError(code), `پیامِ کاربر برای ${code}`)
  }
  assert.equal(M.chatInsertError('BH433').closed, true, 'بسته ⟵ فرم بسته شود')
  assert.equal(M.chatInsertError('BH432').closed, undefined, 'سقف هم ۴۰۹ است ولی درخواست باز است')
  assert.equal(M.chatInsertError('23505'), null)
  assert.equal(M.chatInsertError(undefined), null)
})

check('نخوانده: فقط پیامِ طرفِ دیگر و پس از آخرین دیدن', () => {
  const at = '2026-12-07T10:00:00+00:00'
  assert.equal(M.chatUnread('coach', {}), false, 'بی‌پیام')
  assert.equal(M.chatUnread('coach', { last_msg_at: at, last_msg_by: 'coach' }), false, 'پیامِ خودم')
  assert.equal(M.chatUnread('coach', { last_msg_at: at, last_msg_by: 'student' }), true, 'هرگز ندیده')
  assert.equal(M.chatUnread('coach', { last_msg_at: at, last_msg_by: 'student', coach_seen_at: at }), false, 'همان لحظه دیده')
  assert.equal(M.chatUnread('coach', { last_msg_at: at, last_msg_by: 'student', coach_seen_at: '2026-12-07T09:00:00+00:00' }), true)
  assert.equal(M.chatUnread('student', { last_msg_at: at, last_msg_by: 'coach', coach_seen_at: '2027-01-01T00:00:00Z' }), true, 'دیدنِ مربی برای شاگرد حساب نیست')
})

check('پاک‌سازیِ متن', () => {
  assert.equal(M.cleanChatBody('  سلام\u0000\u0007 \n\n\n\nفردا؟  '), 'سلام \n\nفردا؟')
  assert.equal(M.cleanChatBody('\u0001\u0002 '), '')
})

check('پیش از مهاجرت: جدول یا ستونِ نبوده شناخته می‌شود، خطای دیگر نه', () => {
  assert.equal(M.chatMissing({ code: 'PGRST205', message: "Could not find the table 'public.coach_request_messages'" }), true)
  assert.equal(M.chatMissing({ code: '42703', message: 'column coach_requests.last_msg_at does not exist' }), true)
  assert.equal(M.chatMissing({ code: 'PGRST204', message: "Could not find the 'last_msg_at' column of 'coach_requests' in the schema cache" }), true)
  assert.equal(M.chatMissing({ code: '57014', message: 'canceling statement due to statement timeout' }), false)
  /* پس از مهاجرت: خطای واقعی که نامِ جدول را دارد نباید گفت‌وگو را بی‌صدا پنهان کند */
  assert.equal(M.chatMissing({ code: '42501', message: 'permission denied for table coach_request_messages' }), false)
  assert.equal(M.chatMissing({ code: '23503', message: 'insert or update on table "coach_request_messages" violates foreign key constraint' }), false)
  assert.equal(M.chatMissing({ code: '42703', message: 'column profiles.foo does not exist' }), false, 'ستونِ دیگری')
  assert.equal(M.chatMissing(null), false)
})

check('مهاجرت: یک تراکنش، قفلِ ردیف، زمان پس از قفل', () => {
  const begin = SQL.indexOf('\nBEGIN;'), commit = SQL.indexOf('\nCOMMIT;'), notify = SQL.indexOf('NOTIFY pgrst')
  assert.ok(begin > 0 && commit > begin && notify > commit, 'BEGIN … COMMIT و NOTIFY پس از آن')
  assert.match(SQL, /SET LOCAL lock_timeout/)
  assert.match(SQL, /WHERE id = NEW\.request_id FOR UPDATE;/, 'بستنِ هم‌زمان منتظر بماند')
  const lock = SQL.indexOf('FOR UPDATE;'), clock = SQL.indexOf('NEW.created_at := clock_timestamp();')
  assert.ok(clock > lock, 'زمان پس از قفل — ترتیبِ زمان همان ترتیبِ ثبت')
})

check('دسترسیِ مسیر: شرکت‌کننده‌ها و ادمینِ مربیان؛ ادمین نمی‌نویسد', () => {
  const route = read('app/api/coach/requests/[id]/messages/route.ts')
  assert.ok(route.includes("can(actorId, 'coaches')"), 'ادمینِ تأیید مربیان')
  assert.ok(route.includes("if (a.role === 'admin') return NextResponse.json({ message: 'ادمین فقط گفت‌وگو را می‌خواند' }, { status: 403 })"))
  /* فقط تابعِ پوش — متنِ پیام (`body` یا `m.body`) آن‌جا نیست */
  const push = route.slice(route.indexOf('async function pushOther('), route.indexOf('export async function GET'))
  assert.ok(push.includes('sendServicePush('), 'تابعِ پوش پیدا شد')
  assert.ok(!/m\.body|\$\{body\}|body: body|\.body\b/.test(push), 'متنِ پیام در پوش نمی‌آید')
  assert.ok(route.includes('void pushOther('), 'پاسخ منتظرِ پوش نمی‌ماند')
  assert.ok(route.includes("action: 'COACH_CHAT_VIEWED'"), 'بازکردنِ ادمین ثبت می‌شود')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
