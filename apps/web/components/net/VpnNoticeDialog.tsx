'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ShieldOff } from 'lucide-react'
import './vpn-notice.css'

/* ─────────────────────────────────────────────────────────────
   پنجره‌ی «VPN را خاموش کنید» — وسطِ صفحه، فقط با دکمه بسته می‌شود
   (نه کلیکِ بیرون، نه Escape). پیامِ کوچکِ پایینِ صفحه دیده نمی‌شد و
   خودش می‌رفت؛ پنجره‌ی عمومیِ alertBox هم بولد بود و «VPN» را
   برجسته نمی‌کرد (خواستِ مالک، آذرِ ۱۴۰۵).
   ───────────────────────────────────────────────────────────── */

export function VpnNoticeDialog({ onClose }: { onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ok.current?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => {
      /* تنها عنصرِ فوکوس‌پذیر همان دکمه است: Tab همان‌جا می‌ماند، Escape کاری نمی‌کند */
      if (e.key === 'Tab') { e.preventDefault(); ok.current?.focus() }
      if (e.key === 'Escape') e.preventDefault()
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      document.body.style.overflow = prevOverflow
      prev?.focus()
    }
  }, [])

  return createPortal(
    <div className="vpn-overlay" role="alertdialog" aria-modal="true" aria-labelledby="vpn-notice-text" data-vpn-notice>
      <div className="vpn-card">
        <span className="vpn-icon" aria-hidden="true">
          <ShieldOff size={28} strokeWidth={1.75} />
        </span>
        <p id="vpn-notice-text" className="vpn-text">
          برای عملکرد بهتر پلتفرم، لطفا{' '}
          <span className="vpn-word" dir="ltr">VPN</span>
          {' '}خود را خاموش کنید
        </p>
        <button ref={ok} type="button" className="vpn-ok" onClick={onClose}>
          متوجه شدم
        </button>
      </div>
    </div>,
    document.body,
  )
}
