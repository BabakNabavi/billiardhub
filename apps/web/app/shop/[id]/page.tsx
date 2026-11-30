import { notFound } from 'next/navigation'
import { ProductDetailClient } from './ProductDetailClient'
import { AD_UUID, loadPublicAd } from '@/lib/market/public-ad'
import { TIMED_OUT, withTimeout } from '@/lib/seo/timeout'
import { rowExists } from '@/lib/seo/row-exists'

/* رندرِ سرورِ آگهی (آذرِ ۱۴۰۵): داده‌ی عمومی همراهِ HTML — عکسِ اصلی بی‌انتظار
   برای JS و API پیدا می‌شود. قاعده‌ی حریم در lib/market/public-ad.
   هر بازدید تازه خوانده می‌شود (فروخته‌شدن/توقف همان لحظه دیده شود).
   دیتابیسِ کند یا خطا صفحه را نگه نمی‌دارد: پس از ۱٫۵ ثانیه همان مسیرِ
   کلاینتیِ قبلی ادامه می‌دهد. */
export const dynamic = 'force-dynamic'

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  /* SEO: an id that is not a UUID, or a UUID with no row at all, is a real
     404. Before this it was a 200 with the /shop canonical (soft 404).
     A hidden ad (pending/rejected/stopped) still renders: its owner and the
     admin open it here, and the layout already marks it noindex. */
  if (!AD_UUID.test(id)) notFound()
  let ad: Record<string, unknown> | null = null
  let timedOut = false
  try {
    const r = await withTimeout(loadPublicAd(id), 1500)
    timedOut = r === TIMED_OUT
    ad = r === TIMED_OUT ? null : r
  } catch (e) {
    console.error('[shop/[id]] initial load', e)
  }
  if (!ad && !timedOut && await rowExists('products', id) === false) notFound()
  return <ProductDetailClient initialAd={ad} />
}
