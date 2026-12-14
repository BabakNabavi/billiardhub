import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'

/* ─────────────────────────────────────────────────────────────
   کارتِ «محل باشگاه» و پیامِ اهمیتش (آذرِ ۱۴۰۵، خواستِ مالک).

   بسیاری از باشگاه‌دارها لوکیشن و کد پستی را نادیده می‌گرفتند، در حالی که
   «نزدیک‌ترین باشگاه» در فهرستِ باشگاه‌ها فقط از همین مختصات ساخته می‌شود و
   باشگاهِ بی‌مختصات در آن فهرست اصلاً نمی‌آید. کارت کد پستی و موقعیت را
   کنارِ هم نگه می‌دارد و پیام بالایش می‌نشیند — یک تعریف برای ثبتِ باشگاه
   و پنلِ باشگاه‌دار.

   زردِ پیام عمدی است (هشدار، نه تأکید) و مالک همین ظاهر را دیده و تأیید کرده.
   ───────────────────────────────────────────────────────────── */

export function ClubLocationNotice() {
  return (
    <div role="note" className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-50 p-3">
      <span aria-hidden className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <MapPin size={16} />
      </span>
      <p className="text-sm leading-7 text-amber-900">
        <strong className="font-semibold">باشگاه‌دار گرامی،</strong>{' '}
        یکی از مهم‌ترین بخش‌های این پلتفرم برای باشگاه شما، تعیینِ محلِ دقیقِ باشگاه است تا کاربران بتوانند
        نزدیک‌ترین باشگاه را بر اساس موقعیت مکانی‌شان پیدا کنند.
      </p>
    </div>
  )
}

/** کارتِ طلاییِ «محل باشگاه»: عنوان، پیام، و هرچه داخلش آید (کد پستی، موقعیت) */
export function ClubLocationCard({ headingId, className = '', children }: {
  headingId: string
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={headingId} className={`flex flex-col gap-3 rounded-xl border border-gold/40 bg-gold/5 p-4 ${className}`}>
      <h3 id={headingId} className="m-0 flex items-center gap-2 text-sm font-semibold text-ink">
        <MapPin size={16} aria-hidden className="text-gold-text" /> محل باشگاه
      </h3>
      <ClubLocationNotice />
      {children}
    </section>
  )
}
