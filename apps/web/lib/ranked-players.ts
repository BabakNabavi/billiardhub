/* ─────────────────────────────────────────────────────────────
   بازیکنانِ رنکینگیِ عضو — بخشِ مشترکِ سرور و مرورگر (بی‌React).

   ردیفِ جدولِ رنکینگ (`app_settings.rankings_board`) به حساب وصل نیست؛
   سرور (`lib/rankings/ranked-members`) نامِ تأییدشده‌ی ثبت‌احوالِ اعضا را
   با نامِ ردیف‌ها تطبیق می‌دهد و این شکل را برمی‌گرداند. این‌جا فقط تبدیل
   به کارتِ صفحه‌ی /players است: «دسته»ی رسمی روی کارت، و کارت برای عضوی
   که رنکینگی است ولی پروفایلِ بازیکن نساخته (خواستِ مالک، آذرِ ۱۴۰۵).
   ───────────────────────────────────────────────────────────── */

import { faDigits, type Discipline, type Player } from './players-data'
import type { AgeGroup, Division } from './player-categories'

export interface RankDivision {
  /** کلیدِ جدول: `snooker` | `pocket` */
  sport: string
  /** «آقایان» | «بانوان» */
  gender: string
  /** «دسته برتر» | «دسته یک» | «زیر ۲۱ سال» | «پیشکسوتان» */
  category: string
  rank: number
}

export interface RankedMember {
  /** نام همان‌طور که در جدولِ رنکینگ آمده */
  name: string
  city: string
  province: string
  gender: 'm' | 'f'
  divisions: RankDivision[]
  /** پروفایلِ بازیکنِ تأییدشده‌ی همین عضو؛ null ⟵ کارت به جدولِ رنکینگ می‌رود */
  playerSlug: string | null
}

const SPORT: Record<string, { discipline: Discipline; fa: string }> = {
  snooker: { discipline: 'snooker', fa: 'اسنوکر' },
  pocket:  { discipline: 'pool',    fa: 'پاکت بیلیارد' },
}

/* «دسته»ی اصلیِ کسی که در چند جدول است (مثلاً دسته برتر و پیشکسوتان) */
const CATEGORY_ORDER = ['دسته برتر', 'دسته یک', 'پیشکسوتان', 'زیر ۲۱ سال']
const catOrder = (c: string) => {
  const i = CATEGORY_ORDER.indexOf(c)
  return i < 0 ? CATEGORY_ORDER.length : i
}

const AGE_OF: Record<string, AgeGroup> = { 'زیر ۲۱ سال': 'u21', 'پیشکسوتان': 'senior' }
const DIVISION_OF: Record<string, Division> = { 'دسته برتر': 'premier', 'دسته یک': 'first' }

const disciplineOf = (sport: string): Discipline => SPORT[sport]?.discipline ?? 'snooker'

/** بالاترین دسته؛ در دسته‌ی برابر، همان رشته‌ی کارت و بعد رتبه‌ی بهتر */
export function primaryDivision(divs: RankDivision[], discipline?: Discipline): RankDivision | undefined {
  const same = (d: RankDivision) => (discipline && disciplineOf(d.sport) === discipline ? 0 : 1)
  return [...divs].sort((a, b) => catOrder(a.category) - catOrder(b.category) || same(a) - same(b) || a.rank - b.rank)[0]
}

/** «دسته برتر اسنوکر آقایان · رتبه‌ی ۲» */
export function divisionFull(d: RankDivision): string {
  return `${d.category} ${SPORT[d.sport]?.fa ?? d.sport} ${d.gender} · رتبه‌ی ${faDigits(d.rank)}`
}

/** برچسبِ کوتاهِ کارت: «دسته برتر» — رشته فقط وقتی با رشته‌ی کارت فرق دارد */
function divisionLabel(d: RankDivision, discipline: Discipline): string {
  return disciplineOf(d.sport) === discipline ? d.category : `${d.category} ${SPORT[d.sport]?.fa ?? d.sport}`
}

/** همان پیوندِ مستقیمی که جست‌وجوی سایت به /ranking می‌سازد */
export function rankingHref(d: RankDivision, name: string): string {
  const q = new URLSearchParams({ sport: d.sport, gender: d.gender, cat: d.category, name: name.trim(), rank: String(d.rank) })
  return `/ranking?${q}`
}

/** دسته‌ی رسمی روی کارتِ پروفایلی که مالکش همین عضو است */
export function withDivision(p: Player, m: RankedMember): Player {
  const d = primaryDivision(m.divisions, p.discipline)
  return d ? { ...p, division: { label: divisionLabel(d, p.discipline), full: divisionFull(d) } } : p
}

/** کارت برای عضوِ رنکینگی‌ای که پروفایلِ بازیکن ندارد */
export function rankedMemberToPlayer(m: RankedMember): Player | null {
  const d = primaryDivision(m.divisions)
  if (!d) return null
  const discipline = disciplineOf(d.sport)
  /* رشته‌ها برای فیلترِ «اسنوکر / پاکت» — کسی که در هر دو جدول است در هر دو دیده شود */
  const disciplines = m.divisions
    .filter((x, i, all) => all.findIndex(y => y.sport === x.sport) === i)
    .map(x => ({ discipline: disciplineOf(x.sport), ageGroup: AGE_OF[x.category] ?? 'adult', division: DIVISION_OF[x.category] ?? '' as const }))
  return {
    id: m.playerSlug ?? `ranked:${m.name}`,
    name: m.name,
    nameEn: '',
    discipline,
    disciplines,
    city: m.city,
    province: m.province,
    country: 'ایران',
    national: false,
    gender: m.gender,
    youth: d.category === 'زیر ۲۱ سال',
    tone: discipline === 'pool' ? 'night' : 'felt',
    scene: '/images/shop/snooker-table.webp',
    photo: '',
    intro: `${divisionFull(d)} در جدولِ رسمیِ رنکینگ`,
    bio: [],
    careerStart: '—',
    highlights: [],
    tournaments: [],
    albums: [],
    gallery: [],
    videos: [],
    tags: [],
    division: { label: divisionLabel(d, discipline), full: divisionFull(d) },
    href: m.playerSlug ? undefined : rankingHref(d, m.name),
  }
}

/* پاسخِ سرورِ خودمان است، ولی شکلِ نادرست نباید صفحه را بشکند */
const isDivision = (x: unknown): x is RankDivision => {
  const d = x as RankDivision | null
  return !!d && typeof d.sport === 'string' && typeof d.gender === 'string' && typeof d.category === 'string' && Number.isInteger(d.rank)
}
const isMember = (x: unknown): x is RankedMember => {
  const m = x as RankedMember | null
  return !!m && typeof m.name === 'string' && m.name.trim() !== '' && typeof m.city === 'string'
    && typeof m.province === 'string' && (m.gender === 'm' || m.gender === 'f')
    && Array.isArray(m.divisions) && m.divisions.every(isDivision)
    && (m.playerSlug === null || typeof m.playerSlug === 'string')
}

/** null ⟵ خطا (صفحه بی‌دسته و بی‌کارتِ رنکینگی می‌ماند، نه شکسته) */
export async function fetchRankedMembers(): Promise<RankedMember[] | null> {
  try {
    const r = await fetch('/api/players/ranked')
    if (!r.ok) return null
    const j = (await r.json()) as { members?: unknown }
    return Array.isArray(j.members) ? j.members.filter(isMember) : null
  } catch (err) {
    console.error('[players] ranked members load failed', err)
    return null
  }
}
