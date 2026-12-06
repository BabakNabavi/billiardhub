'use client'

/* ─────────────────────────────────────────────────────────────
   «این پروفایل دیده شد» — روزی یک‌بار برای هر پروفایل در هر مرورگر
   (آمارِ پنلِ مربی، آذرِ ۱۴۰۵). سرور هم خودش یک‌بار در روز برای هر نشانی
   می‌شمارد (api/coach/views)؛ این‌جا فقط درخواستِ بی‌فایده نمی‌رود.

   بی‌صدا: شکستِ شبکه یا localStorageِ بسته (حالتِ خصوصیِ سافاری) هیچ اثری
   روی صفحه ندارد.
   ───────────────────────────────────────────────────────────── */

import { useEffect } from 'react'
import { apiFetch } from '../../lib/http'

export function useCoachViewBeacon(slug: string | null) {
  useEffect(() => {
    if (!slug || typeof window === 'undefined') return
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' })
    const key = `bh_cv:${slug}`
    try {
      if (localStorage.getItem(key) === day) return
    } catch { /* حافظه‌ی بسته: یک‌بار در هر بازدید هم قابلِ قبول است — سرور تکراری را می‌اندازد */ }
    /* کمی بعد از بازشدن، نه هم‌زمان با عکس‌ها و دادهِ اصلیِ صفحه. علامتِ «فرستاده شد»
       همین‌جا، نه پیش از تایمر: کاربری که زودتر صفحه را ترک کرد شمرده نشده بود */
    const t = window.setTimeout(() => {
      try { localStorage.setItem(key, day) } catch { /* همان بالا */ }
      void apiFetch('/api/coach/views', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }), keepalive: true,
      }).catch(() => { /* آمار است، نه کارکرد */ })
    }, 2500)
    return () => window.clearTimeout(t)
  }, [slug])
}
