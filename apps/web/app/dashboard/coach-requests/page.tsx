import type { Metadata } from 'next'
import { MyCoachRequests } from '@/components/coach/MyCoachRequests'

/* «درخواست‌های کلاس من» — سمتِ شاگرد (آذرِ ۱۴۰۵). داده به حساب بسته است و
   سمتِ کلاینت خوانده می‌شود (components/coach/MyCoachRequests)؛ noindex از layoutِ داشبورد. */
export const metadata: Metadata = { title: 'درخواست‌های کلاس من' }

export default function CoachRequestsPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <MyCoachRequests />
    </div>
  )
}
