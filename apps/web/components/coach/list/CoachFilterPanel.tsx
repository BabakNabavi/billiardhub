'use client'

/* ─────────────────────────────────────────────────────────────
   دکمه و پنلِ فیلترِ فهرستِ مربیان (آذرِ ۱۴۰۵).

   همان الگوی پنلِ فیلترِ صفحه‌ی باشگاه‌ها (دکمه‌ی «فیلتر» با شمارنده و پنلِ
   شناور زیرش) تا دو فهرستِ سایت یک‌جور کار کنند. استان و شهر `<select>`ِ
   بومی‌اند: روی گوشی انتخابگرِ خودِ سیستم باز می‌شود و داخلِ پنلِ اسکرول‌دار
   بریده نمی‌شود. گزینه‌هایشان فقط شهرهایی است که مربی دارند (lib/coach/list-filter).
   ───────────────────────────────────────────────────────────── */

import { useEffect, useRef, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { toFaDigits } from '@/lib/jalali'
import { COACH_GENDERS } from '@/lib/coach/meta'
import { REQUEST_LEVELS } from '@/lib/coach/request-options'
import {
  RATING_STEPS, activeFilterCount, cityOptions, provinceOptions, type CoachFilters,
} from '@/lib/coach/list-filter'
import type { CoachCardData } from '@/lib/coach/list-card'

const pill = (on: boolean) =>
  `min-h-11 rounded-chip border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep ${
    on ? 'border-gold/50 bg-gold/[.12] font-semibold text-gold-text' : 'border-line/[.12] bg-surface font-semibold text-ink-2 hover:border-gold/40'
  }`

const selectCls = 'min-h-11 w-full rounded-field border border-line/[.14] bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep disabled:opacity-50'

function Switch({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-field text-start text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
      {label}
      <span aria-hidden className={`relative block h-6 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-[#34C759]' : 'bg-line/[.14]'}`}>
        <span className={`absolute top-1 block h-4 w-4 rounded-full bg-white shadow-sm transition-all ${on ? 'start-1' : 'start-6'}`} />
      </span>
    </button>
  )
}

export function CoachFilterPanel({ filters, onChange, onClear, cards }: {
  filters: CoachFilters
  onChange: (patch: Partial<CoachFilters>) => void
  onClear: () => void
  cards: readonly CoachCardData[]
}) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const count = activeFilterCount(filters)
  const provinces = provinceOptions(cards)
  const cities = cityOptions(cards, filters.province)

  /* بستن با کلیکِ بیرون و Esc — همان رفتارِ پنلِ باشگاه‌ها */
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    /* موبایل: پنل به نوارِ چسبانِ بالای فهرست (#coaches) می‌چسبد و تمام‌عرض باز
       می‌شود — زیرِ دکمه، با دکمه‌ی وسطِ ردیف، از لبه‌ی صفحه بیرون می‌زد */
    <div ref={boxRef} className="shrink-0 sm:relative">
      <button type="button" aria-expanded={open} aria-controls="coach-filters" onClick={() => setOpen(o => !o)}
        className={`flex h-11 items-center gap-2 rounded-field border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep ${
          open || count > 0 ? 'border-gold/40 bg-gold/10 text-gold-text' : 'border-line/[.10] bg-surface text-ink-2 hover:border-gold/40'
        }`}>
        <SlidersHorizontal size={14} aria-hidden /> فیلتر
        {count > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-xs font-semibold text-white">
            {toFaDigits(count)}<span className="sr-only"> فیلتر فعال</span>
          </span>
        )}
      </button>

      {open && (
        <div id="coach-filters" role="group" aria-label="فیلترهای مربیان"
          className="absolute inset-x-4 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto sm:inset-x-auto sm:end-0 sm:w-80 overscroll-contain rounded-panel border border-line/10 bg-surface p-4 shadow-e2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">فیلترها</span>
            <span className="flex gap-2">
              {count > 0 && (
                <button type="button" onClick={onClear}
                  className="min-h-11 rounded-chip px-3 text-sm font-semibold text-danger-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                  پاک کردن
                </button>
              )}
              <button type="button" aria-label="بستن فیلترها" onClick={() => setOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-field text-ink-2 hover:bg-line/[.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                <X size={16} aria-hidden />
              </button>
            </span>
          </div>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-2">
                استان
                <select className={selectCls} value={filters.province}
                  onChange={e => onChange({ province: e.target.value, city: '' })}>
                  <option value="">همه استان‌ها</option>
                  {provinces.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-2">
                شهر
                <select className={selectCls} value={filters.city} disabled={cities.length === 0}
                  onChange={e => onChange({ city: e.target.value })}>
                  <option value="">همه شهرها</option>
                  {cities.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 p-0 text-xs font-semibold text-ink-2">امتیاز</legend>
              <div className="flex flex-wrap gap-2">
                {RATING_STEPS.map(r => (
                  <button key={r.value} type="button" aria-pressed={filters.minRating === r.value}
                    onClick={() => onChange({ minRating: r.value })} className={pill(filters.minRating === r.value)}>
                    {r.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 p-0 text-xs font-semibold text-ink-2">جنسیت مربی</legend>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!filters.gender} onClick={() => onChange({ gender: '' })} className={pill(!filters.gender)}>همه</button>
                {COACH_GENDERS.map(g => (
                  <button key={g.key} type="button" aria-pressed={filters.gender === g.key}
                    onClick={() => onChange({ gender: g.key })} className={pill(filters.gender === g.key)}>
                    {g.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 p-0 text-xs font-semibold text-ink-2">سطح شاگرد</legend>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!filters.level} onClick={() => onChange({ level: '' })} className={pill(!filters.level)}>همه</button>
                {REQUEST_LEVELS.map(l => (
                  <button key={l.key} type="button" aria-pressed={filters.level === l.key}
                    onClick={() => onChange({ level: l.key })} className={pill(filters.level === l.key)}>
                    {l.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col border-t border-line/[.08] pt-2">
              <Switch label="آموزش به بانوان" on={filters.teachesWomen} onToggle={() => onChange({ teachesWomen: !filters.teachesWomen })} />
              <Switch label="فقط مربیان تأییدشده" on={filters.verifiedOnly} onToggle={() => onChange({ verifiedOnly: !filters.verifiedOnly })} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
