'use client'

/* ویرایشِ صفحه‌ی بی‌صاحب توسطِ مدیر (دی ۱۴۰۵، خواستِ مالک): عکس، کاور، گالری، توضیح،
   تلفن، آدرس و موقعیت — تا صفحه پیش از آمدنِ صاحبش کامل و دیدنی باشد.
   مسیر: GET/PATCH /api/admin/businesses/page — فقط صفحه‌ی بی‌صاحب. */

import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, PencilLine, X } from 'lucide-react'
import { apiFetch } from '../../../lib/http'
import { Button } from '../../ui/Button'
import { DESCRIPTION_MAX, EDIT_SUPPORT, type PageEdit } from '@/lib/business/page-edit'
import { GalleryField, SingleImageField } from './PageImageFields'
import { MapPointField } from './MapPointField'
import { KIND_FA, fa, type BizKind } from './types'

const INPUT = 'w-full min-h-11 rounded-field border border-line/20 bg-white px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

export function EditBusinessDialog({ kind, id, onClose, onSaved }: {
  kind: BizKind; id: string; onClose: () => void; onSaved: () => void
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [meta, setMeta] = useState<{ name: string; href: string } | null>(null)
  const [edit, setEdit] = useState<PageEdit | null>(null)
  const [uploads, setUploads] = useState(0)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const sup = EDIT_SUPPORT[kind]

  const load = useCallback(async () => {
    setState('loading'); setErr('')
    try {
      const r = await apiFetch(`/api/admin/businesses/page?kind=${kind}&id=${encodeURIComponent(id)}`, { cache: 'no-store' })
      const j = await r.json().catch(() => ({})) as { message?: string; name?: string; href?: string; edit?: PageEdit }
      if (!r.ok || !j.edit) { setErr(j.message ?? 'خواندن صفحه انجام نشد'); setState('error'); return }
      setMeta({ name: j.name ?? '', href: j.href ?? '' }); setEdit(j.edit); setState('ready')
    } catch { setErr('خطا در ارتباط با سرور'); setState('error') }
  }, [kind, id])
  useEffect(() => { void load() }, [load])

  const set = <K extends keyof PageEdit>(k: K, v: PageEdit[K]) => setEdit(e => (e ? { ...e, [k]: v } : e))
  const ctx = { kind, id, onBusy: (d: number) => setUploads(n => n + d), onError: setErr }

  const save = async () => {
    if (!edit) return
    setSaving(true); setErr('')
    try {
      const r = await apiFetch('/api/admin/businesses/page', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, id, edit }),
      })
      const j = await r.json().catch(() => ({})) as { message?: string }
      if (!r.ok) { setErr(j.message ?? 'ذخیره انجام نشد'); return }
      onSaved()
    } catch { setErr('خطا در ارتباط با سرور') } finally { setSaving(false) }
  }

  return (
    <div className="adm-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget && !uploads) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="eb-h" className="adm-sheet [--adm-sheet-w:640px]">
        <div className="flex items-start gap-3 border-b border-line/10 p-4">
          <PencilLine size={18} className="mt-1 shrink-0 text-gold-text" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id="eb-h" className="adm-break m-0 text-base font-semibold text-ink">ویرایش صفحه{meta?.name ? `ی ${meta.name}` : ''}</h2>
            <p className="mt-1 text-xs text-ink-2">{KIND_FA[kind]} بی‌صاحب · وقتی صاحبش مالکیت را بگیرد، همه‌ی این‌ها برای او می‌ماند</p>
          </div>
          <button type="button" onClick={onClose} aria-label="بستن" disabled={uploads > 0}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-field border border-line/10 bg-line/[.05] text-ink-2 hover:bg-line/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep disabled:opacity-50">
            <X size={16} aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain p-4">
          {state === 'loading' && (
            <div className="grid gap-3" aria-busy="true" aria-label="در حال بارگذاری">
              {[0, 1, 2].map(i => <div key={i} className="h-20 animate-pulse rounded-card bg-black/[.04]" />)}
            </div>
          )}
          {state === 'error' && (
            <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger-ink">
              {err}<Button size="sm" variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>
            </div>
          )}
          {state === 'ready' && edit && (
            <form id="eb-form" className="grid gap-6" onSubmit={e => { e.preventDefault(); void save() }}>
              <section className="grid gap-4" aria-label="عکس‌ها">
                <SingleImageField label={sup.photo} value={edit.photo} onChange={v => set('photo', v)} ctx={ctx} />
                {sup.cover && <SingleImageField label={sup.cover} value={edit.cover} onChange={v => set('cover', v)} wide ctx={ctx} />}
                <GalleryField label={sup.gallery} value={edit.gallery} ctx={ctx}
                  onChange={next => setEdit(e => (e ? { ...e, gallery: next(e.gallery) } : e))} />
              </section>

              <section className="grid gap-4" aria-label="اطلاعات">
                <div className="adm-field">
                  <label htmlFor="eb-desc">{sup.description}</label>
                  <textarea id="eb-desc" className={`${INPUT} min-h-32 py-2 leading-7`} value={edit.description}
                    maxLength={DESCRIPTION_MAX} onChange={e => set('description', e.target.value)} />
                  <span className="text-xs text-ink-3">{fa([...edit.description].length)} از {fa(DESCRIPTION_MAX)} نویسه · پاراگراف‌ها را با یک خط خالی جدا کنید</span>
                </div>
                {sup.phone && (
                  <div className="adm-field">
                    <label htmlFor="eb-phone">شماره تماس عمومی</label>
                    <input id="eb-phone" className={INPUT} dir="ltr" inputMode="tel" autoComplete="off" maxLength={40}
                      value={edit.phone} onChange={e => set('phone', e.target.value)} />
                  </div>
                )}
                {sup.address && (
                  <div className="adm-field">
                    <label htmlFor="eb-addr">آدرس</label>
                    <input id="eb-addr" className={INPUT} maxLength={400} required={kind === 'club'}
                      value={edit.address} onChange={e => set('address', e.target.value)} />
                  </div>
                )}
                {sup.map && <MapPointField lat={edit.latitude} lng={edit.longitude} onChange={(la, lo) => setEdit(e => (e ? { ...e, latitude: la, longitude: lo } : e))} />}
              </section>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line/10 p-4">
          {err && state === 'ready' && <p role="alert" className="w-full text-sm font-semibold text-danger-ink">{err}</p>}
          {meta?.href && (
            <a href={meta.href} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 rounded-field px-3 text-sm font-semibold text-ink-2 hover:bg-black/5">
              <ExternalLink size={14} aria-hidden />دیدن صفحه
            </a>
          )}
          <span className="flex-1" />
          <Button type="button" variant="secondary" onClick={onClose} disabled={uploads > 0}>انصراف</Button>
          <Button type="submit" form="eb-form" loading={saving} disabled={state !== 'ready' || uploads > 0}>
            {uploads > 0 ? 'صبر کنید تا عکس‌ها بارگذاری شوند' : 'ذخیره'}
          </Button>
        </div>
      </div>
    </div>
  )
}
