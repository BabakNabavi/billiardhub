/* ─────────────────────────────────────────────────────────────
   شکلِ کارتِ فهرستِ مربیان — یک نگاشت برای رندرِ سرور، تازه‌سازیِ مرورگر و
   صفحه‌های شهری (آذرِ ۱۴۰۵).

   ── چرا شکلِ باریک ──
   فهرست برای هر بازدیدکننده همراهِ HTML می‌آید و پراپِ کامپوننتِ کلاینت
   *کامل* سریال می‌شود. ردیفِ کاملِ پروفایل گالری، معرفیِ بلند و راه‌های
   ارتباطی را هم داشت که کارت هیچ‌کدام را نمی‌خواند؛ روی گوشیِ ضعیف و
   شبکه‌ی کند، همان وزن مستقیم به زمانِ باز شدنِ صفحه اضافه می‌شد.

   ── قیمت و امتیاز ──
   از ستون‌های خودِ ردیف (`session_price`، `rating_*`)، نه jsonb. پیش‌تر نگاشت
   `sessionPrice: 0` را ثابت می‌گذاشت و هر دو روی کارت پنهان بودند.
   قیمتِ صفر یعنی مربی مبلغی نگذاشته ⟵ «توافقی» (تصمیمِ مالک).
   ───────────────────────────────────────────────────────────── */

import { coachingSinceYear, DISCIPLINES } from './meta'
import { cleanExtraCities } from './cities'
import type { RemoteProfile } from '../profiles/client'
import type { CoachProfile } from '../coach-store'

export interface CoachCardData {
  slug: string
  name: string
  province: string
  /** شهرِ اصلی */
  city: string
  /** همه‌ی شهرهای تدریس، اصلی اول (lib/coach/cities) — کارت فقط سه‌تای اول را نشان می‌دهد */
  cities: string[]
  /** استانِ هر شهرِ `cities`، هم‌ردیف؛ خالی ⟵ نامعلوم (سرور پر می‌کند) */
  provinces: string[]
  photo: string
  disciplines: string[]
  verified: boolean
  ratingAvg: number
  ratingCount: number
  /** تومان؛ صفر ⟵ «توافقی» */
  sessionPrice: number
  /** سالِ شمسیِ شروعِ مربیگری؛ null ⟵ ثبت نشده */
  since: number | null
  gender: '' | 'male' | 'female'
  teachesWomen: boolean
  levels: string[]
  /** پروفایلِ نمایشی — در فهرست می‌ماند، ولی صفحه‌ی شهری و نقشه‌ی سایت نمی‌گیرد */
  isDemo: boolean
  /** استوریِ زنده دارد ⟵ حلقه‌ی رنگی؛ فقط سرور پرش می‌کند (lib/coach/list-card-server) */
  hasStory: boolean
}

const DISC_KEYS = new Set(DISCIPLINES.map(d => d.key))
const LEVEL_KEYS = new Set(['beginner', 'intermediate', 'advanced'])

/* عکسِ data URLِ پروفایل‌های قدیمی در HTML و پراپ دو بار می‌نشست؛ کوچکش
   می‌ماند، بزرگش ⟵ نشانِ نقش (همان قاعده‌ی صفحه‌ی درخواست) */
function cardPhoto(src: unknown): string {
  const s = typeof src === 'string' ? src : ''
  if (/^https?:|^\//.test(s)) return s
  return s.startsWith('data:') && s.length < 40_000 ? s : ''
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

export function toCoachCard(p: Pick<RemoteProfile<CoachProfile>, 'slug' | 'data' | 'verified' | 'ratingAvg' | 'ratingCount' | 'sessionPrice' | 'isDemo'>): CoachCardData {
  const d = (p.data ?? {}) as Partial<CoachProfile>
  const g = str(d.gender)
  const city = str(d.city).trim()
  const province = str(d.province).trim()
  const extra = cleanExtraCities(d.extraCities, city)
  return {
    slug: p.slug,
    name: `${str(d.firstNameFa)} ${str(d.lastNameFa)}`.trim() || p.slug,
    province,
    /* trim: نقشه‌ی سایت و پارامترِ صفحه‌ی شهری هم trim می‌کنند — فاصله‌ی اضافه یعنی لینکِ ۴۰۴ */
    city,
    cities: [...(city ? [city] : []), ...extra.map(c => c.city)],
    provinces: [...(city ? [province] : []), ...extra.map(c => c.province)],
    photo: cardPhoto(d.photo),
    disciplines: strs(d.disciplines).filter(k => DISC_KEYS.has(k)),
    verified: p.verified === true,
    ratingAvg: Number(p.ratingAvg ?? 0) || 0,
    ratingCount: Math.max(0, Math.round(Number(p.ratingCount ?? 0) || 0)),
    sessionPrice: Math.max(0, Math.round(Number(p.sessionPrice ?? 0) || 0)),
    since: coachingSinceYear({ coachingSince: d.coachingSince, grades: d.grades }),
    gender: g === 'male' || g === 'female' ? g : '',
    teachesWomen: d.teachesWomen === true,
    levels: strs(d.studentLevels).filter(k => LEVEL_KEYS.has(k)),
    isDemo: p.isDemo === true,
    hasStory: false,
  }
}

/** فقط پروفایل‌های تأییدشده، و ردیفِ خراب کلِ فهرست را نمی‌اندازد */
export function toCoachCards(rows: readonly RemoteProfile<CoachProfile>[]): CoachCardData[] {
  const out: CoachCardData[] = []
  for (const r of rows) {
    if (r.status !== 'approved') continue
    try { out.push(toCoachCard(r)) } catch (e) {
      console.error('[coaches] card map', r.slug, e instanceof Error ? e.message : e)
    }
  }
  return out
}

/** «۵۰۰ هزار تومان» / «۱٫۵ میلیون تومان» — کارتِ باریکِ موبایل جای عددِ کامل را ندارد */
export function priceShort(toman: number): string {
  const fa = (n: number) => n.toLocaleString('fa-IR', { maximumFractionDigits: 1 })
  if (toman >= 1_000_000 && toman % 100_000 === 0) return `${fa(toman / 1_000_000)} میلیون تومان`
  if (toman >= 1_000 && toman % 1_000 === 0) return `${fa(toman / 1_000)} هزار تومان`
  return `${fa(toman)} تومان`
}
