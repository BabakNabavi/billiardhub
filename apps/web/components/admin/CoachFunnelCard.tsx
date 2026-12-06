'use client'

/* ─────────────────────────────────────────────────────────────
   «قیف درخواست‌ها» بالای صفحه‌ی تأیید مربیان (آذرِ ۱۴۰۵، فازِ ۱-۷).

   بازدید ⟵ درخواست ⟵ تماس، برای کلِ مربیان و برای هر مربی. مربیِ دارای
   درخواستِ بی‌پاسخِ بیش از ۴۸ ساعت اولِ جدول است — همان کسی که ادمین باید
   پیگیری کند. داده از api/admin/coach-funnel؛ عددی که نداریم «—» است.
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Clock, Eye, Inbox, PhoneCall, Timer } from 'lucide-react'
import { apiFetch } from '../../lib/http'
import { toFaDigits } from '../../lib/jalali'
import { pct, responseDuration, type CoachFunnelRow, type FunnelMetrics } from '../../lib/coach/funnel'
import { Tile } from '../coach/CoachStatsCard'
import { Button } from '../ui/Button'

type Row = CoachFunnelRow & { name: string; slug: string }
interface Data { days: number; truncated?: boolean; total: FunnelMetrics; coachCount: number; coaches: Row[] }
type State = { s: 'loading' } | { s: 'error'; msg: string } | { s: 'ready'; d: Data }

const n = (v: number | null) => (v == null ? '—' : toFaDigits(v))
const p = (v: number | null) => (v == null ? '—' : `${toFaDigits(v)}٪`)
const dur = (v: number | null) => (v == null ? '—' : responseDuration(v))

export function CoachFunnelCard() {
  const [days, setDays] = useState<30 | 90>(30)
  const [state, setState] = useState<State>({ s: 'loading' })

  const load = useCallback(async (d: 30 | 90) => {
    setState({ s: 'loading' })
    try {
      const r = await apiFetch(`/api/admin/coach-funnel?days=${d}`, { cache: 'no-store' })
      const j = await r.json().catch(() => null) as (Data & { message?: string }) | null
      if (!r.ok || !j) { setState({ s: 'error', msg: j?.message ?? 'قیف درخواست‌ها بارگذاری نشد' }); return }
      setState({ s: 'ready', d: j })
    } catch (e) {
      console.error('[coach-funnel]', e)
      setState({ s: 'error', msg: 'اتصال برقرار نشد' })
    }
  }, [])
  useEffect(() => { void load(days) }, [load, days])

  const t = state.s === 'ready' ? state.d.total : null

  return (
    <section aria-labelledby="cfn-h" className="mb-6 rounded-panel border border-line/10 bg-surface p-6 shadow-e0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cfn-h" className="text-xl font-semibold text-ink">قیف درخواست‌ها</h2>
        <div role="group" aria-label="بازه‌ی زمانی" className="flex gap-2">
          {([30, 90] as const).map(d => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`min-h-11 rounded-chip border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep ${
                days === d ? 'border-gold/50 bg-gold/10 text-gold-text' : 'border-line/[.12] text-ink-2 hover:border-gold/40'}`}>
              {toFaDigits(d)} روز
            </button>
          ))}
        </div>
      </div>

      {state.s === 'loading' && (
        <div role="status" aria-label="در حال بارگذاری" className="mt-4 grid grid-cols-2 gap-3 animate-pulse motion-reduce:animate-none sm:grid-cols-3 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="h-24 rounded-card bg-line/[.06]" />)}
        </div>
      )}

      {state.s === 'error' && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-ink-2">{state.msg}</p>
          <Button size="sm" variant="secondary" onClick={() => void load(days)}>تلاش دوباره</Button>
        </div>
      )}

      {t && state.s === 'ready' && (
        <>
          {state.d.truncated && (
            <p role="status" className="mt-4 text-sm font-semibold text-danger-ink">
              داده‌ها از سقف خواندن بیشتر است؛ عددهای این بازه ناقص‌اند. بازه‌ی ۳۰ روزه را ببینید
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Tile icon={<Eye size={14} aria-hidden />} label="بازدید پروفایل" value={n(t.views)}
              sub={t.views == null ? 'جدول بازدید خوانده نشد' : undefined} />
            <Tile icon={<Inbox size={14} aria-hidden />} label="درخواست" value={n(t.requests)}
              sub={t.views ? `${p(pct(t.requests, t.views))} از بازدیدها` : undefined} />
            <Tile icon={<PhoneCall size={14} aria-hidden />} label="تماس گرفته" value={n(t.contacted)}
              sub={`${p(pct(t.contacted, t.requests))} از درخواست‌ها`} />
            <Tile icon={<Clock size={14} aria-hidden />} label="تماس در ۲۴ ساعت" value={p(pct(t.contactedIn24h, t.due24h))}
              sub={`${n(t.contactedIn24h)} از ${n(t.due24h)} درخواستِ بیش از یک روز`} />
            <Tile icon={<Timer size={14} aria-hidden />} label="میانه زمان پاسخ" value={dur(t.responseMedianMin)} />
            <Tile icon={<Inbox size={14} aria-hidden />} label="بی‌پاسخ بیش از ۴۸ ساعت" value={n(t.waiting)} />
          </div>

          {state.d.coaches.length === 0 ? (
            <p className="mt-6 text-sm text-ink-2">در {toFaDigits(state.d.days)} روز اخیر نه درخواستی ثبت شده و نه بازدیدی شمرده شده است</p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full whitespace-nowrap text-start text-sm">
                <caption className="mb-2 text-start text-xs text-ink-3">
                  {state.d.coachCount > state.d.coaches.length
                    ? `${toFaDigits(state.d.coaches.length)} مربی از ${toFaDigits(state.d.coachCount)}؛ بی‌پاسخ‌ها اول`
                    : 'مربیان؛ بی‌پاسخ‌ها اول'}
                </caption>
                <thead>
                  <tr className="border-b border-line/[.08] text-xs text-ink-3">
                    {['مربی', 'بازدید', 'درخواست', 'تماس', 'میانه پاسخ', 'بی‌پاسخ'].map(h => (
                      <th key={h} scope="col" className="py-2 pe-4 text-start font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {state.d.coaches.map(c => (
                    <tr key={c.coachId} className="border-b border-line/[.06] last:border-0">
                      <th scope="row" className="py-3 pe-4 text-start font-semibold">
                        {c.slug
                          ? <Link href={`/coaches/${c.slug}`} className="rounded-field text-ink hover:text-gold-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">{c.name}</Link>
                          : c.name}
                      </th>
                      <td className="py-3 pe-4 text-ink-2">{n(c.views)}</td>
                      <td className="py-3 pe-4 text-ink-2">{n(c.requests)}</td>
                      <td className="py-3 pe-4 text-ink-2">{n(c.contacted)}{c.requests > 0 && <span className="ms-1 text-xs text-ink-3">({p(pct(c.contacted, c.requests))})</span>}</td>
                      <td className="py-3 pe-4 text-ink-2">{dur(c.responseMedianMin)}</td>
                      <td className={`py-3 pe-4 ${c.waiting ? 'font-semibold text-danger-ink' : 'text-ink-2'}`}>{n(c.waiting)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
