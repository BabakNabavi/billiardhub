import { RefereeProfileClient } from './RefereeProfileClient'
import { loadPublicProfile } from '@/lib/profiles/public-detail'
import type { RefereeProfile } from '@/lib/referee-store'
import { BizTracker } from '@/components/business/BizTracker'
import { ClaimBanner } from '@/components/business/ClaimBanner'
import { notFound } from 'next/navigation'
import { loadProfile } from '@/lib/seo/profile-seo'

/* ─────────────────────────────────────────────────────────────
   پوسته‌ی سرورِ پروفایل — پروفایلِ تأییدشده همراهِ HTML می‌آید تا صفحه
   بی‌اسکلت و بی‌پرش باز شود و عکسِ هیرو از همان HTML کشف شود
   (لایت‌هاوس، آذرِ ۱۴۰۵: CLS ۰٫۶۶ و ۲ تا ۳٫۵ ثانیه تأخیرِ شروعِ عکس).
   نبود/تأییدنشده/خطا ⟵ null: رفتارِ قبلی (مرورگر خودش می‌خواند).

   ⚠️ `key`: جابه‌جایی بینِ دو پروفایل بی‌بارگذاریِ کامل همان نمونه‌ی
   کلاینت را نگه می‌داشت و state از پروفایلِ قبلی می‌ماند.
   ───────────────────────────────────────────────────────────── */

export default async function RefereeProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  /* نامکی که قطعاً در دیتابیس نیست ⟵ ۴۰۴ِ واقعی (آذرِ ۱۴۰۵؛ پیش‌تر ۲۰۰ با صفحه‌ی خالی —
     «۴۰۴ِ نرم» برای گوگل). «معلوم نشد» (خطا یا مهلت) ۴۰۴ نمی‌گیرد؛ همان خواندنِ کش‌شده‌ی سئو است. */
  if ((await loadProfile('referee', id)).state === 'none') notFound()
  const initial = await loadPublicProfile<RefereeProfile>('referee', id)
  /* شمارنده‌ی بازدید و کلیک، و «درخواست مالکیت» برای صفحه‌ی ساخته‌ی مدیر (مهاجرتِ ۱۲۲/۱۲۳) */
  const claimable = !!initial && (initial as unknown as { claimable?: unknown }).claimable === true
  return (
    <>
      <BizTracker kind="referee" id={id} />
      <RefereeProfileClient key={id} initial={initial} />
      {claimable && <ClaimBanner kind="referee" id={(initial as unknown as { id: string }).id} />}
    </>
  )
}
