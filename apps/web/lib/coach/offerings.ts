/* ─────────────────────────────────────────────────────────────
   انواع کلاس و بسته‌های مربی (آذرِ ۱۴۰۵، فازِ ۲-۱) — فقط نمایش.

   «جلسه‌ی خصوصی حضوری» همان مبلغ و مدتِ ستون‌های ردیف است (`session_price`،
   `session_min`، مهاجرتِ ۰۹۱) و کارتِ فهرست و فیلترِ قیمت از آن می‌خوانند؛ این‌جا
   فقط انواعِ *دیگر* و بسته‌ها، داخلِ `profiles.data` (بی‌مهاجرت):
     • `offerings` — کلینیک گروهی، آنلاین/بازبینی ویدیو، مشاوره؛ از هر نوع یکی.
     • `packages`  — بسته‌ی آموزشیِ چندجلسه‌ای: تعدادِ جلسه، مبلغ، عنوانِ اختیاری و
                     سرفصل‌هایی که در آن آموزش داده می‌شود. «مهلتِ استفاده» (آذرِ ۱۴۰۵)
                     به خواستِ مالک برداشته شد؛ `validWeeks`ِ ردیف‌های قدیمی نادیده می‌ماند.

   پرداخت و ثبتِ مصرفِ بسته در سایت نیست (تصمیمِ مالک: نه درگاه، نه کمیسیون)؛
   شاگرد با همان فرمِ درخواست سراغِ مربی می‌رود و `requestOfferParam` پیامش را
   پیش‌پر می‌کند.

   مبلغ ۰ یعنی «توافقی» — همان قاعده‌ی جلسه‌ی خصوصی.

   ⚠️ همین پاک‌سازها هم در ذخیره‌ی سرور (lib/profiles/server.sanitizeProfileData)
   اجرا می‌شوند و هم در خواندنِ مرورگر — jsonb هر شکلی ممکن است داشته باشد.
   ───────────────────────────────────────────────────────────── */

import { toFaDigits } from '../jalali'

export const OFFERING_KINDS = [
  { key: 'group', label: 'کلینیک گروهی', hint: 'چند شاگرد با هم، معمولاً در باشگاه' },
  { key: 'online', label: 'آنلاین (تماس تصویری یا بازبینی ویدیو)', hint: 'تماس تصویری، یا شاگرد ویدیوی بازی‌اش را می‌فرستد و مربی بازبینی می‌کند' },
  { key: 'consult', label: 'مشاوره', hint: 'برنامه‌ی تمرین، انتخاب چوب، آمادگی مسابقه' },
] as const

export type OfferingKind = typeof OFFERING_KINDS[number]['key']

export interface CoachOffering {
  kind: OfferingKind
  minutes: number
  /** تومان؛ ۰ ⟵ توافقی */
  price: number
  /** فقط کلینیک گروهی: سقفِ شاگرد */
  groupMax?: number
  note?: string
}

export interface CoachPackage {
  id: string
  sessions: number
  /** کلِ بسته، تومان؛ ۰ ⟵ توافقی */
  price: number
  /** مثلاً «آموزش پایه‌ی اسنوکر» — نبودش ⟵ «بسته‌ی ۸ جلسه‌ای» */
  title?: string
  /** سرفصل‌هایی که در بسته آموزش داده می‌شود، هر کدام یک سطر */
  topics?: string[]
}

export const PRICE_MAX = 500_000_000 // همان سقفِ ستونِ session_price (lib/profiles/server)
export const MINUTES = { min: 15, max: 480 } as const // همان سقفِ ستونِ session_min
export const GROUP_MAX = { min: 2, max: 20 } as const
export const PACKAGE_SESSIONS = { min: 2, max: 30 } as const
export const PACKAGE_TITLE_MAX = 50
export const PACKAGE_TOPICS_MAX = 8
export const PACKAGE_TOPIC_MAX = 70
export const PACKAGES_MAX = 3
export const NOTE_MAX = 80

const KIND_KEYS = OFFERING_KINDS.map(k => k.key) as readonly string[]
export const offeringLabel = (k: string) => OFFERING_KINDS.find(x => x.key === k)?.label ?? ''

const int = (v: unknown) => (typeof v === 'number' || typeof v === 'string') && String(v).trim() !== '' ? Math.round(Number(v)) : NaN
const inRange = (v: unknown, r: { min: number; max: number }) => {
  const n = int(v)
  return Number.isFinite(n) && n >= r.min && n <= r.max ? n : null
}
const price = (v: unknown) => {
  const n = int(v)
  return Number.isFinite(n) ? Math.max(0, Math.min(PRICE_MAX, n)) : 0
}
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)

/** هر شکلی ⟵ فهرستِ معتبر، به ترتیبِ OFFERING_KINDS و بی‌تکرار. مدتِ نامعتبر ⟵ ۶۰ */
export function cleanOfferings(raw: unknown): CoachOffering[] {
  if (!Array.isArray(raw)) return []
  const byKind = new Map<OfferingKind, CoachOffering>()
  for (const r of raw) {
    const o = obj(r)
    if (!o || typeof o.kind !== 'string' || !KIND_KEYS.includes(o.kind)) continue
    const kind = o.kind as OfferingKind
    if (byKind.has(kind)) continue
    const note = typeof o.note === 'string' ? o.note.trim().slice(0, NOTE_MAX) : ''
    const groupMax = kind === 'group' ? inRange(o.groupMax, GROUP_MAX) : null
    byKind.set(kind, {
      kind, minutes: inRange(o.minutes, MINUTES) ?? 60, price: price(o.price),
      ...(groupMax ? { groupMax } : {}), ...(note ? { note } : {}),
    })
  }
  return OFFERING_KINDS.flatMap(k => byKind.get(k.key) ?? [])
}

/** سرفصل‌ها از آرایه یا متنِ چندخطی ⟵ سطرهای کوتاه‌شده، بی‌خالی و بی‌تکرار */
export function cleanTopics(raw: unknown): string[] {
  const lines: unknown[] = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split('\n') : []
  const out: string[] = []
  for (const l of lines) {
    if (typeof l !== 'string') continue
    const t = l.replace(/^[\s•\-–*·]+/, '').trim().slice(0, PACKAGE_TOPIC_MAX)
    if (t && !out.includes(t)) out.push(t)
    if (out.length === PACKAGE_TOPICS_MAX) break
  }
  return out
}

/** بسته‌ی بی‌جلسه‌ی معتبر حذف می‌شود؛ ترتیب به تعدادِ جلسه */
export function cleanPackages(raw: unknown): CoachPackage[] {
  if (!Array.isArray(raw)) return []
  const out: CoachPackage[] = []
  for (const r of raw) {
    const o = obj(r)
    const sessions = o && inRange(o.sessions, PACKAGE_SESSIONS)
    if (!o || !sessions) continue
    const id = typeof o.id === 'string' && /^[a-z0-9]{1,24}$/i.test(o.id) ? o.id : `p${sessions}`
    if (out.some(p => p.id === id)) continue
    const title = typeof o.title === 'string' ? o.title.trim().slice(0, PACKAGE_TITLE_MAX) : ''
    const topics = cleanTopics(o.topics)
    out.push({ id, sessions, price: price(o.price), ...(title ? { title } : {}), ...(topics.length ? { topics } : {}) })
    if (out.length === PACKAGES_MAX) break
  }
  return out.sort((a, b) => a.sessions - b.sessions)
}

/** مشکلِ ورودیِ پنل پیش از ذخیره — پاک‌سازِ سرور ردیفِ خراب را بی‌صدا می‌اندازد، پس فرم باید بگوید */
export function offeringsProblems(offerings: readonly CoachOffering[], packages: readonly CoachPackage[]): string[] {
  const out: string[] = []
  for (const o of offerings) {
    if (o.price > PRICE_MAX) out.push(`مبلغ «${offeringLabel(o.kind)}» بیش از سقف ${toFaDigits(PRICE_MAX / 1_000_000)} میلیون تومان است`)
    if (!inRange(o.minutes, MINUTES)) out.push(`مدت «${offeringLabel(o.kind)}» باید بین ${toFaDigits(MINUTES.min)} تا ${toFaDigits(MINUTES.max)} دقیقه باشد`)
    if (o.kind === 'group' && o.groupMax != null && !inRange(o.groupMax, GROUP_MAX)) {
      out.push(`حداکثر شاگرد کلینیک گروهی باید بین ${toFaDigits(GROUP_MAX.min)} تا ${toFaDigits(GROUP_MAX.max)} نفر باشد`)
    }
  }
  packages.forEach((p, i) => {
    if (!inRange(p.sessions, PACKAGE_SESSIONS)) out.push(`تعداد جلسه‌ی بسته‌ی ${toFaDigits(i + 1)} باید بین ${toFaDigits(PACKAGE_SESSIONS.min)} تا ${toFaDigits(PACKAGE_SESSIONS.max)} باشد`)
    if (p.price > PRICE_MAX) out.push(`مبلغ بسته‌ی ${toFaDigits(i + 1)} بیش از سقف ${toFaDigits(PRICE_MAX / 1_000_000)} میلیون تومان است`)
    /* عنوان و پیوندِ بسته تعدادِ جلسه است — دو بسته‌ی هم‌جلسه روی پروفایل یکی دیده می‌شدند */
    if (inRange(p.sessions, PACKAGE_SESSIONS) && packages.findIndex(x => x.sessions === p.sessions) < i) out.push(`دو بسته با ${toFaDigits(p.sessions)} جلسه دارید؛ تعداد جلسه‌ی بسته‌ها باید فرق کند`)
  })
  return out
}

/** هر جلسه در بسته، و درصدِ کمتر از جلسه‌ی خصوصیِ تکی — فقط وقتی هر دو مبلغ معلوم است و واقعاً
 *  ارزان‌تر. درصد رو به پایین (۰٫۶٪ «۱٪» نشود)؛ هر جلسه گرد به هزار تومان، مثلِ برچسب‌های مبلغ */
export function packageUnit(p: CoachPackage, singlePrice: number): { perSession: number; savePct: number | null } | null {
  if (!(p.price > 0) || !(p.sessions > 0)) return null
  const raw = p.price / p.sessions
  if (raw < 1) return null
  /* گرد به هزار تومان فقط برای مبلغِ واقعی — زیرِ صد هزار، گردکردن با «٪ کمتر» تناقض می‌ساخت */
  const perSession = raw >= 100_000 ? Math.round(raw / 1000) * 1000 : Math.round(raw)
  /* با عددِ صحیح: (1 - 5.4e6/6e6)*100 در ممیزِ شناور ۹٫۹۹۹… است و «۹٪» می‌شد */
  const singleTotal = p.sessions * singlePrice
  const save = singlePrice > 0 ? Math.floor(((singleTotal - p.price) * 100) / singleTotal) : 0
  return { perSession, savePct: save >= 1 ? save : null }
}

/* ── پیوند از پروفایل به فرمِ درخواست ── `?offer=group` یا `?offer=pkg-8` */
export function requestOfferParam(o: { kind: OfferingKind } | { sessions: number }): string {
  return 'kind' in o ? o.kind : `pkg-${o.sessions}`
}

/** `?offer=` ⟵ نوعِ درخواست (همان دو نوعِ API) و آغازِ پیام؛ ناشناخته ⟵ null */
export function offerPrefill(param: string | null): { kind: 'class' | 'consult'; message: string } | null {
  if (!param) return null
  const pkg = /^pkg-(\d{1,2})$/.exec(param)
  if (pkg) {
    const n = inRange(pkg[1], PACKAGE_SESSIONS)
    return n ? { kind: 'class', message: `درباره‌ی بسته‌ی ${toFaDigits(n)} جلسه‌ای: ` } : null
  }
  if (!KIND_KEYS.includes(param)) return null
  return { kind: param === 'consult' ? 'consult' : 'class', message: param === 'consult' ? '' : `درباره‌ی ${offeringLabel(param)}: ` }
}
