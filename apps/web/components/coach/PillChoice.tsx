'use client'

/* ─────────────────────────────────────────────────────────────
   گروهِ دکمه‌های قرصی — تک‌انتخابی یا چندانتخابی (پنلِ مربی، آذرِ ۱۴۰۵).

   همان ظاهرِ چیپ‌های «رشته‌های تخصصی» همین پنل، ولی با Tailwind و با
   `aria-pressed` تا صفحه‌خوان بفهمد کدام روشن است. `ChoiceChips` فرمِ
   درخواست به کلاس‌های coach-request.css بسته است و این‌جا بارگذاری نمی‌شود.
   ───────────────────────────────────────────────────────────── */

import { useId } from 'react'

interface Option { key: string; label: string }

export function PillChoice({ legend, hint, options, value, onChange, multiple = false, required = false, error, field }: {
  legend: string
  hint?: string
  options: readonly Option[]
  value: readonly string[]
  onChange: (next: string[]) => void
  multiple?: boolean
  required?: boolean
  error?: string
  /** برای پرشِ «فرم کامل نیست» به همین فیلد (`data-field` همان الگوی پنل) */
  field?: string
}) {
  const toggle = (key: string) => {
    if (!multiple) { onChange(value.includes(key) ? [] : [key]); return }
    onChange(value.includes(key) ? value.filter(k => k !== key) : [...value, key])
  }
  /* خطا به گروه بسته است تا صفحه‌خوان «الزامی» را همراهِ نامِ گروه بخواند */
  const errId = useId()
  return (
    <fieldset data-field={field} className="m-0 min-w-0 border-0 p-0"
      aria-describedby={error ? errId : undefined}>
      <legend className="mb-2 p-0 text-xs font-semibold text-ink-2">
        {legend}
        {required && <span className="text-danger" aria-hidden> *</span>}
        {hint && <span className="ms-2 font-normal text-ink-3">{hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map(o => {
          const on = value.includes(o.key)
          return (
            <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(o.key)}
              className={`min-h-11 rounded-chip border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep ${
                on ? 'border-gold/50 bg-gold/[.14] font-semibold text-gold-text' : 'border-line/[.12] bg-surface font-semibold text-ink-2 hover:border-gold/40'
              }`}>
              {o.label}
            </button>
          )
        })}
      </div>
      {error && <span id={errId} className="mt-1 block text-xs text-danger">{error}</span>}
    </fieldset>
  )
}
