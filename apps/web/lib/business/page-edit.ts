/* ─────────────────────────────────────────────────────────────
   ویرایشِ صفحه‌ی بی‌صاحب توسطِ مدیر (دی ۱۴۰۵، خواستِ مالک) — نگاشتِ خالص.

   مدیر صفحه‌ی کسب‌وکاری را که هنوز صاحبش نیامده می‌سازد (lib/business/claim)؛
   تا امروز فقط نام، شهر، آدرس و تلفن داشت و صفحه خالی و بی‌عکس می‌ماند. حالا
   مدیر از گزارشِ کسب‌وکارها عکس، کاور، گالری، توضیح، تلفن، آدرس و موقعیت را
   هم می‌گذارد تا صفحه پیش از آمدنِ صاحبش قابلِ دیدن باشد.

   شکلِ داده‌ی هر نوع فرق دارد (ستون‌های clubs، jsonbِ profiles با نام‌های
   مختلف)؛ این فایل یک فرمِ مشترک می‌دهد و نگاشتش به هر نوع. خالص است — هم
   مسیرِ سرور و هم دیالوگ و هم آزمون (scripts/test-claimable-edit.mjs) می‌خوانندش.

   «جایگاهِ اول» قاعده است: فرم فقط بنرِ اول و تلفنِ اولِ فروشگاه را می‌گرداند و
   بقیه‌ی آرایه دست نمی‌خورد.
   ───────────────────────────────────────────────────────────── */

import type { BusinessKind } from './completeness'

export interface PageEdit {
  photo: string
  cover: string
  gallery: string[]
  description: string
  phone: string
  address: string
  /** null یعنی «هنوز روی نقشه نیست» */
  latitude: number | null
  longitude: number | null
}

export const GALLERY_MAX = 8
export const DESCRIPTION_MAX = 2000

export interface EditSupport {
  photo: string; cover: string | null; gallery: string; description: string
  phone: boolean; address: boolean; map: boolean
}

/** کدام فیلد برای کدام نوع هست، با برچسبِ فارسیِ همان نوع */
export const EDIT_SUPPORT: Record<BusinessKind, EditSupport> = {
  club: {
    photo: 'لوگوی باشگاه', cover: null,
    gallery: 'عکس‌های باشگاه — چند عکسِ اول بالای صفحه هم نشان داده می‌شوند',
    description: 'درباره‌ی باشگاه', phone: true, address: true, map: true,
  },
  seller: {
    photo: 'لوگوی فروشگاه', cover: 'بنر بالای صفحه', gallery: 'گالری فروشگاه',
    description: 'درباره‌ی فروشگاه', phone: true, address: true, map: true,
  },
  coach: {
    photo: 'عکس مربی', cover: 'عکس کاور', gallery: 'گالری',
    description: 'معرفی مربی', phone: true, address: false, map: false,
  },
  referee: {
    photo: 'عکس داور', cover: 'عکس کاور', gallery: 'گالری',
    description: 'معرفی داور', phone: true, address: false, map: false,
  },
  player: {
    photo: 'عکس بازیکن', cover: 'تصویر پس‌زمینه', gallery: 'گالری',
    description: 'معرفی بازیکن', phone: false, address: false, map: false,
  },
}

type Row = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const urls = (v: unknown) => list(v).map(x => (typeof x === 'string' ? x.trim() : str((x as { url?: unknown } | null)?.url))).filter(Boolean)
const coord = (v: unknown): number | null => {
  if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return null
  const n = Number(v)
  return Number.isFinite(n) && n !== 0 ? n : null
}

/** ردیفِ دیتابیس ⟵ فرم. برای باشگاه ردیفِ clubs، برای بقیه `data`ِ ردیفِ profiles */
export function editableOf(kind: BusinessKind, row: Row): PageEdit {
  const base: PageEdit = { photo: '', cover: '', gallery: [], description: '', phone: '', address: '', latitude: null, longitude: null }
  if (kind === 'club') {
    const lat = coord(row.latitude), lng = coord(row.longitude)
    return {
      ...base, photo: str(row.logo), gallery: urls(row.images), description: str(row.description),
      phone: str(row.phone), address: str(row.address),
      latitude: lat !== null && lng !== null ? lat : null, longitude: lat !== null && lng !== null ? lng : null,
    }
  }
  if (kind === 'seller') {
    const lat = coord(row.latitude), lng = coord(row.longitude)
    return {
      ...base, photo: str(row.logo), cover: urls(row.banners)[0] ?? '', gallery: urls(row.gallery),
      description: str(row.desc), phone: str(row.contactPhone) || (urls(row.phones)[0] ?? ''), address: str(row.address),
      latitude: lat !== null && lng !== null ? lat : null, longitude: lat !== null && lng !== null ? lng : null,
    }
  }
  if (kind === 'player') {
    return { ...base, photo: str(row.photo), cover: str(row.scene), gallery: urls(row.gallery), description: str(row.intro) }
  }
  return {
    ...base, photo: str(row.photo), cover: str(row.coverImage), gallery: urls(row.gallery),
    description: str(row.fullBio) || str(row.shortBio), phone: str(row.phone),
  }
}

/** همه‌ی نشانی‌های تصویرِ فعلی — سرور فقط همین‌ها یا فایلِ تازه‌ی Storage را می‌پذیرد */
export const imageUrlsOf = (e: PageEdit) => [e.photo, e.cover, ...e.gallery].filter(Boolean)

/** خلاصه‌ی کوتاه برای کارتِ فهرست: پاراگرافِ اول، حداکثر ۱۶۰ نویسه */
export function shortOf(text: string): string {
  const first = text.trim().split(/\n{2,}/)[0]?.replace(/\s+/g, ' ').trim() ?? ''
  const chars = [...first]
  return chars.length > 160 ? `${chars.slice(0, 157).join('').trim()}…` : first
}

/** فرم ⟵ ستون‌های باشگاه. مختصاتِ صفر یعنی «روی نقشه نیست» (همان قاعده‌ی createClaimablePage) */
export function clubPatchOf(e: PageEdit): Row {
  const has = e.latitude !== null && e.longitude !== null
  return {
    logo: e.photo || null, images: e.gallery, description: e.description,
    phone: e.phone || null, address: e.address,
    latitude: has ? e.latitude : 0, longitude: has ? e.longitude : 0,
  }
}

/** فرم ⟵ dataِ تازه‌ی پروفایل؛ چیزی که فرم نمی‌گرداند دست نمی‌خورد.
 *  شناسه و توضیحِ عکس‌های گالری که مانده‌اند حفظ می‌شود. */
export function profileDataOf(kind: Exclude<BusinessKind, 'club'>, prev: Row, e: PageEdit, mkId: () => string): Row {
  const old = new Map(list(prev.gallery).flatMap(x => {
    const u = str((x as { url?: unknown } | null)?.url)
    return u ? [[u, x as Row] as const] : []
  }))
  const gallery = e.gallery.map(u => old.get(u) ?? { id: mkId(), url: u, caption: '' })
  if (kind === 'seller') {
    const restBanners = urls(prev.banners).slice(1)
    const restPhones = list(prev.phones).filter((p): p is string => typeof p === 'string' && p.trim() !== '').slice(1)
    return {
      ...prev, logo: e.photo, banners: [e.cover, ...restBanners].filter(Boolean).slice(0, 3), gallery,
      desc: e.description, contactPhone: e.phone, phones: [e.phone, ...restPhones].filter(Boolean),
      address: e.address,
      latitude: e.latitude !== null && e.longitude !== null ? String(e.latitude) : '',
      longitude: e.latitude !== null && e.longitude !== null ? String(e.longitude) : '',
    }
  }
  if (kind === 'player') return { ...prev, photo: e.photo, scene: e.cover, gallery, intro: e.description }
  return {
    ...prev, photo: e.photo, coverImage: e.cover, gallery,
    fullBio: e.description, shortBio: shortOf(e.description), phone: e.phone,
  }
}
