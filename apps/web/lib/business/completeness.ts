/* ─────────────────────────────────────────────────────────────
   «کامل بودن پروفایل» باشگاه و فروشگاه (آذرِ ۱۴۰۵) — محاسبه‌ی خالص.

   همان الگوی lib/coach/completeness: فقط چیزهایی شمرده می‌شوند که
   (۱) در ثبتِ اول اجباری نیستند — نام/شهر/آدرس در هر ردیفِ ثبت‌شده پر است
   و فقط عدد را باد می‌کرد — (۲) بازدیدکننده واقعاً می‌بیندشان، و (۳) راهِ
   انجامشان همین حالا در پنل هست. وزن‌ها هر کدام جمعاً ۱۰۰ است
   (آزمون: scripts/test-business-completeness.mjs).

   مربی محاسبه‌ی خودش را دارد (lib/coach/completeness) و این‌جا فقط
   به همان شکلِ مشترک برگردانده می‌شود تا گزارشِ ادمین سه نوع را کنارِ هم بچیند.

   ⚠️ ورودی از دیتابیس/jsonb است؛ هر آرایه با Array.isArray و هر رشته با
   typeof خوانده می‌شود تا ردیفِ قدیمیِ ناجور کارت را نخواباند.
   ───────────────────────────────────────────────────────────── */

import { coachCompleteness } from '../coach/completeness'

export type BusinessKind = 'club' | 'coach' | 'seller' | 'referee' | 'player'

export interface BizItem {
  key: string
  label: string
  weight: number
  done: boolean
  /** کجای پنل درستش می‌کند — برای باشگاه کلیدِ تب، برای فروشگاه شناسه‌ی فیلد */
  place: string
}

export interface BizCompleteness { score: number; items: BizItem[] }

/** زیرِ این امتیاز، کسب‌وکار در گزارشِ ادمین «ناقص» شمرده می‌شود */
export const INCOMPLETE_BELOW = 60
export const DESC_MIN = 80
export const PHOTOS_MIN = 3

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const filled = (v: unknown) => str(v) !== ''
const chars = (v: unknown) => [...str(v)].length
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

const total = (items: BizItem[]) => items.reduce((s, i) => s + (i.done ? i.weight : 0), 0)

/* ساعتِ کاری: دست‌کم یک روزِ باز. شکلِ jsonb دو نسخه دارد (آرایه یا شیءِ روزها) */
function hasHours(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false
  const days = Array.isArray(v) ? v : Object.values(v as Record<string, unknown>)
  return days.some(d => {
    if (!d || typeof d !== 'object') return false
    const o = d as Record<string, unknown>
    if (o.closed === true || o.isOpen === false || o.open === false) return false
    return filled(o.open) || filled(o.from) || filled(o.start) || o.isOpen === true || o.open === true
  })
}

export interface ClubInput {
  images?: unknown; logo?: unknown; description?: unknown; phone?: unknown
  workingHours?: unknown; latitude?: unknown; longitude?: unknown
  snookerTables?: unknown; pocketTables?: unknown; highballTables?: unknown
  vipSnookerTables?: unknown; vipPocketTables?: unknown
  licenseDocumentUrl?: unknown; iban?: unknown; ibanVerified?: unknown
  [k: string]: unknown
}

export function clubCompleteness(c: ClubInput): BizCompleteness {
  const tables = ['snookerTables', 'pocketTables', 'highballTables', 'vipSnookerTables', 'vipPocketTables']
    .reduce((s, k) => s + num((c as Record<string, unknown>)[k]), 0)
  const items: BizItem[] = [
    { key: 'photos', label: `دست‌کم ${PHOTOS_MIN} عکس از باشگاه`, weight: 20, place: 'gallery', done: list(c.images).filter(filled).length >= PHOTOS_MIN },
    { key: 'desc', label: 'توضیح درباره‌ی باشگاه', weight: 15, place: 'info', done: chars(c.description) >= DESC_MIN },
    { key: 'hours', label: 'ساعات کاری', weight: 15, place: 'hours', done: hasHours(c.workingHours) },
    { key: 'tables', label: 'تعداد میزها', weight: 15, place: 'tables', done: tables > 0 },
    { key: 'phone', label: 'شماره تماس باشگاه', weight: 10, place: 'info', done: filled(c.phone) },
    { key: 'map', label: 'موقعیت روی نقشه', weight: 10, place: 'info', done: num(c.latitude) !== 0 && num(c.longitude) !== 0 },
    { key: 'logo', label: 'لوگو', weight: 5, place: 'info', done: filled(c.logo) },
    { key: 'license', label: 'جواز کسب (برای تیک آبی)', weight: 5, place: 'info', done: filled(c.licenseDocumentUrl) },
    { key: 'bank', label: 'حساب بانکی (برای رزرو آنلاین)', weight: 5, place: 'finance', done: filled(c.iban) && c.ibanVerified === true },
  ]
  return { score: total(items), items }
}

export interface SellerInput {
  logo?: unknown; desc?: unknown; contactPhone?: unknown; phones?: unknown
  address?: unknown; hours?: unknown; instagram?: unknown; whatsapp?: unknown
  gallery?: unknown; banners?: unknown; certificate?: unknown
}

export function sellerCompleteness(s: SellerInput): BizCompleteness {
  const shots = list(s.gallery).filter(x => filled((x as { url?: unknown } | null)?.url) || filled(x)).length
  const cert = s.certificate && typeof s.certificate === 'object' && filled((s.certificate as { url?: unknown }).url)
  const items: BizItem[] = [
    { key: 'logo', label: 'لوگوی فروشگاه', weight: 15, place: 'f-title', done: filled(s.logo) },
    { key: 'desc', label: 'توضیح درباره‌ی فروشگاه', weight: 15, place: 'f-desc', done: chars(s.desc) >= DESC_MIN },
    { key: 'phone', label: 'شماره تماس', weight: 15, place: 'f-phone', done: filled(s.contactPhone) || list(s.phones).some(filled) },
    { key: 'gallery', label: `دست‌کم ${PHOTOS_MIN} عکس در گالری`, weight: 15, place: 'f-gallery', done: shots >= PHOTOS_MIN },
    { key: 'address', label: 'آدرس فروشگاه', weight: 10, place: 'f-addr', done: filled(s.address) },
    { key: 'hours', label: 'ساعت کاری', weight: 10, place: 'f-hours', done: filled(s.hours) },
    { key: 'social', label: 'اینستاگرام یا واتساپ', weight: 10, place: 'f-insta', done: filled(s.instagram) || filled(s.whatsapp) },
    { key: 'banner', label: 'بنر هدر', weight: 5, place: 'f-banner', done: list(s.banners).some(filled) },
    { key: 'license', label: 'جواز کسب (برای تیک آبی)', weight: 5, place: 'f-license', done: !!cert },
  ]
  return { score: total(items), items }
}

/* ── داور و بازیکن (آذرِ ۱۴۰۵) — فقط برای گزارشِ مدیر؛ place خالی یعنی پیوندِ پنل ندارد ── */
const longest = (...vs: unknown[]) => Math.max(0, ...vs.map(v => (Array.isArray(v) ? [...v.filter(x => typeof x === 'string').join(' ').trim()].length : chars(v))))
const withUrl = (xs: unknown) => list(xs).filter(x => filled((x as { url?: unknown } | null)?.url)).length

export function refereeCompleteness(d: Record<string, unknown>): BizCompleteness {
  const items: BizItem[] = [
    { key: 'photo', label: 'عکس پروفایل', weight: 25, place: '', done: filled(d.photo) },
    { key: 'bio', label: 'معرفی و سوابق داوری', weight: 25, place: '', done: longest(d.fullBio, d.shortBio) >= DESC_MIN },
    { key: 'grades', label: 'درجه‌ی داوری', weight: 20, place: '', done: list(d.grades).length > 0 },
    { key: 'gallery', label: `دست‌کم ${PHOTOS_MIN} عکس در گالری`, weight: 15, place: '', done: withUrl(d.gallery) >= PHOTOS_MIN },
    { key: 'cover', label: 'عکس کاور', weight: 5, place: '', done: filled(d.coverImage) },
    { key: 'cert', label: 'مدرک داوری (برای تیک آبی)', weight: 10, place: '', done: !!(d.certificate && typeof d.certificate === 'object' && filled((d.certificate as { url?: unknown }).url)) },
  ]
  return { score: total(items), items }
}

export function playerCompleteness(d: Record<string, unknown>): BizCompleteness {
  const items: BizItem[] = [
    { key: 'photo', label: 'عکس پروفایل', weight: 25, place: '', done: filled(d.photo) },
    { key: 'bio', label: 'معرفی بازیکن', weight: 25, place: '', done: longest(d.bio, d.intro) >= DESC_MIN },
    { key: 'record', label: 'افتخارات یا مسابقات', weight: 20, place: '', done: list(d.highlights).length > 0 || list(d.tournaments).length > 0 },
    { key: 'gallery', label: `دست‌کم ${PHOTOS_MIN} عکس در گالری`, weight: 15, place: '', done: withUrl(d.gallery) >= PHOTOS_MIN },
    { key: 'scene', label: 'تصویر پس‌زمینه', weight: 5, place: '', done: filled(d.scene) },
    { key: 'club', label: 'باشگاه یا رنکینگ', weight: 10, place: '', done: filled(d.clubName) || filled(d.ranking) },
  ]
  return { score: total(items), items }
}

/** مربی به همان شکلِ مشترک — محاسبه همان lib/coach/completeness است */
export function coachBizCompleteness(d: Record<string, unknown>): BizCompleteness {
  const { score, items } = coachCompleteness(d)
  return { score, items: items.map(i => ({ key: i.key, label: i.label, weight: i.weight, done: i.done, place: i.place })) }
}
