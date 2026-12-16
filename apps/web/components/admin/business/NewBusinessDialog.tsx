'use client'

/* ساختِ صفحه برای کسب‌وکاری که هنوز در سایت نیست (POST /api/admin/businesses).
   صفحه بی‌صاحب ساخته می‌شود و صاحبِ واقعی از روی خودِ صفحه «درخواست مالکیت» می‌دهد.
   صفحه‌ی هم‌نام در همان شهر ⟵ فهرستش نشان داده می‌شود و ساخت فقط با تأییدِ دوباره. */

import { useState } from 'react'
import Link from 'next/link'
import { apiFetch } from '../../../lib/http'
import ProvinceCitySelect from '../../ProvinceCitySelect'
import { Button } from '../../ui/Button'
import { BIZ_KINDS, KIND_FA, type BizKind } from './types'

const INPUT = 'w-full min-h-11 rounded-field border border-line/20 bg-white px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

export function NewBusinessDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (href: string, id: string, kind: BizKind) => void }) {
  const [kind, setKind] = useState<BizKind>('club')
  const [name, setName] = useState('')
  const [lastName, setLastName] = useState('')
  const [geo, setGeo] = useState({ province: '', city: '' })
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [dups, setDups] = useState<{ name: string; href: string; claimable: boolean }[]>([])

  /* مربی، داور و بازیکن آدم‌اند: نام و نام خانوادگی، بی‌آدرس */
  const person = kind === 'coach' || kind === 'referee' || kind === 'player'
  const submit = async (force = false) => {
    setBusy(true); setErr('')
    try {
      const r = await apiFetch('/api/admin/businesses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, name, lastName: person ? lastName : undefined, ...geo, address: address || undefined, phone: phone || undefined, force }),
      })
      const j = await r.json().catch(() => ({})) as { message?: string; href?: string; id?: string; duplicates?: { name: string; href: string; claimable: boolean }[] }
      if (r.status === 409 && j.duplicates) { setDups(j.duplicates); setErr(j.message ?? ''); return }
      if (!r.ok) { setErr(j.message ?? 'ساخت صفحه انجام نشد'); return }
      onCreated(j.href ?? '', j.id ?? '', kind)
    } catch { setErr('خطا در ارتباط با سرور') } finally { setBusy(false) }
  }

  return (
    <div className="adm-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="adm-modal" role="dialog" aria-modal="true" aria-labelledby="nb-h">
        <h2 id="nb-h" className="mb-1 text-lg font-semibold text-ink">ساخت صفحه</h2>
        <p className="mb-4 text-sm leading-7 text-ink-2">برای باشگاه، مربی، فروشگاه، داور یا بازیکنی که هنوز در سایت نیست. صفحه بی‌صاحب ساخته می‌شود و صاحبش از روی همان صفحه درخواست مالکیت می‌دهد. بعد از ساخت، عکس، توضیح و موقعیت روی نقشه را هم می‌توانید بگذارید</p>
        <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void submit(false) }}>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-semibold text-ink">نوع</legend>
            {BIZ_KINDS.map(k => (
              <label key={k} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold ${kind === k ? 'border-gold-deep bg-gold/10 text-ink' : 'border-line/20 text-ink-2'}`}>
                <input type="radio" name="nb-kind" value={k} checked={kind === k} onChange={() => { setKind(k); setDups([]) }} className="sr-only" />{KIND_FA[k]}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="adm-field">
              <label htmlFor="nb-name">{person ? 'نام' : `نام ${KIND_FA[kind]}`}</label>
              <input id="nb-name" className={INPUT} value={name} onChange={e => { setName(e.target.value); setDups([]) }} required minLength={2} maxLength={120} />
            </div>
            {person && (
              <div className="adm-field">
                <label htmlFor="nb-last">نام خانوادگی</label>
                <input id="nb-last" className={INPUT} value={lastName} onChange={e => { setLastName(e.target.value); setDups([]) }} maxLength={60} />
              </div>
            )}
          </div>
          <ProvinceCitySelect value={geo} onChange={v => { setGeo(v); setDups([]) }} required />
          {!person && (
            <div className="adm-field">
              <label htmlFor="nb-addr">آدرس{kind === 'club' ? '' : ' (اختیاری)'}</label>
              <input id="nb-addr" className={INPUT} value={address} onChange={e => setAddress(e.target.value)} required={kind === 'club'} maxLength={400} />
            </div>
          )}
          <div className="adm-field">
            <label htmlFor="nb-phone">شماره تماس عمومی (اختیاری)</label>
            <input id="nb-phone" className={INPUT} dir="ltr" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={40} />
          </div>

          {err && <p role="alert" className="text-sm font-semibold text-danger-ink">{err}</p>}
          {dups.length > 0 && (
            <ul className="grid gap-1 text-sm">
              {dups.map(d => <li key={d.href}><Link href={d.href} target="_blank" className="font-semibold text-[#0A66C2] hover:underline">{d.name}</Link>{d.claimable ? ' · بی‌صاحب' : ''}</li>)}
            </ul>
          )}
          <div className="adm-actions justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>انصراف</Button>
            {dups.length > 0
              ? <Button type="button" loading={busy} onClick={() => void submit(true)}>بساز با وجود تکراری</Button>
              : <Button type="submit" loading={busy}>ساخت صفحه</Button>}
          </div>
        </form>
      </div>
    </div>
  )
}
