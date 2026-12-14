/* شکلِ کاملِ دادهٔ پروفایل و نامکِ تازه — مشترکِ «محتوای نمایشی» و «صفحه‌ی ساخته‌ی مدیر»
   (آذرِ ۱۴۰۵ از app/api/admin/demo-profiles/route.ts به این‌جا آمد؛ فایلِ route فقط
   export‌های خاصِ Next را می‌پذیرد). */
import type { ProfileKind } from './server'

/* نامک از نام ساخته می‌شود؛ حروف فارسی در URL مشکلی ندارند ولی
   خوانا نیستند، پس اگر لاتین نبود از شمارنده استفاده می‌شود. */
export function makeSlug(raw: string, kind: string): string {
  const s = String(raw ?? '').trim().toLowerCase()
    .replace(/[^a-z0-9؀-ۿ\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48)
  const rand = Math.random().toString(36).slice(2, 7)
  return s ? `${s}-${rand}` : `${kind}-${rand}`
}

/* ── پرکردن فیلدهای اجباری هر نوع ──

   هر صفحه‌ی عمومی رکورد را با تابع نگاشت خودش به کارت تبدیل می‌کند و
   آن توابع روی فیلدهایشان مستقیم متد صدا می‌زنند: `p.ranking.replace`,
   `p.products.length`, `p.phones.filter`… اگر فیلدی نباشد، همان‌جا
   خطا می‌دهد و کل فهرست خالی می‌ماند — بی‌سروصدا، چون در `.catch`
   بلعیده می‌شود.

   این‌جا شکل کامل ساخته می‌شود تا هر ردیف نمایشی، از هر مسیری که
   ساخته شود، حتما روی صفحه بنشیند. نام نمایشی هم برای هر نوع در
   فیلد درستش تکرار می‌شود (فروشگاه `title` می‌خواهد، بقیه `name`). */
export function withDefaults(kind: ProfileKind, d: Record<string, unknown>): Record<string, unknown> {
  const s = (v: unknown, fb = '') => (typeof v === 'string' && v.trim() ? v : fb)
  const arr = (v: unknown) => (Array.isArray(v) ? v : [])
  const name = s(d.name) || `${s(d.firstNameFa)} ${s(d.lastNameFa)}`.trim() || 'بدون نام'
  const city = s(d.city, '—')
  const intro = s(d.shortBio) || s(d.intro) || s(d.description)
  const photo = s(d.photo) || s(d.logo) || s(d.image)

  const common = {
    ...d, name, city,
    province: s(d.province), photo,
    shortBio: intro, fullBio: s(d.fullBio, intro), description: intro, intro,
    phone: s(d.phone), whatsapp: s(d.whatsapp),
    instagram: s(d.instagram), telegram: s(d.telegram),
    gallery: arr(d.gallery), videos: arr(d.videos),
    status: 'approved', verified: false,
    submittedAt: s(d.submittedAt, new Date().toISOString()),
  }

  switch (kind) {
    case 'coach':
    case 'referee':
      return {
        ...common,
        firstNameFa: s(d.firstNameFa, name), lastNameFa: s(d.lastNameFa),
        firstNameEn: s(d.firstNameEn), lastNameEn: s(d.lastNameEn),
        disciplines: arr(d.disciplines).length ? arr(d.disciplines) : ['snooker'],
        grades: arr(d.grades), certificate: null, coverImage: s(d.coverImage),
        freeCoach: kind === 'coach',
      }

    case 'seller':
      /* کارت فروشگاه نام را از `title` می‌خواند، نه `name` */
      return {
        ...common, title: s(d.title, name),
        desc: intro, contactPhone: s(d.contactPhone) || s(d.phone),
        phones: arr(d.phones), brands: arr(d.brands),
        /* ⚠️ `storyImage: … || photo` این‌جا بود و همان باگ را می‌ساخت:
           عکس پروفایل نمونه خودبه‌خود «استوری» می‌شد. استوری فقط از
           `/api/sellers/<ownerId>/stories` می‌آید و انقضا دارد. */
      }

    case 'manufacturer':
      return {
        ...common,
        sinceYear: s(d.sinceYear, '۱۴۰۴'),
        products: arr(d.products), specialties: arr(d.specialties),
        bannerImage: s(d.bannerImage) || photo,
        tagline: s(d.tagline, intro),
      }

    case 'technician':
      return {
        ...common,
        title: s(d.title, 'خدمات فنی بیلیارد'),
        coverage: arr(d.coverage).length ? arr(d.coverage) : [city].filter(x => x !== '—'),
        about: arr(d.about).length ? arr(d.about) : [intro].filter(Boolean),
        services: arr(d.services), projects: arr(d.projects), albums: arr(d.albums),
        club: s(d.club),
      }

    case 'player':
      return {
        ...common,
        nameEn: s(d.nameEn, 'PLAYER'),
        discipline: s(d.discipline, 'snooker'),
        disciplines: arr(d.disciplines),
        country: s(d.country, 'ایران'),
        /* رشته است، نه عدد — نگاشت روی آن `replace` صدا می‌زند */
        ranking: s(d.ranking),
        national: d.national === true, youth: d.youth === true,
        gender: d.gender === 'f' ? 'f' : 'm',
        clubName: s(d.clubName), tone: s(d.tone, 'felt'),
        /* ⚠️ پیش‌تر عکس پروفایل جای صحنه هم می‌نشست، چون بازیکن
           فیلد عکس نداشت. حالا دارد، و همان عکس دیگر نباید تمام‌عرض
           پشت نوار بالا کشیده شود. */
        photo,
        scene: s(d.scene),
        bio: arr(d.bio).length ? arr(d.bio) : [intro].filter(Boolean),
        careerStart: s(d.careerStart, '—'),
        highlights: arr(d.highlights), tournaments: arr(d.tournaments),
        albums: arr(d.albums), tags: arr(d.tags),
      }

    default:
      return common
  }
}
