/* ─────────────────────────────────────────────────────────────
   قیفِ درخواستِ مربیان برای ادمین (آذرِ ۱۴۰۵، فازِ ۱-۷) — محاسبه‌ی خالص.

   بازدید ⟵ درخواست ⟵ «تماس گرفتم». شاخص‌ها همان‌هایی‌اند که گزارشِ ارتقای بخشِ
   مربیان برای داوری خواسته: درصدِ درخواستی که ظرفِ ۲۴ ساعت تماس می‌خورد، میانه‌ی
   زمانِ پاسخ، نسبتِ درخواست به بازدید. «بی‌پاسخ» یعنی هنوز `new` و بیش از ۴۸ ساعت
   از آن گذشته — همان درخواستی که شاگرد را از سایت فراری می‌دهد.

   میانه، نه میانگین (همان دلیلِ آمارِ پنلِ مربی): یک درخواستِ فراموش‌شده‌ی
   دوهفته‌ای میانگین را بی‌معنا می‌کرد.
   ───────────────────────────────────────────────────────────── */

import { toFaDigits } from '../jalali'

export interface FunnelRequest { coach_id: string; status: string; created_at: string; contacted_at: string | null }
export interface FunnelViews { profile_id: string; views: number }

export interface FunnelMetrics {
  views: number | null
  requests: number
  contacted: number
  /** درخواست‌هایی که ۲۴ ساعتشان گذشته — مخرجِ «تماس در ۲۴ ساعت» (تازه‌ترها هنوز فرصت دارند) */
  due24h: number
  contactedIn24h: number
  waiting: number
  responseMedianMin: number | null
}

export interface CoachFunnelRow extends FunnelMetrics { coachId: string }

const H = 60 * 60 * 1000

export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

function metrics(reqs: readonly FunnelRequest[], views: number | null, now: number): FunnelMetrics {
  const minutes: number[] = []
  let due = 0
  let in24 = 0
  let waiting = 0
  for (const r of reqs) {
    const age = now - Date.parse(r.created_at)
    const isDue = age > 24 * H
    if (isDue) due++
    if (r.contacted_at) {
      const m = (Date.parse(r.contacted_at) - Date.parse(r.created_at)) / 60_000
      if (Number.isFinite(m) && m >= 0) {
        minutes.push(m)
        if (isDue && m <= 24 * 60) in24++
      }
    } else if (r.status === 'new' && age > 48 * H) {
      waiting++
    }
  }
  const med = median(minutes)
  return {
    views, requests: reqs.length, contacted: minutes.length, due24h: due, contactedIn24h: in24, waiting,
    responseMedianMin: med === null ? null : Math.round(med),
  }
}

/** `views` = null ⟵ جدولِ بازدید خوانده نشد (صفرِ ساختگی نه) */
export function buildFunnel(
  reqs: readonly FunnelRequest[],
  views: readonly FunnelViews[] | null,
  now: number = Date.now(),
): { total: FunnelMetrics; coaches: CoachFunnelRow[] } {
  const viewsOf = new Map<string, number>()
  for (const v of views ?? []) viewsOf.set(v.profile_id, (viewsOf.get(v.profile_id) ?? 0) + (Number(v.views) || 0))
  const byCoach = new Map<string, FunnelRequest[]>()
  for (const r of reqs) {
    const list = byCoach.get(r.coach_id)
    if (list) list.push(r)
    else byCoach.set(r.coach_id, [r])
  }
  const ids = new Set([...byCoach.keys(), ...viewsOf.keys()])
  const coaches = [...ids].map(id => ({
    coachId: id,
    ...metrics(byCoach.get(id) ?? [], views ? (viewsOf.get(id) ?? 0) : null, now),
  }))
  /* بیشترین بی‌پاسخ اول (کارِ ادمین همان است)، بعد بیشترین درخواست، بعد بازدید */
  coaches.sort((a, b) => b.waiting - a.waiting || b.requests - a.requests || (b.views ?? 0) - (a.views ?? 0))
  const totalViews = views ? [...viewsOf.values()].reduce((a, n) => a + n, 0) : null
  return { total: metrics(reqs, totalViews, now), coaches }
}

/** «۴۰ دقیقه» / «۳ ساعت» / «۲ روز» — زمانِ پاسخ، در پنلِ مربی و قیفِ ادمین */
export function responseDuration(min: number): string {
  if (min < 60) return `${toFaDigits(Math.max(1, Math.round(min)))} دقیقه`
  const h = min / 60
  if (h < 48) return `${toFaDigits(Math.round(h))} ساعت`
  return `${toFaDigits(Math.round(h / 24))} روز`
}

/** درصدِ گرد؛ مخرجِ صفر ⟵ null (نه «۰٪»ِ ساختگی) */
export const pct = (n: number, of: number): number | null => (of > 0 ? Math.round((n / of) * 100) : null)
