'use client'

/* ─────────────────────────────────────────────────────────────
   کارتِ «درخواست‌های کلاس من» در داشبورد (آذرِ ۱۴۰۵) — راهِ رسیدنِ شاگرد به
   /dashboard/coach-requests. فقط وقتی دیده می‌شود که دست‌کم یک درخواست
   فرستاده باشد؛ برای بقیه چیزی رندر نمی‌شود (کارتِ خالی فقط شلوغی است).
   خطای خواندن هم بی‌صداست: این کارت میان‌بر است و صفحه‌ی اصلی خطای خودش را دارد.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ChevronLeft, GraduationCap } from 'lucide-react'
import { apiFetch } from '../../lib/http'
import { toFaDigits } from '../../lib/jalali'

type Summary = { total: number; open: number; review: number }

export function MyCoachRequestsCard({ userId }: { userId: string }) {
  const [sum, setSum] = useState<Summary | null>(null)

  useEffect(() => {
    let alive = true
    const run = async () => {
      try {
        const r = await apiFetch('/api/coach/requests?role=student', { cache: 'no-store' })
        if (!r.ok) return
        const j = await r.json() as { requests?: { status: string; canReview: boolean }[] }
        const list = j.requests ?? []
        if (alive) setSum({
          total: list.length,
          open: list.filter(x => x.status === 'new' || x.status === 'contacted').length,
          review: list.filter(x => x.canReview).length,
        })
      } catch (e) {
        console.error('[my-coach-requests] card', e)
      }
    }
    void run()
    return () => { alive = false }
  }, [userId])

  if (!sum || sum.total === 0) return null
  const parts = [
    sum.open ? `${toFaDigits(sum.open)} درخواست باز` : '',
    sum.review ? `${toFaDigits(sum.review)} کلاس منتظر نظر شما` : '',
  ].filter(Boolean)

  return (
    <Link href="/dashboard/coach-requests"
      className="dash-card flex items-center gap-3 text-ink no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field bg-gold/10 text-gold-text" aria-hidden>
        <GraduationCap size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">درخواست‌های کلاس من</span>
        <span className="mt-1 block text-xs text-ink-3">{parts.length ? parts.join(' · ') : 'وضعیت درخواست‌هایی که به مربی‌ها فرستاده‌اید'}</span>
      </span>
      <ChevronLeft size={18} className="shrink-0 text-ink-3" aria-hidden />
    </Link>
  )
}
