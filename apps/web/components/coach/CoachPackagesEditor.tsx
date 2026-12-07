'use client'

/* ─────────────────────────────────────────────────────────────
   «بسته‌ها» در بخشِ ۴ پنلِ مربی (آذرِ ۱۴۰۵، فازِ ۲-۱).

   چند جلسه با مبلغِ یک‌جا و مهلتِ استفاده — فقط اعلام؛ پرداخت و شمارشِ جلسه
   بینِ مربی و شاگرد است. «هر جلسه …» و «٪ کمتر از جلسه‌ی تکی» همان محاسبه‌ای
   است که صفحه‌ی عمومی نشان می‌دهد (packageUnit)، تا مربی پیش از ذخیره ببیند.
   ───────────────────────────────────────────────────────────── */

import { Plus, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { toFaDigits } from '../../lib/jalali'
import { priceShort } from '../../lib/coach/list-card'
import { PACKAGES_MAX, packageUnit, type CoachPackage } from '../../lib/coach/offerings'
import { NumField, priceHint } from './CoachOfferingsEditor'

export function CoachPackagesEditor({ value, onChange, singlePrice }: {
  value: CoachPackage[]; onChange: (v: CoachPackage[]) => void
  /** مبلغِ جلسه‌ی خصوصیِ تکی، برای «٪ کمتر» */
  singlePrice: number
}) {
  const patch = (pid: string, p: Partial<CoachPackage>) => onChange(value.map(x => (x.id === pid ? { ...x, ...p } : x)))
  const add = () => onChange([...value, { id: `p${Date.now().toString(36)}`, sessions: 8, price: 0, validWeeks: 8 }])

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="p-0 text-sm font-semibold text-ink">بسته‌های کلاس خصوصی</legend>
      {/* «٪ کمتر» با مبلغِ کلاسِ خصوصیِ تکی سنجیده می‌شود — بسته باید همان نوع باشد */}
      <p className="mt-1 text-xs text-ink-3">چند جلسه‌ی کلاس خصوصی حضوری با مبلغ یک‌جا و مهلت استفاده</p>
      <div className="mt-3 flex flex-col gap-3">
        {value.map((p, i) => {
          const unit = packageUnit(p, singlePrice)
          return (
            <div key={p.id} className="rounded-card border border-line/[.10] p-4">
              <div className="flex items-center justify-between gap-3">
                <b className="text-sm font-semibold text-ink">بسته‌ی {toFaDigits(i + 1)}</b>
                <button type="button" onClick={() => onChange(value.filter(x => x.id !== p.id))}
                  aria-label={`حذف بسته‌ی ${toFaDigits(i + 1)}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-field text-ink-3 transition-colors hover:text-danger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <NumField label="تعداد جلسه" value={p.sessions} onChange={n => patch(p.id, { sessions: n })} />
                <NumField label="مهلت استفاده (هفته)" value={p.validWeeks} onChange={n => patch(p.id, { validWeeks: n })} />
                <NumField label="مبلغ کل بسته (تومان)" price className="col-span-2" value={p.price}
                  onChange={n => patch(p.id, { price: n })} hint={priceHint(p.price)} />
              </div>
              {unit && (
                <p className="mt-2 text-xs font-semibold text-gold-text">
                  هر جلسه {priceShort(unit.perSession)}
                  {unit.savePct != null && ` · ${toFaDigits(unit.savePct)}٪ کمتر از جلسه‌ی تکی`}
                </p>
              )}
            </div>
          )
        })}
        {value.length < PACKAGES_MAX && (
          <div>
            <Button type="button" size="sm" variant="secondary" onClick={add} icon={<Plus size={16} aria-hidden />}>افزودن بسته</Button>
          </div>
        )}
      </div>
    </fieldset>
  )
}
