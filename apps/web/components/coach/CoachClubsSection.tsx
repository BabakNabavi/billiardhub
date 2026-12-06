/* ─────────────────────────────────────────────────────────────
   «باشگاه‌های محل تدریس» در پروفایلِ مربی (آذرِ ۱۴۰۵).

   داده از سرور (lib/coach/clubs): فقط باشگاه‌های عمومی‌ای که مربی دعوتشان را
   پذیرفته. بی‌باشگاه چیزی رندر نمی‌شود — بخشِ خالی برای شاگرد اطلاعاتی ندارد و
   مالک راهِ افزودن را در پنلِ خودش («باشگاه‌های محل تدریس») می‌بیند.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { Building2, MapPin } from 'lucide-react'
import { thumbUrl } from '@/lib/media/thumb'
import type { CoachClub } from '@/lib/coach/clubs'

export function CoachClubsSection({ clubs }: { clubs: readonly CoachClub[] }) {
  if (clubs.length === 0) return null
  return (
    <section id="clubs" tabIndex={-1} className="ch-sec ch-rv" aria-labelledby="ch-clubs-h">
      <div className="ch-sec-head">
        <h2 id="ch-clubs-h">باشگاه‌های محل تدریس</h2>
        <span className="en">CLUBS</span>
        <span className="rule" aria-hidden />
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {clubs.map(c => (
          <li key={c.id}>
            <Link href={`/clubs/${encodeURIComponent(c.slug || c.id)}`}
              className="ch-card flex min-h-11 items-center gap-3 p-3 no-underline transition-colors hover:border-gold/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-field bg-gold/10 text-gold-text">
                {/^https?:|^\//.test(c.logo)
                  ? <img src={thumbUrl(c.logo, 96)} alt="" loading="lazy" decoding="async" width={48} height={48} className="h-full w-full object-cover" />
                  : <Building2 size={20} aria-hidden />}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{c.name}</span>
                {c.city && (
                  <span className="mt-1 flex items-center gap-1 text-xs text-ink-2">
                    <MapPin size={12} aria-hidden />{c.city}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
