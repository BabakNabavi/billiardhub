'use client'

/* ─────────────────────────────────────────────────────────────
   «ساعت‌هایی که آزادید» در فرمِ درخواست از مربی (دی ۱۴۰۵، خواستِ مالک).

   پیش‌تر دو سلکتِ «از ساعت / تا ساعت» با کلاسِ .cr-field بودند — همان کلاسِ
   جعبه‌ی پیام با کفِ ارتفاعِ ۱۱۲ پیکسل — و دو کادرِ غول‌پیکر می‌ساختند.
   حالا: چهار بازه‌ی آماده (صبح، ظهر، عصر، شب) که با یک لمس انتخاب و با لمسِ
   دوباره برداشته می‌شوند، و زیرشان «ساعت دلخواه» با دو سلکتِ جمع‌وجور.

   داده همان است: یک بازه‌ی [از، تا] یا هیچ (CHECKِ مهاجرتِ ۱۱۹). بازه‌ی آماده
   فقط میان‌بُرِ پرکردنِ همان دو عدد است، پس سرور و پیامک دست نمی‌خورند.
   ───────────────────────────────────────────────────────────── */

import { X } from 'lucide-react'
import { toFaDigits } from '../../lib/jalali'
import { REQUEST_HOUR_MAX, REQUEST_HOUR_MIN } from '../../lib/coach/request-options'

const PRESETS = [
  { key: 'morning', label: 'صبح', from: 8, to: 12 },
  { key: 'noon', label: 'ظهر', from: 12, to: 16 },
  { key: 'evening', label: 'عصر', from: 16, to: 20 },
  { key: 'night', label: 'شب', from: 20, to: 24 },
] as const

export function HourRangePicker({ from, to, onChange, disabled, describedBy }: {
  /** '' یعنی انتخاب نشده */
  from: string
  to: string
  onChange: (from: string, to: string) => void
  disabled?: boolean
  describedBy?: string
}) {
  const faH = (h: number) => toFaDigits(h)
  const fromOpts = Array.from({ length: REQUEST_HOUR_MAX - REQUEST_HOUR_MIN }, (_, i) => REQUEST_HOUR_MIN + i)
  const toOpts = Array.from({ length: REQUEST_HOUR_MAX - REQUEST_HOUR_MIN }, (_, i) => REQUEST_HOUR_MIN + 1 + i)
    .filter(h => !from || h > Number(from))
  const any = !!from || !!to

  return (
    <div className="mt-3 grid gap-3">
      <div className="cr-slots" role="group" aria-label="بازه‌های آماده" aria-describedby={describedBy}>
        {PRESETS.map(p => {
          const on = from === String(p.from) && to === String(p.to)
          return (
            <button key={p.key} type="button" className="cr-slot" aria-pressed={on} disabled={disabled}
              onClick={() => (on ? onChange('', '') : onChange(String(p.from), String(p.to)))}>
              {p.label}
              <small>{faH(p.from)} تا {faH(p.to)}</small>
            </button>
          )
        })}
      </div>

      <div className="cr-range">
        <div className="cr-range-head">
          <span>یا ساعت دلخواه</span>
          {any && (
            <button type="button" className="cr-range-clear" disabled={disabled} onClick={() => onChange('', '')}>
              <X size={13} aria-hidden />پاک کردن
            </button>
          )}
        </div>
        <div className="cr-range-row">
          <label className="cr-range-f">
            <span>از</span>
            <select className="cr-select" value={from} disabled={disabled} aria-label="از ساعت"
              onChange={e => { const v = e.target.value; onChange(v, v && to && Number(to) <= Number(v) ? '' : to) }}>
              <option value="">—</option>
              {fromOpts.map(h => <option key={h} value={h}>{faH(h)}</option>)}
            </select>
          </label>
          <label className="cr-range-f">
            <span>تا</span>
            <select className="cr-select" value={to} disabled={disabled} aria-label="تا ساعت"
              onChange={e => onChange(from, e.target.value)}>
              <option value="">—</option>
              {toOpts.map(h => <option key={h} value={h}>{h === 24 ? `${faH(24)} (نیمه‌شب)` : faH(h)}</option>)}
            </select>
          </label>
        </div>
      </div>
    </div>
  )
}
