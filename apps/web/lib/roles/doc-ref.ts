/* ─────────────────────────────────────────────────────────────
   کدام ارجاعِ مدرک در درخواستِ نقش پذیرفته است — منبعِ واحدِ
   `/api/roles/request` و `/api/roles/submit`.

   ── باگِ آذرِ ۱۴۰۵ ──
   هر دو مسیر فقط `^/` یا `https://…supabase` را می‌پذیرفتند. ولی:
   - صفحه‌ی انتخابِ نقش مدرک را در باکتِ خصوصی آپلود می‌کند و آپلود
     *مسیر* برمی‌گرداند (`documents/roles/<user>/…`)، نه نشانی؛
   - Supabase از مهاجرت روی دامنه‌ی خودمان است (`https://billiardhub.net`)
     و «supabase» در نامِ میزبان ندارد؛
   - پنلِ مربی مدرک را data:URL می‌فرستد.
   پس هر درخواستِ نقشِ مدرک‌دار با «نشانی مدرک معتبر نیست» رد می‌شد و
   نقش ثبت نمی‌شد؛ و «ثبتِ نهایی»ِ پنل بی‌صدا شکست می‌خورد.

   ارجاعِ ناپذیرفته حالا نادیده گرفته می‌شود، نه اینکه کلِ نقش را بشکند:
   مدرکِ واقعیِ تیک آبی از خودِ پروفایل (license_url) خوانده می‌شود.
   هدفِ اصلیِ این گارد سرِ جایش است: نشانیِ بیگانه به میزِ ادمین نمی‌رسد —
   فقط مسیرِ خصوصیِ خودِ کاربر، یا نشانیِ عمومیِ Storageِ خودمان. نه میزبانی
   که «supabase» در نامش دارد (`supabase.evil.example`)، نه مسیرِ نسبی
   (`/\\evil.example` را مرورگر به دامنه‌ی دیگری می‌برد).

   ⚠️ import ندارد تا آزمون بی‌دیتابیس اجرایش کند.
   ───────────────────────────────────────────────────────────── */

const SEG = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60)
/* همان پسوندهایی که مسیرِ آپلود برای مدرک می‌سازد؛ ویدیو مدرک نیست */
const DOC_FILE = '[A-Za-z0-9_-]{1,60}\\.(?:pdf|jpe?g|png|webp|gif|avif)'

/** مدرکِ خصوصیِ درخواستِ نقش، فقط زیرِ پوشه‌ی خودِ کاربر */
export function isOwnRoleDocPath(ref: string, actorId: string): boolean {
  const id = SEG(actorId)
  if (!id) return false
  const m = new RegExp(`^documents/roles/([A-Za-z0-9_-]{1,60})/${DOC_FILE}$`).exec(ref)
  return !!m && m[1] === id
}

/** پوشه‌ی خصوصیِ مدرکِ PDFِ پروفایل (ستونِ license_url) */
export const PROFILE_DOC_PREFIX = 'documents/profiles/'
export const profileDocDir = (kind: string, ownerId: string) =>
  `${PROFILE_DOC_PREFIX}${SEG(kind)}/${SEG(ownerId)}/`

/** مدرکِ خصوصیِ یک پروفایل، فقط زیرِ پوشه‌ی همان نوع و همان مالک */
export function isOwnProfileDocPath(ref: string, kind: string, ownerId: string): boolean {
  if (!SEG(kind) || !SEG(ownerId)) return false
  const dir = profileDocDir(kind, ownerId)
  return ref.startsWith(dir) && new RegExp(`^${DOC_FILE}$`).test(ref.slice(dir.length))
}

/** نشانیِ عمومیِ Storageِ خودمان؛ `publicRoot` مثلِ `https://…/storage/v1/object/public/` */
export function isOwnPublicUrl(ref: string, publicRoot: string): boolean {
  if (!/^https:\/\/[^/]+\/storage\/v1\/object\/public\/$/i.test(publicRoot)) return false
  if (ref.length > 600 || !ref.startsWith(publicRoot)) return false
  /* `..`، بک‌اسلش، فاصله و نویسه‌ی کنترلی: هیچ نشانیِ آپلودی این‌ها را ندارد */
  if (ref.includes('..') || ref.includes('\\')) return false
  /* همان‌ها رمزشده: مرورگر `%2e%2e` را هم «پوشه‌ی بالا» می‌خواند */
  if (/%2e|%5c/i.test(ref)) return false
  for (let i = 0; i < ref.length; i++) {
    const c = ref.charCodeAt(i)
    if (c <= 0x20 || c === 0x7f) return false
  }
  return true
}

/**
 * ارجاعِ پذیرفته یا null.
 * `storageOrigin`: نشانیِ Supabaseِ خودمان (SUPABASE_URL از lib/supabase-config).
 */
export function acceptDocRef(raw: unknown, actorId: string, storageOrigin = ''): string | null {
  const ref = String(raw ?? '').trim()
  if (!ref || ref.length > 500) return null
  if (isOwnRoleDocPath(ref, actorId)) return ref
  const origin = storageOrigin.trim().replace(/\/+$/, '')
  if (isOwnPublicUrl(ref, `${origin}/storage/v1/object/public/`)) return ref
  return null
}
