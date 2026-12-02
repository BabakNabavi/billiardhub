'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import Link from 'next/link'

import { listApprovedSellers, type SellerProfile } from '../../lib/seller-store'
import { fetchProfilesResult, mapSafely, type RemoteProfile } from '../../lib/profiles/client'
import VerifiedBadge from '../../components/VerifiedBadge'
import type { MockSeller } from '../../lib/sellers-data'
import { makeMatcher } from '@/lib/search/filter'
import { ListSearch } from '@/components/ui/ListSearch'
import { PIN_GREEN } from '@/lib/profile-cards'
import { thumbUrl } from '@/lib/media/thumb'

const GOLD     = '#C7A66A'
const GOLD_D   = '#8F6531'
/* رنگ پایه‌ی صفحه حالا داخل کلاس مشترک lq-stage است */
const TEXT     = '#1C1C1A'
/* 0.52 measured 3.5:1 on white (Lighthouse contrast, Nov 2026); 0.66 passes 4.5:1 */
const TEXT_SEC = 'rgba(28,28,26,0.66)'
const TEXT_MUT = 'rgba(28,28,26,0.32)'


/* هدرِ اسلایدیِ فروشگاه‌ها برداشته شد (خواستِ مالک، ۱۰ آبانِ ۱۴۰۵): صفحه مستقیم
   با جست‌وجو و فهرست شروع می‌شود. h1 به‌صورتِ sr-only ماند — تنها تیترِ
   صفحه بود و خزنده و صفحه‌خوان هنوز لازمش دارند. */


/* ── فقط فروشگاه‌های واقعی ────────────────────────────────────────
   تا امروز پایه‌ی این فهرست `MOCK_SELLERS` بود: پنج فروشگاه ساختگی با
   نام و شهر و تلفن، که همیشه — حتی روی Production — به کاربر نشان داده
   می‌شدند. جدول `profiles` صفر ردیف دارد، یعنی هرچه بازدیدکننده در
   این صفحه می‌دید ساختگی بود.

   بدتر اینکه صفحه‌ی اول صادق بود و همین فهرست را خالی نشان می‌داد؛ پس
   کاربر در Home هیچ فروشگاهی نمی‌دید و در /sellers پنج‌تا. همان کاری
   که قبلا با `SAMPLE_CLUBS` شد این‌جا هم انجام می‌شود: پایه خالی است و
   فهرست فقط از فروشگاه‌های تأییدشده‌ی واقعی پر می‌شود. */
/* `logo` و `defaultCover` مخصوصِ کارتِ همین صفحه‌اند، نه مدلِ مشترکِ MockSeller */
type SellerCardData = MockSeller & { logo?: string; defaultCover?: boolean }
const SELLERS: SellerCardData[] = []

/* ── پوسترِ پیش‌فرضِ کارت (آذرِ ۱۴۰۵) ──
   پیش‌تر عکسِ یک میزِ پاکت بود (`/images/shop/Pro_table.webp`) که به فروشگاه
   ربطی نداشت. حالا برشی از دیوارِ چوب‌های عکسِ «درباره ما» با نشانِ بیلیارد هاب
   روی آن (CoverArt) — همان زبانِ کاورِ پیش‌فرضِ کارتِ مربی. */
const DEFAULT_COVER = '/images/stores/seller-cover-640.webp'

/* یک فروشگاه ذخیره‌شده (از /dashboard/seller، تاییدشده) را به شکل کارت همین لیست در می‌آورد.
   فیلدهایی که فروشنده وارد نکرده با پیش‌فرض خنثی پر می‌شوند تا کارت نشکند. */
function profileToSeller(p: SellerProfile): SellerCardData {
  /* بنرِ خودِ فروشگاه مقدم است — همان که هدرِ صفحه‌اش نشان می‌دهد */
  const own = p.banners?.[0] || p.gallery[0]?.url || p.storyImage || ''
  const ownCover = own ? thumbUrl(own, 640) : ''
  const phones = p.phones.filter(x => x.trim())
  return {
    id: p.slug,
    name: p.title || 'فروشگاه',
    city: p.city || '—',
    verified: p.verified,
    elite: false,
    /* امتیازِ ساختگیِ ۵ برداشته شد: هر فروشگاه «پرامتیاز» شمرده می‌شد */
    rating: 0,
    reviewCount: 0,
    /* شمار محصول پیش‌تر از کاتالوگ ساختگی می‌آمد و برای هر فروشگاه
       واقعی عدد فروشگاه نمونه را نشان می‌داد. تا وقتی شمار واقعی از
       سرور نیامده، عددی نشان داده نمی‌شود. */
    productCount: 0,
    /* «از ۱۴۰۴» روی همه‌ی کارت‌ها ساختگی بود — فروشنده سالی وارد نمی‌کند */
    since: '',
    sinceYear: 1404,
    brands: (p.brands ?? []).filter(b => b.trim()),
    specialties: [] as string[],
    responseTime: '—',
    phone: p.contactPhone || phones[0] || '',
    bannerImage: ownCover || DEFAULT_COVER,
    defaultCover: !ownCover,
    /* لوگو تا امروز به کارت نمی‌رسید و همه آیکونِ پیش‌فرض می‌گرفتند */
    /* فقط نشانیِ فایل؛ لوگوی قدیمیِ data: درونِ HTMLِ فهرست دو بار فرستاده می‌شد */
    logo: p.logo && /^(https?:)?\//.test(p.logo) ? p.logo : undefined,
    description: (p.desc || '').trim(),
  }
}

/* فروشگاه‌های تاییدشده روی لیست هاردکد سوار می‌شوند؛ اگر id یکی بود، نسخه‌ی ذخیره‌شده برنده است */
function mergeStores(base: typeof SELLERS, approved: SellerProfile[]): typeof SELLERS {
  const byId = new Map(base.map(s => [s.id, s]))
  /* ردیفِ ناقص کنار می‌رود، نه کلِ صفحه (نگاشت هنگامِ رندرِ سرور هم اجرا می‌شود) */
  for (const [slug, seller] of mapSafely(approved, p => [p.slug, profileToSeller(p)] as const)) byId.set(slug, seller)
  return [...byId.values()]
}

const CATEGORY_OPTIONS = [
  { value: 'همه',          label: 'همه دسته‌ها' },
  { value: 'میز بیلیارد',  label: 'میز بیلیارد' },
  { value: 'چوب',          label: 'چوب (Cue)'   },
  { value: 'توپ',          label: 'توپ'         },
  { value: 'لوازم جانبی',  label: 'لوازم جانبی' },
  { value: 'پارچه میز',    label: 'پارچه میز'   },
] as const
const STATUS_OPTIONS = [
  { value: 'همه',          label: 'همه فروشگاه‌ها' },
  { value: 'verified',     label: 'تأیید شده'      },
  { value: 'elite',        label: 'نماینده رسمی'   },
  { value: 'top',          label: 'فروشگاه برتر'   },
] as const
const SORT_OPTIONS = [
  { value: 'rating',   label: 'بهترین امتیاز'   },
  { value: 'popular',  label: 'محبوب‌ترین'      },
  { value: 'products', label: 'بیشترین محصولات' },
  { value: 'newest',   label: 'جدیدترین'        },
] as const
type SortKey = typeof SORT_OPTIONS[number]['value']

/* مختصات تقریبی مرکز شهرها برای محاسبه‌ی نزدیک‌ترین فروشگاه */
const CITY_COORDS: Record<string, [number, number]> = {
  'تهران':  [35.6892, 51.3890],
  'اصفهان': [32.6539, 51.6660],
  'مشهد':   [36.2605, 59.6168],
  'شیراز':  [29.5918, 52.5837],
}
const calcDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}


// ── Logo — لوگوی آپلودشده، وگرنه آیکون مدرن فروشگاه (نه حرف اول اسم) ──
/* `size` رشته هم می‌گیرد (مثلا «۵۲٪» در کارتِ شبکه‌ای، مثلِ آواتارِ کارتِ مربی) */
function SellerLogo({ name, logo, size = 62 }: { name: string; logo?: string; size?: number | string }) {
  return (
    <div className="slogo" style={{
      width: size, height: typeof size === 'number' ? size : 'auto', aspectRatio: '1', borderRadius: '50%', flexShrink: 0,
      padding: 2.5, background: `linear-gradient(135deg,${GOLD},${GOLD_D})`,
      boxShadow: `0 6px 18px rgba(199,166,106,0.45)`,
    }}>
      <div style={{
        width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden',
        border: '2.5px solid #fff',
        background: 'linear-gradient(135deg,#14532D,#1E6B3C)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
      }}>
        {logo
          ? <img loading="lazy" decoding="async" src={thumbUrl(logo, 320)} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : (
            <svg width="50%" height="50%" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>
              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
              <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>
              <path d="M2 7h20"/>
              <path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>
            </svg>
          )}
      </div>
    </div>
  )
}

const PhoneIcon =<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.18 6.18l1.47-1.47a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>

// ── Seller Card — grid + list, modern gold theme ──────────────
/** `eager`: دو کارتِ اول بالای خطِ اول‌اند و عکسشان بزرگ‌ترین تصویرِ صفحه (LCP) است */
function SellerCard({ seller, view, eager = false }: { seller: typeof SELLERS[0]; view: 'grid' | 'list'; eager?: boolean }) {
  const [hov, setHov] = useState(false)

  /* جنس سطح از کلاس مشترک lq-pcard می‌آید؛ این‌جا فقط لبه‌ی
     طلایی hover می‌ماند که نشانه‌ی همین فهرست است. */
  const shell: React.CSSProperties = {
    overflow: 'hidden', cursor: 'pointer',
    borderColor: hov ? 'rgba(199,166,106,0.55)' : undefined,
  }

  const metaRow = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13, color: TEXT_SEC, flexWrap: 'wrap' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {/* سبزِ مشترکِ نشانِ مکان — همان کارتِ مربی و باشگاه (خواستِ مالک، آذرِ ۱۴۰۵) */}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={PIN_GREEN} strokeWidth="2" aria-hidden><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        {seller.city}
      </span>
      {seller.since && (
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        از {seller.since}
      </span>
      )}
      {/* «۰ محصول» نشان داده نمی‌شود — نه هنگامِ بارگذاری، نه برای فروشگاهِ بی‌آگهی */}
      {seller.productCount > 0 && (
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
        {seller.productCount.toLocaleString('fa-IR')} محصول
      </span>
      )}
    </div>
  )
  const brandsRow = seller.brands.length > 0 && (
    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ fontSize: 11.5, fontWeight: 700, color: TEXT_MUT }}>نمایندگی:</span>
      {seller.brands.map(b => (
        <span key={b} style={{ fontSize: 11.5, fontWeight: 600, color: GOLD_D, background: 'rgba(199,166,106,0.10)', border: '1px solid rgba(199,166,106,0.26)', borderRadius: 20, padding: '2px 9px' }}>{b}</span>
      ))}
    </div>
  )
  const viewBtn = (
    <Link href={`/sellers/${seller.id}`} style={{
      padding: '10px 18px', borderRadius: 10, textAlign: 'center', textDecoration: 'none',
      background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.34)', color: GOLD_D,
      fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      مشاهده فروشگاه
    </Link>
  )
  const callBtn = (
    <a href={`tel:${seller.phone}`} style={{
      padding: '10px 14px', borderRadius: 12, textDecoration: 'none',
      border: '1px solid rgba(28,28,26,0.12)', color: TEXT, background: 'rgba(28,28,26,0.04)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>{PhoneIcon}</a>
  )

  /* ── LIST VIEW ── */
  if (view === 'list') {
    return (
      /* ── چرا روکش لینک و نه onClick روی کارت ──
         `<div onClick>` نه با کیبورد باز می‌شود، نه حلقه‌ی فوکوس دارد،
         نه «باز کردن در تب جدید» — و قاعده‌ی دسترس‌پذیری پروژه هم
         ممنوعش می‌کند. لینک دور کل کارت هم نمی‌شود، چون داخلش دکمه‌ی
         تماس و «مشاهده فروشگاه» هستند و `<a>` تودرتو نامعتبر است.

         پس نام فروشگاه لینک می‌شود و `::after`ش کل کارت را می‌پوشاند:
         یک لینک واقعی با نام درست برای صفحه‌خوان، کلیک روی هرجای
         کارت، و دکمه‌های داخلی که با z-index رویش می‌مانند. */
      <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
        className="sel-list-card sel-card lq-pcard lc-list" style={{ ...shell, display: 'flex', alignItems: 'stretch' }}>
        {/* image */}
        <div className="sel-list-img lc-list-img" style={{ position: 'relative', flexShrink: 0, overflow: 'hidden' }}>
          <CoverArt seller={seller} eager={eager} />
          {seller.elite && (
            <div style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(199,166,106,0.94)', color: '#3a2800', fontSize: 10.5, fontWeight: 800, borderRadius: 20, padding: '3px 9px', display: 'flex', alignItems: 'center', gap: 4 }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              رسمی
            </div>
          )}
        </div>
        {/* info */}
        <div className="sel-list-body lc-list-body" style={{ flex: 1, minWidth: 0, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: TEXT, margin: 0 }}>
              <Link href={`/sellers/${seller.id}`} className="sel-card-link">{seller.name}</Link>
              {seller.verified && <VerifiedBadge title="فروشگاه تأیید شده" />}
            </h2>
          </div>
          {/* ارتفاع ثابت برای توضیح و برندها ⇒ همه‌ی ردیف‌ها هم‌اندازه */}
          <p className="sel-list-desc" style={{ fontSize: 12.5, color: TEXT_SEC, margin: 0, lineHeight: 1.6, height: 40, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{seller.description}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>{metaRow}</div>
          <div className="sel-list-brands" style={{ height: 24, overflow: 'hidden' }}>{brandsRow}</div>
        </div>
        {/* actions */}
        <div className="sel-list-actions" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, padding: '16px 20px', flexShrink: 0, borderInlineStart: '1px solid rgba(28,28,26,0.06)' }}>
          {viewBtn}{callBtn}
        </div>
      </div>
    )
  }

  /* ── GRID VIEW — هم‌شکلِ کارتِ مربی (خواستِ مالک، آذرِ ۱۴۰۵) ──
     کاورِ باریک، لوگوی بزرگِ گرد وسط که روی کاور می‌نشیند، نام و یک خطِ
     معرفی وسط‌چین، نشانِ سبزِ شهر، و دکمه‌ی طلاییِ ته کارت. پیش‌تر کارتِ
     استانداردِ lc-* (هم‌شکلِ باشگاه) بود با لوگوی کوچکِ گوشه. */
  /* یک خطِ زیرِ نام: معرفیِ خودِ فروشگاه، وگرنه برندهای نمایندگی */
  const tagline = seller.description || (seller.brands.length ? `نمایندگی ${seller.brands.join(' | ')}` : '')
  return (
    /* روکش لینک — دلیلش کنار نمای فهرستی */
    <article className="sel-card scard">
      <div className="scard-cover">
        <CoverArt seller={seller} eager={eager} />
        {seller.elite && (
          <div className="scard-elite">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            نماینده رسمی
          </div>
        )}
      </div>
      {/* بدون z-index بالاتر از روکش: لوگو تعاملی نیست و کلیک باید به روکش برسد */}
      <div className="scard-avatar">
        <SellerLogo name={seller.name} logo={seller.logo} size="52%" />
      </div>
      <div className="scard-body">
        <h2 className="scard-name">
          <Link href={`/sellers/${seller.id}`} className="sel-card-link">{seller.name}</Link>
          {seller.verified && <VerifiedBadge title="فروشگاه تأیید شده" style={{ marginInlineStart: 0 }} />}
        </h2>
        <p className="scard-tag">{tagline}</p>
        <div className="scard-meta">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={PIN_GREEN} strokeWidth="2" aria-hidden><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>{seller.city}</span>
          {seller.productCount > 0 && <><span className="scard-dot" aria-hidden>·</span><span>{seller.productCount.toLocaleString('fa-IR')} آگهی</span></>}
        </div>
        <div className="scard-fill" />
        <div className="scard-actions">
          <Link href={`/sellers/${seller.id}`} className="scard-btn">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M2 7h20"/></svg>
            مشاهده فروشگاه
          </Link>
          {seller.phone && (
            <a href={`tel:${seller.phone}`} className="scard-call" aria-label={`تماس با ${seller.name}`}>{PhoneIcon}</a>
          )}
        </div>
      </div>
    </article>
  )
}

/* ── کاورِ کارت ──
   عکسِ خودِ فروشگاه اگر هست؛ وگرنه پوسترِ پیش‌فرض با نشانِ بیلیارد هاب و
   خطِ طلایی — همان ترکیبِ کاورِ پیش‌فرضِ کارتِ مربی. نشان فقط روی پوسترِ
   پیش‌فرض است: روی عکسِ فروشنده، برندِ پلتفرم جای برندِ او را نمی‌گیرد. */
function CoverArt({ seller, eager }: { seller: SellerCardData; eager: boolean }) {
  return (
    <>
      <img className="scard-img" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined}
        decoding="async" src={seller.bannerImage} alt="" />
      <div className={seller.defaultCover ? 'scard-shade scard-shade--poster' : 'scard-shade'} />
      {seller.defaultCover && (
        <>
          <img className="scard-mark" src="/images/Logo/bh-mark-white-v13.png" alt="" loading="lazy" decoding="async" />
          <div className="scard-line" />
        </>
      )}
    </>
  )
}

// ── Professional dropdown ─────────────────────────────────────
function Dropdown({ label, options, value, onChange, minWidth = 150 }: {
  label?: string
  options: readonly { value: string; label: string }[]
  value: string
  onChange: (v: string) => void
  minWidth?: number
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [])
  const current = options.find(o => o.value === value) ?? options[0]!
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="dd-btn"
        style={{
          display: 'flex', alignItems: 'center', gap: 8, minWidth, padding: '9px 13px', borderRadius: 12,
          background: open ? '#fff' : 'rgba(255,255,255,0.7)', cursor: 'pointer', fontFamily: 'Vazirmatn,Tahoma,sans-serif',
          border: open ? `1.5px solid ${GOLD}` : '1px solid rgba(28,28,26,0.1)', fontSize: 12.5, color: TEXT,
          boxShadow: open ? '0 4px 14px rgba(199,166,106,0.12)' : 'none', transition: 'all .18s',
        }}>
        {label && <span className="dd-label" style={{ color: TEXT_MUT, fontWeight: 500 }}>{label}</span>}
        <span style={{ fontWeight: 700 }}>{current.label}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={TEXT_MUT} strokeWidth="2.5" style={{ marginRight: 'auto', transition: 'transform .2s', transform: open ? 'rotate(180deg)' : 'none' }}><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      <div role="listbox" aria-label={(label || current.label).replace(/:$/, '')} style={{
        position: 'absolute', insetInlineStart: 0, top: '100%', marginTop: 8, minWidth: minWidth + 20, zIndex: 90,
        background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(24px) saturate(1.8)', WebkitBackdropFilter: 'blur(24px) saturate(1.8)',
        border: '1px solid rgba(28,28,26,0.08)', borderRadius: 14, overflow: 'hidden',
        boxShadow: '0 16px 40px rgba(28,28,26,0.16)', transformOrigin: 'top', transition: 'all .15s',
        opacity: open ? 1 : 0, transform: open ? 'scale(1)' : 'scale(0.96)', pointerEvents: open ? 'auto' : 'none',
      }}>
        {options.map(o => {
          const sel = o.value === value
          return (
            <button key={o.value} type="button" role="option" aria-selected={sel}
              onClick={() => { onChange(o.value); setOpen(false) }}
              style={{
                display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                padding: '10px 14px', border: 'none', cursor: 'pointer', fontFamily: 'Vazirmatn,Tahoma,sans-serif', fontSize: 12.5, textAlign: 'right',
                background: sel ? 'rgba(199,166,106,0.14)' : 'transparent', color: sel ? GOLD_D : TEXT_SEC, fontWeight: sel ? 800 : 500,
              }}>
              {o.label}
              {sel && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={GOLD_D} strokeWidth="2.6"><path d="M20 6L9 17l-5-5"/></svg>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────
/* فروشگاهِ تأییدشده‌ی سرور ⟵ شکلِ کارت؛ همان نگاشتِ پاسخِ API */
const remoteSellers = (ps: RemoteProfile<SellerProfile>[]) =>
  ps.filter(r => r.status === 'approved').map(r => ({ ...r.data, slug: r.slug, verified: r.verified } as SellerProfile))

/** `initialProfiles`: فهرستِ تأییدشده از رندرِ سرور (lib/profiles/server.listProfiles، همان که
 *  GET /api/profiles/seller می‌خواند) تا کارت‌ها همراهِ HTML بیایند؛ null یعنی مسیرِ قبلی. */
export function SellersClient({ initialProfiles }: { initialProfiles: RemoteProfile<SellerProfile>[] | null }) {
  /* جست‌وجوی نام یا شهر برگشت (خواستِ مالک، ۱۲ آبانِ ۱۴۰۵) — makeMatcher پایین‌تر */
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('همه')
  const [status,   setStatus]   = useState('همه')
  const [sort,     setSort]     = useState<SortKey>('rating')
  const [view,     setView]     = useState<'grid'|'list'>('grid')

  /* نزدیک من */
  const [userLoc,   setUserLoc]   = useState<{ lat: number; lon: number } | null>(null)
  const [nearMe,    setNearMe]    = useState(false)
  const [locLoading, setLocLoading] = useState(false)
  const [locError,  setLocError]  = useState(false)

  /* فروشگاه‌های تاییدشده‌ی ذخیره‌شده. مقدار اولیه = SELLERS تا SSR و اولین رندر کلاینت یکی باشند؛
     بعد از mount، فروشگاه‌های approved از localStorage خوانده و اضافه می‌شوند. */
  const [stores, setStores] = useState<typeof SELLERS>(() => initialProfiles ? mergeStores(SELLERS, remoteSellers(initialProfiles)) : SELLERS)
  const hadServer = useRef(!!initialProfiles)
  const [loadFailed, setLoadFailed] = useState(false)
  /* شمارِ آگهیِ هر فروشگاه — null یعنی «هنوز نیامده یا نمی‌دانیم» ⟵ عدد نشان داده نمی‌شود */
  const [counts, setCounts] = useState<Map<string, number> | null>(null)
  useEffect(() => {
    /* فورا هرچه در همین مرورگر هست، بعد فهرست سرور که همه‌ی
       فروشگاه‌ها را دارد نه فقط فروشگاه خود بیننده. */
    /* با فهرستِ سرور، نسخه‌ی این مرورگر جایش را نمی‌گیرد (پاسخِ سرور حقیقت است) */
    if (!hadServer.current) setStores(mergeStores(SELLERS, listApprovedSellers()))
    /* ⚠️ `fetchProfilesResult` نه `fetchProfiles`: دومی خطا را می‌بلعید و []
     می‌داد، پس قطعیِ شبکه روی صفحه «پیدا نشد» می‌گفت. */
    void (async () => {
      const res = await fetchProfilesResult<SellerProfile>('seller')
      if (res.state === 'error') { setLoadFailed(true); return }
      const remote = remoteSellers(res.profiles)
      /* پاسخِ سرور، حتی خالی، حقیقت است — همان دلیلِ app/coaches */
      setStores(mergeStores(SELLERS, remote))
    })().catch(err => { console.error('[profiles] list load failed', err); setLoadFailed(true) })

    /* ── شمارِ واقعیِ محصول ──
       پیش‌تر productCount همیشه ۰ بود و «آرتا تجهیزات بیلیارد» با ۱۳ آگهی «۰ محصول»
       نشان می‌داد. شمارش سمتِ سرور است (/api/products/counts، کلید = نامکِ فروشگاه،
       همان storeSlug که صفحه‌ی فروشگاه با آن فیلتر می‌کند): یک درخواستِ سبک برای همه،
       بی سقفِ ۲۰۰ ردیف. شکست ⟵ counts همان null می‌ماند و عددی نشان داده نمی‌شود. */
    void (async () => {
      try {
        const r = await fetch('/api/products/counts')
        if (!r.ok) throw new Error('HTTP ' + r.status)
        const j = (await r.json()) as Record<string, unknown>
        const bySlug = new Map<string, number>()
        for (const [slug, n] of Object.entries(j)) if (typeof n === 'number') bySlug.set(slug, n)
        setCounts(bySlug)
      } catch (err) { console.error('[sellers] product counts failed', err) }
    })()
  }, [])
  /* شمارِ محصول روی همان فهرست — تا رسیدنِ عدد، null یعنی «نشان نده» */
  const storesWithCounts = useMemo(
    () => (counts ? stores.map(st => ({ ...st, productCount: counts.get(st.id) ?? 0 })) : stores),
    [stores, counts],
  )

  const getLocation = () => {
    if (nearMe) { setNearMe(false); return }
    if (!navigator.geolocation) { setLocError(true); return }
    setLocLoading(true); setLocError(false)
    navigator.geolocation.getCurrentPosition(
      pos => { setUserLoc({ lat: pos.coords.latitude, lon: pos.coords.longitude }); setNearMe(true); setLocLoading(false) },
      () => { setLocLoading(false); setLocError(true) },
      { timeout: 8000, enableHighAccuracy: false },
    )
  }

  const matchSpec = (s: typeof SELLERS[0], term: string) =>
    s.specialties.some(sp => sp.includes(term) || term.includes(sp)) || s.description.includes(term)
  const distOf = (s: typeof SELLERS[0]) => {
    const c = CITY_COORDS[s.city.split('،')[0]!.trim()]
    return userLoc && c ? calcDistance(userLoc.lat, userLoc.lon, c[0], c[1]) : undefined
  }

  const filtered = useMemo(() => {
    /* همان موتورِ جست‌وجوی سراسری (lib/search/filter) */
    const hit = makeMatcher(search)
    const list = storesWithCounts
      .filter(s => hit(s.name, s.city, ...s.brands, ...s.specialties))
      .filter(s => category === 'همه' || matchSpec(s, category))
      .filter(s => status === 'همه' || (status === 'verified' && s.verified) || (status === 'elite' && s.elite) || (status === 'top' && s.rating >= 4.7))
    return [...list].sort((a, b) => {
      if (nearMe && userLoc) { const da = distOf(a) ?? 9e9, db = distOf(b) ?? 9e9; if (da !== db) return da - db }
      if (sort === 'rating')   return b.rating - a.rating
      if (sort === 'popular')  return b.reviewCount - a.reviewCount
      if (sort === 'products') return b.productCount - a.productCount
      return b.sinceYear - a.sinceYear
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storesWithCounts, search, category, status, sort, nearMe, userLoc])

  return (
    <>
      <style>{`
        /* ── روکش لینک کارت فروشگاه ──
           لینک روی نام فروشگاه است و شبه‌عنصرش کل کارت را می‌پوشاند:
           کلیک روی هرجای کارت، ولی برای صفحه‌خوان یک لینک واقعی با
           نام همان فروشگاه، دکمه‌های داخلی (تماس، مشاهده فروشگاه) با
           z-index بالاتر رویش می‌مانند تا کار خودشان را بکنند
           (بک‌تیک در این کامنت ممنوع — داخل template literal است) */
        .sel-card { position: relative; }
        .sel-card-link { color: inherit; text-decoration: none; }
        .sel-card-link::after { content: ''; position: absolute; inset: 0; z-index: 1; }
        /* ⚠️ حلقه روی خود روکش کشیده می‌شود، نه با ':has' روی کارت
           آن نسخه روی موتوری که ':has' ندارد هیچ نشانه‌ی فوکوسی نمی‌داد
           — و این خرابی بی‌صداست، چون فقط با کیبورد دیده می‌شود. */
        .sel-card-link:focus-visible { outline: none; }
        .sel-card-link:focus-visible::after {
          outline: 2px solid #8F6531; outline-offset: -3px; border-radius: 12px;
        }
        /* هرچه خودش تعاملی است باید بالای روکش بماند */
        .sel-card a:not(.sel-card-link),
        .sel-card button { position: relative; z-index: 2; }

        @keyframes fadeUp { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:none} }
        @keyframes softBlink { 0%,100%{opacity:1} 50%{opacity:0.5} }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes blob1{0%,100%{transform:translate(0,0) scale(1);}25%{transform:translate(-28px,-20px) scale(1.05);}55%{transform:translate(-10px,26px) scale(0.96);}80%{transform:translate(20px,-12px) scale(1.02);}}
        @keyframes blob2{0%,100%{transform:translate(0,0) scale(1);}20%{transform:translate(32px,20px) scale(1.04);}55%{transform:translate(44px,-26px) scale(0.92);}75%{transform:translate(10px,30px) scale(1.06);}}
        @keyframes blob3{0%,100%{transform:translate(0,0);}50%{transform:translate(-26px,-36px) scale(1.10);}}
        @keyframes rackCycle{0%{opacity:0;}6%{opacity:.42;}32%{opacity:.42;}40%{opacity:0;}100%{opacity:0;}}
        @keyframes streakA{0%{opacity:0;transform:translateX(-130%) skewX(-18deg);}15%{opacity:1;}85%{opacity:1;}100%{opacity:0;transform:translateX(230%) skewX(-18deg);}}
        @keyframes streakB{0%{opacity:0;transform:translateX(-120%) skewX(-14deg);}15%{opacity:.5;}85%{opacity:.5;}100%{opacity:0;transform:translateX(250%) skewX(-14deg);}}
        @keyframes lineReveal{from{clip-path:inset(0 0 105% 0);transform:translateY(14px);opacity:0;}to{clip-path:inset(0 0 -25% 0);transform:none;opacity:1;}}
        @keyframes scaleInX{from{opacity:0;transform:scaleX(0)}to{opacity:1;transform:scaleX(1)}}
        * { box-sizing: border-box; }

        /* ══ کارتِ شبکه‌ای — هم‌شکلِ کارتِ مربی (app/coaches) ══
           همان شبکه‌ی ۵/۳/۲ ستونی، همان گردی و سطح و حرکتِ hover */
        .sel-g5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
        @media (max-width: 1100px) { .sel-g5 { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
        @media (max-width: 700px)  { .sel-g5 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } }
        .scard {
          height: 100%; display: flex; flex-direction: column; overflow: hidden;
          border-radius: 12px; background: rgba(255,255,255,0.78);
          border: 1px solid rgba(0,0,0,0.08);
          box-shadow: 0 1px 3px rgba(0,0,0,0.06), 0 8px 22px rgba(0,0,0,0.04);
          transition: transform .28s cubic-bezier(.4,0,.2,1), box-shadow .28s, border-color .28s;
        }
        .scard:hover {
          transform: translateY(-5px); border-color: rgba(199,166,106,0.38);
          box-shadow: 0 0 0 3px rgba(199,166,106,0.08), 0 16px 40px rgba(28,28,26,0.12), 0 6px 16px rgba(0,0,0,0.06);
        }
        .scard-cover { position: relative; flex-shrink: 0; padding-top: 46%; overflow: hidden; background: #14110c; }
        .scard-img, .sel-list-img .scard-img {
          position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
          transition: transform .5s cubic-bezier(.4,0,.2,1);
        }
        .scard:hover .scard-img, .sel-list-card:hover .scard-img { transform: scale(1.05); }
        .scard-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.40) 100%); }
        /* روی پوسترِ پیش‌فرض: پرده‌ی گرم‌تر و تیره‌تر تا نشانِ سفید خوانا بماند */
        .scard-shade--poster {
          background:
            radial-gradient(ellipse 60% 90% at 0% 0%, rgba(199,166,106,0.22), transparent 62%),
            linear-gradient(180deg, rgba(12,10,7,0.30) 0%, rgba(12,10,7,0.62) 100%);
        }
        .scard-mark { position: absolute; top: 8px; inset-inline-end: 12px; height: 22%; width: auto; opacity: .92; }
        /* قابِ نمای فهرستی بلند و باریک است؛ ۲۲٪ِ ارتفاعش نشان را درشت می‌کرد */
        .sel-list-img .scard-mark { top: 8px; inset-inline-end: 8px; height: auto; width: 34%; max-width: 64px; }
        .scard-line { position: absolute; bottom: 0; inset-inline: 0; height: 2px; background: linear-gradient(90deg, transparent, #C7A66A, transparent); opacity: .7; }
        .scard-elite {
          position: absolute; top: 8px; inset-inline-start: 8px; z-index: 1;
          display: flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 20px;
          background: rgba(199,166,106,0.94); color: #3a2800; font-size: 11px; font-weight: 800;
        }
        .scard-avatar { position: relative; display: flex; justify-content: center; margin-top: -26%; }
        .scard-avatar .slogo { transition: transform .35s cubic-bezier(.4,0,.2,1); }
        .scard:hover .scard-avatar .slogo { transform: scale(1.04); }
        .scard-body { flex: 1; display: flex; flex-direction: column; align-items: center; text-align: center; padding: 12px 12px 16px; }
        .scard-name {
          display: flex; align-items: center; justify-content: center; gap: 4px; margin: 0 0 4px; max-width: 100%; overflow-wrap: anywhere;
          font-size: 16px; font-weight: 800; line-height: 1.25; color: ${TEXT};
        }
        .scard-tag {
          margin: 0 0 8px; min-height: 2.7em; font-size: 12.5px; line-height: 1.35; color: ${TEXT_SEC};
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        }
        .scard-meta { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; max-width: 100%; margin-bottom: 12px; font-size: 12px; color: ${TEXT_SEC}; }
        .scard-dot { color: rgba(28,28,26,0.32); }
        .scard-fill { flex: 1; }
        .scard-actions { align-self: stretch; display: flex; gap: 6px; }
        .scard-btn {
          flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px;
          padding: 8px 12px; border-radius: 10px; text-decoration: none;
          font-size: 13px; font-weight: 700; color: ${GOLD_D};
          background: rgba(199,166,106,0.12); border: 1px solid rgba(199,166,106,0.34);
          transition: transform .3s cubic-bezier(.22,1,.36,1), background .3s, box-shadow .3s;
        }
        .scard-btn:hover { transform: translateY(-2px); background: rgba(199,166,106,0.20); box-shadow: 0 6px 16px rgba(199,166,106,0.24); }
        .scard-call {
          flex: 0 0 auto; width: 40px; display: flex; align-items: center; justify-content: center;
          border-radius: 10px; color: ${TEXT}; background: rgba(28,28,26,0.04); border: 1px solid rgba(28,28,26,0.12);
          transition: background .2s, border-color .2s;
        }
        .scard-call:hover { background: rgba(14,122,56,0.08); border-color: rgba(14,122,56,0.35); color: ${PIN_GREEN}; }
        .scard-btn:focus-visible, .scard-call:focus-visible { outline: 2px solid ${GOLD_D}; outline-offset: 2px; }
        @media (max-width: 700px) {
          .scard-body { padding: 8px 8px 12px; }
          .scard-name { font-size: 14px; }
          .scard-tag { font-size: 12px; }
          .scard-btn { font-size: 12px; gap: 4px; padding: 8px 4px; }
          .scard-btn svg { display: none; }
          .scard-call { width: 36px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .scard, .scard-img, .scard-btn, .scard-avatar .slogo { transition: none; }
          .scard:hover, .scard:hover .scard-img, .scard:hover .scard-avatar .slogo { transform: none; }
        }
        /* شبکه و ابعادِ کارت: استانداردِ مشترکِ lc-* در globals.css (با باشگاه‌ها یکی) */
        .sel-list { display: flex; flex-direction: column; gap: 14px; }
        .s-chip { transition: all 0.18s; }
        .s-chip:hover { opacity: 0.85; }
        /* حالت فوکوس از سیستم مشترک .input می‌آید */
        @media(max-width:640px){
          /* لیست موبایل: افقی و جمع‌وجور مثل باشگاه‌ها (نه ستونی) */
          .sel-list-actions { display: none !important; }
          .sel-list-brands { display: none !important; }
          .sel-list-desc { display: none !important; }
        }
        .filt-scroll { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
        .filt-scroll::-webkit-scrollbar { display: none; }
        /* موبایل: حذف لیبل دراپ‌داون‌ها و جمع‌تر شدن باکس */
        @media(max-width:640px){
          .dd-label { display: none !important; }
          .dd-btn { min-width: 0 !important; padding: 9px 11px !important; }
          .sel-hide-mob { display: none !important; }
        }
        /* more-filters drawer / sheet */
        @keyframes ovIn { from{opacity:0} to{opacity:1} }
        @keyframes drwX { from{transform:translateX(-100%)} to{transform:none} }
        @keyframes drwY { from{transform:translateY(100%)} to{transform:none} }
        .sel-drawer {
          position: absolute; z-index: 1; top: 0; bottom: 0; left: 0;
          width: min(420px, 92vw); display: flex; flex-direction: column;
          background: #FBFAF8; border-radius: 0 22px 22px 0;
          box-shadow: 0 0 60px rgba(20,18,14,0.28);
          animation: drwX .28s cubic-bezier(.22,1,.36,1);
        }
        @media(max-width:640px){
          .sel-drawer { top: auto; left: 0; right: 0; width: auto; max-height: 86vh;
            border-radius: 22px 22px 0 0; animation: drwY .3s cubic-bezier(.22,1,.36,1); }
        }
      `}</style>

      {/* رنگ پایه داخل lq-stage است؛ پس‌زمینه‌ی مات خود عنصر
          لکه‌های پشت شیشه را می‌پوشاند. */}
      <div className="lq-stage" style={{ minHeight: '100vh', direction: 'rtl', fontFamily: 'Vazirmatn,Tahoma,sans-serif', color: TEXT }}>

        <h1 className="sr-only">فروشگاه‌های تجهیزات بیلیارد</h1>

        {/* ─────── BODY ─────── */}
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 clamp(16px,3vw,32px) 64px' }}>

          {/* ─── STICKY: search + filter, stacked under the navbar ─── */}
          <div style={{ position: 'sticky', top: 'var(--nav-offset)', zIndex: 50, background: 'rgba(250,249,246,0.72)', backdropFilter: 'blur(24px) saturate(1.6)', WebkitBackdropFilter: 'blur(24px) saturate(1.6)', paddingTop: 14, paddingBottom: 12, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <ListSearch value={search} onChange={setSearch} placeholder="جست‌وجوی فروشگاه، برند یا شهر" />

            {/* filter box */}
            <div className="sel-filterbar" style={{ background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(28px) saturate(190%)', WebkitBackdropFilter: 'blur(28px) saturate(190%)', border: '1px solid rgba(255,255,255,0.8)', borderRadius: 16, boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.95), 0 8px 26px rgba(28,28,26,0.08)', padding: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>

            {/* ۱ دسته‌بندی — روی موبایل حذف */}
            <span className="sel-hide-mob" style={{ display: 'contents' }}>
              <Dropdown label="دسته‌بندی:" options={CATEGORY_OPTIONS} value={category} onChange={setCategory} minWidth={150} />
            </span>
            {/* ۲ مرتب‌سازی (بهترین امتیاز) — روی موبایل حذف */}
            <span className="sel-hide-mob" style={{ display: 'contents' }}>
              <Dropdown label="نمایش بر اساس:" options={SORT_OPTIONS} value={sort} onChange={v => setSort(v as SortKey)} minWidth={160} />
            </span>
            {/* ۳ وضعیت (همه فروشگاه‌ها) */}
            <Dropdown label="وضعیت:" options={STATUS_OPTIONS} value={status} onChange={setStatus} minWidth={140} />

            {/* ۴ نزدیک من */}
            <button onClick={getLocation} title={locError ? 'دسترسی به موقعیت رد شد' : 'نزدیک‌ترین فروشگاه‌ها'} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 12, cursor: 'pointer', fontFamily: 'Vazirmatn,Tahoma,sans-serif', fontSize: 12.5, fontWeight: 700,
              border: nearMe ? `1.5px solid ${GOLD}` : locError ? '1px solid rgba(239,68,68,0.4)' : '1px solid rgba(28,28,26,0.1)',
              background: nearMe ? 'rgba(199,166,106,0.14)' : 'rgba(255,255,255,0.7)', color: nearMe ? GOLD_D : locError ? '#ef4444' : TEXT_SEC, transition: 'all .2s',
            }}>
              {locLoading
                ? <span style={{ width: 14, height: 14, border: '2px solid rgba(199,166,106,0.3)', borderTop: `2px solid ${GOLD}`, borderRadius: '50%', display: 'inline-block', animation: 'spin .8s linear infinite' }} />
                : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>}
              نزدیک من
            </button>

            {/* ۵ نمای لیست / معمولی — کنار نزدیک من */}
            <div style={{ display: 'flex', gap: 4 }}>
              {([['grid', <svg key="g" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>], ['list', <svg key="l" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.5" fill="currentColor" stroke="none"/></svg>]] as const).map(([v, icon]) => (
                <button key={v} onClick={() => setView(v as 'grid'|'list')} aria-label={v === 'grid' ? 'نمای شبکه‌ای' : 'نمای لیستی'} style={{
                  width: 36, height: 36, borderRadius: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all .2s',
                  border: `1px solid ${view === v ? 'rgba(199,166,106,0.4)' : 'rgba(28,28,26,0.1)'}`,
                  background: view === v ? 'rgba(199,166,106,0.12)' : '#fff', color: view === v ? GOLD_D : TEXT_MUT,
                }}>{icon}</button>
              ))}
            </div>
            </div>
          </div>

          {/* ─── GRID / LIST (like clubs page) ─── */}
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 0', color: TEXT_MUT }}>
              <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: '0 auto 16px', display: 'block', opacity: 0.4 }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <p style={{ fontSize: 17, fontWeight: 700, color: TEXT_SEC }}>{loadFailed ? 'فهرست بارگذاری نشد' : 'فروشگاهی یافت نشد'}</p>
              <p style={{ fontSize: 14 }}>{loadFailed ? 'اتصال اینترنت را بررسی کنید و صفحه را دوباره باز کنید' : 'فیلترها را تغییر دهید یا جستجو را پاک کنید'}</p>
            </div>
          ) : view === 'grid' ? (
            <div className="sel-g5" style={{ marginBottom: 56 }}>
              {filtered.map((s, i) => (
                <div key={s.id} style={{ animation: `fadeUp ${0.3 + i * 0.05}s ease both` }}>
                  <SellerCard seller={s} view="grid" eager={i < 2} />
                </div>
              ))}
            </div>
          ) : (
            <div className="list-2col" style={{ marginBottom: 56 }}>
              {filtered.map((s, i) => (
                <div key={s.id} style={{ animation: `fadeUp ${0.28 + i * 0.04}s ease both` }}>
                  <SellerCard seller={s} view="list" eager={i < 2} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
