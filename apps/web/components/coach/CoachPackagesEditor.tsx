'use client'

/* ─────────────────────────────────────────────────────────────
   «بسته‌های آموزشی» در بخشِ ۴ پنلِ مربی (آذرِ ۱۴۰۵، فازِ ۲-۱).

   بسته = چند جلسه با مبلغِ یک‌جا و سرفصل‌هایی که در آن آموزش داده می‌شود
   (مثلاً «۸ جلسه: ضربه‌ی پایه، کنترلِ سفید، …»). «مهلتِ استفاده» به خواستِ مالک
   برداشته شد. فقط اعلام است؛ پرداخت و شمارشِ جلسه بینِ مربی و شاگرد.
   «هر جلسه …» و «٪ کمتر از جلسه‌ی تکی» همان محاسبه‌ی صفحه‌ی عمومی است
   (packageUnit)، تا مربی پیش از ذخیره ببیند.
   ───────────────────────────────────────────────────────────── */

import { useId } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { toFaDigits } from '../../lib/jalali'
import { priceShort } from '../../lib/coach/list-card'
import { PACKAGES_MAX, PACKAGE_TITLE_MAX, PACKAGE_TOPICS_MAX, PACKAGE_TOPIC_MAX, packageUnit, type CoachPackage } from '../../lib/coach/offerings'
import { FIELD, NumField, priceHint } from './CoachOfferingsEditor'

const LABEL = 'mb-2 block text-xs font-semibold text-ink-2'

export function CoachPackagesEditor({ value, onChange, singlePrice }: {
  value: CoachPackage[]; onChange: (v: CoachPackage[]) => void
  /** مبلغِ جلسه‌ی خصوصیِ تکی، برای «٪ کمتر» */
  singlePrice: number
}) {
  const id = useId()
  const patch = (pid: string, p: Partial<CoachPackage>) => onChange(value.map(x => (x.id === pid ? { ...x, ...p } : x)))
  const add = () => onChange([...value, { id: `p${Date.now().toString(36)}`, sessions: 8, price: 0 }])

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="p-0 text-sm font-semibold text-ink">بسته‌های آموزشی</legend>
      {/* «٪ کمتر» با مبلغِ کلاسِ خصوصیِ تکی سنجیده می‌شود — بسته باید همان نوع باشد */}
      <p className="mt-1 text-xs text-ink-3">چند جلسه‌ی کلاس خصوصی با مبلغ یک‌جا، و آنچه در این جلسه‌ها آموزش می‌دهید</p>
      <div className="mt-3 flex flex-col gap-3">
        {value.map((p, i) => {
          const unit = packageUnit(p, singlePrice)
          const base = `${id}-${p.id}`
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
                <div className="col-span-2">
                  <label htmlFor={`${base}-t`} className={LABEL}>عنوان بسته (اختیاری)</label>
                  <input id={`${base}-t`} value={p.title ?? ''} maxLength={PACKAGE_TITLE_MAX} className={FIELD}
                    placeholder="مثلاً آموزش پایه‌ی اسنوکر"
                    onChange={e => patch(p.id, { title: e.target.value })} />
                </div>
                <NumField label="تعداد جلسه" value={p.sessions} onChange={n => patch(p.id, { sessions: n })} />
                <NumField label="مبلغ کل بسته (تومان)" price value={p.price}
                  onChange={n => patch(p.id, { price: n })} hint={priceHint(p.price)} />
                <div className="col-span-2">
                  <label htmlFor={`${base}-c`} className={LABEL}>در این بسته چه آموزش می‌دهید؟</label>
                  {/* خامِ هر سطر نگه داشته می‌شود تا Enter کار کند؛ پاک‌سازی در ذخیره (cleanPackages) */}
                  <textarea id={`${base}-c`} rows={4} value={(p.topics ?? []).join('\n')}
                    className={`${FIELD} resize-y py-2 leading-loose`}
                    placeholder={'هر مورد در یک سطر، مثلاً:\nاستنس و ضربه‌ی پایه\nکنترل توپ سفید\nتمرین‌های پوزیشن'}
                    aria-describedby={`${base}-ch`}
                    onChange={e => patch(p.id, { topics: e.target.value.split('\n') })} />
                  <span id={`${base}-ch`} className="mt-1 block text-xs text-ink-3">هر مورد یک سطر، حداکثر {toFaDigits(PACKAGE_TOPICS_MAX)} مورد و هر مورد تا {toFaDigits(PACKAGE_TOPIC_MAX)} حرف</span>
                </div>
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
