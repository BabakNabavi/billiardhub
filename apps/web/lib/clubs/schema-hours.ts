/* ─────────────────────────────────────────────────────────────
   ساعتِ کاری و تلفنِ باشگاه ⟵ شکلِ schema.org برای JSON-LDِ صفحه‌ی باشگاه.
   منطقِ خالص (آزمون: scripts/test-club-schema.mjs).

   تفسیرِ ساعت یک منبع دارد: `daySpec` در lib/booking/working-hours — همان که
   رزرو و برچسبِ «باز تا …» می‌خوانند. این‌جا فقط به زبانِ گوگل ترجمه می‌شود:
     · حتی یک روزِ نامعلوم ⇒ هیچ ساعتی (حدس نمی‌زنیم؛ «۰۹ تا ۲۴»ِ پیش‌فرضِ
       رزرو ادعای باشگاه نیست، و جا انداختنِ همان روز یعنی «تعطیل»)
     · روزِ تعطیل ⇒ نیامدن (قاعده‌ی schema.org: روزی که نیست، بسته است)
     · close = open ⇒ ۲۴ ساعته: 00:00 تا 23:59 (نمونه‌ی خودِ مستنداتِ گوگل)،
       مگر شروعش وسطِ روز و پس از روزِ تعطیل باشد — پایین‌تر
     · close = 24:00 یا 00:00ِ قدیمی ⇒ تا نیمه‌شب: 23:59
     · close < open ⇒ عبور از نیمه‌شب؛ گوگل همین «closes کوچک‌تر از opens» را
       می‌فهمد، پس دست‌نخورده می‌رود
   روزهای هم‌ساعت در یک مدخل با `dayOfWeek` آرایه‌ای جمع می‌شوند.
   ───────────────────────────────────────────────────────────── */

import { daySpec, type WeekdayKey } from '@/lib/booking/working-hours'

export interface OpeningHoursSpec {
  '@type': 'OpeningHoursSpecification'
  dayOfWeek: string[]
  opens: string
  closes: string
}

const DAY_MIN = 24 * 60
const pad2 = (n: number) => String(n).padStart(2, '0')
const hhmm = (m: number) => `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`
const SCHEMA_DAY = (k: string) => `https://schema.org/${k.charAt(0).toUpperCase()}${k.slice(1)}`

/* شنبه اول — ترتیبِ هفته‌ی ایرانی، فقط برای خوانایی خروجی */
const ORDER: readonly WeekdayKey[] = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday']

export function openingHoursSpec(raw: unknown): OpeningHoursSpec[] {
  /* ⚠️ همه یا هیچ: در schema.org روزی که نیاید «بسته» خوانده می‌شود. اگر فقط
     روزِ نامعلوم را جا می‌انداختیم، گوگل برای روزی که صفحه باز نشان می‌دهد و
     رزرو هم می‌پذیرد «تعطیل» می‌نوشت. یک روزِ نامعلوم ⇒ هیچ ساعتی نمی‌رود. */
  const specs = ORDER.map(key => ({ key, s: daySpec(raw, key) }))
  if (specs.some(d => d.s === null)) return []
  const specOf = (k: WeekdayKey) => specs.find(d => d.key === k)!.s
  const PREV: Record<WeekdayKey, WeekdayKey> = {
    saturday: 'friday', sunday: 'saturday', monday: 'sunday', tuesday: 'monday',
    wednesday: 'tuesday', thursday: 'wednesday', friday: 'thursday',
  }

  const groups = new Map<string, OpeningHoursSpec>()
  for (const { key, s } of specs) {
    if (!s || s.kind !== 'open') continue
    let opens: string, closes: string
    if (s.close === s.open) {
      /* ۲۴ ساعته از ساعتِ open تا همان ساعتِ فردا. «00:00 تا 23:59» فقط وقتی
         راست است که از نیمه‌شب شروع شود یا شیفتِ دیروز تا open ادامه داشته
         باشد (همان قاعده‌ی dayHoursLabel)؛ وگرنه بازه‌ی شبانه می‌رود:
         ۰۸:۰۰ تا ۰۷:۵۹ — پیش از ۸ِ روزِ پس از تعطیلی باز نشان داده نشود. */
      const p = specOf(PREV[key])
      const spill = p?.kind === 'open' && p.close <= p.open ? p.close : 0
      const continuous = s.open === 0 || spill >= s.open
      opens = continuous ? '00:00' : hhmm(s.open)
      closes = continuous ? '23:59' : hhmm(s.open - 1)
    } else {
      opens = hhmm(s.open)
      closes = s.close === DAY_MIN || s.close === 0 ? '23:59' : hhmm(s.close)
    }
    const sig = `${opens}-${closes}`
    const g = groups.get(sig)
    if (g) g.dayOfWeek.push(SCHEMA_DAY(key))
    else groups.set(sig, { '@type': 'OpeningHoursSpecification', dayOfWeek: [SCHEMA_DAY(key)], opens, closes })
  }
  return [...groups.values()]
}

/** شماره‌گیریِ داخلیِ کامل (۰۲۱۲۲۸۵۹۵۵۱ یا ۰۹…) ⟵ «+982122859551».
    شماره‌ی بی‌کدِ شهر (کد پیدا نشد) null است: نیمه‌شماره در نتیجه‌ی گوگل بدتر از نبودن است. */
export function intlTel(href: string): string | null {
  const d = href.replace(/\D/g, '')
  /* هر شماره‌ی ایرانی با صفر ۱۱ رقم است — ثابت (۰۲۱ + ۸) و همراه (۰۹ + ۹).
     رقمِ دوم صفر نیست: «۰۰…» پیش‌شماره‌ی بین‌المللی است، نه کدِ شهر. */
  return /^0[1-9]\d{9}$/.test(d) ? `+98${d.slice(1)}` : null
}
