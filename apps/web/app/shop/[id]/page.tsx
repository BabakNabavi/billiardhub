import { notFound, permanentRedirect } from 'next/navigation'
import { ProductDetailClient } from './ProductDetailClient'
import { loadPublicAd } from '@/lib/market/public-ad'
import { loadAdSeoRow } from '@/lib/market/ad-seo-row'
import { adIdFromParam, adPath, isCanonicalAdParam } from '@/lib/market/ad-url'
import { TIMED_OUT, withTimeout } from '@/lib/seo/timeout'
import { rowExists } from '@/lib/seo/row-exists'

/* رندرِ سرورِ آگهی (آذرِ ۱۴۰۵): داده‌ی عمومی همراهِ HTML — عکسِ اصلی بی‌انتظار
   برای JS و API پیدا می‌شود. قاعده‌ی حریم در lib/market/public-ad.
   هر بازدید تازه خوانده می‌شود (فروخته‌شدن/توقف همان لحظه دیده شود).
   دیتابیسِ کند یا خطا صفحه را نگه نمی‌دارد: پس از ۱٫۵ ثانیه همان مسیرِ
   کلاینتیِ قبلی ادامه می‌دهد. */
export const dynamic = 'force-dynamic'

type SP = Promise<Record<string, string | string[] | undefined>>

export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id: param } = await params
  /* /shop/<uuid> or /shop/<slug>-<uuid> (lib/market/ad-url) */
  const id = adIdFromParam(param)
  /* SEO: an id that is not a UUID, or a UUID with no row at all, is a real
     404. Before this it was a 200 with the /shop canonical (soft 404).
     A hidden ad (pending/rejected/stopped) still renders: its owner and the
     admin open it here, and the layout already marks it noindex. */
  if (!id) notFound()
  let ad: Record<string, unknown> | null = null
  let timedOut = false
  try {
    /* The metadata read runs alongside, so <meta description> is resolved
       before the shell flushes and stays in <head> (lib/market/ad-seo-row).
       Its own failure or timeout is handled in generateMetadata. */
    const [r] = await Promise.all([
      withTimeout(loadPublicAd(id), 1500),
      withTimeout(loadAdSeoRow(id).catch(() => null), 1500),
    ])
    timedOut = r === TIMED_OUT
    ad = r === TIMED_OUT ? null : r
  } catch (e) {
    console.error('[shop/[id]] initial load', e)
  }
  if (!ad && !timedOut && await rowExists('products', id) === false) notFound()
  /* One URL per ad: the bare UUID and an outdated slug 308 to the slug form.
     Only for a public ad (its title is public anyway); hidden ads keep
     whatever URL their owner opened. Query string carried over. */
  if (ad) {
    const path = adPath(id, ad)
    if (!isCanonicalAdParam(param, path)) {
      const qs = new URLSearchParams()
      for (const [k, v] of Object.entries(await searchParams)) {
        for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, x)
      }
      permanentRedirect(qs.size ? `${path}?${qs}` : path)
    }
  }
  return <ProductDetailClient initialAd={ad} />
}
