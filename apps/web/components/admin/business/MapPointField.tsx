'use client'

/* موقعیتِ صفحه‌ی بی‌صاحب روی نقشه (دی ۱۴۰۵). مدیر جای کسب‌وکار را در گوگل مپ، نشان
   یا بلد پیدا می‌کند و لینکِ کامل یا دو عددِ عرض و طول را می‌چسباند؛ خواندنش در
   lib/geo/parse-coords است. با مختصات، صفحه‌ی عمومی نقشه‌ی واقعی نشان می‌دهد. */

import { useId, useState } from 'react'
import { MapPin, Trash2 } from 'lucide-react'
import { COORDS_ERROR, parseCoords } from '@/lib/geo/parse-coords'
import { fa } from './types'

const INPUT = 'min-h-11 w-full min-w-0 flex-1 rounded-field border border-line/20 bg-white px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
const BTN = 'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-field border border-line/15 bg-white px-3 text-sm font-semibold text-ink-2 transition-colors hover:bg-black/[.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep disabled:cursor-not-allowed disabled:opacity-50'

export function MapPointField({ lat, lng, onChange }: {
  lat: number | null; lng: number | null; onChange: (lat: number | null, lng: number | null) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const has = lat !== null && lng !== null

  const apply = () => {
    const r = parseCoords(text)
    if (!r.ok) { setMsg(r.reason === 'empty' ? null : { ok: false, text: COORDS_ERROR[r.reason] }); return }
    onChange(r.lat, r.lng); setText('')
    setMsg(r.outsideIran
      ? { ok: false, text: 'ثبت شد، ولی این نقطه بیرون از ایران است؛ شاید جای عرض و طول عوض شده — روی نقشه چک کنید' }
      : { ok: true, text: 'موقعیت ثبت شد — برای ماندگاری «ذخیره» را بزنید' })
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">موقعیت روی نقشه</label>
      <p className="text-xs leading-6 text-ink-2">جای کسب‌وکار را در گوگل مپ، نشان یا بلد پیدا کنید و لینک کامل نوار آدرس، یا دو عدد عرض و طول را این‌جا بچسبانید</p>
      <div className="flex gap-2">
        <input id={id} className={INPUT} dir="ltr" value={text} placeholder="35.7012, 51.4123"
          onChange={e => { setText(e.target.value); setMsg(null) }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply() } }} />
        <button type="button" className={BTN} onClick={apply} disabled={!text.trim()}>ثبت</button>
      </div>
      <p role="status" aria-live="polite" className={`text-xs font-semibold ${!msg ? 'sr-only' : msg.ok ? 'text-success' : 'text-danger-ink'}`}>{msg?.text ?? ''}</p>
      {has && (
        <div className="flex flex-wrap items-center gap-2 rounded-field bg-black/[.03] px-3 py-2 text-sm">
          <MapPin size={15} className="text-[#0A66C2]" aria-hidden />
          <span className="text-ink-2">ثبت‌شده:</span>
          <span dir="ltr" className="font-semibold text-ink">{fa(lat.toFixed(5))}، {fa(lng.toFixed(5))}</span>
          <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer"
            className="font-semibold text-[#0A66C2] hover:underline">دیدن روی نقشه</a>
          <button type="button" className={`${BTN} ms-auto min-h-9`} onClick={() => { onChange(null, null); setMsg(null) }}>
            <Trash2 size={14} aria-hidden />حذف
          </button>
        </div>
      )}
    </div>
  )
}
