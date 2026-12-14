/* ─────────────────────────────────────────────────────────────
   «کلاس‌ها و هزینه‌ها» در پروفایلِ مربی (آذرِ ۱۴۰۵، فازِ ۲-۱).

   ردیفِ اول همیشه کلاسِ خصوصیِ حضوری است (ستون‌های مبلغ و مدت)، بعد انواعِ دیگر
   و بسته‌ها از `data` (lib/coach/offerings). بی‌نوعِ دیگر و بی‌بسته چیزی رندر
   نمی‌شود: همان یک مبلغ در آمارِ بالای صفحه و نوارِ درخواست هست.

   هر ردیف به فرمِ درخواست با `?offer=` می‌رود تا پیام پیش‌پر شود؛ برای مالک و
   پروفایلِ نمایشی پیوندی نیست. پرداخت در سایت نیست — همان جمله‌ی نوارِ درخواست.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { toFaDigits } from '@/lib/jalali'
import { priceShort } from '@/lib/coach/list-card'
import {
  cleanOfferings, cleanPackages, offeringLabel, packageUnit, requestOfferParam,
} from '@/lib/coach/offerings'

interface Row { key: string; title: string; meta: string; price: number; note?: string; sub?: string; topics?: string[]; offer: string | null }

const priceText = (n: number) => (n > 0 ? priceShort(n) : 'توافقی')

export function CoachOfferingsSection({ offerings, packages, singlePrice, singleMin, requestHref }: {
  offerings: unknown
  packages: unknown
  singlePrice: number
  singleMin: number
  /** نشانیِ فرمِ درخواست؛ null ⟵ مالک، بی‌پیوند (پروفایلِ نمایشی اصلاً این بخش را نمی‌گیرد) */
  requestHref: string | null
}) {
  const offs = cleanOfferings(offerings)
  const pkgs = cleanPackages(packages)
  if (offs.length === 0 && pkgs.length === 0) return null

  const rows: Row[] = [
    { key: 'private', title: 'کلاس خصوصی حضوری', meta: `${toFaDigits(singleMin || 60)} دقیقه`, price: singlePrice, offer: null },
    ...offs.map(o => ({
      key: o.kind, title: offeringLabel(o.kind), price: o.price, note: o.note, offer: requestOfferParam(o),
      meta: [`${toFaDigits(o.minutes)} دقیقه`, o.groupMax ? `تا ${toFaDigits(o.groupMax)} نفر` : ''].filter(Boolean).join(' · '),
    })),
    ...pkgs.map(p => {
      const unit = packageUnit(p, singlePrice)
      return {
        /* پیشوند: شناسه‌ی بسته را مربی می‌سازد و نباید با کلیدِ نوع‌ها یکی شود */
        /* بسته‌ی آموزشی: عنوانِ مربی (یا تعدادِ جلسه) و سرفصل‌ها — «مهلتِ استفاده» برداشته شد */
        key: `pkg-${p.id}`, title: p.title || `بسته‌ی ${toFaDigits(p.sessions)} جلسه‌ای`, price: p.price, offer: requestOfferParam(p),
        meta: p.title ? `بسته‌ی ${toFaDigits(p.sessions)} جلسه‌ای · کلاس خصوصی` : 'کلاس خصوصی',
        topics: p.topics,
        sub: unit ? `هر جلسه ${priceShort(unit.perSession)}${unit.savePct != null ? ` · ${toFaDigits(unit.savePct)}٪ کمتر از جلسه‌ی تکی` : ''}` : undefined,
      }
    }),
  ]

  return (
    <section className="ch-sec ch-rv" aria-labelledby="ch-offer-h">
      <div className="ch-sec-head">
        <h2 id="ch-offer-h">کلاس‌ها و هزینه‌ها</h2>
        <span className="en">CLASSES</span>
        <span className="rule" aria-hidden />
      </div>
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-panel border border-line/10 bg-surface p-0">
        {rows.map(r => {
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{r.title}</span>
                <span className="mt-1 block text-xs text-ink-2">{r.meta}</span>
                {r.note && <span className="mt-1 block text-xs text-ink-3">{r.note}</span>}
                {r.topics && r.topics.length > 0 && (
                  <span className="mt-2 block">
                    <span className="sr-only">سرفصل‌ها: </span>
                    {/* span نه ul: ردیف داخلِ Link است و فهرستِ تودرتو در لینک معتبر نیست */}
                    {r.topics.map(t => (
                      <span key={t} className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-ink-2">
                        <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-ink-3" />{t}
                      </span>
                    ))}
                  </span>
                )}
                {r.sub && <span className="mt-1 block text-xs font-semibold text-gold-text">{r.sub}</span>}
              </span>
              <span className="shrink-0 text-sm font-semibold text-ink">{priceText(r.price)}</span>
            </>
          )
          const href = requestHref ? (r.offer ? `${requestHref}?offer=${encodeURIComponent(r.offer)}` : requestHref) : null
          return (
            <li key={r.key} className="border-b border-line/[.08] last:border-0">
              {href
                ? (
                  <Link href={href} data-biz-event="request"
                    className="flex min-h-11 items-center gap-3 p-4 no-underline transition-colors hover:bg-gold/[.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-deep">
                    <span className="sr-only">درخواست: </span>
                    {body}
                    <ChevronLeft size={16} aria-hidden className="shrink-0 text-ink-3" />
                  </Link>
                )
                : <div className="flex items-center gap-3 p-4">{body}</div>}
            </li>
          )
        })}
      </ul>
      {requestHref && <p className="mt-2 text-xs text-ink-3">پرداخت مستقیم بین شما و مربی است، نه از طریق سایت</p>}
    </section>
  )
}
