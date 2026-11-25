import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import VerifiedBadge from '@/components/VerifiedBadge'
import '@/components/coach/coach-request.css'
import { CoachRequestForm } from '@/components/coach/CoachRequestForm'
import { loadPublicProfile } from '@/lib/profiles/public-detail'
import { DISCIPLINES, disciplineLabel, type CoachProfile } from '@/lib/coach-store'
import { thumbUrl } from '@/lib/media/thumb'
import { faNum } from '@/lib/jalali'

/* ─────────────────────────────────────────────────────────────
   درخواستِ کلاس یا مشاوره از مربی — آذرِ ۱۴۰۵.

   جای فرمِ قدیمیِ «درخواست جلسه» (تاریخ و ساعت از شاگرد) را گرفت: شاگرد
   درخواست می‌فرستد و مربی با پیامک خبردار می‌شود و تماس می‌گیرد
   (api/coach/requests). همان خواندنِ کش‌شده‌ی صفحه‌ی پروفایل — فقط
   پروفایلِ تأییدشده؛ به فرمِ کلاینت فقط نام و رشته‌ها می‌رود، نه ردیف.

   noindex: صفحه‌ی فرم است و محتوای تازه‌ای برای جست‌وجو ندارد.
   ───────────────────────────────────────────────────────────── */

type Params = { params: Promise<{ id: string }> }

const nameOf = (d: CoachProfile, slug: string) => `${d.firstNameFa ?? ''} ${d.lastNameFa ?? ''}`.trim() || slug

/* پروفایلِ نمایشی صاحبی ندارد که درخواست بگیرد — مثلِ «پیدا نشد» */
async function loadCoach(id: string) {
  const p = await loadPublicProfile<CoachProfile>('coach', id)
  return p && !p.isDemo ? p : null
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params
  const p = await loadCoach(id)
  /* `absolute`، همان قالبِ layoutِ پروفایل (lib/seo/profile-seo) — عنوانِ سادهِ صفحه‌ی
     فرزند پسوندِ سایت را از دست می‌داد. canonical از نامکِ خودِ ردیف: پارامترِ مسیر
     برای نامکِ فارسی ممکن است دوبار کدگذاری شده باشد */
  return {
    title: { absolute: `درخواست کلاس از ${p ? nameOf(p.data, p.slug) : 'مربی'} | بیلیارد هاب` },
    robots: { index: false, follow: true },
    alternates: { canonical: `/coaches/${encodeURIComponent(p?.slug ?? id)}/request` },
  }
}

/* عکسِ پروفایل گاهی data URL است (پروفایل‌های قدیمی) و در HTML و پراپ دو بار
   می‌نشست؛ نسخه‌ی کوچک از سرویسِ عکس، و data URLِ بزرگ ⟵ آدمک */
function avatarSrc(src: string | undefined): string {
  const s = String(src ?? '')
  if (/^https?:/.test(s)) return thumbUrl(s, 128, 70)
  return s.startsWith('data:') && s.length < 40_000 ? s : ''
}

export default async function CoachRequestPage({ params }: Params) {
  const { id } = await params
  const p = await loadCoach(id)

  if (!p) {
    return (
      <div className="cr-stage">
        <span className="cr-orb cr-orb--a" aria-hidden />
        <div className="mx-auto w-full max-w-xl px-4 pb-24 pt-12">
          <div className="cr-glass lq-rise p-8 text-center sm:p-12">
            <h1 className="text-3xl font-semibold text-ink">درخواست کلاس از مربی</h1>
            <p className="mt-4 text-sm text-ink-2">این مربی پیدا نشد یا پروفایلش هنوز تأیید نشده است</p>
            <Link href="/coaches" className="cr-ghost mt-6">فهرست مربیان</Link>
          </div>
        </div>
      </div>
    )
  }

  const d = p.data
  const name = nameOf(d, p.slug)
  const back = `/coaches/${encodeURIComponent(p.slug)}`
  const disciplines = (d.disciplines ?? [])
    .filter(k => DISCIPLINES.some(x => x.key === k))
    .map(k => ({ key: k, label: disciplineLabel(k) }))
  const price = Number(p.sessionPrice ?? 0)

  return (
    <div className="cr-stage">
      <span className="cr-orb cr-orb--a" aria-hidden />
      <span className="cr-orb cr-orb--b" aria-hidden />

      <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6">
        <Link href={back}
          className="inline-flex min-h-11 items-center gap-2 rounded-field text-sm font-semibold text-ink-2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
          {/* فلشِ «بازگشت» در راست‌به‌چپ به راست است */}
          <ArrowRight size={16} aria-hidden />بازگشت به پروفایل
        </Link>

        <header className="lq-rise mt-4 max-w-2xl" style={{ ['--lq-i' as string]: 0 }}>
          <h1 className="text-balance text-3xl font-semibold leading-tight text-ink sm:text-4xl">درخواست کلاس یا مشاوره</h1>
          <p className="mt-3 text-sm leading-loose text-ink-2">
            درخواستتان را بفرستید، {name} برای هماهنگی روز، ساعت و محل کلاس با شما تماس می‌گیرد
          </p>
        </header>

        {/* موبایل: مربی ⟵ فرم ⟵ مراحل. از lg: مربی و مراحل ستونِ شروع (راست)، فرم ستونِ پایان */}
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-8">
          <section aria-label="مربی" className="cr-glass lq-rise flex items-center gap-4 p-6 lg:col-start-1 lg:row-start-1"
            style={{ ['--lq-i' as string]: 1 }}>
            <div className="cr-avatar">
              <Avatar src={avatarSrc(d.photo)} alt={`عکس ${name}`} size={96} />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-lg font-semibold text-ink">
                <span className="truncate">{name}</span>
                {p.verified && <VerifiedBadge title="تیک آبی" />}
              </p>
              <p className="mt-1 text-sm text-ink-2">مربی{d.city ? ` · ${d.city}` : ''}</p>
              {disciplines.length > 0 && (
                <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
                  {disciplines.map(x => <li key={x.key} className="cr-pill">{x.label}</li>)}
                </ul>
              )}
            </div>
          </section>

          <div className="lq-rise lg:col-start-2 lg:row-span-2 lg:row-start-1" style={{ ['--lq-i' as string]: 2 }}>
            <CoachRequestForm coachSlug={p.slug} coachName={name} disciplines={disciplines} />
          </div>

          <section aria-labelledby="cr-how" className="cr-glass lq-rise p-6 lg:col-start-1 lg:row-start-2"
            style={{ ['--lq-i' as string]: 3 }}>
            <h2 id="cr-how" className="m-0 mb-6 text-base font-semibold text-ink">بعد از ارسال چه می‌شود</h2>
            <ol role="list" className="cr-steps">
              <li><span aria-hidden>{faNum(1)}</span>درخواست شما همراه با شماره موبایلتان با پیامک برای مربی فرستاده می‌شود</li>
              <li><span aria-hidden>{faNum(2)}</span>مربی برای هماهنگی روز، ساعت و محل کلاس با شما تماس می‌گیرد</li>
              <li>
                <span aria-hidden>{faNum(3)}</span>
                <span>
                  {price > 0 ? <>هزینه هر جلسه <b className="font-semibold text-ink">{faNum(price)} تومان</b> است و </> : 'هزینه کلاس را با مربی توافق می‌کنید و '}
                  پرداخت حضوری است، نه از طریق سایت
                </span>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  )
}
