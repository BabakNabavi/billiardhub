'use client'

/* ─────────────────────────────────────────────────────────────
   «درخواست‌های کلاس من» — فهرستِ درخواست‌های شاگرد از مربی‌ها (آذرِ ۱۴۰۵).

   پیش از این شاگرد بعد از ارسال هیچ جایی برای دیدنِ وضعیت نداشت جز
   صفحه‌ی همان مربی. پیامک و پوشِ «مربی تماس گرفت» / «بسته شد» به همین‌جا
   می‌آیند (api/coach/requests → notifyStudent).
   صفحه‌بندی با نشانگر، مثلِ صندوقِ مربی.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/button-classes'
import { apiFetch } from '../../lib/http'
import { ask, notify } from '../../lib/ui/dialogs'
import { useAuthStore } from '../../store/auth.store'
import { MyCoachRequestItem, type MyCoachRequest } from './MyCoachRequestItem'

type Page = { requests?: MyCoachRequest[]; nextCursor?: string | null }
type State = { s: 'loading' } | { s: 'error' } | { s: 'ready'; list: MyCoachRequest[]; next: string | null }

const URL_BASE = '/api/coach/requests?role=student'

function Skeleton() {
  return (
    <div className="mt-6 space-y-3 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری">
      {[0, 1, 2].map(i => <div key={i} className="h-28 rounded-card bg-line/[.06]" />)}
    </div>
  )
}

export function MyCoachRequests() {
  const { user, _hydrated, authChecked } = useAuthStore()
  const [state, setState] = useState<State>({ s: 'loading' })
  const [more, setMore] = useState<'idle' | 'loading' | 'error'>('idle')
  const [busy, setBusy] = useState('')

  const fetchPage = useCallback(async (before: string | null): Promise<Page | null> => {
    const r = await apiFetch(before ? `${URL_BASE}&before=${encodeURIComponent(before)}` : URL_BASE, { cache: 'no-store' })
    return r.ok ? await r.json() as Page : null
  }, [])

  const load = useCallback(async () => {
    try {
      const j = await fetchPage(null)
      setState(j ? { s: 'ready', list: j.requests ?? [], next: j.nextCursor ?? null } : { s: 'error' })
    } catch (e) {
      console.error('[my-coach-requests]', e)
      setState({ s: 'error' })
    }
  }, [fetchPage])

  const userId = user?.id
  useEffect(() => { if (userId) void load() }, [userId, load])

  const loadMore = async () => {
    if (state.s !== 'ready' || !state.next) return
    setMore('loading')
    try {
      const j = await fetchPage(state.next)
      if (!j) { setMore('error'); return }
      setState(prev => {
        if (prev.s !== 'ready') return prev
        const seen = new Set(prev.list.map(x => x.id))
        return { s: 'ready', list: [...prev.list, ...(j.requests ?? []).filter(x => !seen.has(x.id))], next: j.nextCursor ?? null }
      })
      setMore('idle')
    } catch (e) {
      console.error('[my-coach-requests] more', e)
      setMore('error')
    }
  }

  const cancel = async (id: string) => {
    if (!(await ask('درخواست لغو شود؟', {
      body: 'مربی دیگر شماره شما را در این درخواست نمی‌بیند. بعدا می‌توانید دوباره درخواست بفرستید', confirmLabel: 'لغو درخواست',
    }))) return
    setBusy(id)
    try {
      const r = await apiFetch('/api/coach/requests', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action: 'cancelled' }),
      })
      if (!r.ok) {
        const j = await r.json().catch(() => ({})) as { message?: string }
        notify(j.message ?? 'لغو درخواست انجام نشد')
        await load()
        return
      }
      setState(prev => prev.s !== 'ready' ? prev : {
        ...prev, list: prev.list.map(x => x.id === id ? { ...x, status: 'cancelled' } : x),
      })
    } catch {
      notify('ارتباط با سرور برقرار نشد')
    } finally { setBusy('') }
  }

  const head = (
    <header>
      <h1 className="text-3xl font-semibold text-ink">درخواست‌های کلاس من</h1>
      <p className="mt-2 text-sm text-ink-2">درخواست‌هایی که برای مربی‌ها فرستاده‌اید؛ زمان کلاس را مربی بعد از تماس با شما هماهنگ می‌کند</p>
    </header>
  )

  if (!_hydrated || !authChecked) return <>{head}<Skeleton /></>
  if (!user) {
    return (
      <>
        {head}
        <div className="mt-6 rounded-panel border border-line/10 bg-surface p-6 text-center">
          <p className="text-sm text-ink-2">برای دیدن درخواست‌هایتان وارد حساب شوید</p>
          <Link href="/login?next=%2Fdashboard%2Fcoach-requests" className={buttonClasses({ className: 'mt-4' })}>ورود</Link>
        </div>
      </>
    )
  }

  return (
    <>
      {head}
      {state.s === 'loading' && <Skeleton />}

      {state.s === 'error' && (
        <div className="mt-6 flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm text-ink-2">درخواست‌ها بارگذاری نشد</p>
          <Button size="sm" variant="secondary" onClick={() => { setState({ s: 'loading' }); void load() }}>تلاش دوباره</Button>
        </div>
      )}

      {state.s === 'ready' && state.list.length === 0 && (
        <div className="mt-6 rounded-panel border border-line/10 bg-surface p-6 text-center">
          <p className="text-sm text-ink-2">هنوز از مربی‌ای درخواست کلاس نفرستاده‌اید</p>
          <Link href="/coaches" className={buttonClasses({ className: 'mt-4' })}>دیدن مربیان</Link>
        </div>
      )}

      {state.s === 'ready' && state.list.length > 0 && (
        <ul className="mt-6 space-y-3">
          {state.list.map(r => (
            <MyCoachRequestItem key={r.id} r={r} busy={busy === r.id} onCancel={id => void cancel(id)} />
          ))}
        </ul>
      )}

      {state.s === 'ready' && state.next && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {more === 'error' && <p role="alert" className="text-sm text-ink-2">بارگذاری ادامه انجام نشد</p>}
          <Button size="sm" variant="secondary" loading={more === 'loading'} onClick={() => void loadMore()}>
            {more === 'error' ? 'تلاش دوباره' : 'درخواست‌های قدیمی‌تر'}
          </Button>
        </div>
      )}
    </>
  )
}
