'use client'

/* ─────────────────────────────────────────────────────────────
   «آمارِ پروفایل» در پنلِ مربی (آذرِ ۱۴۰۵) — بازدید و درخواستِ ۳۰ روزِ
   اخیر و میانه‌ی زمانِ پاسخ. داده از api/coach/stats؛ عددی که نداریم «—» است،
   نه صفرِ ساختگی. بی پروفایلِ مربی چیزی رندر نمی‌شود.
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useState } from 'react'
import { Eye, Inbox, Timer } from 'lucide-react'
import { apiFetch } from '../../lib/http'
import { toFaDigits } from '../../lib/jalali'
import { Button } from '../ui/Button'

interface Stats { hasProfile: boolean; views30?: number | null; requests30?: number; responseMedianMin?: number | null; answered90?: number }
type State = { s: 'loading' } | { s: 'error' } | { s: 'ready'; d: Stats }

/** «۴۰ دقیقه» / «۳ ساعت» / «۲ روز» */
function duration(min: number): string {
  if (min < 60) return `${toFaDigits(Math.max(1, Math.round(min)))} دقیقه`
  const h = min / 60
  if (h < 48) return `${toFaDigits(Math.round(h))} ساعت`
  return `${toFaDigits(Math.round(h / 24))} روز`
}

function Tile({ icon, value, label, sub }: { icon: React.ReactNode; value: string; label: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line/[.08] bg-surface p-4">
      <span className="flex items-center gap-2 text-xs font-semibold text-ink-2">{icon}{label}</span>
      <b className="text-xl font-semibold text-ink">{value}</b>
      {sub && <span className="text-xs text-ink-3">{sub}</span>}
    </div>
  )
}

export function CoachStatsCard() {
  const [state, setState] = useState<State>({ s: 'loading' })

  const load = useCallback(async () => {
    try {
      const r = await apiFetch('/api/coach/stats', { cache: 'no-store' })
      if (!r.ok) { setState({ s: 'error' }); return }
      setState({ s: 'ready', d: await r.json() as Stats })
    } catch (e) {
      console.error('[coach-stats]', e)
      setState({ s: 'error' })
    }
  }, [])
  useEffect(() => { void load() }, [load])

  if (state.s === 'ready' && !state.d.hasProfile) return null

  return (
    <section aria-labelledby="cst-h" className="rounded-panel border border-line/10 bg-surface p-6 shadow-e0">
      <h2 id="cst-h" className="text-xl font-semibold text-ink">آمار پروفایل</h2>
      <p className="mt-1 text-xs text-ink-3">۳۰ روز اخیر</p>

      {state.s === 'loading' && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری">
          {[0, 1, 2].map(i => <div key={i} className="h-24 rounded-card bg-line/[.06]" />)}
        </div>
      )}

      {state.s === 'error' && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-ink-2">آمار بارگذاری نشد</p>
          <Button size="sm" variant="secondary" onClick={() => { setState({ s: 'loading' }); void load() }}>تلاش دوباره</Button>
        </div>
      )}

      {state.s === 'ready' && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Tile icon={<Eye size={14} aria-hidden />} label="بازدید پروفایل"
            value={state.d.views30 == null ? '—' : toFaDigits(state.d.views30)}
            sub={state.d.views30 == null ? 'شمارش بازدید به‌زودی فعال می‌شود' : undefined} />
          <Tile icon={<Inbox size={14} aria-hidden />} label="درخواست شاگرد" value={toFaDigits(state.d.requests30 ?? 0)} />
          <Tile icon={<Timer size={14} aria-hidden />} label="زمان معمول پاسخ شما"
            value={state.d.responseMedianMin == null ? '—' : duration(state.d.responseMedianMin)}
            sub={state.d.responseMedianMin == null
              ? 'پس از اولین «تماس گرفتم» محاسبه می‌شود'
              : `میانه‌ی ${toFaDigits(state.d.answered90 ?? 0)} درخواست در ۹۰ روز اخیر`} />
        </div>
      )}
    </section>
  )
}
