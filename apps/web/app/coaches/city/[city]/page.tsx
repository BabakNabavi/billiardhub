import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { CoachCard } from '@/components/coach/list/CoachCard'
import { CoachCityLinks } from '@/components/coach/list/CoachCityLinks'
import { JsonLd } from '@/components/seo/JsonLd'
import { loadCoachCards } from '@/lib/coach/list-card-server'
import type { CoachCardData } from '@/lib/coach/list-card'
import { cityPageCard, coachCityPath, decodeCityParam, teachesIn } from '@/lib/coach/city-pages'
import { DISCIPLINES } from '@/lib/coach/meta'
import { toFaDigits } from '@/lib/jalali'
import { base } from '@/app/robots'

/* ─────────────────────────────────────────────────────────────
   «مربی بیلیارد در {شهر}» — صفحه‌ی شهری برای جست‌وجوی محلی (آذرِ ۱۴۰۵).

   همان فهرستِ تأییدشده‌ی /coaches (lib/profiles/public-list، کش‌شده)، فقط
   مربی‌های همان شهر. ISR: هیچ شهری در build ساخته نمی‌شود (فهرستِ خالی در
   generateStaticParams)؛ اولین بازدید می‌سازد و پنج دقیقه نگه می‌دارد.
   شهرِ بی‌مربی ⟵ ۴۰۴ (lib/coach/city-pages).
   ───────────────────────────────────────────────────────────── */

export const revalidate = 300
export async function generateStaticParams() { return [] }

type Params = { params: Promise<{ city: string }> }

async function load(raw: string): Promise<{ city: string; cards: CoachCardData[]; all: CoachCardData[] } | null> {
  const city = decodeCityParam(raw)
  if (!city) return null
  const all = await loadCoachCards()
  if (!all) return null
  const cards = all.filter(c => cityPageCard(c) && teachesIn(c, city))
  return cards.length ? { city, cards, all } : null
}

/* رشته‌هایی که مربی‌های همین شهر واقعاً درس می‌دهند — برای توضیح، نه فهرستِ ثابت */
const disciplinesOf = (cards: readonly CoachCardData[]) =>
  DISCIPLINES.filter(d => cards.some(c => c.disciplines.includes(d.key))).map(d => d.label)

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { city: raw } = await params
  const r = await load(raw).catch(() => null)
  if (!r) return { title: { absolute: 'مربی بیلیارد | بیلیارد هاب' }, robots: { index: false, follow: true } }
  const discs = disciplinesOf(r.cards)
  const title = `مربی بیلیارد در ${r.city}`
  const description = `${toFaDigits(r.cards.length)} مربی ${discs.length ? discs.join('، ') : 'بیلیارد'} در ${r.city}؛ مدرک مربیگری، سابقه، هزینه هر جلسه و نظر شاگردها را ببینید و درخواست کلاس بفرستید.`
  const url = coachCityPath(r.city)
  return {
    title: { absolute: `${title} | بیلیارد هاب` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'بیلیارد هاب', locale: 'fa_IR', type: 'website' },
  }
}

export default async function CoachCityPage({ params }: Params) {
  const { city: raw } = await params
  const r = await load(raw)
  if (!r) notFound()
  const { city, cards, all } = r
  const discs = disciplinesOf(cards)
  const verified = cards.filter(c => c.verified).length
  const root = base()

  return (
    <div className="lq-stage min-h-screen">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `مربی بیلیارد در ${city}`,
        numberOfItems: cards.length,
        itemListElement: cards.map((c, i) => ({
          '@type': 'ListItem', position: i + 1, name: c.name, url: `${root}/coaches/${encodeURIComponent(c.slug)}`,
        })),
      }} />

      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-8">
        <Link href="/coaches"
          className="inline-flex min-h-11 items-center gap-2 rounded-field text-sm font-semibold text-ink-2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
          {/* فلشِ «بازگشت» در راست‌به‌چپ به راست است */}
          <ArrowRight size={16} aria-hidden />همه مربیان
        </Link>

        <header className="mt-4 max-w-3xl">
          <h1 className="text-3xl font-semibold text-ink">مربی بیلیارد در {city}</h1>
          <p className="mt-3 text-sm leading-7 text-ink-2">
            {toFaDigits(cards.length)} مربی {discs.length ? discs.join('، ') : 'بیلیارد'} در {city}
            {verified > 0 ? ` که ${toFaDigits(verified)} نفرشان مدرک مربیگری تأییدشده دارند` : ''}.
            {' '}روی هر کارت سال شروع مربیگری، امتیاز شاگردها و هزینه هر جلسه آمده است؛ اگر مربی مبلغی ثبت نکرده باشد، هزینه توافقی است.
            از صفحه هر مربی درخواست کلاس یا مشاوره بفرستید تا خودش برای هماهنگی با شما تماس بگیرد.
          </p>
        </header>

        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {cards.map((c, i) => <CoachCard key={c.slug} coach={c} view="grid" idx={i} />)}
        </div>
      </div>

      <CoachCityLinks cards={all} current={city} />
      <div className="pb-12" />
    </div>
  )
}
