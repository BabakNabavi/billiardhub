'use client'

/* فهرستِ کسب‌وکارها در گزارشِ مدیر: هر ردیف نام، نوع، وضعیت، درصدِ تکمیل،
   موارد ناقص، صاحب (برای پیگیری) و آمارِ ۳۰ روز. */

import Link from 'next/link'
import { ExternalLink, PencilLine, Phone, Settings2 } from 'lucide-react'
import ScrollList from '../../ui/ScrollList'
import { ADMIN_PAGE, KIND_FA, dateFa, fa, statFa, type BizRow } from './types'

const STATUS: Record<BizRow['status'], { fa: string; cls: string }> = {
  active: { fa: 'فعال', cls: 'bg-success/10 text-success' },
  pending: { fa: 'در انتظار', cls: 'bg-gold/15 text-gold-text' },
  inactive: { fa: 'غیرفعال', cls: 'bg-black/5 text-ink-2' },
  rejected: { fa: 'ردشده', cls: 'bg-danger/10 text-danger-ink' },
}

export function BusinessRows({ rows, incompleteBelow, onEdit }: { rows: BizRow[]; incompleteBelow: number; onEdit?: (r: BizRow) => void }) {
  if (!rows.length) return <p className="adm-card text-sm text-ink-2">موردی با این فیلتر نیست</p>
  return (
    <ScrollList count={rows.length} maxHeight="min(70vh, 760px)">
      {rows.map(r => {
        const st = STATUS[r.status]
        const low = r.score < incompleteBelow
        return (
          <article key={`${r.kind}-${r.id}`} className="adm-card grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-semibold text-ink-2">{KIND_FA[r.kind]}</span>
              <h3 className="adm-break min-w-0 flex-1 text-sm font-semibold text-ink">{r.name}{r.city ? <span className="font-normal text-ink-3"> · {r.city}</span> : null}</h3>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}>{st.fa}</span>
              {r.verified && <span className="rounded-full bg-[#0A66C2]/10 px-2 py-0.5 text-xs font-semibold text-[#0A66C2]">تیک آبی</span>}
              {r.claimable && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-xs font-semibold text-gold-text">بی‌صاحب</span>}
            </div>

            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-line/10" aria-hidden>
                <div className={`h-full rounded-full ${low ? 'bg-danger' : 'bg-success'}`} style={{ width: `${r.score}%` }} />
              </div>
              <span className={`text-sm font-semibold ${low ? 'text-danger-ink' : 'text-success'}`}>{fa(r.score)}٪ کامل</span>
            </div>
            {r.missing.length > 0 && (
              <p className="text-xs leading-6 text-ink-2">مانده: {r.missing.slice(0, 4).join('، ')}{r.missing.length > 4 ? ` و ${fa(r.missing.length - 4)} مورد دیگر` : ''}</p>
            )}

            <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-7">
              {[['بازدید', r.stats.views], ['تماس', r.stats.call], ['نقشه', r.stats.map], ['شبکه/سایت', r.stats.social], ['درخواست', r.stats.request ?? null], ['QR/اشتراک', r.stats.share ?? null]].map(([k, v]) => (
                <div key={k as string} className="rounded-field bg-black/[.03] px-2 py-1.5"><dt className="text-ink-3">{k} ۳۰ روز</dt><dd className="font-semibold text-ink">{statFa(v as number | null)}</dd></div>
              ))}
              <div className="rounded-field bg-black/[.03] px-2 py-1.5"><dt className="text-ink-3">ثبت</dt><dd className="font-semibold text-ink">{dateFa(r.createdAt)}</dd></div>
            </dl>

            <div className="adm-actions text-sm">
              {r.owner && (
                <span className="text-ink-2">صاحب: <b className="text-ink">{r.owner.name}</b>
                  {r.owner.phone && <a href={`tel:${r.owner.phone}`} dir="ltr" className="ms-2 inline-flex items-center gap-1 font-semibold text-[#0A66C2] hover:underline"><Phone size={13} aria-hidden />{fa(r.owner.phone)}</a>}
                </span>
              )}
              <span className="flex-1" />
              {/* صفحه‌ی بی‌صاحب را مدیر کامل می‌کند (عکس، توضیح، تلفن، نقشه) — صفحه‌ی صاحب‌دار مالِ صاحبش است */}
              {r.claimable && onEdit && (
                <button type="button" onClick={() => onEdit(r)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-field bg-gold/15 px-3 font-semibold text-gold-text hover:bg-gold/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                  <PencilLine size={14} aria-hidden />ویرایش صفحه
                </button>
              )}
              <Link href={r.href} target="_blank" className="inline-flex min-h-11 items-center gap-1 rounded-field px-3 font-semibold text-ink-2 hover:bg-black/5"><ExternalLink size={14} aria-hidden />صفحه</Link>
              <Link href={ADMIN_PAGE[r.kind]} className="inline-flex min-h-11 items-center gap-1 rounded-field px-3 font-semibold text-ink-2 hover:bg-black/5"><Settings2 size={14} aria-hidden />وضعیت و تأیید</Link>
            </div>
          </article>
        )
      })}
    </ScrollList>
  )
}
