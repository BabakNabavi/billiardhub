'use client'

/* ─────────────────────────────────────────────────────────────
   پنجره‌ی «کارت ویزیت و QR» — پیش‌نمایش، چاپ، ارسال، ذخیره (آذرِ ۱۴۰۵).

   · تصویر همان لحظه‌ی بازشدن ساخته می‌شود (lib/business-card) تا «ارسال»
     داخلِ همان لمس صدا بخورد — سافاری اشتراک را بعد از انتظارِ ناهمگام رد
     می‌کند (همان الگوی CoachQrCode).
   · چاپ: برگه‌ی A4 با هشت کارتِ ۸۵×۵۵ میلی‌متری و خطِ برشِ کم‌رنگ. برگه
     مستقیم زیرِ <body> می‌نشیند و در چاپ فقط همان دیده می‌شود؛ این روش
     برخلافِ iframe روی سافاریِ آیفون هم کار می‌کند.
   · ذخیره: جایی که اشتراکِ فایل هست (گوشی) برگه‌ی اشتراک گزینه‌ی «ذخیره در
     گالری» را دارد؛ «دانلود» همیشه هست.
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Loader2, Printer, Share2, X } from 'lucide-react'
import { Button } from '../ui/Button'
import type { BusinessCardInput } from '../../lib/business-card'

type Png = { blob: Blob; src: string; shareable: boolean }

const PER_SHEET = 8

const PRINT_CSS = `
.bc-print-sheet { display: none; }
@media print {
  @page { size: A4 portrait; margin: 0; }
  html, body { background: #fff !important; }
  body > *:not(.bc-print-sheet) { display: none !important; }
  .bc-print-sheet {
    display: grid !important;
    grid-template-columns: repeat(2, 85mm);
    grid-auto-rows: 55mm;
    gap: 6mm 8mm;
    justify-content: center;
    align-content: center;
    width: 210mm; height: 296mm;
    margin: 0; padding: 0;
  }
  .bc-print-sheet img {
    width: 85mm; height: 55mm; display: block;
    outline: 0.2mm dashed #b5b5b5; outline-offset: 1.5mm;
  }
}`

/** `'brand'` ⟵ کارتِ خودِ بیلیارد هاب (lib/brand-card)؛ وگرنه کارتِ باشگاه/مربی/فروشگاه */
export default function BusinessCardDialog({ input, fileName, onClose }: {
  input: BusinessCardInput | 'brand'
  fileName: string
  onClose: () => void
}) {
  /* داده‌ی کارت همان لحظه‌ی بازشدن ثابت می‌شود: صفحه‌ی پشت با هر رندر شیءِ تازه می‌سازد
     و بی‌این، کارت بارها از نو کشیده می‌شد */
  const [card] = useState(input)
  const label = card === 'brand' ? 'بیلیارد هاب' : card.name
  const [png, setPng] = useState<Png | null>(null)
  const [err, setErr] = useState(false)
  const [printing, setPrinting] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  /* ساختِ تصویر */
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const blob = card === 'brand'
          ? await (await import('../../lib/brand-card')).renderBrandCard()
          : await (await import('../../lib/business-card')).renderBusinessCard(card)
        if (!alive) return
        const file = new File([blob], fileName, { type: 'image/png' })
        setPng({ blob, src: URL.createObjectURL(blob), shareable: !!navigator.canShare?.({ files: [file] }) })
      } catch (e) {
        console.error('[business-card]', e)
        if (alive) setErr(true)
      }
    })()
    return () => { alive = false }
  }, [card, fileName])

  useEffect(() => () => { if (png) URL.revokeObjectURL(png.src) }, [png])

  /* Escape، قفلِ اسکرولِ پشت، و فوکوس روی «بستن» */
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', esc) }
  }, [onClose])

  /* چاپ: صبر تا هر هشت تصویرِ برگه رمزگشایی شوند، بعد پنجره‌ی چاپ */
  useEffect(() => {
    if (!printing) return
    let done = false
    const finish = () => { if (!done) { done = true; setPrinting(false) } }
    window.addEventListener('afterprint', finish)
    void (async () => {
      const imgs = Array.from(sheetRef.current?.querySelectorAll('img') ?? [])
      await Promise.all(imgs.map(im => im.decode().catch(() => undefined)))
      window.print()
      /* بعضی مرورگرهای گوشی afterprint نمی‌فرستند؛ print() در آن‌ها همگام است */
      setTimeout(finish, 1000)
    })()
    return () => window.removeEventListener('afterprint', finish)
  }, [printing])

  const download = useCallback(() => {
    if (!png) return
    const a = document.createElement('a')
    a.href = png.src; a.download = fileName
    document.body.appendChild(a); a.click(); a.remove()
  }, [png, fileName])

  const share = async () => {
    if (!png) return
    try {
      await navigator.share({ files: [new File([png.blob], fileName, { type: 'image/png' })], title: label })
    } catch (e) {
      /* بستنِ برگه‌ی اشتراک خطا نیست؛ ردِ مرورگر ⟵ دانلود */
      if (!(e instanceof DOMException && e.name === 'AbortError')) download()
    }
  }

  if (typeof document === 'undefined') return null

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-[1400] flex items-end justify-center bg-ink/50 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={onClose}>
          <div role="dialog" aria-modal="true" aria-labelledby="bc-title" dir="rtl"
            onClick={e => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 id="bc-title" className="m-0 text-xl font-semibold text-ink">کارت ویزیت و کد QR</h2>
                <p className="mt-1 text-xs text-ink-3">با دوربین گوشی اسکن می‌شود و مستقیم این صفحه را باز می‌کند</p>
              </div>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="بستن"
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border-0 bg-paper text-ink-2 transition-colors hover:bg-line/[.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                <X size={18} aria-hidden />
              </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl bg-paper shadow-sm ring-1 ring-line/[.08]">
              {png ? (
                // eslint-disable-next-line @next/next/no-img-element -- تصویرِ ساخته‌شده در مرورگر (blob:)، نه فایلِ سرور
                <img src={png.src} alt={`کارت ویزیت ${label} با کد QR`} className="block aspect-[2008/1300] w-full" />
              ) : err ? (
                <p role="alert" className="m-0 grid aspect-[2008/1300] place-items-center p-6 text-center text-sm text-ink-2">
                  ساخت کارت انجام نشد؛ صفحه را دوباره باز کنید
                </p>
              ) : (
                <div role="status" aria-label="در حال ساخت کارت" className="grid aspect-[2008/1300] place-items-center">
                  <Loader2 size={24} aria-hidden className="animate-spin text-gold-deep motion-reduce:animate-none" />
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Button variant="primary" disabled={!png} loading={printing} onClick={() => setPrinting(true)} className="col-span-2 sm:col-span-1">
                <Printer size={16} aria-hidden />چاپ کارت
              </Button>
              {png?.shareable && (
                <Button variant="secondary" disabled={!png} onClick={() => void share()}>
                  <Share2 size={16} aria-hidden />ارسال / ذخیره
                </Button>
              )}
              <Button variant="secondary" disabled={!png} onClick={download} className={png?.shareable ? '' : 'col-span-2 sm:col-span-2'}>
                <Download size={16} aria-hidden />دانلود تصویر
              </Button>
            </div>
            <p className="mt-3 text-xs leading-6 text-ink-3">
              چاپ: هشت کارت در اندازه‌ی استاندارد ۸۵×۵۵ میلی‌متر روی یک برگه‌ی A4، با خط برش. برای بهترین نتیجه در تنظیمات چاپ «مقیاس ۱۰۰٪» را انتخاب کنید.
            </p>
          </div>
        </div>,
        document.body,
      )}
      {printing && png && createPortal(
        <div ref={sheetRef} className="bc-print-sheet" aria-hidden>
          <style>{PRINT_CSS}</style>
          {Array.from({ length: PER_SHEET }, (_, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- برگه‌ی چاپ از همان blob
            <img key={i} src={png.src} alt="" />
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
