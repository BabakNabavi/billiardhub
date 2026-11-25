import { Check } from 'lucide-react'
import { toFaDigits } from '../../lib/jalali'

/* ─────────────────────────────────────────────────────────────
   گزینه‌های تراشه‌ای — یک‌انتخابی (رادیو) یا چندانتخابی (چک‌باکس).

   ورودیِ بومیِ پنهان زیرِ هر تراشه: صفحه‌کلید، صفحه‌خوان و گروه‌بندیِ
   رادیو رایگان می‌آیند و حالت‌ها (انتخاب، فوکوس، خاموش) با سلکتورِ
   `input:checked + .cr-chip` خوانده می‌شوند. `disabled` روی fieldset همه را
   با هم خاموش می‌کند (هنگامِ ارسال).

   ⚠️ ظاهرِ تراشه (شیشه‌ی طلایی، تیکِ ورود، پاپ) در
   `components/coach/coach-request.css` است. تنها مصرف‌کننده‌اش فرمِ درخواست از
   مربی‌ست؛ برای صفحه‌ی دیگری که این را بخواهد آن CSS هم باید بیاید.
   ───────────────────────────────────────────────────────────── */

interface Option { key: string; label: string }

export function ChoiceChips({ legend, hint, name, options, value, onChange, multiple = false, disabled = false, step }: {
  legend: string
  /** توضیحِ کوتاه کنارِ عنوان، مثلا «اختیاری» */
  hint?: string
  name: string
  options: readonly Option[]
  value: readonly string[]
  onChange: (next: string[]) => void
  multiple?: boolean
  disabled?: boolean
  /** شماره‌ی گام در فرمِ چندگامی — دایره‌ی کوچکِ طلایی کنارِ عنوان */
  step?: number
}) {
  const toggle = (key: string) => {
    if (!multiple) return onChange([key])
    onChange(value.includes(key) ? value.filter(k => k !== key) : [...value, key])
  }
  return (
    <fieldset className="m-0 mt-8 min-w-0 border-0 p-0 first:mt-0" disabled={disabled}>
      <legend className="p-0 text-sm font-semibold text-ink">
        {/* ⚠️ یک ردیفِ flex داخلِ legend، نه flexِ خودِ legend (در سافاری ناپایدار است):
            عنوان و «اختیاری» هر کدام جعبه‌ی خودشان را دارند و فاصله‌شان gap است، نه حاشیه‌ی
            یک span که ممکن بود در RTL به هم بچسبد */}
        <span className="cr-legend-row">
          {step !== undefined && <span aria-hidden className="cr-step-n">{toFaDigits(step)}</span>}
          <span>{legend}</span>
          {hint && <span className="cr-hint">{hint}</span>}
        </span>
      </legend>
      <div className="mt-3 flex flex-wrap gap-3">
        {options.map(o => (
          <label key={o.key}>
            <input
              type={multiple ? 'checkbox' : 'radio'} name={name} value={o.key}
              checked={value.includes(o.key)} onChange={() => toggle(o.key)}
              className="cr-chip-input sr-only"
            />
            <span className="cr-chip"><Check aria-hidden strokeWidth={3} />{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
