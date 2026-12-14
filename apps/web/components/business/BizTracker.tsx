'use client'

/* ─────────────────────────────────────────────────────────────
   شمارنده‌ی صفحه‌ی کسب‌وکار (آذرِ ۱۴۰۵). چیزی رندر نمی‌کند.

   · بازدید: روزی یک‌بار برای هر صفحه در این مرورگر (localStorage)؛ سرور هم
     برای هر نشانی جدا می‌سنجد (app/api/business/event).
   · کلیک: یک شنونده‌ی واحد روی سند — هر <a> که تلفن، نقشه، شبکه‌ی اجتماعی
     یا وب‌سایتِ بیرونی باشد شمرده می‌شود (lib/business/events/classifyHref)،
     پس دکمه‌ی تازه‌ای که بعدها به صفحه اضافه شود هم بی‌کارِ اضافه شمرده می‌شود.
   · sendBeacon تا رفتن به اپِ تلفن یا اینستاگرام درخواست را نبُرد.
   ───────────────────────────────────────────────────────────── */

import { useEffect } from 'react'
import { asBizEvent, classifyHref, type BizEvent, type BizKind } from '../../lib/business/events'

function send(kind: BizKind, id: string, event: BizEvent) {
  const body = JSON.stringify({ kind, id, event })
  try {
    if (navigator.sendBeacon?.('/api/business/event', new Blob([body], { type: 'application/json' }))) return
  } catch { /* بعضی مرورگرها sendBeacon را در حالتِ خصوصی می‌بندند */ }
  void fetch('/api/business/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
}

export function BizTracker({ kind, id, views = true }: { kind: BizKind; id: string; views?: boolean }) {
  useEffect(() => {
    if (!id) return
    let timer = 0
    if (views) {
      const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' })
      const k = `bh_bv:${kind}:${id}`
      let fresh = true
      try { fresh = localStorage.getItem(k) !== day } catch { /* بی‌حافظه هم می‌شمارد؛ سرور جلوی تکرار را دارد */ }
      /* کمی بعد از باز شدن (همان ۲٫۵ ثانیه‌ی شمارنده‌ی مربی): رفت‌وبرگشتِ لحظه‌ای بازدید نیست */
      if (fresh) timer = window.setTimeout(() => {
        try { localStorage.setItem(k, day) } catch { /* همان بالا */ }
        send(kind, id, 'view')
      }, 2500)
    }
    const onClick = (e: MouseEvent) => {
      /* دکمه‌ی غیرلینکی (یا لینکِ داخلی) که خودش می‌گوید چه رویدادی است — بر نشانیِ لینک مقدم است */
      const tagged = (e.target as Element | null)?.closest?.('[data-biz-event]')
      const ev0 = asBizEvent(tagged?.getAttribute('data-biz-event'))
      if (ev0) { send(kind, id, ev0); return }
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a) return
      const ev = classifyHref(a.getAttribute('href') ?? '', location.hostname)
      if (ev) send(kind, id, ev)
    }
    document.addEventListener('click', onClick, { capture: true })
    return () => { window.clearTimeout(timer); document.removeEventListener('click', onClick, { capture: true }) }
  }, [kind, id, views])
  return null
}
