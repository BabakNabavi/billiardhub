'use client'

/* ─────────────────────────────────────────────────────────────
   گفت‌وگوی یک درخواستِ کلاس (آذرِ ۱۴۰۵، فازِ ۲-۷) — صندوقِ مربی، «درخواست‌های
   من»ِ شاگرد، و ادمین (فقط خواندن). داده و پرسشِ دوره‌ای: hooks/use-coach-chat.

   شفافیت: زیرِ گفت‌وگو گفته می‌شود که پشتیبانی به آن دسترسی دارد — بی‌شرط، چون
   ادمینِ «تأیید مربیان» هر گفت‌وگو را می‌تواند باز کند (هر بازکردن ثبت می‌شود).
   ───────────────────────────────────────────────────────────── */

import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '../ui/Button'
import { faDateTime, toFaDigits } from '../../lib/jalali'
import { CHAT_MAX, type ChatRole } from '../../lib/coach/messages'
import { useCoachChat } from '../../hooks/use-coach-chat'

/* این‌قدر نزدیکِ پایین ⟵ پیامِ تازه فهرست را پایین می‌برد؛ بالاتر یعنی دارد پیامِ قبلی را می‌خواند */
const NEAR_BOTTOM_PX = 48

export function CoachRequestThread({ requestId, otherName, writable = true, onSeen }: {
  requestId: string
  /** نامِ طرفِ دیگر برای مربی و شاگرد؛ ادمین نام‌ها را از پاسخ می‌گیرد */
  otherName: string
  /** والد درخواست را همین حالا بست یا لغو کرد — فرم پیش از پرسشِ بعدی بسته شود */
  writable?: boolean
  onSeen?: () => void
}) {
  const c = useCoachChat(requestId, onSeen)
  const [text, setText] = useState('')
  const listRef = useRef<HTMLOListElement>(null)
  const stick = useRef(true)

  useEffect(() => {
    const el = listRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [c.msgs.length])

  if (c.state === 'off') return null
  const admin = c.viewer === 'admin'
  const canWrite = c.canWrite && writable
  const field = `chat-${requestId}`
  const who = (s: ChatRole) => {
    if (admin) return s === 'coach' ? `مربی: ${c.names?.coach ?? ''}` : `شاگرد: ${c.names?.student ?? ''}`
    return s === c.viewer ? 'شما' : otherName
  }
  const onScroll = () => {
    const el = listRef.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    stick.current = true
    if (await c.send(text)) setText('')
  }

  return (
    <div className="mt-3 rounded-card border border-line/[.08] p-3">
      {c.state === 'loading' && (
        <div className="flex flex-col gap-2 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری گفتگو">
          <div className="h-12 w-2/3 rounded-card bg-line/[.06]" />
          <div className="h-12 w-1/2 self-end rounded-card bg-line/[.06]" />
        </div>
      )}
      {c.state === 'error' && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-ink-2">گفتگو بارگذاری نشد</p>
          <Button size="sm" variant="secondary" onClick={c.retry}>تلاش دوباره</Button>
        </div>
      )}
      {c.state === 'ready' && (
        <>
          {/* همیشه در صفحه، تا صفحه‌خوان نخستین پیامِ رسیده را هم بخواند */}
          <div role="log" aria-live="polite" aria-label="پیام‌ها">
            {c.msgs.length === 0
              ? <p className="text-sm text-ink-3">{canWrite ? 'هنوز پیامی نیست؛ برای هماهنگی روز، ساعت و جزئیات دیگر بنویسید' : 'پیامی رد و بدل نشده است'}</p>
              : (
                <ol ref={listRef} onScroll={onScroll} className="m-0 flex max-h-80 list-none flex-col gap-2 overflow-y-auto p-0">
                  {c.msgs.map(m => {
                    /* شرکت‌کننده: پیامِ خودش یک سو؛ ادمین: مربی یک سو، شاگرد سوی دیگر */
                    const start = admin ? m.sender === 'coach' : m.sender === c.viewer
                    return (
                      <li key={m.id} className={`max-w-sm rounded-card px-3 py-2 ${start ? 'self-start bg-gold/10' : 'self-end bg-line/[.06]'}`}>
                        <p dir="auto" className="whitespace-pre-line break-words text-sm text-ink">{m.body}</p>
                        <p className="mt-1 text-xs text-ink-3">{who(m.sender)} · {faDateTime(m.createdAt)}</p>
                      </li>
                    )
                  })}
                </ol>
              )}
          </div>

          {canWrite && (
            <form onSubmit={e => void submit(e)} className="mt-3 flex flex-col gap-2">
              <label htmlFor={field} className="sr-only">پیام به {otherName}</label>
              {/* readOnly نه disabled: فوکوس می‌ماند و کیبوردِ گوشی با هر فرستادن بسته نمی‌شود.
                  dir فقط با متن: auto روی خالی «چپ‌به‌راست» می‌شود و مکان‌نما و راهنما به چپ می‌رفتند */}
              <textarea id={field} rows={2} dir={text ? 'auto' : undefined} value={text} maxLength={CHAT_MAX} readOnly={c.sending}
                aria-describedby={`${field}-count`} onChange={e => setText(e.target.value)} placeholder={`پیام به ${otherName}`}
                className="w-full resize-y rounded-field border border-line/[.14] bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep" />
              <div className="flex flex-wrap items-center gap-3">
                <span id={`${field}-count`} className="text-xs text-ink-3">{toFaDigits(text.length)} از {toFaDigits(CHAT_MAX)} نویسه</span>
                <Button type="submit" size="sm" loading={c.sending} disabled={!text.trim()} icon={<Send size={15} aria-hidden />} className="ms-auto">
                  فرستادن
                </Button>
              </div>
            </form>
          )}
          {c.err && <p role="alert" className="mt-2 text-sm text-danger-ink">{c.err}</p>}
          {!canWrite && !admin && c.msgs.length > 0 && !c.err && (
            <p className="mt-3 text-xs text-ink-3">این درخواست بسته شده؛ گفتگو فقط خواندنی است</p>
          )}
          {!admin && (
            <p className="mt-2 text-xs text-ink-3">این گفتگو برای هماهنگی است و پشتیبانی بیلیارد هاب برای رسیدگی به اختلاف یا تخلف به آن دسترسی دارد</p>
          )}
        </>
      )}
    </div>
  )
}
