import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { buildLivePlacements } from '../lib/ads/live-payload'
import { loadHomeFeatured } from '../lib/home-featured'
import { EMPTY_FEATURED } from '../lib/home-types'
import ServicesSection from '../components/home/ServicesSection'
import ExploreStrip from '../components/home/ExploreStrip'
import { HomeCoaches } from '../components/home/HomeCoaches'
import { loadHomeCoaches } from '../lib/home-coaches'
import { HomeHero } from '../components/home/hero/HomeHero'
import { loadHeroData, EMPTY_HERO } from '../lib/home-hero'
import { loadStoryFeed } from '../lib/story-feed'
import { STORY_FEED_ID, SOCIAL_FEED_ID } from '../lib/story-feed-client'
import { listPublicSocialStories } from '../lib/stories/public-social'
import { StoryStripShell } from '../components/stories/StoryStripShell'
/* از ماژول مشترک، نه از AdSlot که 'use client' است — صداکردن تابع
   یک فایل کلاینت از Server Component همان چیزی بود که صفحه را ۵۰۰ کرد */
import { toPlacementState, type PlacementKey, type PlacementState, type PlacementPayload } from '../lib/ads/placement-state'
import { JsonLd } from '@/components/seo/JsonLd'
import { SITE_URL } from '@/lib/site-url'

/* ─────────────────────────────────────────────────────────────
   پوسته‌ی سرور صفحه‌ی اصلی.

   خود صفحه یک Client Component بزرگ است و همان‌جا می‌ماند — بازنویسی
   ۲۱۷۳ خط برای SSR نه لازم است نه امن.

   کاری که این لایه می‌کند فقط یک چیز است: سه جایگاه اصلی (محصولات
   ویژه، باشگاه‌های پیشنهادی، فروشگاه‌های تجهیزات) را روی سرور می‌خواند
   و به‌عنوان مقدار اولیه پایین می‌فرستد.

   پیش از این، هر سه فقط بعد از اجرای جاوااسکریپت پر می‌شدند؛ یعنی
   خزنده‌ها هیچ محتوایی نمی‌دیدند و کاربر هم یک پرش چیدمان داشت.

   اگر خواندن شکست بخورد چیزی خراب نمی‌شود: کلاینت مثل قبل خودش
   می‌خواند. این لایه فقط رندر اول را بهتر می‌کند، جایگزین آن نیست.
   ───────────────────────────────────────────────────────────── */

/* ── چرا دیگر force-dynamic نیست ───────────────────────────────
   اندازه‌گیری‌شده روی سایت زنده: این صفحه در هم‌زمانیِ ۱۵ به p50
   ۱۳۹۸ms می‌رسید و روی ~۱۱ req/s اشباع می‌شد، در حالی که صفحه‌ی
   باشگاه‌ها همان‌جا ۱۱۹ req/s می‌داد. علتش دیتابیس نبود — کش‌کردنِ
   کوئری‌ها فقط ۱۲٪ برد. علت رندرِ سرورِ HomeClient است که ۲۲۶۹ خط
   است، و تنها راهِ واقعی نرندرکردنش در هر درخواست است.

   ── چرا امن است ──
   ⚠️ اول فکر کردم نمی‌شود، چون buildLivePlacements در هر رندر
   bh_bump_serves را صدا می‌زند و چرخشِ آگهی روی آن شمارنده است.
   اشتباه بود: AdSlot در هر بار سوارشدن خودش placements را با
   no-store می‌گیرد (components/ads/AdSlot.tsx خط ۱۲۲)، پس چرخش از
   آن‌جا می‌آید نه از این رندر. شمارشِ نمایش هم سمتِ مرورگر است
   (همان فایل، خط ۱۵۰ ⟵ trackCampaign).

   یعنی کارِ سمتِ سرور فقط نخستین‌نقش و خزنده است — و امروز
   bh_bump_serves را **دوبار** می‌شمرد: یک‌بار این‌جا، یک‌بار در
   فچِ کلاینت. با کش، آن دوباره‌شماری هم برداشته می‌شود.

   ⚠️ شصت ثانیه یعنی آگهی یا باشگاهِ تازه‌تأییدشده حداکثر یک دقیقه
   دیرتر روی صفحه‌ی اصلی می‌آید. برای فوری‌کردنش
   revalidateHomeFeatured در lib/home-featured هست.
   ───────────────────────────────────────────────────────────── */
export const revalidate = 60

export const metadata: Metadata = {
  title: 'بیلیارد هاب | پلتفرم جامع و تخصصی بیلیارد',
  description:
    'باشگاه‌های بیلیارد، رزرو آنلاین میز، مربیان و داوران رسمی، فروشگاه تجهیزات و مسابقات — همه در بیلیارد هاب',
  alternates: { canonical: '/' },
}

const SITE_JSONLD = [
  {
    '@context': 'https://schema.org', '@type': 'Organization',
    name: 'بیلیارد هاب', alternateName: 'Billiard Hub', url: SITE_URL,
    logo: `${SITE_URL}/images/Logo/bh-icon-512-v13.png`,
    /* sameAs (صفحه‌های رسمی در شبکه‌های اجتماعی) وقتی حسابِ رسمی ثبت شد اضافه شود */
  },
  {
    '@context': 'https://schema.org', '@type': 'WebSite',
    name: 'بیلیارد هاب', alternateName: 'Billiard Hub', url: SITE_URL, inLanguage: 'fa-IR',
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  },
]

const KEYS: PlacementKey[] = [
  'market_featured_products_homepage',
  'featured_clubs_homepage',
  'featured_equipment_stores_homepage',
]

export default async function HomePage() {
  let initialPlacements: Partial<Record<PlacementKey, PlacementState>> | undefined

  /* پشتوانه‌ی سه سکشن هم همین‌جا خوانده می‌شود، نه در مرورگر.

     وقتی این داده را با useEffect گرفتم، کارت‌ها از HTML اولیه بیرون
     افتادند و همان مشکلی که این لایه حل کرده بود برگشت — خزنده چیزی
     نمی‌دید و کاربر یک پرش چیدمان داشت. */
  const [placements, featured, hero, storyFeed, socialStories, coaches] = await Promise.allSettled([
    buildLivePlacements(),
    loadHomeFeatured(),
    loadHeroData(),
    loadStoryFeed(),
    listPublicSocialStories({ purge: false }),
    /* خطا/دیرکرد ⟵ [] و سکشنِ مربیان پنهان (lib/home-coaches) */
    loadHomeCoaches(),
  ])
  /* JSON داخلِ <script>: «<» فرار داده می‌شود تا «</script>» در متنِ کاربر تگ را نبندد */
  const embedJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c')
  const featuredData = featured.status === 'fulfilled' ? featured.value : EMPTY_FEATURED

  if (placements.status === 'fulfilled') {
    const live = placements.value
    initialPlacements = Object.fromEntries(
      KEYS.map(k => [k, toPlacementState(live[k] as PlacementPayload | undefined)]),
    ) as Partial<Record<PlacementKey, PlacementState>>
  }

  return (
    <>
      {/* داده‌ی ساخت‌یافته‌ی سایت: سازمان (نام، لوگو، شبکه‌ها) و وب‌سایت با جعبه‌ی
          جست‌وجو — گوگل از این برای نامِ سایت، لوگو در نتایج و Sitelinks Search
          Box استفاده می‌کند. فقط در صفحه‌ی اصلی، طبقِ توصیه‌ی گوگل. */}
      <JsonLd data={SITE_JSONLD} />
      {/* استوری‌های باشگاه‌ها و فروشگاه‌ها، جاسازی‌شده در همین HTML.
          نوارِ استوری (داخلِ Navbar) آن را هنگامِ mount می‌خواند — پیش‌تر
          بعد از hydration یک آبشارِ چندلایه‌ی درخواست می‌زد و استوری‌ها چند
          ثانیه دیرتر از صفحه می‌رسیدند (lib/story-feed). */}
      {/* شکست یعنی نبودِ تگ ⟵ نوار خودش از /api/stories/feed می‌پرسد (نه «هیچ استوری‌ای») */}
      {storyFeed.status === 'fulfilled' && (
        <script
          id={STORY_FEED_ID}
          type="application/json"
          dangerouslySetInnerHTML={{ __html: embedJson(storyFeed.value) }}
        />
      )}
      {/* استوری‌های اجتماعی — همان پاسخِ عمومیِ /api/social/stories؛ شکست یعنی
          نبودِ تگ، تا نوار به همان درخواستِ قبلی برگردد (نه «هیچ استوری‌ای») */}
      {socialStories.status === 'fulfilled' && (
        <script
          id={SOCIAL_FEED_ID}
          type="application/json"
          dangerouslySetInnerHTML={{ __html: embedJson(socialStories.value) }}
        />
      )}
      {/* همان استوری‌ها در خودِ HTML، تا پیش از hydration هم نوار سرِ جایش باشد —
          نوارِ تعاملی که آماده شد این کنار می‌رود (components/stories/StoryStripShell) */}
      <StoryStripShell
        social={socialStories.status === 'fulfilled' ? socialStories.value : null}
        feed={storyFeed.status === 'fulfilled' ? storyFeed.value : null}
      />
      {/* تصویر هیرو در HTMLِ سرور هست، ولی پس از بلوکِ بزرگِ <style>ِ
          HomeClient — یعنی اسکنرِ مرورگر دیر به آن می‌رسد. preload آن را
          به همان ابتدای <head> می‌آورد («LCP request discovery»).

          این preload در <head> می‌نشیند و دانلود همان اولین لحظه شروع
          می‌شود. `fetchPriority=high` هم می‌گوید از بقیه‌ی منابع جلو
          بیفتد. عکس همان پس‌زمینه‌ی هیروست (components/home/hero).

          دو عکس با دو media، همان مرزِ <picture>ِ هیرو (۹۰۰px): مرورگر فقط
          یکی را می‌گیرد — گوشی عمودی، دسکتاپ افقی. */}
      <link
        rel="preload"
        as="image"
        href="/images/hero/bg-mobile.webp"
        type="image/webp"
        media="(max-width: 900px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/images/hero/bg-desktop.webp"
        type="image/webp"
        media="(min-width: 901px)"
        fetchPriority="high"
      />
      {/* پس‌زمینه‌ی تیره‌ی زیر نوار بالا.

          نوار بالا در صفحه‌ی اصلی عمدا شفاف است و متنش سفید، چون
          قرار است روی هیروی تیره بنشیند. ولی پس‌زمینه‌ی <body> کرم
          (#F7F7F5) است و بلوک هیرو در HTML خیلی پایین‌تر از نوار
          می‌آید؛ تا وقتی هیرو رنگ نگرفته، آنچه از پشت نوار شفاف
          دیده می‌شود همان کرم است — یعنی نوار یک لحظه سفید می‌شود و
          بعد رنگ هیرو را می‌گیرد.

          این لایه همان رنگ بوم هیرو را از همان اول <main> روی
          بالای صفحه می‌نشاند. `z-index:-1` یعنی بالای پس‌زمینه‌ی
          body ولی زیر همه‌ی محتوا، پس به‌محض رسیدن خود هیرو
          کاملا پوشانده می‌شود و هیچ‌جای دیگری را تغییر نمی‌دهد. */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, height: '100dvh',
          background: '#04020A', zIndex: -1, pointerEvents: 'none',
        }}
      />
      <HomeClient
        initialPlacements={initialPlacements}
        initialFeatured={featuredData}
        heroSlot={<HomeHero data={hero.status === 'fulfilled' ? hero.value : EMPTY_HERO} newestClubs={featuredData.clubs} newestProducts={featuredData.products} stores={featuredData.stores} />}
        servicesSlot={<ServicesSection />}
        exploreSlot={<ExploreStrip />}
        coachesSlot={<HomeCoaches coaches={coaches.status === 'fulfilled' ? coaches.value : []} />}
      />
    </>
  )
}
