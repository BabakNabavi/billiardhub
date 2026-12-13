import 'server-only'
import { unstable_cache, revalidateTag } from 'next/cache'
import { getSupabaseServer } from './supabase-server'
import { listPublicStores, type PublicStore } from './sellers-source'
import { modernizeType } from './market/title'
import type { RealClub, RealProduct, RealStore, HomeFeatured } from './home-types'
import { notExpiredOr } from '@/lib/market/live'
import { tableSummary } from '@/lib/clubs/tables'

/* ─────────────────────────────────────────────────────────────
   پشتوانه‌ی سه سکشن صفحه‌ی اصلی — خوانده‌شده روی سرور.

   چرا سرور و نه کلاینت: `app/page.tsx` عمدا وجود دارد تا این سه
   سکشن در HTML اولیه باشند (خزنده‌ها و رندر اول). وقتی این داده را
   با useEffect در مرورگر گرفتم، کارت‌ها از HTML بیرون افتادند و همان
   مشکلی که آن لایه حل کرده بود برگشت.

   کلاینت همچنان خودش هم می‌خواند؛ این فقط مقدار اولیه است.
   ───────────────────────────────────────────────────────────── */

const FEATURED_CLUBS_MAX = 8
const FEATURED_PRODUCTS_MAX = 14
const FEATURED_STORES_MAX = 12

/* عکس عمومی بیلیارد وقتی موجودیت عکس ندارد — نه عکس یک باشگاه
   دیگر که القا کند مال همین باشگاه است */
const CLUB_IMG = [
  '/images/clubs/club6.webp', '/images/clubs/club7.webp', '/images/clubs/club8.webp',
  '/images/clubs/club9.webp', '/images/clubs/club5.webp', '/images/clubs/club4.webp',
]
/* ⚠️ cue_billiard_1.jpg وجود نداشت (۴۰۴) ⟵ آگهیِ بی‌عکس، عکسِ شکسته نشان می‌داد */
export const PRODUCT_IMG = '/images/shop/cue_billiard.webp'
/* ── این فایل وجود نداشت ──
   کارت فروشگاه در صفحه‌ی اصلی بی‌عکس می‌ماند چون نشانی فالبک ۴۰۴
   می‌داد و onError عکس را پنهان می‌کرد. کلاینت نشانی درست را داشت و
   فقط این مقدار سمت سرور جا مانده بود. */
const STORE_IMG = '/images/stores/IMG_0974.png'

/* ── چرا کش ──
   اندازه‌گیری شد: صفحه‌ی اصلی در هم‌زمانیِ ۱۵ به p50 ۱۵۹۱ms می‌رسید
   و روی ~۱۰ req/s اشباع می‌شد، در حالی که `/clubs` همان‌جا ۱۱۹
   req/s می‌داد. یکی از دو کارِ سرورِ این صفحه همین تابع است: سه
   کوئری به ازای **هر بازدید**.

   محتوایش کندتغییر است (باشگاه‌های تازه، محصولات تازه، فروشگاه‌ها)؛
   شصت ثانیه کهنگی برای این سه سکشن بی‌معناست ولی برای سرور یعنی
   به‌جای سه کوئری در هر بازدید، سه کوئری در دقیقه.

   ⚠️ کارِ *دیگرِ* این صفحه — `buildLivePlacements` — عمدا کش
   **نمی‌شود**: آن تابع در هر رندر `bh_bump_serves` را صدا می‌زند و
   چرخشِ عادلانه‌ی آگهی روی همان شمارنده تصمیم می‌گیرد. کش‌کردنش
   یعنی شمارشِ تحویلِ آگهی دروغ شود. تا وقتی شمارشِ نمایش به سمتِ
   مرورگر منتقل نشده، کلِ صفحه کش‌شدنی نیست.

   ⚠️ بدونِ صدا زدنِ `revalidateHomeFeatured()`، تغییرِ عمدیِ ادمین
   (تأییدِ باشگاه، انتشارِ محصول) تا یک دقیقه روی صفحه‌ی اصلی دیده
   نمی‌شود. از آبانِ ۱۴۰۵ ساخت، ویرایش و حذفِ باشگاه صدایش می‌زنند. */
export const HOME_FEATURED_TAG = 'home-featured'

/** باطل‌کردنِ فوریِ کشِ صفحه‌ی اصلی */
export function revalidateHomeFeatured() {
  /* `{ expire: 0 }` نه `'max'`: «max» فقط کهنه علامت می‌زند و درخواستِ
     بعدی هنوز نسخه‌ی قدیم را می‌گیرد (بازسازی در پس‌زمینه). سازنده‌ی
     باشگاه همان لحظه صفحه‌ی اصلی را باز می‌کند و باید باشگاهش را ببیند؛
     هزینه‌اش یک رندرِ منتظر پس از هر تغییرِ باشگاه است. */
  revalidateTag(HOME_FEATURED_TAG, { expire: 0 })
}

export const loadHomeFeatured = unstable_cache(
  loadHomeFeaturedUncached,
  ['home-featured'],
  { revalidate: 60, tags: [HOME_FEATURED_TAG] },
)

async function loadHomeFeaturedUncached(): Promise<HomeFeatured> {
  const sb = getSupabaseServer()

  /* فروشگاه‌ها از همان منبعی که `/api/sellers` می‌خواند — وگرنه
     مقدار اولیه‌ی سرور و فتچ کلاینت دو چیز متفاوت می‌شدند و
     کارت‌ها بعد از hydration جابه‌جا می‌شدند. زودتر شروع می‌شود تا
     همچنان موازی دو کوئری دیگر بماند. */
  const storesP = listPublicStores(FEATURED_STORES_MAX).catch(() => [] as PublicStore[])

  const [clubsRes, productsRes] = await Promise.allSettled([
    sb.from('clubs')
      /* ⚠️ `hasActiveStory` ستون است ولی هیچ‌کس نمی‌نویسدش — همیشه
         NULL. یعنی حلقه‌ی استوری روی کارت باشگاه صفحه‌ی اصلی هرگز
         روشن نمی‌شد. مثل `app/api/clubs/route.ts` از تاریخ انقضا
         مشتق می‌شود تا با گذشتن ۲۴ ساعت خودش خاموش شود. */
      .select('id,name,city,images,storyExpiresAt,"workingHours","verificationStatus",snookerTables,pocketTables,highballTables,vipSnookerTables,vipPocketTables,"hasCafe","hasParking","hasWifi","hasProfessionalCoach","playstations","ratingAvg","ratingCount"')
      .eq('isActive', true).order('createdAt', { ascending: false }).limit(FEATURED_CLUBS_MAX),
    sb.from('products')
      .select('id,title,brand,model,category,images,price,negotiable,discountPrice,discountPercent,city,condition')
      /* فقط آگهیِ زنده — همان شرطِ فهرستِ بازار (`lib/market/live`) */
      .eq('status', 'active').or(notExpiredOr()).order('createdAt', { ascending: false }).limit(FEATURED_PRODUCTS_MAX),
  ])

  const storeRows = await storesP

  const rows = <T>(r: PromiseSettledResult<{ data: unknown }>): T[] =>
    r.status === 'fulfilled' && Array.isArray(r.value?.data) ? (r.value.data as T[]) : []

  type C = {
    id: string; name: string; city?: string | null; images?: string[] | null; storyExpiresAt?: string | null
    verificationStatus?: string | null
    workingHours?: unknown
    snookerTables?: number | null; pocketTables?: number | null; highballTables?: number | null
    vipSnookerTables?: number | null; vipPocketTables?: number | null
  hasCafe?: boolean | null; hasParking?: boolean | null; hasWifi?: boolean | null
  hasProfessionalCoach?: boolean | null; playstations?: number | null
    ratingAvg?: number | string | null; ratingCount?: number | null
  }
  type P = {
    id: string; title: string; brand?: string | null; model?: string | null
    category?: string | null
    images?: string[] | null; price?: number | null; negotiable?: boolean | null
    discountPrice?: number | null; discountPercent?: number | null
    city?: string | null; condition?: string | null
  }
  const n = (v: number | null | undefined) => v ?? 0

  /* امتیاز از تریگرِ club_reviews؛ بی نظر صفر است و کارت صفر را نمایش نمی‌دهد. */
  const clubs: RealClub[] = rows<C>(clubsRes).map((c, i) => ({
    id: c.id,
    name: c.name,
    city: c.city ?? '',
    dist: '',
    tables: tableSummary(c).total,
    breakdown: tableSummary(c),
    rating: Number(c.ratingAvg) || 0, reviews: c.ratingCount ?? 0, type: 'اسنوکر',
    img: c.images?.[0] || CLUB_IMG[i % CLUB_IMG.length]!,
    img2: c.images?.[1] || CLUB_IMG[(i + 1) % CLUB_IMG.length]!,
    price: 0, badge: null, tags: [],
    hasStory: !!c.storyExpiresAt && new Date(c.storyExpiresAt).getTime() > Date.now(),
    workingHours: c.workingHours,
    amenities: { hasCafe: c.hasCafe, hasParking: c.hasParking, hasWifi: c.hasWifi, hasProfessionalCoach: c.hasProfessionalCoach, playstations: c.playstations },
    verified: c.verificationStatus === 'verified',
  }))

  const products: RealProduct[] = rows<P>(productsRes).map(p => ({
    id: p.id,
    name: modernizeType(p.title ?? ''),
    /* برند **و مدل** — و بدون جانشین ساختگی. این سومین نویسنده‌ی
       همین کارت است (کنار `ads/free` و `ads/resolve`) و تنها
       نویسنده‌ی مسیر SSR؛ جا انداختنش یعنی اولین رندر برند-تنها
       بود و بعد از hydration عوض می‌شد. */
    sub: p.brand ?? '',
    model: p.model ?? '',
    img: p.images?.[0] || PRODUCT_IMG,
    imgCount: Array.isArray(p.images) ? p.images.length : 0,
    brand: (p.brand || 'BILLIARD').toUpperCase(),
    city: p.city ?? '', condition: p.condition ?? 'new',
    price: n(p.price),
    sale: p.discountPrice ?? n(p.price),
    pct: n(p.discountPercent),
    negotiable: p.negotiable === true,
  }))

  const stores: RealStore[] = storeRows.map(s => {
    const p = s.sellerProfile
    const person = [s.firstName, s.lastName].filter(Boolean).join(' ').trim()
    return {
      id: s.id,
      name: p.storeName || person || 'فروشگاه',
      city: p.city,
      specialty: p.specialty,
      rating: 0, reviews: 0,
      /* لوگو ⟵ عکسِ پهن (بنر/گالری/استوری) ⟵ عکسِ صاحب؛ خالی ⇒ پوسترِ پیش‌فرض */
      img: p.logo || s.cover || s.avatar || '',
      isLogo: !!p.logo || !s.cover,
      badge: null,
      verified: s.verified === true,
    }
  })

  return { clubs, products, stores }
}
