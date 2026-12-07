/* ─────────────────────────────────────────────────────────────
   یک درخواست در «درخواست‌های من» — سمتِ شاگرد (آذرِ ۱۴۰۵).

   مربی، عنوان، روز و ساعتی که شاگرد پیشنهاد داده، وضعیت به زبانِ شاگرد
   («منتظر تماس مربی»)، و دو کار: لغوِ درخواستِ باز، و «ثبت نظر» وقتی مسیرِ
   نظرها اجازه می‌دهد (تماسِ ثبت‌شده‌ی بیش از ۲۴ ساعت — api/coach/requests).
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { Star } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/button-classes'
import { faDateTime } from '../../lib/jalali'
import { thumbUrl } from '../../lib/media/thumb'
import { levelLabel, scheduleText } from '../../lib/coach/request-options'
import { CoachChatToggle, type ChatFlag } from './CoachChatToggle'

export interface MyCoachRequest {
  id: string; coachName: string; coachSlug: string; coachPhoto: string
  title: string; level: string; availability: string[]
  days: string[]; hourFrom: number | null; hourTo: number | null
  status: string; createdAt: string; contactedAt: string | null
  reviewed: boolean; canReview: boolean
  /* گفت‌وگو (مهاجرتِ ۱۲۰) — پیش از آن نیست و دکمه‌ای هم نیست */
  chat?: ChatFlag
}

const STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: 'منتظر تماس مربی', cls: 'bg-gold/[.12] text-gold-text' },
  contacted: { label: 'مربی تماس گرفت', cls: 'bg-success/10 text-success' },
  closed: { label: 'بسته شد', cls: 'bg-line/[.06] text-ink-3' },
  cancelled: { label: 'لغو کردید', cls: 'bg-line/[.06] text-ink-3' },
}

export function MyCoachRequestItem({ r, busy, onCancel }: {
  r: MyCoachRequest
  busy: boolean
  onCancel: (id: string) => void
}) {
  const st = STATUS[r.status] ?? STATUS.closed!
  const open = r.status === 'new' || r.status === 'contacted'
  const when = scheduleText(r)
  const level = levelLabel(r.level)
  const href = r.coachSlug ? `/coaches/${encodeURIComponent(r.coachSlug)}` : ''

  return (
    <li className={`rounded-card border border-line/10 bg-surface p-4 ${open ? '' : 'opacity-75'}`}>
      <div className="flex items-start gap-3">
        <Avatar src={r.coachPhoto ? thumbUrl(r.coachPhoto, 96, 70) : ''} size={48} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            {href
              ? <Link href={href} className="truncate text-sm font-semibold text-ink hover:text-gold-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">{r.coachName}</Link>
              : <p className="truncate text-sm font-semibold text-ink">{r.coachName}</p>}
            <span className={`shrink-0 rounded-chip px-2 py-1 text-xs font-semibold ${st.cls}`}>{st.label}</span>
          </div>
          <p className="mt-1 text-sm text-ink-2">{r.title}{level ? ` · سطح ${level}` : ''}</p>
          {when && <p className="mt-1 text-xs text-ink-2">پیشنهاد شما: {when}</p>}
          <p className="mt-1 text-xs text-ink-3">{faDateTime(r.createdAt)}</p>
        </div>
      </div>

      {(open || r.canReview || r.reviewed) && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          {r.reviewed && <span className="text-xs text-ink-3">نظر شما درباره این مربی ثبت شده</span>}
          {r.canReview && href && (
            <Link href={`${href}#reviews`} className={buttonClasses({ size: 'sm' })}>
              <Star size={15} aria-hidden />ثبت نظر درباره کلاس
            </Link>
          )}
          {open && (
            <Button size="sm" variant="secondary" loading={busy} onClick={() => onCancel(r.id)}>لغو درخواست</Button>
          )}
        </div>
      )}
      {r.chat && <CoachChatToggle requestId={r.id} otherName={r.coachName} chat={r.chat} open={open} />}
    </li>
  )
}
