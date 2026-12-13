/* ─────────────────────────────────────────────────────────────
   چهار مربیِ تازه‌ثبت‌نامِ صفحه‌ی اصلی (آذرِ ۱۴۰۵).

   همان قاعده‌ی فهرستِ عمومیِ /coaches (فقط تأییدشده، lib/profiles/server)،
   بی پروفایلِ نمایشی، به ترتیبِ تاریخِ *ساختِ* پروفایل — «آخرین مربیانی که
   ثبت‌نام کردند»، نه آن‌که تازه پروفایلش را ویرایش کرده.

   شکلِ باریک: این داده در HTMLِ صفحه‌ی اصلی برای هر بازدیدکننده می‌نشیند.
   خطا یا دیرکرد ⟵ فهرستِ خالی و سکشن پنهان؛ صفحه‌ی اصلی منتظرش نمی‌ماند.
   ───────────────────────────────────────────────────────────── */

import 'server-only'
import { listProfiles } from './profiles/server'
import { disciplineLabel } from './coach/meta'
import { thumbUrl } from './media/thumb'
import { TIMED_OUT, withTimeout } from './seo/timeout'

export interface HomeCoach {
  slug: string
  name: string
  photo: string
  cover: string
  city: string
  /** برچسبِ فارسیِ رشته‌ها، به ترتیبِ خودِ پروفایل */
  disciplines: string[]
  verified: boolean
  /** امتیازِ کاربران (تریگرِ profile_reviews)؛ count صفر یعنی «هنوز نظری نیست» */
  ratingAvg: number
  ratingCount: number
}

export const HOME_COACHES_COUNT = 4

/* ── انتخابِ دستیِ مالک (آذرِ ۱۴۰۵) ──
   PINNED همیشه در چهارتا هست (به‌جای قدیمی‌ترینِ بقیه)، HIDDEN هیچ‌وقت در صفحه‌ی
   اصلی نمی‌آید (در /coaches می‌ماند). نامک‌ها همان نشانیِ صفحه‌ی مربی‌اند.
   اگر روزی جایگاهِ تبلیغاتیِ مربیان ساخته شد، این دو فهرست به پنلِ ادمین بروند. */
const PINNED = ['siyavoshmozayanicoach']
const HIDDEN = ['raficoach']

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/* نشانیِ واقعی ⟵ بندانگشتی؛ data URLِ کوچکِ پروفایل‌های قدیمی می‌ماند، بزرگش نه
   (همان قاعده‌ی کارتِ فهرست، lib/coach/list-card) */
function image(src: unknown, width: number): string {
  const s = str(src)
  if (/^https?:|^\//.test(s)) return thumbUrl(s, width)
  return s.startsWith('data:') && s.length < 40_000 ? s : ''
}

export async function loadHomeCoaches(): Promise<HomeCoach[]> {
  try {
    const rows = await withTimeout(listProfiles('coach', { status: 'approved' }), 2500)
    if (rows === TIMED_OUT) { console.error('[home-coaches] timed out'); return [] }
    const newest = (a: { createdAt: string }, b: { createdAt: string }) =>
      a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
    const pool = rows.filter(r => !r.isDemo && !HIDDEN.includes(r.slug)).sort(newest)
    const pinned = pool.filter(r => PINNED.includes(r.slug)).slice(0, HOME_COACHES_COUNT)
    const rest = pool.filter(r => !PINNED.includes(r.slug)).slice(0, HOME_COACHES_COUNT - pinned.length)
    return [...rest, ...pinned]
      .sort(newest)
      .map(r => {
        const d = r.data
        const disc = Array.isArray(d.disciplines) ? d.disciplines.filter((k): k is string => typeof k === 'string') : []
        return {
          slug: r.slug,
          name: `${str(d.firstNameFa)} ${str(d.lastNameFa)}`.trim() || r.slug,
          photo: image(d.photo, 240),
          cover: image(d.coverImage, 640),
          city: str(d.city),
          disciplines: disc.map(disciplineLabel),
          verified: r.verified === true,
          ratingAvg: Number(r.ratingAvg) || 0,
          ratingCount: Number(r.ratingCount) || 0,
        }
      })
  } catch (e) {
    console.error('[home-coaches]', e instanceof Error ? e.message : e)
    return []
  }
}
