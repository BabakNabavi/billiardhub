'use client'

/* ─────────────────────────────────────────────────────────────
   «انواع دیگر کلاس» در بخشِ ۴ پنلِ مربی (آذرِ ۱۴۰۵، فازِ ۲-۱).

   جلسه‌ی خصوصی حضوری همان مبلغ و مدتِ بالای همین بخش است (ستون‌های ردیف)؛
   این‌جا کلاس گروهی، آنلاین/بازبینی ویدیو و مشاوره، هر کدام با مدت و مبلغِ
   خودش. عددها خام در فرم می‌مانند تا پاک‌کردنِ فیلد با تایپ نجنگد؛ پیش از
   ذخیره `offeringsProblems` و روی سرور `cleanOfferings` (lib/coach/offerings).
   ───────────────────────────────────────────────────────────── */

import { useId } from 'react'
import FaNumberInput from '../ui/FaNumberInput'
import { priceShort } from '../../lib/coach/list-card'
import { OFFERING_KINDS, NOTE_MAX, type CoachOffering, type OfferingKind } from '../../lib/coach/offerings'

export const FIELD = 'min-h-11 w-full rounded-field border border-line/[.14] bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
const LABEL = 'mb-2 block text-xs font-semibold text-ink-2'

/** فیلدِ عددیِ برچسب‌دار — ارقامِ فارسی دیده و لاتین ذخیره می‌شود (FaNumberInput) */
export function NumField({ label, value, onChange, hint, price, className = '' }: {
  label: string; value: number | undefined; onChange: (n: number) => void
  hint?: string; price?: boolean; className?: string
}) {
  const hintId = useId()
  return (
    <label className={`block ${className}`}>
      <span className={LABEL}>{label}</span>
      <FaNumberInput value={value ? String(value) : ''} onChange={v => onChange(v === '' ? 0 : Number(v))}
        grouped={price} maxLength={price ? 9 : 3} dir="ltr" className={FIELD} describedBy={hint ? hintId : undefined} />
      {hint && <span id={hintId} className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  )
}

export const priceHint = (n: number | undefined) => (n && n > 0 ? priceShort(n) : 'خالی بماند یعنی توافقی')

export function CoachOfferingsEditor({ value, onChange }: { value: CoachOffering[]; onChange: (v: CoachOffering[]) => void }) {
  const id = useId()
  const find = (k: OfferingKind) => value.find(o => o.kind === k)
  const toggle = (k: OfferingKind, on: boolean) => {
    const rest = value.filter(o => o.kind !== k)
    /* ترتیبِ OFFERING_KINDS حفظ می‌شود — همان ترتیبِ صفحه‌ی عمومی */
    const next = on ? [...rest, { kind: k, minutes: k === 'group' ? 90 : 60, price: 0 }] : rest
    onChange(OFFERING_KINDS.flatMap(x => next.find(o => o.kind === x.key) ?? []))
  }
  const patch = (k: OfferingKind, p: Partial<CoachOffering>) => onChange(value.map(o => (o.kind === k ? { ...o, ...p } : o)))

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="p-0 text-sm font-semibold text-ink">انواع دیگر کلاس</legend>
      <p className="mt-1 text-xs text-ink-3">مبلغ و مدت بالا برای کلاس خصوصی حضوری است؛ هر نوع دیگری که برگزار می‌کنید را روشن کنید</p>
      <div className="mt-3 flex flex-col gap-3">
        {OFFERING_KINDS.map(k => {
          const o = find(k.key)
          return (
            <div key={k.key} className={`rounded-card border p-4 ${o ? 'border-gold/40 bg-gold/[.04]' : 'border-line/[.10]'}`}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={!!o} onChange={e => toggle(k.key, e.target.checked)}
                  className="h-5 w-5 shrink-0 cursor-pointer accent-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep" />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold text-ink">{k.label}</span>
                  <span className="text-xs text-ink-3">{k.hint}</span>
                </span>
              </label>
              {o && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <NumField label="مدت (دقیقه)" value={o.minutes} onChange={n => patch(k.key, { minutes: n })} />
                  <NumField label="مبلغ (تومان)" price value={o.price} onChange={n => patch(k.key, { price: n })} hint={priceHint(o.price)} />
                  {k.key === 'group' && (
                    <NumField label="حداکثر شاگرد" value={o.groupMax} hint="اختیاری"
                      onChange={n => patch(k.key, { groupMax: n || undefined })} />
                  )}
                  <label className="col-span-2 block" htmlFor={`${id}-${k.key}-n`}>
                    <span className={LABEL}>توضیح کوتاه <span className="font-normal text-ink-3">(اختیاری)</span></span>
                    <input id={`${id}-${k.key}-n`} value={o.note ?? ''} maxLength={NOTE_MAX} className={FIELD}
                      placeholder={k.key === 'group' ? 'مثال: پنجشنبه‌ها در باشگاه …' : ''}
                      onChange={e => patch(k.key, { note: e.target.value })} />
                  </label>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
