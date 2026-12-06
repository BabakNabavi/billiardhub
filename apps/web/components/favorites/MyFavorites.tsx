'use client'

/* ─────────────────────────────────────────────────────────────
   «علاقه‌مندی‌ها» — باشگاه‌ها و مربی‌هایی که کاربر قلب زده (آذرِ ۱۴۰۵).

   قلب روی صفحه‌ی باشگاه و مربی بود ولی فهرستی برای دیدنش نبود. فقط همین دو
   نوع؛ FavoriteButton جای دیگری استفاده نمی‌شود. مربی بی پروفایلِ تأییدشده
   (حذف یا تعلیق) نشان داده نمی‌شود — صفحه‌ای ندارد که به آن برود.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/button-classes'
import { apiFetch } from '../../lib/http'
import { toFaDigits } from '../../lib/jalali'
import { notify } from '../../lib/ui/dialogs'
import { useAuthStore } from '../../store/auth.store'
import { forgetFavorite } from '../FavoriteButton'
import { FavoriteRow, type FavItem } from './FavoriteRow'

type Raw = { entity_type: string; entity_id: string; entity: Record<string, unknown> | null }
type State = { s: 'loading' } | { s: 'error' } | { s: 'ready'; list: FavItem[] }
type Tab = 'all' | 'club' | 'coach'

const str = (v: unknown) => (typeof v === 'string' ? v : '')

function toItem(r: Raw): FavItem | null {
  const e = r.entity
  if (!e) return null
  if (r.entity_type === 'club') {
    const images = Array.isArray(e.images) ? e.images : []
    return {
      type: 'club', id: r.entity_id, name: str(e.name) || 'باشگاه', city: str(e.city),
      photo: str(e.logo) || str(images[0]), href: `/clubs/${encodeURIComponent(str(e.slug) || r.entity_id)}`,
    }
  }
  if (r.entity_type === 'coach') {
    const p = e.profile as { slug?: string; name?: string; photo?: string; city?: string } | undefined
    if (!p?.slug) return null
    return {
      type: 'coach', id: r.entity_id, name: p.name || `${str(e.firstName)} ${str(e.lastName)}`.trim() || 'مربی',
      city: p.city ?? '', photo: p.photo ?? '', href: `/coaches/${encodeURIComponent(p.slug)}`,
    }
  }
  return null
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'همه' }, { key: 'club', label: 'باشگاه‌ها' }, { key: 'coach', label: 'مربیان' },
]

export function MyFavorites() {
  const { user, _hydrated, authChecked } = useAuthStore()
  const [state, setState] = useState<State>({ s: 'loading' })
  const [tab, setTab] = useState<Tab>('all')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      const r = await apiFetch('/api/favorites', { cache: 'no-store' })
      if (!r.ok) { setState({ s: 'error' }); return }
      const j = await r.json() as { favorites?: Raw[] }
      setState({ s: 'ready', list: (j.favorites ?? []).map(toItem).filter((x): x is FavItem => x !== null) })
    } catch (e) {
      console.error('[favorites] page', e)
      setState({ s: 'error' })
    }
  }, [])

  const userId = user?.id
  useEffect(() => { if (userId) void load() }, [userId, load])

  const remove = async (it: FavItem) => {
    setBusy(`${it.type}:${it.id}`)
    try {
      const r = await apiFetch(`/api/favorites?entityType=${it.type}&entityId=${encodeURIComponent(it.id)}`, { method: 'DELETE' })
      if (!r.ok) { notify('حذف انجام نشد'); return }
      forgetFavorite(it.type, it.id)
      setState(prev => prev.s !== 'ready' ? prev : { s: 'ready', list: prev.list.filter(x => !(x.type === it.type && x.id === it.id)) })
    } catch {
      notify('ارتباط با سرور برقرار نشد')
    } finally { setBusy('') }
  }

  const shown = useMemo(() => state.s !== 'ready' ? [] : state.list.filter(x => tab === 'all' || x.type === tab), [state, tab])
  const count = (t: Tab) => state.s !== 'ready' ? 0 : t === 'all' ? state.list.length : state.list.filter(x => x.type === t).length

  const head = (
    <header>
      <h1 className="text-3xl font-semibold text-ink">علاقه‌مندی‌ها</h1>
      <p className="mt-2 text-sm text-ink-2">باشگاه‌ها و مربیانی که با قلب ذخیره کرده‌اید</p>
    </header>
  )
  const skeleton = (
    <div className="mt-6 space-y-3 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری">
      {[0, 1, 2].map(i => <div key={i} className="h-20 rounded-card bg-line/[.06]" />)}
    </div>
  )

  if (!_hydrated || !authChecked) return <>{head}{skeleton}</>
  if (!user) {
    return (
      <>
        {head}
        <div className="mt-6 rounded-panel border border-line/10 bg-surface p-6 text-center">
          <p className="text-sm text-ink-2">برای دیدن علاقه‌مندی‌هایتان وارد حساب شوید</p>
          <Link href="/login?next=%2Fdashboard%2Ffavorites" className={buttonClasses({ className: 'mt-4' })}>ورود</Link>
        </div>
      </>
    )
  }

  return (
    <>
      {head}
      {state.s === 'loading' && skeleton}

      {state.s === 'error' && (
        <div className="mt-6 flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm text-ink-2">علاقه‌مندی‌ها بارگذاری نشد</p>
          <Button size="sm" variant="secondary" onClick={() => { setState({ s: 'loading' }); void load() }}>تلاش دوباره</Button>
        </div>
      )}

      {state.s === 'ready' && state.list.length === 0 && (
        <div className="mt-6 rounded-panel border border-line/10 bg-surface p-6 text-center">
          <p className="text-sm text-ink-2">هنوز چیزی ذخیره نکرده‌اید؛ روی صفحه هر باشگاه یا مربی، قلب را بزنید تا این‌جا بماند</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/clubs" className={buttonClasses({ variant: 'secondary' })}>باشگاه‌ها</Link>
            <Link href="/coaches" className={buttonClasses({ variant: 'secondary' })}>مربیان</Link>
          </div>
        </div>
      )}

      {state.s === 'ready' && state.list.length > 0 && (
        <>
          <div role="group" aria-label="نوع" className="mt-6 flex flex-wrap gap-2">
            {TABS.map(t => (
              <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}
                className={`min-h-11 rounded-chip border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep ${
                  tab === t.key ? 'border-gold/50 bg-gold/10 text-gold-text' : 'border-line/[.12] bg-surface text-ink-2 hover:border-gold/40'}`}>
                {t.label} ({toFaDigits(count(t.key))})
              </button>
            ))}
          </div>
          {shown.length === 0
            ? <p className="mt-4 text-sm text-ink-2">در این دسته چیزی ذخیره نکرده‌اید</p>
            : (
              <ul className="mt-4 space-y-3">
                {shown.map(it => (
                  <FavoriteRow key={`${it.type}:${it.id}`} it={it} busy={busy === `${it.type}:${it.id}`} onRemove={x => void remove(x)} />
                ))}
              </ul>
            )}
        </>
      )}
    </>
  )
}
