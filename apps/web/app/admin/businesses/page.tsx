'use client'

/* ─────────────────────────────────────────────────────────────
   گزارشِ کسب‌وکارها (آذرِ ۱۴۰۵) — کلیدِ «businesses».

   یک‌جا: همه‌ی باشگاه‌ها، مربیان و فروشگاه‌ها با وضعیت، درصدِ تکمیل و آمارِ
   واقعیِ ۳۰ روز؛ کسانی که نقشِ کسب‌وکار گرفته‌اند ولی صفحه نساخته‌اند؛ قیفِ
   ثبت‌نام؛ درخواست‌های مالکیت؛ و ساختِ صفحه برای کسب‌وکارِ تازه.

   تأیید/رد و تیکِ آبیِ هر نوع همچنان در صفحه‌ی خودش است (/admin/clubs و …)؛
   این‌جا فقط پیوند می‌دهد تا دو جای متفاوت برای یک کار نباشد.
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Briefcase, Phone, Plus, RefreshCw } from 'lucide-react'
import { apiFetch } from '../../../lib/http'
import { AdminHeader } from '../../../components/admin/AdminHeader'
import TabStrip from '../../../components/ui/TabStrip'
import { Button } from '../../../components/ui/Button'
import { notify } from '../../../lib/ui/dialogs'
import { BusinessRows } from '../../../components/admin/business/BusinessRows'
import { ClaimsPanel } from '../../../components/admin/business/ClaimsPanel'
import { FunnelCards } from '../../../components/admin/business/FunnelCards'
import { NewBusinessDialog } from '../../../components/admin/business/NewBusinessDialog'
import { EditBusinessDialog } from '../../../components/admin/business/EditBusinessDialog'
import { BIZ_KINDS, KIND_FA, dateFa, fa, type BizKind, type Report } from '../../../components/admin/business/types'

type Filter = 'all' | 'active' | 'inactive' | 'incomplete' | 'claimable'

export default function AdminBusinesses() {
  const [data, setData] = useState<Report | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [kind, setKind] = useState<BizKind | 'all'>('all')
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  /* صفحه‌ی بی‌صاحبی که مدیر دارد کاملش می‌کند — بعد از «ساخت صفحه» هم مستقیم باز می‌شود */
  const [editing, setEditing] = useState<{ kind: BizKind; id: string } | null>(null)

  const load = useCallback(async () => {
    setState('loading'); setErr('')
    try {
      const r = await apiFetch('/api/admin/businesses', { cache: 'no-store' })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setErr((j as { message?: string }).message ?? 'خواندن گزارش انجام نشد'); setState('error'); return }
      setData(j as Report); setState('ready')
    } catch { setErr('خطا در ارتباط با سرور'); setState('error') }
  }, [])
  useEffect(() => { void load() }, [load])

  const rows = useMemo(() => {
    if (!data) return []
    const needle = q.trim()
    return data.rows.filter(r =>
      (kind === 'all' || r.kind === kind)
      && (filter === 'all'
        || (filter === 'active' && r.status === 'active')
        || (filter === 'inactive' && r.status !== 'active')
        || (filter === 'incomplete' && r.score < data.incompleteBelow)
        || (filter === 'claimable' && r.claimable))
      && (!needle || r.name.includes(needle) || r.city.includes(needle)))
  }, [data, filter, kind, q])

  const count = (f: Filter) => data ? data.rows.filter(r => (kind === 'all' || r.kind === kind) && (
    f === 'all' || (f === 'active' && r.status === 'active') || (f === 'inactive' && r.status !== 'active')
    || (f === 'incomplete' && r.score < data.incompleteBelow) || (f === 'claimable' && r.claimable))).length : undefined

  return (
    <main className="adm-page">
      <AdminHeader
        icon={<Briefcase size={26} className="text-gold-text" aria-hidden />}
        title="گزارش کسب‌وکارها"
        description="باشگاه‌ها، مربیان، فروشگاه‌ها، داوران و بازیکنان: وضعیت، درصد تکمیل پروفایل و آمار واقعی ۳۰ روز اخیر"
        actions={
          <div className="adm-actions">
            <Button variant="secondary" icon={<RefreshCw size={15} aria-hidden />} onClick={() => void load()} loading={state === 'loading'}>بازخوانی</Button>
            <Button icon={<Plus size={15} aria-hidden />} onClick={() => setCreating(true)}>ساخت صفحه</Button>
          </div>
        } />

      {state === 'loading' && !data && (
        <div className="grid gap-3" aria-busy="true" aria-label="در حال بارگذاری">
          {[0, 1, 2].map(i => <div key={i} className="adm-card h-28 animate-pulse bg-black/[.03]" />)}
        </div>
      )}
      {state === 'error' && (
        <div role="alert" className="adm-card flex flex-wrap items-center gap-3 text-sm text-danger-ink">
          {err}<Button size="sm" variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>
        </div>
      )}

      {data && (
        <>
          {(!data.ready.events || !data.ready.claims) && (
            <p className="adm-card text-sm leading-7 text-ink-2">
              آمار کلیک و بازدید باشگاه و فروشگاه، شروع ثبت‌نام و درخواست مالکیت پس از اجرای مهاجرت ۱۲۲ روی دیتابیس فعال می‌شوند. تا آن موقع جای عدد «—» نوشته می‌شود، نه صفر
            </p>
          )}

          <ClaimsPanel claims={data.claims} onDone={() => void load()} />
          <FunnelCards funnel={data.funnel} months={data.months} />

          <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" aria-labelledby="list-h">
            <h2 id="list-h" className="text-base font-semibold text-ink">کسب‌وکارها ({fa(data.rows.length)})</h2>
            <div className="adm-toolbar">
              <input type="search" aria-label="جست‌وجوی نام یا شهر" placeholder="جست‌وجوی نام یا شهر" value={q} onChange={e => setQ(e.target.value)}
                className="min-h-11 rounded-field border border-line/20 bg-white px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep" />
              <select aria-label="نوع کسب‌وکار" value={kind} onChange={e => setKind(e.target.value as BizKind | 'all')}
                className="min-h-11 rounded-field border border-line/20 bg-white px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                <option value="all">همه‌ی انواع</option>
                {BIZ_KINDS.map(k => <option key={k} value={k}>{KIND_FA[k]}</option>)}
              </select>
            </div>
            <TabStrip value={filter} onChange={k => setFilter(k as Filter)} tabs={[
              { key: 'all', label: 'همه', count: count('all') },
              { key: 'active', label: 'فعال', count: count('active') },
              { key: 'inactive', label: 'غیرفعال', count: count('inactive') },
              { key: 'incomplete', label: `ناقص (زیر ${fa(data.incompleteBelow)}٪)`, count: count('incomplete') },
              { key: 'claimable', label: 'بی‌صاحب', count: count('claimable') },
            ]} />
            <BusinessRows rows={rows} incompleteBelow={data.incompleteBelow} onEdit={r => setEditing({ kind: r.kind, id: r.id })} />
          </section>

          {data.noPage.length > 0 && (
            <section className="adm-card grid gap-2" aria-labelledby="nopage-h">
              <h2 id="nopage-h" className="text-base font-semibold text-ink">نقش گرفته ولی صفحه نساخته ({fa(data.noPage.length)})</h2>
              <p className="text-sm text-ink-2">این‌ها ثبت‌نام کرده‌اند و نقش کسب‌وکار را انتخاب کرده‌اند، اما هنوز صفحه‌ای نساخته‌اند؛ مناسب پیگیری تلفنی</p>
              <ul className="grid gap-1">
                {data.noPage.map(n => (
                  <li key={`${n.kind}-${n.userId}`} className="flex flex-wrap items-center gap-2 border-b border-line/10 py-2 text-sm last:border-0">
                    <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-semibold text-ink-2">{KIND_FA[n.kind]}</span>
                    <b className="text-ink">{n.person?.name ?? 'کاربر'}</b>
                    {n.person?.phone && <a href={`tel:${n.person.phone}`} dir="ltr" className="inline-flex items-center gap-1 font-semibold text-[#0A66C2] hover:underline"><Phone size={13} aria-hidden />{fa(n.person.phone)}</a>}
                    <span className="ms-auto text-xs text-ink-3">{dateFa(n.at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {creating && (
        <NewBusinessDialog onClose={() => setCreating(false)}
          onCreated={(href, id, k) => {
            setCreating(false); notify('صفحه ساخته شد — حالا عکس و توضیحاتش را بگذارید', 'ok'); void load()
            if (id) setEditing({ kind: k, id }); else if (href) window.open(href, '_blank')
          }} />
      )}
      {editing && (
        <EditBusinessDialog kind={editing.kind} id={editing.id} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); notify('صفحه ذخیره شد', 'ok'); void load() }} />
      )}
    </main>
  )
}
