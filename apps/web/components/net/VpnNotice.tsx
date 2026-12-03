'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'

/* پنجره فقط برای کاربرِ VPNدار بار می‌شود — بقیه آن را دانلود نمی‌کنند */
const VpnNoticeDialog = dynamic(() => import('./VpnNoticeDialog').then(m => m.VpnNoticeDialog), { ssr: false })

/* ─────────────────────────────────────────────────────────────
   پیامِ «VPN را خاموش کنید» — یک بار در هر نشستِ مرورگر (آذرِ ۱۴۰۵، خواستِ مالک)

   سایت با VPN هم کار می‌کند؛ این فقط راهنماست، نه مانع. پرسش ۲٫۵ ثانیه پس از
   بارگذاری و بی هیچ وابستگی می‌رود تا روی بارگذاریِ صفحه اثری نگذارد. پاسخ
   از سرور است (lib/net/vpn): IPِ غیرِایرانی ⟵ VPN. پیام پنجره‌ی وسطِ صفحه است
   (VpnNoticeDialog) و فقط با دکمه بسته می‌شود.
   ───────────────────────────────────────────────────────────── */

const KEY = 'bh-vpn-checked'

/* صفحه‌های رویِ پخش (overlayِ مسابقه) — پیام نباید روی استریم بیفتد */
const BROADCAST = /^\/tournaments\/[^/]+\/(stage|control)(\/|$)/

export function VpnNotice() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (BROADCAST.test(window.location.pathname)) return
    try { if (sessionStorage.getItem(KEY)) return } catch { /* حافظه‌ی نشست نیست ⟵ یک بار در همین صفحه */ }
    let alive = true
    const t = window.setTimeout(async () => {
      try {
        const r = await fetch('/api/net/region', { cache: 'no-store' })
        if (!r.ok || !alive) return
        const { vpn } = (await r.json()) as { vpn?: boolean }
        try { sessionStorage.setItem(KEY, '1') } catch { /* بی‌اهمیت */ }
        if (vpn) setOpen(true)
      } catch { /* بی‌شبکه ⟵ بارِ بعد */ }
    }, 2500)
    return () => { alive = false; window.clearTimeout(t) }
  }, [])
  return open ? <VpnNoticeDialog onClose={() => setOpen(false)} /> : null
}
