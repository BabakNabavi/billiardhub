/* ─────────────────────────────────────────────────────────────
   Seller (store) profile store — client-side prototype, localStorage.
   Shared by: /dashboard/seller (owner panel) and /sellers/[id] (public storefront).

   Every field here maps to something the storefront actually renders — see
   SELLER_FIELD_MAP below for the exact correspondence.
   ───────────────────────────────────────────────────────────── */
import { provinceOfCity } from './iran-geo'

/* همان شکل رسانه‌ی بقیه‌ی نقش‌ها. `caption` و `album` اختیاری‌اند
   چون ردیف‌های موجود فقط `{id,url}` دارند. */
export interface SellerShot { id: string; url: string; caption?: string; album?: string }
export interface SellerVideo { id: string; url?: string; thumbnail: string; title: string; duration: string; album?: string }

export type SellerStatus = 'pending' | 'approved' | 'rejected'

export interface SellerProfile {
  slug: string                 // = seller id in the URL, /sellers/<slug>
  ownerId: string              // کلید مالکیت = user.id (همیشه موجود). مبنای «فروشگاه من».
  ownerPhone: string           // شماره‌ی مالک (اختیاری در حساب — نباید مبنای مالکیت باشد)
  ownerName: string            // نام و نام‌خانوادگی مالک (از احراز هویت) — روی فرم ثبت محصول قفل می‌شود

  /* ── هدر ── */
  logo: string                 // data URL; خالی ⇒ آیکون پیش‌فرض فروشگاه
  banners: string[]            // اسلایدر بنر هدر (حداکثر ۳)؛ خالی ⇒ بنر پیش‌فرض
  title: string                // نام فروشگاه — تیتر اصلی
  province: string             // استان (کنار شهر)
  city: string                 // شهر — کنار آیکون لوکیشن
  desc: string                 // «درباره‌ی فروشگاه» — هدر و فوتر هر دو از همین می‌خوانند
  contactPhone: string         // شماره‌ی تماس کنار آیکون تلفن

  /* ── فوتر ── */
  brand: string                // نام کوتاه فروشگاه در فوتر
  phones: string[]             // تلفن‌های فروشگاه
  hours: string                // ساعت کاری
  address: string             // آدرس + مقصد لینک نقشه
  /* مکانِ دقیق (آذرِ ۱۴۰۵) — مثلِ تولیدکننده: کد پستی استعلام می‌شود و نشانی و مختصات
     برمی‌گردد، یا فروشنده «موقعیت فعلی» را از داخلِ فروشگاه ثبت می‌کند. با مختصات، صفحه‌ی
     فروشگاه نقشه‌ی واقعی نشان می‌دهد. اختیاری‌اند تا ردیف‌های قدیمی دست نخورند. */
  postalCode?: string
  latitude?: string
  longitude?: string
  whatsapp: string             // شماره‌ی واتساپ (بدون +)
  instagram: string            // آیدی اینستاگرام (بدون @)

  /* ── برندها ── */
  brands: string[]             // برندهایی که فروشگاه نماینده‌شان است

  /* ── استوری (حلقه‌ی دور لوگو) ── */
  /* ⚠️ منسوخ — استوری نیست.
     این دو یک استوری دائمی بی‌انقضا می‌ساختند و از فرم برداشته
     شدند. برای ردیف‌های قدیمی فقط به‌عنوان فالبک *بنر* خوانده
     می‌شوند (app/sellers/page.tsx)، نه استوری. هیچ‌جای تازه‌ای
     ننویسیدشان. */
  storyImage: string
  storyText: string

  /* ── «درباره ما» ── */
  aboutImages: string[]        // اسلایدر باکس درباره ما (حداکثر ۳)؛ متنش همان desc است

  /* ── گالری تصاویر فروشگاه ── */
  gallery: SellerShot[]
  /** نام آلبوم‌ها — عضویت روی خود رسانه است */
  albums?: string[]
  videos?: SellerVideo[]

  /* ── جواز کسب (اجباری — بدون آن فروشگاه منتشر نمی‌شود) ── */
  certificate: { name: string; url: string } | null
  /* شماره‌ی جواز کسب — کنار خود فایل، تا ادمین بتواند استعلام کند */
  licenseNumber: string

  /* ── وضعیت (ادمین سایت تعیین می‌کند، نه صاحب فروشگاه) ── */
  status: SellerStatus         // فقط approvedها در /sellers دیده می‌شوند
  verified: boolean            // تیک آبی (ادمین می‌دهد)
  submittedAt: string          // زمان ارسال برای تایید
  updatedAt: string
}

export const GALLERY_MAX = 12

/* پیش‌فرض‌ها = همان چیزی که قبل از ساخت پنل روی /sellers/1 هاردکد بود */
export function emptySellerProfile(slug: string, ownerPhone = '', ownerId = ''): SellerProfile {
  return {
    slug, ownerId, ownerPhone,
    ownerName: '',
    logo: '',
    banners: [],
    title: '',
    province: '',
    city: '',
    desc: '',
    contactPhone: '',
    brand: '',
    phones: [''],
    hours: '',
    address: '',
    whatsapp: '',
    instagram: '',
    brands: [],
    storyImage: '',
    storyText: '',
    aboutImages: [],
    gallery: [],
    albums: [],
    videos: [],
    certificate: null,
    licenseNumber: '',
    status: 'pending',
    verified: false,
    submittedAt: '',
    updatedAt: '',
  }
}

const KEY = 'bh_seller_profiles'

/* فیلدهای تازه (ownerName/certificate/status/province/...) در پروفایل‌های قدیمی نیستند؛
   اینجا با پیش‌فرض پر می‌شوند تا هیچ‌جای کد undefined نبیند. استان خالی از روی شهر بک‌فیل می‌شود. */
function normalize(raw: Partial<SellerProfile> & { slug: string }): SellerProfile {
  const p = { ...emptySellerProfile(raw.slug, raw.ownerPhone ?? ''), ...raw }
  if (!p.province && p.city) p.province = provinceOfCity(p.city)
  /* مدل جدید: فروشگاه هنگام ذخیره منتشر می‌شود. رکوردهای قدیمی pending (که در مدل قبلی
     منتظر تایید دستی ادمین مانده بودند) به approved مهاجرت می‌کنند؛ rejected دست‌نخورده. */
  if (p.status === 'pending') p.status = 'approved'
  return p
}

export function getSellerProfiles(): Record<string, SellerProfile> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, SellerProfile>
    const out: Record<string, SellerProfile> = {}
    for (const [k, v] of Object.entries(raw)) out[k] = normalize({ ...v, slug: v.slug ?? k })
    return out
  } catch { return {} }
}

export function getSellerProfile(slug: string): SellerProfile | null {
  return getSellerProfiles()[slug] ?? null
}

export function listSellerProfiles(): SellerProfile[] {
  return Object.values(getSellerProfiles())
}

/* فقط فروشگاه‌های تاییدشده — همینی که در صفحه‌ی عمومی /sellers دیده می‌شود */
export function listApprovedSellers(): SellerProfile[] {
  return listSellerProfiles().filter(p => p.status === 'approved')
}

/* «فروشگاه من» را پیدا کن. مبنا user.id است (همیشه موجود)؛ ولی شماره هم چک می‌شود
   تا رکوردهای قدیمی که فقط با ownerPhone ذخیره شده بودند هم پیدا شوند. */
export function findSellerByOwner(
  owner: string | { id?: string; phone?: string } | null | undefined,
): SellerProfile | null {
  if (!owner) return null
  const keys = (typeof owner === 'string' ? [owner] : [owner.id, owner.phone]).filter(Boolean) as string[]
  if (!keys.length) return null
  return listSellerProfiles().find(p =>
    (p.ownerId && keys.includes(p.ownerId)) || (p.ownerPhone && keys.includes(p.ownerPhone)),
  ) ?? null
}

/* رکورد قدیمی بی‌صاحب (پیش از افزودن ownerId ذخیره شده و بدون شماره) —
   امن برای تصاحب توسط کاربر فعلی؛ فروشگاه‌های جدید همیشه ownerId دارند. */
export function findUnclaimedSeller(): SellerProfile | null {
  return listSellerProfiles().find(p => !p.ownerId && !p.ownerPhone) ?? null
}

/* اسلاگ‌های ۱ تا ۶ برای فروشگاه‌های نمونه (lib/sellers-data) رزرو است. */
const RESERVED_SLUGS = new Set(['1', '2', '3', '4', '5', '6'])

/* یک اسلاگ یکتا برای یک فروشگاه تازه — نه با پروفایل‌های موجود تصادم می‌کند
   نه با idهای رزروشده‌ی فروشگاه‌های نمونه. بدون این، هر فروشگاه جدید اسلاگ
   پیش‌فرض («۱») را می‌گرفت و روی فروشگاه قبلی می‌نوشت (آن را حذف می‌کرد). */
export function newSellerSlug(): string {
  const taken = new Set([...Object.keys(getSellerProfiles()), ...RESERVED_SLUGS])
  let n = 7
  while (taken.has(String(n))) n++
  return String(n)
}

export function saveSellerProfile(p: SellerProfile) {
  if (typeof window === 'undefined') return
  const all = getSellerProfiles()
  /* dedupe مالک — مثل بقیه‌ی storeها: هر مالک فقط یک فروشگاه (رکورد سرگردان
     قبلی با اسلاگ متفاوت حذف می‌شود تا دوتایی نشود) */
  const ownerKeys = [p.ownerId, p.ownerPhone].filter(Boolean) as string[]
  if (ownerKeys.length) {
    for (const slug of Object.keys(all)) {
      const o = all[slug]!
      if (slug !== p.slug &&
          ((o.ownerId && ownerKeys.includes(o.ownerId)) || (o.ownerPhone && ownerKeys.includes(o.ownerPhone)))) {
        delete all[slug]
      }
    }
  }
  all[p.slug] = { ...p, updatedAt: new Date().toISOString() }
  try { localStorage.setItem(KEY, JSON.stringify(all)) }
  catch { throw new Error('quota') }   // صفحه پیام «حافظه پر است» نشان می‌دهد
}

/* ادمین: تغییر وضعیت / تیک آبی یک فروشگاه */
export function updateSellerProfile(slug: string, patch: Partial<SellerProfile>) {
  if (typeof window === 'undefined') return
  const all = getSellerProfiles()
  const cur = all[slug]
  if (!cur) return
  all[slug] = { ...cur, ...patch, updatedAt: new Date().toISOString() }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* ignore */ }
}

/* ── فشرده‌سازی عکس ─────────────────────────────────────────────
   بدون این، چند عکس گوشی سهمیه‌ی localStorage را پر می‌کند و
   saveSellerProfile با QuotaExceededError می‌افتد. */
export function compressImage(file: File, maxDim = 1280, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read failed'))
    reader.onload = () => {
      const dataUrl = String(reader.result)
      const im = document.createElement('img')
      im.onerror = () => resolve(dataUrl)
      im.onload = () => {
        let w = im.naturalWidth || im.width
        let h = im.naturalHeight || im.height
        if (w >= h && w > maxDim)     { h = Math.round((h * maxDim) / w); w = maxDim }
        else if (h > w && h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim }
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) { resolve(dataUrl); return }
        ctx.drawImage(im, 0, 0, w, h)
        try { resolve(canvas.toDataURL('image/jpeg', quality)) } catch { resolve(dataUrl) }
      }
      im.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}
