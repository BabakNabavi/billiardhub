'use client'

/* ─────────────────────────────────────────────────────────────
   دکمه‌ی «کارت ویزیت QR» روی صفحه‌ی باشگاه، مربی و فروشگاه (آذرِ ۱۴۰۵).

   برای همه دیده می‌شود: صاحبِ صفحه چاپش می‌کند و روی میز می‌گذارد، بازدیدکننده
   هم می‌تواند کارت را ذخیره کند یا برای کسی بفرستد. پنجره و سازنده‌ها (QR و
   بوم) فقط با زدنِ دکمه بارگذاری می‌شوند — صفحه‌ی پروفایل سنگین‌تر نمی‌شود.
   برای هر پروفایلِ تازه هم همین دکمه از داده‌ی خودِ صفحه ساخته می‌شود؛ چیزی
   ذخیره نمی‌شود که برای پروفایل‌های قدیمی جا بماند.
   ───────────────────────────────────────────────────────────── */

import dynamic from 'next/dynamic'
import { useCallback, useState } from 'react'
import { QrCode } from 'lucide-react'
import type { BusinessCardInput } from '../../lib/business-card'

const BusinessCardDialog = dynamic(() => import('./BusinessCardDialog'), { ssr: false })

type Props = {
  /** 'brand' ⟵ کارتِ خودِ بیلیارد هاب */
  card: BusinessCardInput | 'brand'
  /** نامِ فایلِ ذخیره‌شده، بی‌پسوند */
  fileBase: string
  className?: string
  label?: string
}

/** نامِ فایلِ امن: حروفِ فارسی می‌مانند، نویسه‌های ممنوعِ سیستم‌فایل نه */
const safeName = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'billiardhub'

export function BusinessCardButton({ card, fileBase, className = 'ch-hero-cta ch-hero-cta--glass', label = 'کارت ویزیت QR' }: Props) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      {/* data-biz-event: بازکردنِ کارت در آمارِ صفحه شمرده می‌شود (components/business/BizTracker) */}
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog" data-biz-event="share">
        <QrCode size={17} aria-hidden />{label}
      </button>
      {open && <BusinessCardDialog input={card} fileName={`${safeName(fileBase)}-billiardhub-card.png`} onClose={close} />}
    </>
  )
}
