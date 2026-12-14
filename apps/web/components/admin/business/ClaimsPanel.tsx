'use client'

/* درخواست‌های مالکیتِ بررسی‌نشده — تأیید مالکیت را منتقل می‌کند (app/api/admin/business-claims) */

import { useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { apiFetch } from '../../../lib/http'
import { ask, askText, notify } from '../../../lib/ui/dialogs'
import { Button } from '../../ui/Button'
import { KIND_FA, dateFa, fa, type ClaimRow } from './types'

export function ClaimsPanel({ claims, onDone }: { claims: ClaimRow[]; onDone: () => void }) {
  const [busy, setBusy] = useState('')
  if (!claims.length) return null

  const act = async (c: ClaimRow, action: 'approve' | 'reject') => {
    let reason: string | undefined
    if (action === 'approve') {
      if (!(await ask(`مالکیت «${c.page?.name ?? 'این صفحه'}» به ${c.person?.name ?? 'درخواست‌دهنده'} داده شود؟`))) return
    } else {
      const t = await askText('رد درخواست مالکیت', { placeholder: 'دلیل (اختیاری)', confirmLabel: 'رد درخواست' })
      if (t === null) return
      reason = t.trim() || undefined
    }
    setBusy(c.id + action)
    try {
      const r = await apiFetch('/api/admin/business-claims', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, action, reason }),
      })
      const j = await r.json().catch(() => ({})) as { message?: string }
      if (!r.ok) { notify(j.message ?? 'انجام نشد'); return }
      notify(action === 'approve' ? 'مالکیت منتقل شد' : 'درخواست رد شد', 'ok')
      onDone()
    } catch { notify('خطا در ارتباط با سرور') } finally { setBusy('') }
  }

  return (
    <section className="adm-card grid gap-3" aria-labelledby="claims-h">
      <h2 id="claims-h" className="text-base font-semibold text-ink">درخواست‌های مالکیت ({fa(claims.length)})</h2>
      {claims.map(c => (
        <div key={c.id} className="grid gap-2 rounded-field border border-line/20 p-3">
          <p className="text-sm text-ink">
            <b>{c.person?.name ?? 'کاربر'}</b>
            {c.person?.phone && <a href={`tel:${c.person.phone}`} dir="ltr" className="ms-2 font-semibold text-[#0A66C2] hover:underline">{fa(c.person.phone)}</a>}
            {' '}مالکیتِ {KIND_FA[c.kind]}{' '}
            {c.page ? <Link href={c.page.href} target="_blank" className="font-semibold text-[#0A66C2] hover:underline">{c.page.name}</Link> : 'صفحه‌ی حذف‌شده'}
            {c.page?.city ? ` (${c.page.city})` : ''} را خواسته است · {dateFa(c.createdAt)}
          </p>
          {c.note && <p className="rounded-field bg-black/[.03] p-2 text-sm leading-7 text-ink-2">{c.note}</p>}
          {c.conflict && (
            <p role="note" className="rounded-field border border-danger/30 bg-danger/5 p-2 text-sm leading-7 text-danger-ink">
              این کاربر از قبل <Link href={c.conflict.href} target="_blank" className="font-semibold underline">پروفایل {KIND_FA[c.kind]} خودش</Link> را دارد ({c.conflict.status}). هر حساب فقط یک پروفایل از هر نوع می‌تواند داشته باشد، پس تأیید ممکن نیست؛ درخواست را رد کنید یا اول پروفایل قبلی را تعیین تکلیف کنید
            </p>
          )}
          <div className="adm-actions">
            <Button size="sm" icon={<Check size={15} aria-hidden />} loading={busy === c.id + 'approve'} disabled={!!busy || !c.page || !!c.conflict} onClick={() => void act(c, 'approve')}>تأیید و انتقال مالکیت</Button>
            <Button size="sm" variant="secondary" icon={<X size={15} aria-hidden />} loading={busy === c.id + 'reject'} disabled={!!busy} onClick={() => void act(c, 'reject')}>رد</Button>
          </div>
        </div>
      ))}
    </section>
  )
}
