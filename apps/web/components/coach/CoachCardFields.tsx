'use client'

/* ─────────────────────────────────────────────────────────────
   شماره و «معتبر تا»ِ کارتِ مربیگری — بخشِ مدرکِ پنلِ مربی (آذرِ ۱۴۰۵، فازِ ۱-۶).

   شماره خصوصی است (ستونِ `license_number`، فقط ادمین می‌بیند)؛ تاریخ پس از تأییدِ
   مدرک روی پروفایل «معتبر تا …» می‌شود (lib/coach/credential). هر دو اختیاری‌اند:
   مربیِ آزاد یا مدرکِ بی‌تاریخ هم پذیرفته است.
   ───────────────────────────────────────────────────────────── */

import { useId } from 'react'
import Select from '../ui/Select'
import { J_MONTHS, toFaDigits } from '../../lib/jalali'
import { credentialState, formatValidUntil, parseValidUntil, validUntilLabel, validYearOptions } from '../../lib/coach/credential'

const NUMBER_MAX = 30

export function CoachCardFields({ number, onNumber, validUntil, onValidUntil }: {
  number: string
  onNumber: (v: string) => void
  validUntil: string
  onValidUntil: (v: string) => void
}) {
  const id = useId()
  const parsed = parseValidUntil(validUntil)
  /* سالِ ذخیره‌شده‌ای که بیرونِ بازه است (کارتی که بیش از یک سال پیش تمام شده) هم
     باید دیده شود، وگرنه انتخاب‌گر خالی نشان می‌داد و مربی نمی‌فهمید چه ثبت شده */
  const base = validYearOptions()
  const years = parsed && !base.includes(parsed.y) ? [parsed.y, ...base] : base
  /* نیمه‌انتخاب‌شده (`1406/` یا `/12`) هم در فرم می‌ماند تا انتخابِ دوم گم نشود؛
     پنل پیش از ذخیره مقدارِ ناقص را نمی‌پذیرد و سرور هم آن را می‌اندازد */
  const [yPart = '', mPart = ''] = validUntil.split('/')
  const yVal = parsed ? String(parsed.y) : yPart
  const mVal = parsed ? String(parsed.m) : String(Number(mPart) || '')
  const setPart = (part: 'y' | 'm', v: string) => {
    const y = part === 'y' ? Number(v) : Number(yVal) || 0
    const m = part === 'm' ? Number(v) : Number(mVal) || 0
    onValidUntil(y && m ? formatValidUntil(y, m) : `${y || ''}/${m || ''}`)
  }
  const state = credentialState(validUntil)

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <label htmlFor={`${id}-n`} className="mb-2 block text-xs font-semibold text-ink-2">
          شماره کارت مربیگری <span className="font-normal text-ink-3">(اختیاری)</span>
        </label>
        <input id={`${id}-n`} value={number} dir="ltr" inputMode="text" autoComplete="off" maxLength={NUMBER_MAX}
          onChange={e => onNumber(e.target.value
            .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
            .replace(/[^0-9A-Za-z/-]/g, ''))}
          aria-describedby={`${id}-nh`}
          className="min-h-11 w-full rounded-field border border-line/[.14] bg-surface px-3 text-start text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep sm:max-w-64" />
        <p id={`${id}-nh`} className="mt-1 text-xs text-ink-3">فقط برای بررسی مدرک؛ روی پروفایل نمایش داده نمی‌شود</p>
      </div>

      <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby={`${id}-vh`}>
        <legend className="mb-2 p-0 text-xs font-semibold text-ink-2">
          اعتبار کارت تا <span className="font-normal text-ink-3">(اختیاری)</span>
        </legend>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-32">
            <Select value={mVal} ariaLabel="ماه پایان اعتبار کارت" placeholder="ماه"
              options={J_MONTHS.map((n, i) => ({ value: String(i + 1), label: n }))}
              onChange={v => setPart('m', v)} />
          </div>
          <div className="w-32">
            <Select value={yVal} ariaLabel="سال پایان اعتبار کارت" placeholder="سال"
              options={years.map(y => ({ value: String(y), label: toFaDigits(y) }))}
              onChange={v => setPart('y', v)} />
          </div>
          {validUntil && (
            <button type="button" onClick={() => onValidUntil('')}
              className="min-h-11 rounded-field px-3 text-sm font-semibold text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
              پاک کردن تاریخ
            </button>
          )}
        </div>
        <p id={`${id}-vh`} className="mt-1 text-xs text-ink-3">
          پس از بررسی مدرک، روی پروفایل شما «معتبر تا …» نوشته می‌شود. با تغییر شماره، تاریخ یا تصویر کارت، مدرک دوباره بررسی می‌شود
        </p>
        {validUntil && !parsed && (
          <p role="status" className="mt-2 text-xs font-semibold text-danger-ink">ماه و سال را هر دو انتخاب کنید</p>
        )}
        {state && state !== 'valid' && (
          <p role="status" className="mt-2 text-xs font-semibold text-danger-ink">{reminderText(state, validUntil)}</p>
        )}
      </fieldset>
    </div>
  )
}

function reminderText(state: 'expiring' | 'expired', validUntil: string): string {
  return state === 'expired'
    ? `اعتبار کارت مربیگری شما (${validUntilLabel(validUntil)}) تمام شده و روی پروفایل نمایش داده نمی‌شود؛ پس از تمدید، تاریخ و تصویر کارت تازه را ثبت کنید`
    : `اعتبار کارت مربیگری شما ${validUntilLabel(validUntil)} تمام می‌شود؛ برای تمدید اقدام کنید`
}

/** یادآوریِ بالای پنل — فقط وقتی کارت تا ماهِ بعد تمام می‌شود یا تمام شده */
export function CoachCardReminder({ validUntil }: { validUntil: string }) {
  const state = credentialState(validUntil)
  if (state !== 'expiring' && state !== 'expired') return null
  return (
    <div role="status" className="rounded-card border border-danger/30 bg-danger/[.06] p-4 text-sm font-semibold text-danger-ink">
      {reminderText(state, validUntil)}
    </div>
  )
}
