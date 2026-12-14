'use client'

/* ─────────────────────────────────────────────────────────────
   «صاحب این کسب‌وکار هستید؟» — روی صفحه‌ای که مدیر ساخته و هنوز صاحب ندارد
   (آذرِ ۱۴۰۵، مهاجرتِ ۱۲۲). صفحه‌ی سرور فقط وقتی claimable است رندرش می‌کند.

   مهمان ⟵ ورود و بازگشت به همین‌جا (#claim). واردشده ⟵ یک توضیحِ اختیاری
   (شماره‌ی جواز، راهِ تماس) و ثبت. بررسی با مدیر است (/admin/businesses).
   ───────────────────────────────────────────────────────────── */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BadgeCheck, Loader2 } from 'lucide-react'
import { apiFetch } from '../../lib/http'

const SUBJECT = { club: 'باشگاه', coach: 'مربی', seller: 'فروشگاه', referee: 'داور', player: 'بازیکن' } as const
const OWNER = { club: 'مدیر این باشگاه', coach: 'خودِ این مربی', seller: 'صاحب این فروشگاه', referee: 'خودِ این داور', player: 'خودِ این بازیکن' } as const

const BTN = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-[1.5px] border-[#0A66C2] bg-white px-5 text-sm font-semibold text-[#0A66C2] transition-colors hover:bg-[#0A66C2]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2] focus-visible:ring-offset-2 disabled:opacity-60'

export function ClaimBanner({ kind, id }: { kind: keyof typeof SUBJECT; id: string }) {
  const pathname = usePathname()
  const [st, setSt] = useState<{ signedIn: boolean; isOwner: boolean; mine: string | null } | null>(null)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    void (async () => {
      try {
        const r = await apiFetch(`/api/business/claims?kind=${kind}&id=${encodeURIComponent(id)}`, { cache: 'no-store' })
        if (!r.ok) return
        const j = await r.json() as { claimable: boolean; signedIn: boolean; isOwner?: boolean; mine: string | null }
        if (j.claimable) setSt({ signedIn: j.signedIn, isOwner: j.isOwner === true, mine: j.mine })
      } catch { /* بنر راهنماست؛ خطایش صفحه را آزار نمی‌دهد */ }
    })()
  }, [kind, id])

  if (!st) return null

  const send = async () => {
    setBusy(true); setMsg('')
    try {
      const r = await apiFetch('/api/business/claims', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, id, note: note.trim() || undefined }),
      })
      const j = await r.json().catch(() => ({})) as { message?: string }
      if (r.ok) { setSt({ ...st, mine: 'pending' }); setOpen(false); return }
      setMsg(j.message ?? 'ثبت درخواست انجام نشد')
    } catch { setMsg('خطا در ارتباط با سرور') } finally { setBusy(false) }
  }

  return (
    <section id="claim" aria-label="درخواست مالکیت صفحه" className="mx-auto my-6 w-[min(100%-32px,900px)] scroll-mt-24 rounded-2xl border border-[#0A66C2]/25 bg-[#F3F8FD] p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <BadgeCheck size={22} aria-hidden className="shrink-0 text-[#0A66C2]" />
        {/* پایه‌ی ۱۶rem: روی گوشی متن تمام‌عرض می‌ماند و دکمه به سطرِ بعد می‌رود (پیش‌تر متن در ستونی باریک فشرده می‌شد) */}
        <div className="min-w-0 flex-[1_1_16rem]">
          <h2 className="text-base font-semibold text-ink">{OWNER[kind]} هستید؟</h2>
          <p className="mt-1 text-sm leading-7 text-ink-2">
            این صفحه را بیلیارد هاب ساخته است. با درخواست مالکیت، پس از تأیید مدیر سایت، اطلاعات، عکس‌ها و راه‌های ارتباطی صفحه‌ی این {SUBJECT[kind]} را خودتان مدیریت می‌کنید
          </p>
        </div>
        {st.isOwner ? (
          <p className="text-sm font-semibold text-ink-2" role="status">این صفحه را شما ساخته‌اید؛ صاحبِ واقعی از همین‌جا درخواست می‌دهد و در «گزارش کسب‌وکارها» تأییدش می‌کنید</p>
        ) : st.mine === 'pending' ? (
          <p className="text-sm font-semibold text-[#0A66C2]" role="status">درخواست شما ثبت شده و در حال بررسی است</p>
        ) : !st.signedIn ? (
          <Link href={`/login?next=${encodeURIComponent(`${pathname ?? '/'}#claim`)}`} className={BTN}>ورود و درخواست مالکیت</Link>
        ) : !open ? (
          <button type="button" className={BTN} onClick={() => setOpen(true)}>درخواست مالکیت</button>
        ) : null}
      </div>
      {st.mine === 'rejected' && !open && (
        <p className="mt-2 text-xs text-ink-3">درخواست قبلی شما تأیید نشد؛ می‌توانید با توضیح بیشتر دوباره درخواست بدهید</p>
      )}
      {open && (
        <div className="mt-4">
          <label htmlFor="claim-note" className="mb-1 block text-sm font-semibold text-ink">توضیح برای مدیر سایت (اختیاری)</label>
          <textarea id="claim-note" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)}
            placeholder="مثلاً شماره‌ی جواز کسب یا راهی که بتوانیم برای تأیید با شما تماس بگیریم"
            className="w-full resize-y rounded-field border border-line/20 bg-white p-3 text-sm leading-7 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2]" />
          {msg && <p className="mt-2 text-sm font-semibold text-danger" role="alert">{msg}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={BTN} onClick={send} disabled={busy}>
              {busy && <Loader2 size={16} aria-hidden className="animate-spin" />} ثبت درخواست
            </button>
            <button type="button" className="min-h-11 rounded-full px-4 text-sm font-semibold text-ink-2 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-3" onClick={() => { setOpen(false); setMsg('') }}>انصراف</button>
          </div>
        </div>
      )}
    </section>
  )
}
