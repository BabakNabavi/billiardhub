'use client'

/* ─────────────────────────────────────────────────────────────
   کدِ QRِ لینکِ پروفایل در «اشتراک‌گذاری پروفایل» (آذرِ ۱۴۰۵).

   برای چاپ: کارتِ ویزیت، دیوارِ باشگاه، برگه‌ی کلاس. سازنده دست‌نویس است
   (lib/qr، بی‌وابستگی) و فقط همین‌جا، با import پویا، بارگذاری می‌شود.
   پیش‌نمایش SVG است (تیز در هر اندازه)؛ فایلِ PNGِ بزرگ با حاشیه‌ی سفیدِ
   استاندارد (چهار ماژول) تا هر دوربینی بخواند.
   نامکِ فارسی درصدکد می‌شود (`encodeURI`): بعضی اسکنرها نشانیِ غیرِ ASCII
   را لینک نمی‌شناسند.

   ذخیره: PNG همان اول ساخته می‌شود تا «ارسال» داخلِ همان لمس صدا بخورد
   (سافاری اشتراک را بعد از انتظارِ ناهمگام رد می‌کند). جایی که اشتراکِ فایل
   هست (iOS، به‌خصوص نسخه‌ی نصب‌شده روی صفحه‌ی اصلی که `<a download>` آن‌جا
   قابلِ اعتماد نیست)، «ارسال یا ذخیره» برگه‌ی اشتراکِ گوشی را باز می‌کند؛
   «دانلود» همیشه هست — همان الگوی کارتِ واتساپِ CoachShareKit.
   ───────────────────────────────────────────────────────────── */

import { useEffect, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { Button } from '../ui/Button'

type Qr = { path: string; n: number }
type Png = { blob: Blob; src: string; shareable: boolean }

/** مقیاسِ صحیح تا لبه‌ی ماژول‌ها تیز بماند؛ حدودِ ۱۲۰۰ پیکسل */
function renderPng({ path, n }: Qr): Promise<Blob | null> {
  const scale = Math.max(8, Math.floor(1200 / n))
  const c = document.createElement('canvas')
  c.width = c.height = n * scale
  const ctx = c.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#111110'
  ctx.fill(new Path2D(path))
  return new Promise(resolve => c.toBlob(resolve, 'image/png'))
}

export function CoachQrCode({ url, fileName }: { url: string; fileName: string }) {
  const [qr, setQr] = useState<Qr | null>(null)
  const [png, setPng] = useState<Png | null>(null)
  const [err, setErr] = useState(false)
  const [fileErr, setFileErr] = useState(false)

  useEffect(() => {
    let alive = true
    const run = async () => {
      try {
        const { encodeQr, qrSvgPath } = await import('../../lib/qr')
        const m = encodeQr(encodeURI(url))
        const next = { path: qrSvgPath(m, 4), n: m.size + 8 }
        if (!alive) return
        setQr(next)
        const blob = await renderPng(next)
        if (!alive) return
        if (!blob) { setFileErr(true); return }
        const file = new File([blob], fileName, { type: 'image/png' })
        setPng({ blob, src: URL.createObjectURL(blob), shareable: !!navigator.canShare?.({ files: [file] }) })
      } catch (e) {
        console.error('[coach-qr]', e)
        if (alive) setErr(true)
      }
    }
    void run()
    return () => { alive = false }
  }, [url, fileName])

  /* نشانیِ موقتِ فایل با تعویض یا بسته‌شدنِ پنل آزاد شود */
  useEffect(() => () => { if (png) URL.revokeObjectURL(png.src) }, [png])

  const download = () => {
    if (!png) return
    const a = document.createElement('a')
    a.href = png.src; a.download = fileName
    document.body.appendChild(a); a.click(); a.remove()
  }
  const share = async () => {
    if (!png) return
    const data: ShareData = { files: [new File([png.blob], fileName, { type: 'image/png' })] }
    try { await navigator.share(data) } catch (e) {
      /* بستنِ برگه‌ی اشتراک خطا نیست؛ بقیه (مثلاً ردِ مرورگر) ⟵ دانلود */
      if (!(e instanceof DOMException && e.name === 'AbortError')) download()
    }
  }

  return (
    <div className="mt-6 border-t border-line/[.08] pt-6">
      <p className="text-sm font-semibold text-ink">کد QR</p>
      <p className="mt-1 text-xs text-ink-3">برای چاپ روی کارت ویزیت یا دیوار باشگاه؛ با دوربین گوشی اسکن می‌شود و صفحه شما را باز می‌کند</p>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        {qr ? (
          <svg viewBox={`0 0 ${qr.n} ${qr.n}`} role="img" aria-label="کد QR لینک پروفایل" shapeRendering="crispEdges"
            className="h-40 w-40 rounded-card border border-line/[.10]">
            <rect width={qr.n} height={qr.n} fill="#FFFFFF" />
            <path d={qr.path} fill="#111110" />
          </svg>
        ) : err ? (
          <p role="alert" className="text-sm text-ink-2">ساخت کد QR انجام نشد</p>
        ) : (
          <div role="status" aria-label="در حال ساخت کد QR" className="h-40 w-40 animate-pulse rounded-card bg-line/[.06] motion-reduce:animate-none" />
        )}
        <div className="flex flex-wrap gap-2">
          {png?.shareable && (
            <Button size="sm" variant="secondary" onClick={() => void share()}>
              <Share2 size={16} aria-hidden />ارسال یا ذخیره
            </Button>
          )}
          <Button size="sm" variant="secondary" disabled={!png} onClick={download}>
            <Download size={16} aria-hidden />دانلود QR
          </Button>
        </div>
      </div>
      {fileErr && <p role="alert" className="mt-3 text-sm font-semibold text-danger-ink">ساخت فایل QR انجام نشد؛ از پیش‌نمایش عکس صفحه بگیرید یا صفحه را دوباره باز کنید</p>}
    </div>
  )
}
