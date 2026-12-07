'use client'

/* ─────────────────────────────────────────────────────────────
   دکمه‌ی «گفتگو» زیرِ هر درخواست (آذرِ ۱۴۰۵، فازِ ۲-۷) — صندوقِ مربی و
   «درخواست‌های من». فقط وقتی پاسخِ فهرست `chat` دارد (یعنی مهاجرتِ ۱۲۰ اجرا
   شده). کدِ گفت‌وگو و داده‌اش تا باز نشود بارگذاری نمی‌شود: صفحه‌ی بیست‌ردیفی
   نه بیست درخواستِ اضافه می‌زند، نه کدِ گفت‌وگو را برای کسی که بازش نمی‌کند می‌آورد.
   ───────────────────────────────────────────────────────────── */

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { MessageCircle } from 'lucide-react'

const CoachRequestThread = dynamic(() => import('./CoachRequestThread').then(m => m.CoachRequestThread), {
  ssr: false,
  loading: () => (
    <div className="mt-3 h-24 animate-pulse rounded-card bg-line/[.06] motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری گفتگو" />
  ),
})

export interface ChatFlag { unread: boolean; has: boolean }

export function CoachChatToggle({ requestId, otherName, chat, open }: {
  requestId: string
  otherName: string
  chat: ChatFlag
  /** درخواستِ باز — بسته‌ی بی‌پیام دکمه‌ای نمی‌گیرد، و بسته‌شدن فرم را هم می‌بندد */
  open: boolean
}) {
  const [show, setShow] = useState(false)
  const [unread, setUnread] = useState(chat.unread)
  /* فهرست دوباره خوانده شد و نشانِ «تازه» عوض شد ⟵ همان را نشان بده (به‌روزرسانی در رندر، نه افکت) */
  const [prevUnread, setPrevUnread] = useState(chat.unread)
  if (chat.unread !== prevUnread) {
    setPrevUnread(chat.unread)
    setUnread(chat.unread)
  }
  /* `!show`: فهرست وضعیت را خوش‌بینانه عوض می‌کند ولی `chat` را نه — گفت‌وگوی بازی که
     همین حالا پیامِ نخستش را گرفت با بستنِ درخواست نباید ناپدید شود */
  if (!open && !chat.has && !show) return null
  const panel = `chat-panel-${requestId}`

  return (
    <div className="mt-3">
      <button type="button" aria-expanded={show} aria-controls={panel} onClick={() => setShow(v => !v)}
        className="inline-flex min-h-11 items-center gap-2 rounded-field px-2 text-sm font-semibold text-gold-text transition-colors hover:text-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
        <MessageCircle size={16} aria-hidden />
        {show ? 'بستن گفتگو' : chat.has ? 'گفتگو' : 'شروع گفتگو'}
        {unread && !show && (
          <span className="rounded-chip bg-gold/[.12] px-2 py-1 text-xs font-semibold text-gold-text">پیام تازه</span>
        )}
      </button>
      <div id={panel}>
        {show && <CoachRequestThread requestId={requestId} otherName={otherName} writable={open} onSeen={() => setUnread(false)} />}
      </div>
    </div>
  )
}
