'use client'

/* ─────────────────────────────────────────────────────────────
   «کامل بودن پروفایل» در پنلِ باشگاه و فروشگاه (آذرِ ۱۴۰۵).

   عدد از lib/business/completeness است. هر موردِ ناتمام دکمه‌ای است که
   صاحبِ کسب‌وکار را به جای درست‌کردنش می‌برد: در پنلِ باشگاه تبِ مربوط
   (`onGo`)، در پنلِ فروشگاه فیلدِ همان فرم (`#id`).

   ناتمام‌ها اول و به ترتیبِ وزن؛ تمام‌شده‌ها زیرِ <details>ِ بسته تا کارت
   روی گوشی بلند نشود. در ۱۰۰٪ فقط یک خطِ تبریک می‌ماند.
   ───────────────────────────────────────────────────────────── */

import { CheckCircle2, ChevronLeft, Circle } from 'lucide-react'
import { toFaDigits } from '../../lib/jalali'
import type { BizCompleteness, BizItem } from '../../lib/business/completeness'

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-field px-3 text-start text-sm'
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

function Label({ i }: { i: BizItem }) {
  return (
    <>
      {i.done
        ? <CheckCircle2 size={16} aria-hidden className="shrink-0 text-success" />
        : <Circle size={16} aria-hidden className="shrink-0 text-ink-3" />}
      <span className={`flex-1 ${i.done ? 'text-ink-3' : 'font-semibold text-ink'}`}>
        {i.label}
        <span className="sr-only">{i.done ? ' — انجام شده' : ' — انجام نشده'}</span>
      </span>
      {!i.done && <span className="text-xs text-ink-3">{toFaDigits(i.weight)}٪+</span>}
    </>
  )
}

export function BizCompletenessCard({ data, subject, onGo }: {
  data: BizCompleteness
  /** «باشگاه» یا «فروشگاه» — در متنِ راهنما می‌نشیند */
  subject: string
  /** رفتن به جای درست‌کردنِ یک مورد؛ نبودنش یعنی پیوندِ `#place` */
  onGo?: (place: string) => void
}) {
  const todo = data.items.filter(i => !i.done)
  const done = data.items.filter(i => i.done)
  const pct = Math.max(0, Math.min(100, data.score))

  return (
    <section aria-labelledby="biz-complete-h" className="mb-5 rounded-2xl border border-line/20 bg-white p-4 sm:p-5">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="biz-complete-h" className="text-base font-semibold text-ink">کامل بودن پروفایل {subject}</h2>
        <span className="text-xl font-semibold text-gold-text">{toFaDigits(pct)}٪</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-line/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${toFaDigits(pct)} درصد کامل`}>
        <div className="h-full rounded-full bg-gold-deep transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      {todo.length === 0 ? (
        <p className="mt-3 text-sm text-success">پروفایل {subject} کامل است؛ همین اطلاعات به جذب مشتری بیشتر کمک می‌کند</p>
      ) : (
        <>
          <p className="mt-3 text-sm leading-7 text-ink-2">
            {toFaDigits(todo.length)} مورد مانده است. صفحه‌ی کامل‌تر در جست‌وجو بالاتر می‌آید و مشتری راحت‌تر تماس می‌گیرد
          </p>
          <ul className="mt-2 space-y-1">
            {todo.map(i => (
              <li key={i.key}>
                {onGo ? (
                  <button type="button" onClick={() => onGo(i.place)} className={`${ROW} transition-colors hover:bg-gold/10 ${FOCUS}`}>
                    <Label i={i} /><ChevronLeft size={16} aria-hidden className="shrink-0 text-ink-3" />
                  </button>
                ) : (
                  <a href={`#${i.place}`} className={`${ROW} transition-colors hover:bg-gold/10 ${FOCUS}`}>
                    <Label i={i} /><ChevronLeft size={16} aria-hidden className="shrink-0 text-ink-3" />
                  </a>
                )}
              </li>
            ))}
          </ul>
          {done.length > 0 && (
            <details className="mt-2">
              <summary className={`cursor-pointer rounded-field px-3 py-2 text-xs text-ink-3 ${FOCUS}`}>
                {toFaDigits(done.length)} مورد انجام شده
              </summary>
              <ul className="space-y-1">{done.map(i => <li key={i.key} className={ROW}><Label i={i} /></li>)}</ul>
            </details>
          )}
        </>
      )}
    </section>
  )
}
