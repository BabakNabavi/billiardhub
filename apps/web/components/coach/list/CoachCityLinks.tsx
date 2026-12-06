/* ─────────────────────────────────────────────────────────────
   «مربیان بیلیارد بر اساس شهر» — پیوند به صفحه‌های شهری، پایینِ /coaches
   (آذرِ ۱۴۰۵). سرور، بی‌JS: خزنده از همین‌جا به صفحه‌های شهری می‌رسد و
   بازدیدکننده هم با یک لمس مربی‌های شهرش را می‌بیند.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { toFaDigits } from '@/lib/jalali'
import { citiesWithCoaches, coachCityPath } from '@/lib/coach/city-pages'
import type { CoachCardData } from '@/lib/coach/list-card'

export function CoachCityLinks({ cards, current }: { cards: readonly CoachCardData[]; current?: string }) {
  const cities = citiesWithCoaches(cards).filter(c => c.city !== current)
  if (cities.length === 0) return null
  return (
    <nav aria-labelledby="coach-cities-h" className="mx-auto max-w-7xl px-4 pt-8 sm:px-8">
      <h2 id="coach-cities-h" className="text-xl font-semibold text-ink">مربیان بیلیارد بر اساس شهر</h2>
      <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
        {cities.map(c => (
          <li key={c.city}>
            <Link href={coachCityPath(c.city)}
              className="inline-flex min-h-11 items-center gap-1 rounded-chip border border-line/[.10] bg-surface px-3 text-sm font-semibold text-ink-2 transition-colors hover:border-gold/40 hover:text-gold-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
              مربی بیلیارد در {c.city}
              <span className="text-xs font-normal text-ink-3">({toFaDigits(c.count)})</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
