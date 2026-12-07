'use client'

/* ─────────────────────────────────────────────────────────────
   «گفتگوهای اخیر» روی صفحه‌ی تأیید مربیان (آذرِ ۱۴۰۵، فازِ ۲-۷) — برای وقتی
   شاگرد یا مربی اختلافی گزارش می‌کند. بسته شروع می‌شود و فهرست فقط با باز
   شدن خوانده می‌شود؛ هر گفت‌وگو هم فقط با «دیدن» (فقط خواندن، و در audit_logs).
   پیش از مهاجرتِ ۱۲۰ چیزی رندر نمی‌شود: یک پرسشِ سبک (`probe`) هنگامِ باز شدنِ صفحه.
   ───────────────────────────────────────────────────────────── */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, MessageCircle } from 'lucide-react'
import { Button } from '../ui/Button'
import { apiFetch } from '../../lib/http'
import { faDateTime } from '../../lib/jalali'
import { CoachRequestThread } from '../coach/CoachRequestThread'

interface Chat { id: string; coachName: string; coachSlug: string; studentName: string; status: string; lastAt: string; lastBy: string }
type State = { s: 'probing' } | { s: 'closed' } | { s: 'loading' } | { s: 'error' } | { s: 'off' } | { s: 'ready'; list: Chat[] }

const STATUS: Record<string, string> = { new: 'تازه', contacted: 'تماس گرفته شد', closed: 'بسته شد', cancelled: 'لغو شد' }

export function CoachChatsCard() {
  const [state, setState] = useState<State>({ s: 'probing' })
  const [openId, setOpenId] = useState('')

  useEffect(() => {
    let alive = true
    const probe = async () => {
      try {
        const r = await apiFetch('/api/admin/coach-chats?probe=1', { cache: 'no-store' })
        const j = await r.json().catch(() => null) as { unavailable?: boolean } | null
        /* خطای پرسش ⟵ کارت بسته نشان داده شود؛ بازکردنش خطا را با «تلاش دوباره» نشان می‌دهد */
        if (alive) setState(r.ok && j?.unavailable ? { s: 'off' } : { s: 'closed' })
      } catch (e) {
        console.error('[admin/coach-chats] probe', e)
        if (alive) setState({ s: 'closed' })
      }
    }
    void probe()
    return () => { alive = false }
  }, [])

  const load = async () => {
    setState({ s: 'loading' })
    try {
      const r = await apiFetch('/api/admin/coach-chats', { cache: 'no-store' })
      const j = await r.json().catch(() => null) as { unavailable?: boolean; chats?: Chat[] } | null
      if (!r.ok || !j) { setState({ s: 'error' }); return }
      setState(j.unavailable ? { s: 'off' } : { s: 'ready', list: j.chats ?? [] })
    } catch (e) {
      console.error('[admin/coach-chats]', e)
      setState({ s: 'error' })
    }
  }

  if (state.s === 'off' || state.s === 'probing') return null
  const expanded = state.s !== 'closed'

  return (
    <section aria-labelledby="cch-h" className="mb-6 rounded-panel border border-line/10 bg-surface p-6 shadow-e0">
      {/* دکمه داخلِ عنوان، نه عنوان داخلِ دکمه — الگوی «بازشو»ی دسترس‌پذیر */}
      <h2 id="cch-h" className="m-0 text-xl font-semibold text-ink">
        <button type="button" aria-expanded={expanded} aria-controls="cch-body"
          onClick={() => (expanded ? setState({ s: 'closed' }) : void load())}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-field text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
          گفتگوهای اخیر مربی و شاگرد
          <ChevronDown size={20} aria-hidden className={`shrink-0 text-ink-3 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <p className="mt-1 text-xs text-ink-3">فقط برای بررسی اختلاف؛ فقط خواندنی</p>

      <div id="cch-body">
        {state.s === 'loading' && (
          <div className="mt-4 flex flex-col gap-2 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری">
            {[0, 1, 2].map(i => <div key={i} className="h-16 rounded-card bg-line/[.06]" />)}
          </div>
        )}
        {state.s === 'error' && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-ink-2">گفتگوها بارگذاری نشد</p>
            <Button size="sm" variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>
          </div>
        )}
        {state.s === 'ready' && state.list.length === 0 && (
          <p className="mt-4 text-sm text-ink-2">هنوز گفتگویی بین مربی و شاگرد ثبت نشده است</p>
        )}
        {state.s === 'ready' && state.list.length > 0 && (
          <ul className="mt-4 flex flex-col gap-3">
            {state.list.map(c => (
              <li key={c.id} className="rounded-card border border-line/[.08] p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {c.coachSlug
                    ? <Link href={`/coaches/${encodeURIComponent(c.coachSlug)}`} className="font-semibold text-ink hover:text-gold-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">{c.coachName}</Link>
                    : <span className="font-semibold text-ink">{c.coachName}</span>}
                  <span className="text-ink-3">و</span>
                  <span className="font-semibold text-ink">{c.studentName}</span>
                  <span className="rounded-chip bg-line/[.06] px-2 py-1 text-xs text-ink-2">{STATUS[c.status] ?? c.status}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="text-xs text-ink-3">آخرین پیام از {c.lastBy === 'coach' ? 'مربی' : 'شاگرد'} · {faDateTime(c.lastAt)}</span>
                  <button type="button" aria-expanded={openId === c.id} aria-controls={`cch-thread-${c.id}`} onClick={() => setOpenId(v => (v === c.id ? '' : c.id))}
                    className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-field px-2 text-sm font-semibold text-gold-text hover:text-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                    <MessageCircle size={16} aria-hidden />{openId === c.id ? 'بستن' : 'دیدن گفتگو'}
                  </button>
                </div>
                <div id={`cch-thread-${c.id}`}>
                  {openId === c.id && <CoachRequestThread requestId={c.id} otherName="" />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
