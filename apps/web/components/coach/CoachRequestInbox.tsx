'use client'

/* ─────────────────────────────────────────────────────────────
   صندوقِ درخواست‌های شاگردها — پنلِ مربی (آذرِ ۱۴۰۵).

   هر درخواست یک پیامک هم برای مربی می‌فرستد؛ این‌جا جزئیاتی است که در
   پیامک جا نمی‌شود (سطح، زمان‌های مناسب، پیام). «تماس گرفتم» برنمی‌گردد:
   شرطِ نظر دادنِ شاگرد رویش سوار است (api/coach/requests).
   بی پروفایلِ مربی چیزی نشان نمی‌دهد — این پنل فرمِ ساختِ پروفایل هم هست.
   صفحه‌بندی با نشانگر (`before` = زمانِ آخرین ردیف): مربیِ پرکار صدها درخواست
   دارد و گوشیِ ضعیف همه را یک‌جا نمی‌کشد.
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useState } from 'react'
import { Button } from '../ui/Button'
import { apiFetch } from '../../lib/http'
import { toFaDigits } from '../../lib/jalali'
import { ask, notify } from '../../lib/ui/dialogs'
import { CoachRequestItem, type CoachRequest } from './CoachRequestItem'

type State = { s: 'loading' } | { s: 'error' } | { s: 'hidden' } | { s: 'ready'; list: CoachRequest[]; next: string | null }
type Page = { hasProfile?: boolean; requests?: CoachRequest[]; nextCursor?: string | null }

export function CoachRequestInbox() {
  const [state, setState] = useState<State>({ s: 'loading' })
  const [busy, setBusy] = useState('')
  const [more, setMore] = useState<'idle' | 'loading' | 'error'>('idle')

  /* بعد از هر تغییر از صفحه‌ی اول — صفحه‌های بعدی را دوباره با «نمایش بیشتر» */
  const load = useCallback(async () => {
    try {
      const r = await apiFetch('/api/coach/requests?role=coach', { cache: 'no-store' })
      if (!r.ok) { setState({ s: 'error' }); return }
      const j = await r.json() as Page
      setState(j.hasProfile ? { s: 'ready', list: j.requests ?? [], next: j.nextCursor ?? null } : { s: 'hidden' })
    } catch (e) {
      console.error('[coach-requests] inbox', e)
      setState({ s: 'error' })
    }
  }, [])

  const loadMore = async () => {
    if (state.s !== 'ready' || !state.next) return
    setMore('loading')
    try {
      const r = await apiFetch(`/api/coach/requests?role=coach&before=${encodeURIComponent(state.next)}`, { cache: 'no-store' })
      if (!r.ok) { setMore('error'); return }
      const j = await r.json() as Page
      setState(prev => {
        if (prev.s !== 'ready') return prev
        const seen = new Set(prev.list.map(x => x.id))
        return { s: 'ready', list: [...prev.list, ...(j.requests ?? []).filter(x => !seen.has(x.id))], next: j.nextCursor ?? null }
      })
      setMore('idle')
    } catch (e) {
      console.error('[coach-requests] more', e)
      setMore('error')
    }
  }

  useEffect(() => { void load() }, [load])

  const act = async (id: string, action: 'contacted' | 'closed') => {
    if (action === 'closed' && !(await ask('این درخواست بسته شود؟', {
      body: 'درخواست بسته از کارهای باز بیرون می‌رود و شماره شاگرد دیگر این‌جا دیده نمی‌شود', confirmLabel: 'بستن',
    }))) return
    setBusy(id)
    try {
      const r = await apiFetch('/api/coach/requests', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }),
      })
      if (!r.ok) {
        const j = await r.json().catch(() => ({})) as { message?: string }
        notify(j.message ?? 'ثبت تغییر انجام نشد')
        await load()
        return
      }
      /* همان ردیف در جا — بارگذاریِ دوباره صفحه‌های «قدیمی‌تر» را می‌انداخت */
      setState(prev => prev.s !== 'ready' ? prev : {
        ...prev,
        list: prev.list.map(x => x.id !== id ? x : { ...x, status: action, phone: action === 'closed' ? '' : x.phone }),
      })
    } catch {
      notify('ارتباط با سرور برقرار نشد')
    } finally { setBusy('') }
  }

  if (state.s === 'hidden') return null
  const fresh = state.s === 'ready' ? state.list.filter(r => r.status === 'new').length : 0

  return (
    <section aria-labelledby="cri-h" className="rounded-panel border border-line/10 bg-surface p-6 shadow-e0">
      <div className="flex items-center gap-2">
        <h2 id="cri-h" className="text-xl font-semibold text-ink">درخواست‌های شاگردها</h2>
        {fresh > 0 && (
          <span className="rounded-chip bg-gold/[.12] px-2 py-1 text-xs font-semibold text-gold-text">{toFaDigits(fresh)} تازه</span>
        )}
      </div>

      {state.s === 'loading' && (
        <div className="mt-4 space-y-3 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری">
          <div className="h-24 rounded-card bg-line/[.06]" />
          <div className="h-24 rounded-card bg-line/[.06]" />
        </div>
      )}

      {state.s === 'error' && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-ink-2">درخواست‌ها بارگذاری نشد</p>
          <Button size="sm" variant="secondary" onClick={() => { setState({ s: 'loading' }); void load() }}>تلاش دوباره</Button>
        </div>
      )}

      {state.s === 'ready' && state.list.length === 0 && (
        <p className="mt-3 text-sm text-ink-2">
          هنوز درخواستی نرسیده، شاگردها از صفحه پروفایل شما درخواست کلاس یا مشاوره می‌فرستند و پیامکش برای شما می‌آید
        </p>
      )}

      {state.s === 'ready' && state.list.length > 0 && (
        <ul className="mt-4 space-y-3">
          {state.list.map(r => (
            <CoachRequestItem key={r.id} r={r} busy={busy === r.id} onAction={(id, a) => void act(id, a)} />
          ))}
        </ul>
      )}

      {state.s === 'ready' && state.next && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {more === 'error' && <p role="alert" className="text-sm text-ink-2">بارگذاری ادامه انجام نشد</p>}
          <Button size="sm" variant="secondary" loading={more === 'loading'} onClick={() => void loadMore()}>
            {more === 'error' ? 'تلاش دوباره' : 'نمایش درخواست‌های قدیمی‌تر'}
          </Button>
        </div>
      )}
    </section>
  )
}
