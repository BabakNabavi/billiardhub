'use client'

/* ─────────────────────────────────────────────────────────────
   «اشتراک‌گذاری پروفایل» در پنلِ مربی (آذرِ ۱۴۰۵).

   مربی شاگردش را بیشتر از اینستاگرام و واتساپ می‌آورد تا از جست‌وجو؛ این کارت
   همان دو مسیر را آماده می‌کند:
   ۱) لینکِ پروفایل برای بیوی اینستاگرام (کپی با یک لمس)؛
   ۲) کارتِ تصویری برای واتساپ و استوری — در همین مرورگر ساخته می‌شود
      (lib/coach/share-card، فقط با کلیک بارگذاری می‌شود) و با «اشتراک‌گذاری»ِ
      خودِ گوشی مستقیم به واتساپ می‌رود؛ جایی که نشد، دانلود؛
   ۳) کدِ QR برای چاپ (CoachQrCode، سازنده‌ی دست‌نویسِ lib/qr).
   ───────────────────────────────────────────────────────────── */

import { useEffect, useState } from 'react'
import { Check, Copy, Download, ImageIcon, Loader2, Share2 } from 'lucide-react'
import type { ShareCardInput } from '../../lib/coach/share-card'
import { CoachQrCode } from './CoachQrCode'

const SITE = 'billiardhub.net'

export function CoachShareKit({ slug, card }: { slug: string; card: Omit<ShareCardInput, 'url'> }) {
  const path = `${SITE}/coaches/${slug}`
  const url = `https://www.${path}`
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [img, setImg] = useState<{ blob: Blob; src: string } | null>(null)

  /* نشانیِ موقتِ پیش‌نمایش آزاد شود */
  useEffect(() => () => { if (img) URL.revokeObjectURL(img.src) }, [img])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* مرورگر اجازه نداد — متن قابلِ انتخاب است، کاربر دستی کپی می‌کند */
      setErr('مرورگر اجازه کپی نداد؛ لینک را نگه دارید و کپی کنید')
    }
  }

  const make = async () => {
    setBusy(true); setErr('')
    try {
      const { renderShareCard } = await import('../../lib/coach/share-card')
      const blob = await renderShareCard({ ...card, url: path })
      setImg({ blob, src: URL.createObjectURL(blob) })
    } catch (e) {
      console.error('[share-card]', e)
      setErr('ساخت تصویر انجام نشد، دوباره امتحان کنید')
    } finally { setBusy(false) }
  }

  const fileName = `billiardhub-coach-${slug}.png`
  const download = () => {
    if (!img) return
    const a = document.createElement('a')
    a.href = img.src; a.download = fileName
    document.body.appendChild(a); a.click(); a.remove()
  }
  const share = async () => {
    if (!img) return
    const file = new File([img.blob], fileName, { type: 'image/png' })
    const data: ShareData = { files: [file], text: `درخواست کلاس با من در بیلیارد هاب:\n${url}` }
    if (navigator.canShare?.(data)) {
      try { await navigator.share(data) } catch { /* کاربر پنجره را بست */ }
    } else download()
  }

  const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-field px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep disabled:opacity-60'
  const primary = `${btn} border border-gold/40 bg-gold/10 text-gold-text hover:bg-gold/20`
  const quiet = `${btn} border border-line/[.12] bg-surface text-ink-2 hover:border-gold/40`

  return (
    <section aria-labelledby="csk-h" className="rounded-panel border border-line/10 bg-surface p-6 shadow-e0">
      <h2 id="csk-h" className="text-xl font-semibold text-ink">اشتراک‌گذاری پروفایل</h2>

      <div className="mt-4">
        <p className="text-sm font-semibold text-ink">لینک بیو اینستاگرام</p>
        <p className="mt-1 text-xs text-ink-3">این لینک را در بیوی اینستاگرام یا امضای پیام‌هایتان بگذارید تا شاگرد مستقیم به صفحه شما برسد</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code dir="ltr" className="min-w-0 flex-1 select-all truncate rounded-field border border-line/[.10] bg-line/[.03] px-3 py-3 text-sm text-ink">{path}</code>
          <button type="button" onClick={() => void copy()} className={quiet} aria-live="polite">
            {copied ? <><Check size={16} aria-hidden />کپی شد</> : <><Copy size={16} aria-hidden />کپی لینک</>}
          </button>
        </div>
      </div>

      <CoachQrCode url={url} fileName={`billiardhub-qr-${slug}.png`} />

      <div className="mt-6 border-t border-line/[.08] pt-6">
        <p className="text-sm font-semibold text-ink">کارت واتساپ و استوری</p>
        <p className="mt-1 text-xs text-ink-3">تصویری با عکس، رشته، درجه، هزینه و لینک پروفایل شما؛ برای ارسال در واتساپ یا استوری اینستاگرام</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void make()} disabled={busy} className={primary} aria-busy={busy || undefined}>
            {busy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <ImageIcon size={16} aria-hidden />}
            {img ? 'ساخت دوباره' : 'ساخت کارت'}
          </button>
          {img && (
            <>
              <button type="button" onClick={() => void share()} className={primary}><Share2 size={16} aria-hidden />ارسال</button>
              <button type="button" onClick={download} className={quiet}><Download size={16} aria-hidden />دانلود تصویر</button>
            </>
          )}
        </div>
        {img && (
          <img src={img.src} alt="پیش‌نمایش کارت اشتراک‌گذاری" width={1080} height={1350}
            className="mt-4 h-auto w-full max-w-64 rounded-card border border-line/[.10]" />
        )}
      </div>

      {err && <p role="alert" className="mt-3 text-sm font-semibold text-danger-ink">{err}</p>}
    </section>
  )
}
