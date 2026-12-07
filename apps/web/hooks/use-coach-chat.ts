'use client'

/* ─────────────────────────────────────────────────────────────
   داده‌ی گفت‌وگوی یک درخواستِ کلاس (آذرِ ۱۴۰۵، فازِ ۲-۷) — برای CoachRequestThread.

   بی‌ریل‌تایم: تا گفت‌وگو باز است، صفحه دیده می‌شود و درخواست هنوز باز است، هر
   ۲۰ ثانیه «پس از آخرین پیام» را می‌پرسد؛ برگشتن به صفحه بی‌درنگ می‌پرسد. در هر
   لحظه یک پرسش — روی شبکه‌ی کند پرسش‌ها روی هم نمی‌افتند.

   ⚠️ `since` فقط از پاسخِ GET جلو می‌رود، نه از پیامی که خودمان فرستادیم: پیامِ
   طرفِ دیگر که میانِ دو پرسش رسیده از پیامِ ما قدیمی‌تر است و با since = زمانِ
   پیامِ ما هرگز نمی‌آمد. پس از فرستادن یک پرسشِ فوری همان را می‌آورد (و نسخه‌ی
   خودمان با شناسه یکی می‌شود).
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/http'
import { chatOpen, type ChatMessage, type ChatRole } from '../lib/coach/messages'

export type ChatViewer = ChatRole | 'admin'
export type ChatState = 'loading' | 'error' | 'off' | 'ready'
export interface ChatNames { coach: string; student: string }

interface Reply {
  unavailable?: boolean; role?: ChatViewer; status?: string; canWrite?: boolean
  messages?: ChatMessage[]; names?: ChatNames
}

const POLL_MS = 20_000

/* زمان‌ها همه از PostgREST‌اند؛ برابریِ میلی‌ثانیه را رشته (با ریزثانیه) می‌شکند */
const byTime = (a: ChatMessage, b: ChatMessage) =>
  Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)

export function useCoachChat(requestId: string, onSeen?: () => void) {
  const [state, setState] = useState<ChatState>('loading')
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const [viewer, setViewer] = useState<ChatViewer>('student')
  const [canWrite, setCanWrite] = useState(false)
  const [names, setNames] = useState<ChatNames | null>(null)
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState('')
  const lastAt = useRef('')
  /* درخواست هنوز باز است ⟵ پرسیدن معنا دارد؛ بسته و لغوشده پیامِ تازه نمی‌گیرند */
  const live = useRef(true)
  const busy = useRef(false)
  /* پرسشی وسطِ پرسشِ دیگر خواسته شد (مثلاً پس از فرستادن) ⟵ پس از آن یک‌بار دیگر */
  const again = useRef(false)
  /* کال‌بکِ والد معمولاً تابعِ تازه در هر رندر است؛ در ref تا `load` و تایمر از نو ساخته نشوند */
  const seenRef = useRef(onSeen)
  useEffect(() => { seenRef.current = onSeen }, [onSeen])
  const base = `/api/coach/requests/${encodeURIComponent(requestId)}/messages`

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return
    setMsgs(prev => {
      const have = new Set(prev.map(m => m.id))
      const fresh = incoming.filter(m => !have.has(m.id))
      return fresh.length ? [...prev, ...fresh].sort(byTime) : prev
    })
  }, [])

  const load = useCallback(async (initial: boolean) => {
    if (busy.current) { again.current = true; return }
    busy.current = true
    /* شکست فقط وقتی «خطا» است که هنوز چیزی نشان نداده‌ایم — «تلاش دوباره»ای که وسطِ
       پرسشِ دوره‌ای زده شد هم اسکلتش با شکستِ همان پرسش به خطا برمی‌گردد */
    const fail = () => setState(s => (s === 'loading' ? 'error' : s))
    try {
      const since = !initial && lastAt.current ? `?since=${encodeURIComponent(lastAt.current)}` : ''
      const r = await apiFetch(`${base}${since}`, { cache: 'no-store' })
      if (!r.ok) { fail(); return }
      const j = await r.json() as Reply
      if (j.unavailable) { live.current = false; setState('off'); return }
      const got = j.messages ?? []
      /* پاسخ از قدیم به تازه است؛ آخرینش تازه‌ترینِ پیامِ دیده‌شده */
      const newest = got.at(-1)?.createdAt
      if (newest) lastAt.current = newest
      live.current = chatOpen(j.status ?? '')
      setViewer(j.role ?? 'student')
      setCanWrite(j.canWrite === true)
      if (j.names) setNames(j.names)
      merge(got)
      setState('ready')
      seenRef.current?.()
    } catch (e) {
      console.error('[coach-chat] load', e)
      fail()
    } finally {
      busy.current = false
      if (again.current && live.current) {
        again.current = false
        void load(false)
      }
    }
  }, [base, merge])

  useEffect(() => {
    void load(true)
    const tick = () => { if (live.current && document.visibilityState === 'visible') void load(false) }
    const t = window.setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [load])

  const retry = () => { setState('loading'); void load(true) }

  /** true یعنی ثبت شد و فرم پاک شود */
  const send = async (text: string): Promise<boolean> => {
    const body = text.trim()
    if (!body || sending) return false
    setSending(true)
    setErr('')
    try {
      const r = await apiFetch(base, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }),
      })
      const j = await r.json().catch(() => ({})) as { message?: ChatMessage | string; unavailable?: boolean; closed?: boolean }
      if (!r.ok) {
        if (j.unavailable) { live.current = false; setState('off'); return false }
        /* فقط «بسته شد» فرم را می‌بندد؛ سقفِ پیام هم ۴۰۹ است ولی درخواست باز است */
        if (j.closed) { live.current = false; setCanWrite(false) }
        setErr(typeof j.message === 'string' ? j.message : 'پیام فرستاده نشد')
        return false
      }
      if (j.message && typeof j.message === 'object') merge([j.message])
      void load(false)
      return true
    } catch (e) {
      console.error('[coach-chat] send', e)
      setErr('ارتباط با سرور برقرار نشد')
      return false
    } finally {
      setSending(false)
    }
  }

  return { state, msgs, viewer, canWrite, names, sending, err, send, retry }
}
