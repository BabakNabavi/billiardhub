import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

/* قواعدِ ملی‌پیامک را روی هر متنِ `docs/sms-patterns.md` می‌سنجد.
   از ریشه‌ی پروژه:  node apps/web/scripts/check-sms-patterns.mjs

   چرا هست: چهار متن در پنل رد شدند و علتش یک قاعده‌ی ریز بود —
   «متغیر نباید آخرِ خط بیفتد». چشمی پیدا کردنش سخت است چون متغیر
   وسطِ پیامک به نظر می‌رسد. پیش از فرستادنِ هر متنِ تازه به پنل،
   این را اجرا کنید.

   ⚠️ پنج الگو عمداً ❌ می‌مانند: تأیید شده‌اند و کار می‌کنند، و
   «اصلاح»شان یعنی ابطالِ کد و یک دورِ تأییدِ دیگر. جزئیات در سند. */

/* تأییدشده‌ها — گزارش می‌شوند ولی «مشکل‌دار» شمرده نمی‌شوند */
const APPROVED_EXEMPT = new Set([
  'booking_confirmed', 'booking_for_owner', 'role_approved',
  'tournament_registered', 'login_otp',
])
/* CRLF ⇒ LF: روی ویندوز git سند را با CRLF بیرون می‌آورد و همه‌ی regexهای
   پایین با `\n` نوشته شده‌اند — بی این، اسکریپت «۰ الگو بررسی شد» می‌گفت و
   سبز برمی‌گشت، یعنی هیچ‌چیز را نمی‌سنجید. */
/* مسیر از جای خودِ اسکریپت، نه `cwd` — از ریشه یا از apps/web، هر دو کار کند */
const DOC_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../docs/sms-patterns.md')
const doc = fs.readFileSync(DOC_PATH, 'utf8')
  .replace(/\r\n/g, '\n')

/* فقط بلوک‌هایی که یک الگوی واقعی‌اند: زیرشان خطِ `key` — args دارد.

   `(?!```)` لازم است: سند بلوک‌های دیگری هم دارد (مثلاً فهرستِ
   مقدارهای متغیرها) که خطِ کلید ندارند. بدونِ آن، تطبیق از روی
   بلوکِ بی‌کلید می‌پرید و دو بلوک را یکی می‌خواند — که نتیجه‌اش
   «۰،۱،۲،۰،۱،۲» بود، یک ایرادِ ساختگی. */
const re = /```\n((?:(?!```)[\s\S])*)```\n`([a-z_]+)` — args/g
let m, bad = 0, total = 0

while ((m = re.exec(doc))) {
  const [, body, key] = m
  total++
  const lines = body.trimEnd().split('\n')
  const problems = []

  for (const l of lines) {
    if (/\{\d+\}\s*$/.test(l)) problems.push(`متغیر آخرِ خط: «${l.trim()}»`)
  }

  /* شماره‌گذاری باید از ۰ و پشتِ سرِ هم باشد */
  const nums = [...body.matchAll(/\{(\d+)\}/g)].map(x => Number(x[1]))
  const uniq = [...new Set(nums)].sort((a, b) => a - b)
  if (uniq.length && (uniq[0] !== 0 || uniq.some((n, i) => n !== i))) {
    problems.push(`شماره‌گذاری با پرش: ${uniq.join(',')}`)
  }

  /* ...و به همان ترتیب هم در متن ظاهر شوند.
     نمونه‌ی خودِ پنل «{0} … {1} … {2} … {3}» است — صعودی. متنی که
     {2} را پیش از {1} دارد شماره‌گذاریِ درست دارد ولی ترتیبش
     به‌هم‌ریخته است، و همین کافی است که رد شود. */
  if (nums.some((n, i) => i > 0 && n < nums[i - 1])) {
    problems.push(`ترتیبِ ظاهرشدن صعودی نیست: ${nums.join(',')}`)
  }

  /* نشانیِ سایت باید آخر باشد */
  if (!/www\.billiardhub\.net\s*$/.test(body.trimEnd())) {
    problems.push('نشانی سایت در انتها نیست')
  }

  /* ── قاعده‌ی سوم: هر متغیر باید در متن معرفی شده باشد ──
     پاسخِ پشتیبانی روی چهار متنِ باشگاه: «متغیر ۲ و ۳ در خود متن مشخص
     شود». یعنی خواننده‌ی پیامک باید از روی متن بفهمد هر جای‌گذار چیست.

     تشخیصِ کاملش ممکن نیست (معنا را باید آدم بخواند)، ولی پرنشانه‌ترین
     حالتش قابلِ گرفتن است: دو جای‌گذارِ چسبیده به هم که هیچ کلمه‌ای
     بینشان نیست. متنِ ردشده دقیقاً همین بود: «{1} در {2} {3} است». */
  const adjacent = body.match(/\{\d+\}[\s:،.\-—]*\{\d+\}/)
  if (adjacent) {
    problems.push(`دو متغیرِ لخت پشتِ سرِ هم — بینشان برچسب لازم است: «${adjacent[0]}»`)
  }

  if (!problems.length) { console.log('✅', key); continue }

  if (APPROVED_EXEMPT.has(key)) {
    console.log('🔒', key, '— قاعده را می‌شکند ولی تأیید شده؛ دست نزنید')
    continue
  }
  bad++
  console.log('❌', key)
  problems.forEach(p => console.log('     ', p))
}

/* ── قاعده‌ی چهارم: واژه‌های فیلترشده ──
   پنل بعضی واژه‌ها را — حتی داخلِ *مقدارِ* یک متغیر — رد می‌کند. این
   با ساختار کاری ندارد و فقط با رد شدن معلوم می‌شود، پس هرکدام که
   کشف شد این‌جا ثبت می‌شود تا دوباره تکرار نشود.

   کشف‌شده در تیکتِ ۱۴۰۵/۰۵/۱۴ روی فهرستِ دلیلِ گزارش تخلف.
   «تخلف»: آذرِ ۱۴۰۵ — اپراتور فیلترش کرده، حتی در متنِ ثابت (متنِ ۵۱۳۱۷۷). */
const FILTERED_WORDS = ['کلاهبرداری', 'خلاف', 'تخلف']

/* فقط بخشِ «مقدارهای متغیرها» و خودِ متن‌ها — نه توضیحاتِ سند، وگرنه
   همین یادداشت خودش را قرمز می‌کند. */
const blocks = [...doc.matchAll(/```\n((?:(?!```)[\s\S])*)```/g)].map(x => x[1])
let filtered = 0
for (const b of blocks) {
  for (const w of FILTERED_WORDS) {
    if (!b.includes(w)) continue
    const line = b.split('\n').find(l => l.includes(w))
    console.log('⛔ واژه‌ی فیلترشده «' + w + '» در: ' + (line ?? '').trim())
    filtered++
  }
}

console.log(`\n${total} الگو بررسی شد — ${bad} مشکل‌دار`)
/* هیچ الگویی پیدا نشد ⇒ خواندنِ سند خراب است، نه این‌که همه سالم‌اند */
if (total === 0) { console.log('⛔ هیچ الگویی در سند پیدا نشد'); process.exit(1) }
if (filtered) console.log(`${filtered} مورد واژه‌ی فیلترشده`)
process.exit(bad || filtered ? 1 : 0)
