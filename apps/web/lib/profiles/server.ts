/* ─────────────────────────────────────────────────────────────
   پروفایل‌های نقش‌ها روی سرور (جدول profiles).

   بدنه‌ی پروفایل jsonb است تا فرم‌های موجود همان شکل داده‌ی خودشان
   را بفرستند. تنها کار اضافه‌ی این لایه، بیرون‌کشیدن عکس‌هاست:
   فرم‌ها عکس را به‌صورت data:URL می‌سازند و اگر همان را در jsonb
   بگذاریم، هر پروفایل چند مگابایت می‌شود. این‌جا هر data:URL یک‌بار
   به Storage آپلود و با نشانی عمومی‌اش جایگزین می‌شود.
   ───────────────────────────────────────────────────────────── */

import { cleanAlbums, ALBUM_NAME_MAX, NAMED_ALBUM_KINDS } from './albums'
import { getSupabaseServer } from '../supabase-server'
import { cache } from 'react'
import { autoSlug, AUTO_SLUG_PREFIX } from '../slug'
import { coachCredentialChanged, formatValidUntil, parseValidUntil } from '../coach/credential'
import { cleanOfferings, cleanPackages } from '../coach/offerings'
import { cleanExtraCities } from '../coach/cities'
import { PRIVATE_BUCKET, SUPABASE_URL } from '../supabase-config'
import { PROFILE_DOC_PREFIX, profileDocDir, isOwnProfileDocPath, isOwnPublicUrl } from '../roles/doc-ref'

export type ProfileKind = 'seller' | 'manufacturer' | 'coach' | 'referee' | 'technician' | 'player'
export const PROFILE_KINDS: ProfileKind[] = ['seller', 'manufacturer', 'coach', 'referee', 'technician', 'player']

/* ── کدام نقش برای انتشار منتظر ادمین می‌ماند ──
   سیاست: بازیکن تا تأیید ادمین منتشر نمی‌شود؛ بقیه (از جمله داور) همان
   لحظه‌ی ثبت روی سایت می‌نشینند. مدرکِ داور اختیاری است و اگر باشد،
   مثلِ مربی در صفِ تیک آبی می‌رود، نه صفِ انتشار.

   ⚠️ تا امروز پیش‌فرض *ستون دیتابیس* روی 'approved' بود و هیچ‌کس
   این را صریح نمی‌نوشت، یعنی داور و بازیکن هم بی‌هیچ بررسی‌ای
   منتشر می‌شدند — درست برعکس چیزی که باید.

   تیک آبی از این جدا است و برای *همه‌ی* نقش‌ها تصمیم ادمین می‌ماند
   (ستون `verified`، صفحه‌ی /admin/verified). */
export const NEEDS_REVIEW_TO_PUBLISH: ProfileKind[] = ['player']

export const initialStatus = (kind: ProfileKind): 'pending' | 'approved' =>
  NEEDS_REVIEW_TO_PUBLISH.includes(kind) ? 'pending' : 'approved'

/** نقشی که پروفایلش بی‌بررسیِ ادمین منتشر می‌شود (همه جز بازیکن) — درخواستِ نقشش هم صف ندارد */
export const publishesWithoutReview = (role: string): boolean =>
  (PROFILE_KINDS as string[]).includes(role) && !(NEEDS_REVIEW_TO_PUBLISH as string[]).includes(role)

const BUCKET = 'club-media'
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export interface ProfileRow {
  id: string
  kind: ProfileKind
  slug: string
  ownerId: string
  data: Record<string, unknown>
  status: 'approved' | 'pending' | 'rejected'
  verified: boolean
  licenseNumber: string | null
  licenseUrl: string | null
  licenseVerified: boolean
  licenseNote: string | null
  createdAt: string
  updatedAt: string
  /* ⚠️ این دو ستون‌های تجمیعی امتیازند (مهاجرت ۰۸۹) و تریگر نگهشان
     می‌دارد. یک‌بار همین‌جا جا افتادند: ستون در دیتابیس بود، صفحه هم
     می‌خواندش، ولی این نگاشت فقط فیلدهای شناخته‌شده را کپی می‌کرد و
     امتیاز بی‌صدا حذف می‌شد — کارت هیچ‌وقت عددی نشان نمی‌داد و tsc هم
     چیزی نمی‌گفت، چون شکل با `as` ادعا می‌شود نه اعتبارسنجی. */
  ratingAvg: number
  ratingCount: number
  /* مبلغ و مدت جلسه‌ی خصوصی (مهاجرت ۰۹۱) */
  sessionPrice: number
  sessionMin: number
  /* ردیفِ نمایشی که ادمین ساخته — نامِ مالک (خودِ ادمین) هیچ‌جا نشان داده نمی‌شود */
  isDemo: boolean
  /* صفحه‌ی کسب‌وکارِ واقعی که مدیر ساخته و هنوز صاحب ندارد (مهاجرتِ ۱۲۲) */
  claimable: boolean
}

/* ستون‌های دیتابیس snake_case‌اند؛ بقیه‌ی برنامه camelCase */
type DbRow = {
  id: string; kind: ProfileKind; slug: string; owner_id: string
  data: Record<string, unknown> | null
  status: ProfileRow['status']; verified: boolean
  license_number: string | null; license_url: string | null
  license_verified: boolean; license_note: string | null
  created_at: string; updated_at: string
  rating_avg?: number | string | null; rating_count?: number | null
  session_price?: number | null; session_min?: number | null
  is_demo?: boolean | null
  claimable?: boolean | null
}

export function toProfile(r: DbRow): ProfileRow {
  return {
    id: r.id, kind: r.kind, slug: r.slug, ownerId: r.owner_id,
    data: r.data ?? {},
    status: r.status, verified: r.verified,
    licenseNumber: r.license_number, licenseUrl: r.license_url,
    licenseVerified: r.license_verified, licenseNote: r.license_note,
    createdAt: r.created_at, updatedAt: r.updated_at,
    /* numeric در PostgREST رشته می‌آید */
    ratingAvg: Number(r.rating_avg ?? 0),
    ratingCount: Number(r.rating_count ?? 0),
    sessionPrice: Number(r.session_price ?? 0),
    sessionMin: Number(r.session_min ?? 60),
    isDemo: r.is_demo === true,
    claimable: r.claimable === true,
  }
}

/* ── آپلود عکس‌های data:URL ─────────────────────────────────── */

const DATA_URL = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
  'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
}

let uploadSeq = 0

/* امضای بایتی قالب‌های مجاز. اعلام نوع در خود data:URL حرف کاربر است
   و قابل جعل؛ این‌جا خود بایت‌ها سنجیده می‌شوند. */
function sniff(b: Buffer): string | null {
  if (b.length < 12) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.subarray(0, 3).toString('latin1') === 'GIF') return 'image/gif'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  /* AVIF/HEIF: جعبه‌ی ftyp با برند avif */
  if (b.subarray(4, 8).toString('latin1') === 'ftyp' && b.subarray(8, 12).toString('latin1').startsWith('avi')) return 'image/avif'
  return null
}

async function uploadDataUrl(value: string, prefix: string): Promise<string> {
  const m = DATA_URL.exec(value)
  if (!m) return value
  const bytes = Buffer.from(m[2]!, 'base64')
  if (bytes.byteLength > MAX_IMAGE_BYTES) return ''   // عکس بیش‌ازحد بزرگ کنار گذاشته می‌شود

  /* نوع واقعی از روی بایت‌ها، نه از روی برچسب data:URL.
     الگوی قبلی هر image/* را می‌پذیرفت — از جمله image/svg+xml — و آن را
     با همان contentType در باکت عمومی می‌گذاشت؛ یعنی هر کسی می‌توانست
     یک SVG حاوی اسکریپت را به‌عنوان «عکس پروفایل» بالا بدهد. */
  const mime = sniff(bytes)
  if (!mime || !EXT[mime]) return ''

  const path = `${prefix}/${Date.now()}-${uploadSeq++}.${EXT[mime]}`
  const { error } = await getSupabaseServer().storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: false, cacheControl: '31536000' })
  if (error) {
    console.error('[profiles] image upload failed:', error.message)
    return ''
  }

  const { data } = getSupabaseServer().storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

const PDF_DATA_URL = /^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/i
export const MAX_DOC_BYTES = 8 * 1024 * 1024

/** مدرکی که پیش‌تر درست ذخیره شده — نه تکه‌ی بریده‌ی data:URLِ پیش از آذرِ ۱۴۰۵ */
const isStoredLicense = (v: unknown): v is string =>
  typeof v === 'string' && (/^https:\/\//.test(v) || v.startsWith(PROFILE_DOC_PREFIX))

/* ── مدرکِ پروانه/کارت (ستونِ license_url) ──
   ⚠️ تا آذرِ ۱۴۰۵ مسیرِ ذخیره این مقدار را به ۶۰۰ نویسه می‌برید و data:URLِ
   مدرکِ مربی همان‌طور بریده در ستون می‌نشست: ادمین در صفِ تیک آبی عکسِ
   شکسته می‌دید.

   حالا:
   - عکس مثلِ عکس‌های داخلِ data به باکتِ عمومی می‌رود (همان رفتارِ قبلی)؛
   - PDF به باکتِ *خصوصی*، زیرِ `documents/profiles/<kind>/<owner>/` — کارتِ
     مربیگری نام و کدِ ملی دارد؛ ادمین با لینکِ امضاشده‌ی کوتاه‌عمر می‌بیندش؛
   - نشانیِ غیرِ data فقط اگر Storageِ خودمان یا پوشه‌ی خودِ همین پروفایل
     باشد — ادمین رویش کلیک می‌کند؛
   - data:URLِ ناآشنا null می‌شود، نه تکه‌ای از آن.
   `{ ok: false }` یعنی آپلود نشد: مدرکِ قبلی سرِ جایش می‌ماند، نه null. */
export type LicenseOffload = { ok: true; value: string | null } | { ok: false }

/** مدرک آپلود نشد — مسیرِ ذخیره پیامِ قابلِ تکرار می‌دهد، نه «ذخیره شد» */
export class LicenseUploadError extends Error {
  constructor() { super('بارگذاری فایل مدرک انجام نشد؛ چند لحظه بعد دوباره ذخیره کنید') }
}


export async function offloadLicense(value: string, kind: string, ownerId: string): Promise<LicenseOffload> {
  const v = value.trim()
  if (!v) return { ok: true, value: null }
  if (v.startsWith('data:image/')) {
    const up = await uploadDataUrl(v, `profiles/${kind}/${ownerId}`)
    /* uploadDataUrl ورودیِ ناجور را دست‌نخورده برمی‌گرداند — آن data: نباید بنشیند */
    if (/^https:\/\//.test(up)) return { ok: true, value: up }
    return up === '' ? { ok: false } : { ok: true, value: null }
  }
  const pdf = PDF_DATA_URL.exec(v)
  if (pdf) {
    const bytes = Buffer.from(pdf[1]!, 'base64')
    if (bytes.byteLength > MAX_DOC_BYTES || bytes.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return { ok: true, value: null }
    }
    const path = `${profileDocDir(kind, ownerId)}${Date.now()}-${uploadSeq++}.pdf`
    const { error } = await getSupabaseServer().storage
      .from(PRIVATE_BUCKET).upload(path, bytes, { contentType: 'application/pdf', upsert: false })
    if (error) {
      console.error('[profiles] license pdf upload failed:', error.message)
      return { ok: false }
    }
    return { ok: true, value: path }
  }
  if (v.startsWith('data:')) return { ok: true, value: null }
  if (isOwnPublicUrl(v, `${SUPABASE_URL}/storage/v1/object/public/`)) return { ok: true, value: v }
  if (isOwnProfileDocPath(v, kind, ownerId)) return { ok: true, value: v }
  return { ok: true, value: null }
}

/** هر data:URL درون داده را (در هر عمقی) به Storage منتقل می‌کند */
export async function offloadImages(value: unknown, prefix: string): Promise<unknown> {
  if (typeof value === 'string') {
    return value.startsWith('data:image/') ? await uploadDataUrl(value, prefix) : value
  }
  if (Array.isArray(value)) {
    const out: unknown[] = []
    for (const item of value) {
      const v = await offloadImages(item, prefix)
      /* آپلود ناموفق ⇒ رشته‌ی خالی؛ در آرایه‌ی عکس‌ها جایی ندارد */
      if (v !== '') out.push(v)
    }
    return out
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = await offloadImages(v, prefix)
    }
    return out
  }
  return value
}

/* ── خواندن ──────────────────────────────────────────────────── */

const sb = () => getSupabaseServer()

/** جدول هنوز ساخته نشده ⇒ رفتار مثل «چیزی نیست»، نه خطا */
const missing = (msg?: string) => /does not exist|schema cache/i.test(msg ?? '')

export async function getProfileBySlug(kind: ProfileKind, slug: string): Promise<ProfileRow | null> {
  const { data, error } = await sb().from('profiles').select('*').eq('kind', kind).eq('slug', slug).maybeSingle()
  if (error || !data) return null
  return toProfile(data as DbRow)
}

/** پروفایل با نامک برای صفحه‌ی عمومی — **یک‌بار در هر درخواست** (`cache`ِ React).
 *  layoutِ سئو (lib/seo/profile-seo) و page (lib/profiles/public-detail) هر دو همین را
 *  می‌خوانند؛ پیش‌تر هر بازدید دو پرس‌وجوی جدا می‌زد (آذرِ ۱۴۰۵).
 *  ⚠️ برخلافِ getProfileBySlug خطای دیتابیس را پرتاب می‌کند: سئو «نمی‌دانیم» را با
 *  «نیست» یکی نمی‌کند — وگرنه یک کندیِ لحظه‌ای پروفایلِ واقعی را noindex می‌کرد. */
export const readProfileBySlug = cache(async (kind: ProfileKind, slug: string): Promise<ProfileRow | null> => {
  const { data, error } = await sb().from('profiles').select('*').eq('kind', kind).eq('slug', slug).maybeSingle()
  if (error) throw new Error(error.message)
  return data ? toProfile(data as DbRow) : null
})

export async function getProfileByOwner(kind: ProfileKind, ownerId: string): Promise<ProfileRow | null> {
  const { data, error } = await sb().from('profiles').select('*').eq('kind', kind).eq('owner_id', ownerId).maybeSingle()
  /* ⚠️ خطای دیتابیس *نباید* شبیهِ «ردیفی نیست» دیده شود: پنل‌های
     داشبورد روی همین تفاوت تصمیم می‌گیرند که رسانه‌ی موجود را نگه
     دارند یا خالی بنویسند، پس یک قطعیِ لحظه‌ای می‌توانست همه‌ی
     عکس‌های یک پروفایل را پاک کند. */
  if (error) {
    if (missing(error.message)) return null
    throw new Error(error.message)
  }
  if (!data) return null
  return toProfile(data as DbRow)
}

export async function listProfiles(
  kind: ProfileKind,
  /* `strict`: جدولِ ناپیدا هم خطاست، نه فهرستِ خالی. فهرستِ عمومی پاسخِ
     سرور را حقیقت می‌گیرد (حتی خالی)، پس بازخوانیِ کوتاهِ schema cacheِ
     PostgREST پس از یک مهاجرت نباید به‌شکلِ «هیچ مربی‌ای نیست» برسد. */
  opts: { status?: string; limit?: number; strict?: boolean } = {},
): Promise<ProfileRow[]> {
  let q = sb().from('profiles').select('*').eq('kind', kind)
    .order('updated_at', { ascending: false }).limit(Math.min(500, opts.limit ?? 200))
  if (opts.status) q = q.eq('status', opts.status)
  const { data, error } = await q
  if (error) {
    if (missing(error.message) && !opts.strict) return []
    throw new Error(error.message)
  }
  return (data as DbRow[] ?? []).map(toProfile)
}

/* ── نوشتن ───────────────────────────────────────────────────── */

export interface SaveInput {
  sessionPrice?: number
  sessionMin?: number
  kind: ProfileKind
  ownerId: string
  slug: string
  data: Record<string, unknown>
  licenseNumber?: string | null
  licenseUrl?: string | null
  /** ادمین می‌تواند وضعیت را عوض کند؛ صاحب پروفایل نه */
  status?: ProfileRow['status']
}

/* ── مرز اعتماد برای `data` ──
   هر دو مسیر نوشتن (ذخیره‌ی کاربر و ساخت پروفایل نمایشی) از این‌جا
   رد می‌شوند؛ وگرنه نصف مرز، مرز نیست. */
export function sanitizeProfileData(kind: ProfileKind, clean: Record<string, unknown>): void {
  /* «معتبر تا»ِ کارتِ مربیگری: فقط `YYYY/MM` شمسی؛ هر شکلِ دیگر حذف می‌شود
     (صفحه‌ی عمومی آن را به برچسبِ ماه تبدیل می‌کند — lib/coach/credential) */
  if (kind === 'coach' && 'credentialValidUntil' in clean) {
    const p = parseValidUntil(clean.credentialValidUntil)
    /* شکلِ یکدست (بی‌فاصله) — مقایسه‌ی «عوض شد؟» و تأییدِ ادمین روی همین رشته است */
    if (p) clean.credentialValidUntil = formatValidUntil(p.y, p.m)
    else delete clean.credentialValidUntil
  }
  /* انواعِ کلاس و بسته‌ها (فازِ ۲-۱) — شکلِ سخت‌گیرانه؛ عضوِ خراب حذف می‌شود (lib/coach/offerings) */
  if (kind === 'coach' && 'offerings' in clean) clean.offerings = cleanOfferings(clean.offerings)
  if (kind === 'coach' && 'packages' in clean) clean.packages = cleanPackages(clean.packages)
  /* شهرهای دیگرِ تدریس (آذرِ ۱۴۰۵) — شکلِ امن، بی‌تکرار و بی‌شهرِ اصلی */
  if (kind === 'coach' && 'extraCities' in clean) clean.extraCities = cleanExtraCities(clean.extraCities, typeof clean.city === 'string' ? clean.city : '')
  /* ⚠️ فقط مربی و داور: «آلبوم» در پروفایل بازیکن و خدمات فنی یک
     آرایه از *شیء* است (`{id, title, photos[]}`) و `cleanAlbums` —
     که هر عضو غیررشته را می‌اندازد — همه‌ی آلبوم‌ها و عکس‌هایشان را
     نابود می‌کرد. یک ذخیره‌ی معمولی داشبورد کافی بود. */
  if (NAMED_ALBUM_KINDS.includes(kind as (typeof NAMED_ALBUM_KINDS)[number]) && 'albums' in clean) {
    clean.albums = cleanAlbums(clean.albums)
  }
  /* عضو خراب گالری/ویدیو حذف می‌شود، نه اینکه رد شود: یک `null`
     داخل `gallery` همان صفحه‌ی سفید را می‌سازد که این پاک‌سازی قرار
     است جلویش را بگیرد. */
  for (const key of ['gallery', 'videos'] as const) {
    if (!Array.isArray(clean[key])) continue
    clean[key] = (clean[key] as unknown[])
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object' && !Array.isArray(m))
      .map(m => {
        const item = { ...m }
        const album = typeof item.album === 'string' ? item.album.trim().slice(0, ALBUM_NAME_MAX) : ''
        if (album) item.album = album
        else delete item.album
        return item
      })
  }
}

export async function saveProfile(input: SaveInput): Promise<ProfileRow> {
  const existing = await getProfileByOwner(input.kind, input.ownerId)

  /* ── نامک اختصاصی ──
     تا امروز نامک قفل بود («نشانی عمومی که یک‌بار منتشر شد باید
     بماند»)، ولی نتیجه‌اش این بود که فروشنده و مربی و داور تا ابد با
     نامک خودکار لحظه‌ی ثبت می‌ماندند — چیزی مثل `7` — در حالی که
     باشگاه از همان اول می‌توانست نشانی خوانا انتخاب کند.

     حالا تغییر ممکن است ولی فقط وقتی کاربر **صراحتا** نامک تازه‌ای
     بفرستد که با نامک فعلی فرق دارد. اگر فرم چیزی نفرستد یا همان
     قبلی را بفرستد، هیچ‌چیز عوض نمی‌شود — پس ذخیره‌های معمولی
     نشانی منتشرشده را جابه‌جا نمی‌کنند.

     یکتایی را ایندکس دیتابیس تضمین می‌کند؛ تصادم به‌صورت خطای
     «تکراری» بالا می‌آید و مسیر POST آن را ۴۰۹ می‌کند. */
  const wanted = String(input.slug ?? '').trim().toLowerCase()
  /* نامک اختیاری: نه فرم داد و نه ردیفی هست ⟵ خودکارِ یکتا (حرفِ نقش + زمان) */
  const slug = wanted && wanted !== existing?.slug ? wanted
    : (existing?.slug || input.slug || autoSlug(AUTO_SLUG_PREFIX[input.kind as keyof typeof AUTO_SLUG_PREFIX] ?? 's'))

  const offloaded = await offloadImages(input.data, `profiles/${input.kind}/${input.ownerId}`) as Record<string, unknown>

  /* ── فیلدهای ادمین از jsonb بیرون کشیده می‌شوند ──
     ⚠️ این ریشه‌ی یک دسته باگ بود. فرم کاربر «status: pending» و
     «verified: false» را داخل data می‌فرستاد، و reviewProfile — که
     تأیید و تیک ادمین را می‌نویسد — فقط *ستون‌ها* را عوض می‌کند.
     پس دو نسخه از یک حقیقت می‌ماند که هیچ‌وقت آشتی نمی‌کردند. روی
     سرور زنده این دیده شد:

       ستون   status=approved   verified=true
       jsonb  status=pending    verified=false

     هر صفحه‌ای که اشتباها jsonb را می‌خواند پروفایل تأییدشده را
     «در انتظار» نشان می‌داد؛ و هر بار که کاربر پروفایلش را ذخیره
     می‌کرد، نسخه‌ی jsonb دوباره pending می‌شد.

     تصمیم ادمین مال ستون است و بس. کاربر نباید بتواند وضعیت یا
     تیک خودش را بنویسد — حتی تصادفی. */
  const { status: _ignoredStatus, verified: _ignoredVerified, ...clean } = offloaded
  void _ignoredStatus; void _ignoredVerified

  /* ── نام آلبوم‌ها روی سرور پاک‌سازی می‌شود ──
     ⚠️ `data` یک jsonb آزاد است و هرچه کلاینت بفرستد می‌نشیند. تب
     آلبوم صفحه‌ی عمومی روی این آرایه `trim()` می‌زند، پس یک مقدار
     غیررشته (یا `albums: "x"`) صفحه‌ی داور/مربی را برای *همه‌ی*
     بازدیدکننده‌ها سفید می‌کرد. مرز اعتماد این‌جاست نه در مرورگر.

     همین‌جا برچسب آلبوم روی خود رسانه‌ها هم یکدست می‌شود: رشته‌ی
     خالی یعنی «بی‌آلبوم»، پس اصلا نوشته نمی‌شود. */
  /* ⚠️ فقط مربی و داور: «آلبوم» در پروفایل بازیکن و خدمات فنی یک
     آرایه از *شیء* است (`{id, title, photos[]}`) و این پاک‌سازی —
     که هر عضو غیررشته را می‌اندازد — همه‌ی آلبوم‌ها و عکس‌هایشان را
     نابود می‌کرد. یک ذخیره‌ی معمولی داشبورد کافی بود. */
  sanitizeProfileData(input.kind, clean)


  const row: Record<string, unknown> = {
    kind: input.kind,
    slug,
    owner_id: input.ownerId,
    data: clean,
    updated_at: new Date().toISOString(),
  }
  /* ── مبلغ و مدت جلسه ستون‌اند، نه داخل jsonb ──
     چون مسیر درخواست جلسه مبلغ را از دیتابیس برمی‌دارد (نه از بدنه‌ی
     کلاینت)، باید جایی باشد که سرور مطمئن بخواندش. */
  if (input.sessionPrice !== undefined) row.session_price = Math.max(0, Math.min(500_000_000, Math.round(input.sessionPrice)))
  if (input.sessionMin !== undefined) row.session_min = Math.max(15, Math.min(480, Math.round(input.sessionMin)))
  if (input.licenseNumber !== undefined) row.license_number = input.licenseNumber
  if (input.licenseUrl !== undefined) {
    const lic = String(input.licenseUrl ?? '').trim()
    /* مربی، داور و فروشنده مدرک را در `certificate` دارند، تولیدکننده در `licenseFile` */
    const certUrl = (d: unknown) => {
      const o = d as { certificate?: { url?: unknown }; licenseFile?: { url?: unknown } } | null
      return o?.certificate?.url ?? o?.licenseFile?.url
    }
    const sent = certUrl(input.data), stored = certUrl(clean)
    if (lic && existing && lic === certUrl(existing.data) && isStoredLicense(existing.licenseUrl)) {
      /* همان مدرکِ ذخیره‌ی قبلی. PDF داخلِ data می‌ماند (offloadImages فقط عکس
         می‌برد) و پنل هر بار همان data:URL را می‌فرستد؛ بی‌این، هر ذخیره‌ی
         پروفایل یک فایلِ تازه می‌ساخت. */
      row.license_url = existing.licenseUrl
    } else if (lic.startsWith('data:') && lic === sent && typeof stored === 'string' && /^https:\/\//.test(stored)) {
      /* پنلِ مربی همان data:URLِ `data.certificate` را این‌جا هم می‌فرستد؛ عکسش
         همین بالا یک‌بار آپلود شد، پس همان نشانی — نه آپلودِ دوم */
      row.license_url = stored
    } else {
      const r = await offloadLicense(lic, input.kind, input.ownerId)
      /* آپلود نشد ⇒ هیچ‌چیز نوشته نمی‌شود. نوشتنِ data بی‌ستون یعنی مدرکِ تازه در
         پروفایل و فایلِ قبلی در license_url — ادمین مدرکِ کهنه را تأیید می‌کرد. */
      if (!r.ok) throw new LicenseUploadError()
      row.license_url = r.value
    }
  }
  /* ── کارتِ مربیگری: هر تغییر یعنی بررسیِ دوباره (آذرِ ۱۴۰۵) ──
     «معتبر تا …» فقط با `license_verified` عمومی می‌شود (private-fields). اگر مربی
     پس از تأیید تاریخ، شماره یا تصویرِ کارت را عوض کند، روی صفحه همان تاریخِ
     تازه با برچسبِ تأییدِ قبلی می‌نشست — یعنی تمدیدِ ادعایی. پس تأیید برمی‌دارد
     تا ادمین کارتِ تازه را ببیند. */
  if (existing && input.kind === 'coach' && coachCredentialChanged(existing, clean, input.licenseNumber)) {
    row.license_verified = false
  }
  if (input.status !== undefined) row.status = input.status
  /* فقط روی ساخت اولیه. روی ویرایش دست نمی‌خورد: پروفایل تأییدشده
     نباید با هر ذخیره‌ی کاربر دوباره از سایت برداشته شود. */
  else if (!existing) row.status = initialStatus(input.kind)
  /* ── پروفایلِ گیرکرده در صف (آذرِ ۱۴۰۵، خواستِ مالک) ──
     «هیچ پروفایلی منتظرِ تأییدِ ادمین برای انتشار نماند؛ فقط تیک آبی». ردیفی که پیش از
     تغییرِ سیاست یا از راهی دیگر `pending` مانده، با اولین ذخیره‌ی صاحبش منتشر می‌شود.
     فقط `pending` — ردشده (`rejected`، از جمله پنهان‌شده با حذفِ نقش) دست نمی‌خورد. */
  else if (existing.status === 'pending' && !NEEDS_REVIEW_TO_PUBLISH.includes(input.kind)) row.status = 'approved'

  if (existing) {
    const { data, error } = await sb().from('profiles').update(row).eq('id', existing.id).select().single()
    if (error) throw new Error(error.message)

    /* ── نامک که عوض شود، آگهی‌ها یتیم می‌شوند ──
       `products."storeSlug"` نامک لحظه‌ی ثبت را نگه می‌دارد و صفحه‌ی
       فروشگاه با همان فیلتر می‌کند. یک‌بار که نامک از `7` به
       `artasho` رفت، هر چهار آگهی هنوز به `7` اشاره می‌کردند و
       ویترین فروشگاه یک‌شبه خالی شد.

       تغییر نامک از این پس قفل است (فرم اجازه نمی‌دهد)، ولی این‌جا
       هم مهاجرت انجام می‌شود: هر تغییری که از هر مسیری برسد نباید
       محصولات را جا بگذارد. */
    if (existing.slug !== slug && input.kind === 'seller') {
      try {
        await sb().from('products')
          .update({ storeSlug: slug })
          .eq('storeSlug', existing.slug)
          .eq('sellerId', input.ownerId)
      } catch (e) {
        console.error('[profiles] migrate storeSlug failed:', e)
      }
    }
    return toProfile(data as DbRow)
  }

  /* ── پروفایل تازه در انتظار بررسی است، نه منتشرشده ──
     ستون `status` در مهاجرت ۰۰۸ پیش‌فرض `'approved'` دارد، پس هر
     پروفایل تازه بی‌درنگ روی سایت عمومی می‌نشست. یعنی هر کسی که
     ثبت‌نام می‌کرد می‌توانست خودش را «مربی» یا «فروشنده» اعلام کند و
     همان لحظه منتشر شود؛ صف تأیید ادمین عملا تشریفاتی بود.

     این‌جا صریحا `pending` گذاشته می‌شود تا پیش‌فرض دیتابیس بی‌اثر
     شود — بدون نیاز به مهاجرت. اگر ادمین خودش وضعیتی داده باشد
     (`input.status`) همان محترم است.

     ⚠️ فقط در *ساخت*. در ویرایش دست نمی‌خورد، وگرنه هر بار که مربی
     تأییدشده متنش را عوض می‌کرد از سایت غیب می‌شد. */
  if (row.status === undefined) row.status = 'pending'

  const { data, error } = await sb().from('profiles').insert(row).select().single()
  if (error) throw new Error(error.message)
  return toProfile(data as DbRow)
}

/** تصمیم ادمین — تأیید، رد، تیک آبی و تأیید جواز */
export async function reviewProfile(id: string, patch: {
  status?: ProfileRow['status']
  verified?: boolean
  licenseVerified?: boolean
  licenseNote?: string
}): Promise<ProfileRow | null> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.status !== undefined) row.status = patch.status
  if (patch.verified !== undefined) row.verified = patch.verified
  if (patch.licenseVerified !== undefined) row.license_verified = patch.licenseVerified
  if (patch.licenseNote !== undefined) row.license_note = patch.licenseNote

  const { data, error } = await sb().from('profiles').update(row).eq('id', id).select().single()
  if (error || !data) return null
  return toProfile(data as DbRow)
}

/* ═══════════════════════════════════════════════════════════════
   محتوای نمایشی ادمین

   ── چرا مسیر جدا ──
   `saveProfile` عمدا «یکی به‌ازای هر مالک» است: اول با
   `getProfileByOwner` می‌گردد و اگر چیزی بود همان را به‌روز می‌کند.
   این برای کاربر واقعی درست است — یک شخص یک مربی است — ولی یعنی
   ادمین هم از حساب خودش بیش از یکی نمی‌تواند بسازد.

   این تابع هرگز جست‌وجو نمی‌کند و همیشه ردیف تازه می‌سازد. ایندکس
   یکتایی هم در مهاجرت ۰۴۶ جزئی شد (`WHERE is_demo = false`)، پس
   کاربر عادی همچنان یکی می‌ماند و این ردیف‌ها آزادند.

   ── دو چیز که این‌جا قابل‌مذاکره نیست ──
   ۱) `verified` همیشه false. تیک آبی یعنی هویت استعلام شده؛ روی
      موجودیتی که وجود خارجی ندارد این ادعا دروغ است.
   ۲) `is_demo` همیشه true. بدون آن، این ردیف‌ها بعدا از داده‌ی
      واقعی قابل تفکیک نیستند و پاک‌کردنشان به حدس‌زدن می‌افتد.
   ═══════════════════════════════════════════════════════════════ */

export interface DemoInput {
  kind: ProfileKind
  ownerId: string
  slug: string
  data: Record<string, unknown>
}

export async function createDemoProfile(input: DemoInput): Promise<ProfileRow> {
  const clean = await offloadImages(input.data, `profiles/demo/${input.kind}`) as Record<string, unknown>
  sanitizeProfileData(input.kind, clean)

  const { data, error } = await sb().from('profiles').insert({
    kind: input.kind,
    slug: input.slug,
    owner_id: input.ownerId,
    data: clean,
    /* منتشرشده — کار این ردیف‌ها دقیقا دیده‌شدن است */
    status: 'approved',
    verified: false,
    is_demo: true,
    updated_at: new Date().toISOString(),
  }).select().single()

  if (error) throw new Error(error.message)
  return toProfile(data as DbRow)
}

export async function listDemoProfiles(kind?: ProfileKind): Promise<ProfileRow[]> {
  let q = sb().from('profiles').select('*').eq('is_demo', true)
  if (kind) q = q.eq('kind', kind)
  const { data, error } = await q.order('created_at', { ascending: false })
  if (error) return []
  return (data as DbRow[]).map(toProfile)
}

/** حذف یک ردیف نمایشی. شرط `is_demo` عمدی است: حتی اگر شناسه‌ی
    اشتباهی بیاید، پروفایل یک کاربر واقعی از این مسیر پاک نمی‌شود. */
export async function deleteDemoProfile(id: string): Promise<boolean> {
  const { error, count } = await sb().from('profiles')
    .delete({ count: 'exact' }).eq('id', id).eq('is_demo', true)
  return !error && (count ?? 0) > 0
}

/* ── نام مدیر ────────────────────────────────────────────────────
   همان قاعده‌ای که مسیر باشگاه دارد: «نام مدیر» باید نام و نام
   خانوادگیِ احرازشده‌ی صاحبِ حساب باشد، نه یک رشته‌ی آزاد که هرکس
   می‌تواند هرچه بخواهد در آن بنویسد.

   ⚠️ عمدا هنگام *خواندن* مشتق می‌شود نه هنگام نوشتن: این‌طور
   ردیف‌های موجود هم بدونِ ذخیره‌ی دوباره نام می‌گیرند، و اگر کاربر
   نامش را عوض کند صفحه فورا همان را نشان می‌دهد. */
/* ⚠️ فهرست بسته: بدون این قید، نام حقوقیِ صاحبِ حساب روی هر شش نقش
   به هر بازدیدکننده‌ای برمی‌گشت و هر بازدیدِ پروفایل یک کوئریِ
   اضافه می‌گرفت — روی شبکه‌ی کندِ ایران بی‌دلیل. */
const SHOWS_MANAGER: ProfileKind[] = ['manufacturer'];

export async function managerNameOf(kind: ProfileKind, ownerId: string): Promise<string> {
  if (!ownerId || !SHOWS_MANAGER.includes(kind)) return '';
  const { data, error } = await sb().from('users')
    .select('"firstName","lastName"').eq('id', ownerId).maybeSingle();
  /* خطای گذرا نباید بی‌صدا به «مدیری ثبت نشده» ترجمه شود */
  if (error) { console.error('[profiles] managerName:', error.message); return ''; }
  const o = data as { firstName?: string; lastName?: string } | null;
  return `${o?.firstName ?? ''} ${o?.lastName ?? ''}`.trim();
}
