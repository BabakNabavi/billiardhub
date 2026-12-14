'use client'

/* ─────────────────────────────────────────────────────────────
   «کامل بودن پروفایل» در پنلِ مربی (آذرِ ۱۴۰۵، فازِ ۲-۸).

   عدد از lib/coach/completeness است و با همان فرمی که مربی پر می‌کند زنده
   به‌روز می‌شود. هر موردِ ناتمام پیوندی است به جایی که درستش می‌کند: بخش‌های
   همین فرم (`#coach-…`) یا رسانه‌ی صفحه‌ی پروفایل — ویدیو و گالری فقط آن‌جا
   افزوده می‌شوند.

   ⚠️ پیوندِ رسانه پنل را ترک می‌کند و پنل گاردِ «تغییرِ ذخیره‌نشده» ندارد.
   پس تا فرم ذخیره‌نشده دارد (`dirty`) یا هنوز هیچ‌بار ثبت نشده، به‌جای پیوند
   فقط می‌گوید اول «ثبت اطلاعات» — وگرنه همین کارت کاربر را از عکسِ تازه‌اش
   بیرون می‌برد.

   راهنمای ویدیوی معرفی `<details>`ِ بومی است: بی‌جاوااسکریپت و بسته، تا کارت
   روی گوشی بلند نشود.
   ───────────────────────────────────────────────────────────── */

import { useMemo, type ReactNode } from 'react'
import Link from 'next/link'
import { CheckCircle2, ChevronLeft, Circle, Video } from 'lucide-react'
import { toFaDigits } from '../../lib/jalali'
import { coachCompleteness, type CompletenessInput, type CompletenessItem, type CompletenessPlace } from '../../lib/coach/completeness'

const ANCHOR: Record<Exclude<CompletenessPlace, 'media'>, string> = {
  photos: '#coach-photos',
  about: '#coach-about',
  grades: '#coach-grades',
  classes: '#coach-classes',
}

/* همان سقفِ آپلودِ ویدیو در components/profile/ProfileGallery و
   app/coaches/[id]/CoachProfileClient (`MAX_VIDEO_MB`). فشرده‌سازی‌ای پیش از
   آپلود نیست، پس راهنما باید با همین سقف بخواند — ۳۰ ثانیه‌ی 720p نزدیکِ آن است. */
const VIDEO_MAX_MB = 250

const ROW = 'flex min-h-11 items-center gap-3 rounded-field px-3 text-sm'
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
const LINK_ROW = `${ROW} transition-colors hover:bg-gold/10 ${FOCUS}`

function ItemLabel({ i }: { i: CompletenessItem }) {
  return (
    <>
      {i.done
        ? <CheckCircle2 size={16} aria-hidden className="shrink-0 text-success" />
        : <Circle size={16} aria-hidden className="shrink-0 text-ink-3" />}
      <span className={`flex-1 ${i.done ? 'text-ink-3' : 'font-semibold text-ink'}`}>
        {i.label}
        <span className="sr-only">{i.done ? ' — انجام شده' : ' — انجام نشده'}</span>
      </span>
      {!i.done && (
        <span className="text-xs text-ink-3">
          {i.progress ? `${toFaDigits(i.progress.have)} از ${toFaDigits(i.progress.need)} · ` : ''}
          {toFaDigits(i.weight)}٪+
        </span>
      )}
    </>
  )
}

export function CoachCompletenessCard({ profile, slug, dirty }: {
  profile: CompletenessInput
  /** نشانیِ ثبت‌شده؛ null یعنی هنوز هیچ‌بار ثبت نشده */
  slug: string | null
  /** فرم تغییرِ ذخیره‌نشده دارد */
  dirty: boolean
}) {
  const { score, items } = useMemo(() => coachCompleteness(profile), [profile])
  /* ناتمام‌ها اول، به ترتیبِ وزن (ترتیبِ خودِ فهرست همین است) */
  const ordered = useMemo(() => [...items.filter(i => !i.done), ...items.filter(i => i.done)], [items])
  const mediaHref = slug && !dirty ? `/coaches/${encodeURIComponent(slug)}#media` : null
  const mediaWait = !slug ? 'پس از «ثبت اطلاعات»، از صفحه‌ی پروفایل خودتان' : 'اول «ثبت اطلاعات» را بزنید، بعد از صفحه‌ی پروفایل'

  const row = (i: CompletenessItem): ReactNode => {
    if (i.done) return <li key={i.key} className={ROW}><ItemLabel i={i} /></li>
    if (i.place !== 'media') {
      return <li key={i.key}><a href={ANCHOR[i.place]} className={LINK_ROW}><ItemLabel i={i} /><ChevronLeft size={16} aria-hidden className="shrink-0 text-ink-3" /></a></li>
    }
    if (mediaHref) {
      return <li key={i.key}><Link href={mediaHref} className={LINK_ROW}><ItemLabel i={i} /><ChevronLeft size={16} aria-hidden className="shrink-0 text-ink-3" /></Link></li>
    }
    return (
      <li key={i.key} className={`${ROW} flex-wrap py-2`}>
        <ItemLabel i={i} />
        <span className="w-full ps-8 text-xs text-ink-3">{mediaWait}</span>
      </li>
    )
  }

  return (
    <section aria-labelledby="ccp-h" className="rounded-panel border border-line/10 bg-surface p-6 shadow-e0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="ccp-h" className="text-xl font-semibold text-ink">کامل بودن پروفایل</h2>
        <b className="text-xl font-semibold text-gold-text">{toFaDigits(score)}٪</b>
      </div>
      <div role="progressbar" aria-labelledby="ccp-h" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}
        aria-valuetext={`${toFaDigits(score)} درصد`} className="mt-3 h-2 overflow-hidden rounded-chip bg-line/[.08]">
        <div className="h-full rounded-chip bg-gold-deep transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${score}%` }} />
      </div>
      <p className="mt-2 text-xs text-ink-3">
        {score === 100 ? 'پروفایل شما کامل است' : 'روی هر مورد ناتمام بزنید تا به جای پرکردنش بروید؛ عدد کنار هر مورد سهم آن از امتیاز است'}
      </p>

      <ul className="mt-4 flex flex-col gap-1">{ordered.map(row)}</ul>
      {dirty && (
        <p className="mt-2 text-xs text-ink-3">عدد با همین فرم به‌روز می‌شود؛ تغییرها پس از «ثبت اطلاعات» روی پروفایل می‌نشینند</p>
      )}

      <details className="mt-4 rounded-card border border-line/[.08] px-4">
        <summary className={`min-h-11 cursor-pointer rounded-field py-3 text-sm font-semibold text-ink ${FOCUS}`}>
          <Video size={16} aria-hidden className="me-2 inline-block align-middle text-gold-deep" />
          راهنمای ویدیوی معرفی
        </summary>
        <ul className="flex list-disc flex-col gap-2 pb-4 ps-6 text-sm leading-7 text-ink-2">
          <li>کوتاه، ۲۰ تا ۳۰ ثانیه؛ بی‌مقدمه شروع کنید</li>
          <li>
            حجم فایل حداکثر {toFaDigits(VIDEO_MAX_MB)} مگابایت است؛ کیفیت ضبط دوربین گوشی را
            روی <span dir="ltr" className="bh-latin">720p</span> بگذارید
          </li>
          <li>سر میز: خودتان، رشته‌تان و این‌که با چه شاگردانی کار می‌کنید</li>
          <li>یک نکته یا تمرین کوتاه را نشان دهید؛ شاگرد می‌خواهد روش آموزش شما را ببیند</li>
          <li>گوشی را افقی و ثابت نگه دارید؛ نور روی صورت و میز باشد، نه پشت سرتان</li>
          <li>جای آرام بایستید تا صدای شما از صدای سالن واضح‌تر باشد</li>
        </ul>
        {mediaHref
          ? (
            <Link href={mediaHref} className={`mb-4 inline-flex min-h-11 items-center gap-2 rounded-field text-sm font-semibold text-gold-text hover:underline ${FOCUS}`}>
              افزودن ویدیو در صفحه‌ی پروفایل
              <ChevronLeft size={16} aria-hidden />
            </Link>
          )
          : <p className="pb-4 text-xs text-ink-3">ویدیو از صفحه‌ی پروفایل خودتان اضافه می‌شود؛ {slug ? 'اول «ثبت اطلاعات» را بزنید' : 'پس از «ثبت اطلاعات»'}</p>}
      </details>
    </section>
  )
}
