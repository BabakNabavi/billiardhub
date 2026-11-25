/* ─────────────────────────────────────────────────────────────
   حالت‌های فرمِ درخواست از مربی (جز خودِ فرم): بارگذاری، مهمان، صاحبِ
   پروفایل، خطا، درخواستِ باز و ارسال‌شده. جدا از فرم تا هر دو کوتاه بمانند.

   همه روی همان پنلِ شیشه‌ایِ فرم می‌نشینند (coach-request.css) تا صفحه در
   هیچ حالتی «ساده و خالی» دیده نشود: هر حالت یک آیکنِ شناورِ طلایی دارد و
   حالتِ موفقیت تیکِ ترسیمی با پاششِ ذرات.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import type { ReactNode } from 'react'
import { Ban, Clock3, LogIn, MessageSquareReply, RotateCw, UserCog, WifiOff } from 'lucide-react'
import { faDateTime } from '../../lib/jalali'

function StateCard({ icon, title, children, action, tone = 'neutral' }: {
  icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; tone?: 'neutral' | 'danger'
}) {
  return (
    <div className="cr-glass lq-rise mt-0 p-8 text-center sm:p-12">
      <div className="cr-orbicon mx-auto" data-tone={tone === 'danger' ? 'danger' : undefined} aria-hidden>{icon}</div>
      <h2 className="mt-6 text-xl font-semibold text-ink">{title}</h2>
      {children && <div className="mx-auto mt-3 max-w-sm text-sm leading-loose text-ink-2">{children}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  )
}

export function RequestSkeleton() {
  return (
    <div className="cr-glass p-6 sm:p-8" aria-busy="true" aria-label="در حال بارگذاری">
      {[0, 1, 2].map(i => (
        <div key={i} className={i ? 'mt-8' : ''}>
          <div className="cr-skel h-4 w-28" />
          <div className="mt-4 flex gap-3">
            <div className="cr-skel h-11 w-28" />
            <div className="cr-skel h-11 w-28" />
            <div className="cr-skel h-11 w-24" />
          </div>
        </div>
      ))}
      <div className="cr-skel mt-8 h-14" />
    </div>
  )
}

export function GuestState({ next }: { next: string }) {
  return (
    <StateCard icon={<LogIn size={28} />} title="برای ارسال درخواست وارد حساب خود شوید"
      action={
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="cr-cta" data-auto data-ready>
          ورود یا ثبت‌نام
        </Link>
      }>
      درخواست با شماره موبایل حساب شما برای مربی فرستاده می‌شود تا برای هماهنگی تماس بگیرد
    </StateCard>
  )
}

export function SelfState() {
  return (
    <StateCard icon={<UserCog size={28} />} title="این صفحه درخواست برای پروفایل خودتان است"
      action={<Link href="/dashboard/coach" className="cr-ghost">پنل مربی</Link>}>
      شاگردها از این‌جا برایتان درخواست کلاس یا مشاوره می‌فرستند، پیامکش برای شما می‌آید و جزئیاتش در پنل مربی است
    </StateCard>
  )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <StateCard tone="danger" icon={<WifiOff size={28} />} title="بارگذاری انجام نشد"
      action={<button type="button" className="cr-ghost" onClick={onRetry}><RotateCw size={16} aria-hidden />تلاش دوباره</button>}>
      اتصال اینترنت را بررسی کنید و دوباره امتحان کنید
    </StateCard>
  )
}

export function UnavailableState({ back }: { back: string }) {
  return (
    <StateCard tone="danger" icon={<Ban size={28} />} title="این مربی فعلا درخواست نمی‌پذیرد"
      action={<Link href={back} className="cr-ghost">بازگشت به پروفایل مربی</Link>}>
      می‌توانید از راه‌های تماس صفحه مربی با او در ارتباط باشید
    </StateCard>
  )
}

/* درخواستِ باز: تازه، یا مربی ثبت کرده که تماس گرفته. لغو در هر دو حالت شماره‌ی
   شاگرد را از صندوقِ مربی بیرون می‌برد */
export function OpenState({ title, status, createdAt, coachName, busy, err, onCancel }: {
  title: string; status: string; createdAt: string; coachName: string; busy: boolean; err: string; onCancel: () => void
}) {
  const contacted = status === 'contacted'
  return (
    <StateCard icon={contacted ? <MessageSquareReply size={28} /> : <Clock3 size={28} />}
      title={contacted ? 'مربی درخواست شما را پاسخ داده است' : 'یک درخواست بی‌پاسخ برای این مربی دارید'}
      action={
        <button type="button" className="cr-ghost" data-tone="danger"
          aria-busy={busy || undefined} aria-disabled={busy || undefined}
          onClick={() => { if (!busy) onCancel() }}>
          لغو درخواست
        </button>
      }>
      <p className="m-0">
        درخواست {title} شما در {faDateTime(createdAt)} برای {coachName} فرستاده شد
        {contacted ? '، مربی ثبت کرده که برای هماهنگی با شما تماس گرفته است' : ' و مربی برای هماهنگی با شما تماس می‌گیرد'}
      </p>
      {err && <p role="alert" className="mt-3 font-semibold text-danger-ink">{err}</p>}
    </StateCard>
  )
}

/* پاششِ ذرات: زاویه‌ها ثابت و دست‌چین (نه تصادفی) تا رندر سرور/کلاینت یکی بماند */
const SPARKS = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324]

export function SentState({ coachName, back }: { coachName: string; back: string }) {
  return (
    <div role="status" className="cr-glass lq-rise p-8 text-center sm:p-12">
      <div className="cr-done" aria-hidden>
        <span className="cr-done-ring" />
        {SPARKS.map(a => <i key={a} className="cr-spark" style={{ ['--a' as string]: `${a}deg` }} />)}
        <div className="cr-done-core">
          <svg width="40" height="40" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
      </div>
      <h2 className="mt-8 text-xl font-semibold text-ink">درخواست شما فرستاده شد</h2>
      <p className="mx-auto mt-3 max-w-sm text-sm leading-loose text-ink-2">
        درخواست و شماره شما برای {coachName} فرستاده شد، مربی برای هماهنگی روز، ساعت و محل کلاس با شما تماس می‌گیرد
      </p>
      <div className="mt-6 flex justify-center">
        <Link href={back} className="cr-ghost">بازگشت به پروفایل مربی</Link>
      </div>
    </div>
  )
}
