import { AsyncJsonLd } from '@/components/seo/AsyncJsonLd'
import { profileJsonLd, profileMetadata } from '@/lib/seo/profile-seo'
import { loadPublicProfile } from '@/lib/profiles/public-detail'
import { BizTracker } from '@/components/business/BizTracker'
import { ClaimBanner } from '@/components/business/ClaimBanner'
import { notFound } from 'next/navigation'
import { loadProfile } from '@/lib/seo/profile-seo'

/* SEOِ صفحه‌ی پروفایل — صفحه 'use client' است و متادیتا نمی‌دهد؛ بی‌این لایه
   عنوان و canonicalِ فهرستِ والد (/players) را ارث می‌برد و ایندکس نمی‌شد.
   JSON-LD در Suspense است: رندرِ صفحه منتظرِ دیتابیس نمی‌ماند. */
export const generateMetadata = profileMetadata('player')

export default async function PlayerProfileLayout(
  { children, params }: { children: React.ReactNode; params: Promise<{ id: string }> },
) {
  const { id } = await params
  /* صفحه 'use client' است؛ شمارنده و «درخواست مالکیت» این‌جا می‌نشینند (مهاجرتِ ۱۲۲/۱۲۳).
     همان خواندنِ کش‌شده‌ی layoutِ سئو — پرس‌وجوی تازه‌ای نمی‌سازد */
  /* نامکی که قطعاً در دیتابیس نیست ⟵ ۴۰۴ِ واقعی (آذرِ ۱۴۰۵؛ پیش‌تر ۲۰۰ با صفحه‌ی خالی —
     «۴۰۴ِ نرم» برای گوگل). «معلوم نشد» (خطا یا مهلت) ۴۰۴ نمی‌گیرد؛ همان خواندنِ کش‌شده‌ی سئو است. */
  if ((await loadProfile('player', id)).state === 'none') notFound()
  const p = await loadPublicProfile<Record<string, unknown>>('player', id).catch(() => null)
  const claim = p && (p as unknown as { claimable?: unknown }).claimable === true ? (p as unknown as { id: string }).id : null
  return (
    <>
      <AsyncJsonLd data={profileJsonLd('player', id)} />
      <BizTracker kind="player" id={id} />
      {children}
      {claim && <ClaimBanner kind="player" id={claim} />}
    </>
  )
}
