'use client'

/* ─────────────────────────────────────────────────────────────
   «شهرهای دیگرِ محلِ تدریس» در پنلِ مربی (آذرِ ۱۴۰۵، خواستِ مالک).

   شهرِ اصلی همان ProvinceCitySelectِ بالای همین بخش است؛ این‌جا هر چند
   شهرِ دیگر که مربی بخواهد. انتخاب با همان کامپوننتِ واحدِ استان/شهر
   (قاعده‌ی CLAUDE.md) در حالتِ جعبه‌ای: شهر را جست‌وجو و انتخاب می‌کند و
   همان لحظه به فهرست اضافه می‌شود. کارت و سربرگ سه شهرِ اول را نشان
   می‌دهند و صفحه‌ی مربی همه را (lib/coach/cities).
   ───────────────────────────────────────────────────────────── */

import { useState } from 'react'
import { X } from 'lucide-react'
import ProvinceCitySelect from '../ProvinceCitySelect'
import { CARD_CITIES, EXTRA_CITIES_MAX, type CityRef } from '../../lib/coach/cities'
import { toFaDigits } from '../../lib/jalali'

const EMPTY: CityRef = { province: '', city: '' }

export function CoachCitiesEditor({ value, onChange, primaryCity }: {
  value: CityRef[]
  onChange: (v: CityRef[]) => void
  /** شهرِ اصلی — دوباره افزوده نمی‌شود */
  primaryCity: string
}) {
  const [draft, setDraft] = useState<CityRef>(EMPTY)
  const full = value.length >= EXTRA_CITIES_MAX

  const pick = (v: CityRef) => {
    if (!v.city) { setDraft(v); return }
    const dup = v.city === primaryCity || value.some(c => c.city === v.city)
    if (!dup && !full) onChange([...value, { province: v.province, city: v.city }])
    setDraft(EMPTY)
  }

  return (
    <div>
      <ProvinceCitySelect variant="box" label="شهرهای دیگری که در آن تدریس می‌کنید (اختیاری)"
        value={draft} onChange={pick} disabled={!primaryCity || full} />
      <p className="mt-1 text-xs text-ink-3">
        {primaryCity
          ? `هر چند شهر که بخواهید. روی کارت شما ${toFaDigits(CARD_CITIES)} شهر اول و در صفحه‌ی پروفایل همه‌ی شهرها نمایش داده می‌شود`
          : 'اول شهر اصلی را انتخاب کنید'}
      </p>
      {value.length > 0 && (
        <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0" aria-label="شهرهای دیگر محل تدریس">
          {value.map(c => (
            <li key={c.city} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line/[.14] bg-surface ps-3 text-xs font-semibold text-ink">
              {c.city}
              {c.province && <span className="font-normal text-ink-3">· {c.province}</span>}
              <button type="button" onClick={() => onChange(value.filter(x => x.city !== c.city))}
                aria-label={`حذف ${c.city}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-3 transition-colors hover:text-danger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
