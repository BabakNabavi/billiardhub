'use client'

/* ─────────────────────────────────────────────────────────────
   پل پروفایل‌ها به سرور.

   فرم‌های موجود (پنل فروشگاه، تولیدکننده و…) همان شکل داده‌ی
   قبلی خودشان را می‌دهند؛ این‌جا فقط به سرور می‌رود و برمی‌گردد.
   localStorage به‌عنوان کش آفلاین می‌ماند تا اگر شبکه قطع بود
   صفحه خالی نشود، ولی منبع حقیقت دیگر سرور است.
   ───────────────────────────────────────────────────────────── */

import { withMediaArrays } from './albums'
import { apiFetch } from '../http'

export type ProfileKind = 'seller' | 'manufacturer' | 'coach' | 'referee' | 'technician' | 'player'

export interface RemoteProfile<T = Record<string, unknown>> {
  id: string
  kind: ProfileKind
  slug: string
  ownerId: string
  data: T
  status: 'approved' | 'pending' | 'rejected'
  verified: boolean
  /* ستون‌های تجمیعی امتیاز و جلسه — از خود ردیف، نه jsonb */
  ratingAvg?: number
  ratingCount?: number
  sessionPrice?: number
  sessionMin?: number
  /** پروفایلِ نمایشی — صاحبی ندارد که درخواست بگیرد (دکمه‌ی درخواستِ کلاس پنهان) */
  isDemo?: boolean
  licenseNumber: string | null
  licenseUrl: string | null
  licenseVerified: boolean
  licenseNote: string | null
  updatedAt: string
}

/** پروفایلی که سرور همراهِ HTML می‌فرستد (lib/profiles/public-detail): بی‌فیلدِ خصوصی
  * (lib/profiles/private-fields). `ownerId` دارد — استوری و آگهی‌های صاحب با آن خوانده
  * می‌شوند؛ ذخیره‌ی درجا تا تأییدِ سرور نسخه‌ی کاملِ مالک را زیرش می‌گذارد (useOwnerEdit). */
export type PublicProfile<T = Record<string, unknown>> =
  Omit<RemoteProfile<T>, 'licenseNumber' | 'licenseUrl' | 'licenseVerified' | 'licenseNote'>

async function json<T>(r: Response): Promise<T | null> {
  if (!r.ok) return null
  try { return await r.json() as T } catch { return null }
}

/* ── چرا سه حالت، نه دو ──
   `null` سه چیز متفاوت را یکی می‌کرد: «پروفایلی نیست»، «۴۰۱» و
   «شبکه قطع بود». پنل‌ها همه‌شان را «هنوز چیزی ثبت نشده» می‌خواندند
   و فیلد نشانی را باز می‌کردند. روی موبایل ایرانی که درخواست
   تایم‌اوت می‌شود، یعنی فروشنده‌ی موجود می‌توانست نشانی منتشرشده‌اش
   را عوض کند و `saveProfile` — که «یکی به‌ازای هر مالک» است — همان
   ردیف زنده را تغییر نام می‌داد.

   قفل باید در ابهام **بسته** بماند، نه باز. */
/* `managerName` مشتق است و از سرور می‌آید، پس کنارِ پروفایل
   می‌نشیند نه داخلِ `data`. */
export type MyProfileResult<T> =
  /* `isMine` را سرور می‌گوید — نه مقایسه‌ی مرورگر. فقط مسیر
     `?slug=` آن را برمی‌گرداند. */
  | { state: 'found'; profile: RemoteProfile<T>; isMine?: boolean; managerName?: string }
  | { state: 'none' }
  | { state: 'error' }

/* ⚠️ مهلت لازم است چون پنل‌ها تا رسیدنِ این پاسخ فرم را باز
   نمی‌کنند. درخواستی که روی شبکه‌ی کند معلق بماند، بدونِ این تا
   مهلتِ TCP مرورگر (چند دقیقه) صفحه را روی اسپینر نگه می‌دارد.
   `abort` هم به همان `catch` می‌رسد و «خطا» می‌شود، یعنی کاربر
   دکمه‌ی «تلاش دوباره» می‌گیرد. */
const LOAD_TIMEOUT_MS = 15_000

export async function fetchMyProfileResult<T>(kind: ProfileKind): Promise<MyProfileResult<T>> {
  const r = await apiFetch(`/api/profiles/${kind}?mine=1`, {
    signal: AbortSignal.timeout(LOAD_TIMEOUT_MS),
  }).catch(() => null)
  if (!r) return { state: 'error' }
  if (!r.ok) return { state: 'error' }
  const j = await json<{ profile: RemoteProfile<T> | null }>(r)
  if (!j) return { state: 'error' }
  return j.profile ? { state: 'found', profile: j.profile } : { state: 'none' }
}

/** پروفایل خود کاربر (نیازمند نشست).
 *  برای تصمیم‌های حساس `fetchMyProfileResult` را صدا بزن — این یکی
 *  «نبود» و «خطا» را از هم جدا نمی‌کند. */
export async function fetchMyProfile<T>(kind: ProfileKind): Promise<RemoteProfile<T> | null> {
  const r = await fetchMyProfileResult<T>(kind)
  return r.state === 'found' ? r.profile : null
}

/** یک پروفایل عمومی با نامک.
 *
 *  با `apiFetch` صدا زده می‌شود نه `fetch` خام: سرور پروفایل
 *  تأییدنشده را **به صاحبش و ادمین** نشان می‌دهد، و این تصمیم به
 *  نشست وابسته است. بدون فرستادن نشست، صاحب پروفایل هم مهمان
 *  دیده می‌شود و پیش‌نمایش کار خودش ۴۰۴ می‌گیرد. */
export async function fetchProfile<T>(kind: ProfileKind, slug: string): Promise<RemoteProfile<T> | null> {
  const r = await fetchProfileResult<T>(kind, slug)
  return r.state === 'found' ? r.profile : null
}

/** همان، ولی «نبود» و «خطا» را از هم جدا می‌کند.
 *
 *  صفحه‌ی عمومی به این تفاوت نیاز دارد: با `null` یکسان، قطعی
 *  شبکه همان «این مربی پیدا نشد» را نشان می‌داد — پیامی که می‌گوید
 *  آدم وجود ندارد، درحالی‌که فقط درخواست نرسیده بود. */
export async function fetchProfileResult<T>(kind: ProfileKind, slug: string): Promise<MyProfileResult<T>> {
  const r = await apiFetch(`/api/profiles/${kind}?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' }).catch(() => null)
  if (!r) return { state: 'error' }
  /* ۴۰۴ یعنی واقعا نیست؛ بقیه‌ی کدهای ناموفق خطای سرورند. */
  if (!r.ok) return r.status === 404 ? { state: 'none' } : { state: 'error' }
  const j = await json<{ profile: RemoteProfile<T> | null; isMine?: boolean; managerName?: string }>(r)
  if (!j) return { state: 'error' }
  if (!j.profile) return { state: 'none' }
  /* ⚠️ تنها دروازه‌ی خواندن پروفایل در کلاینت همین است، پس تضمین
     آرایه هم همین‌جا انجام می‌شود — نه در هفت صفحه‌ی جدا که یکی‌شان
     یادش می‌رود. */
  return {
    state: 'found',
    profile: { ...j.profile, data: withMediaArrays((j.profile.data ?? {}) as Record<string, unknown>) as T },
    isMine: j.isMine === true,
    managerName: j.managerName ?? '',
  }
}

/** پروفایلِ تأییدشده‌ی یک مالک — «آیا این شخص فروشگاه هم دارد؟»
 *
 *  ⚠️ خطا را می‌بلعد و `null` می‌دهد: تنها مصرفش یک بخشِ اختیاری
 *  روی صفحه است و نبودِ آن بخش بهتر از یک پیامِ خطا برای چیزی است
 *  که بازدیدکننده اصلا نخواسته. */
export async function fetchProfileByOwner<T>(kind: ProfileKind, ownerId: string): Promise<RemoteProfile<T> | null> {
  if (!ownerId) return null
  const r = await fetch(`/api/profiles/${kind}?ownerId=${encodeURIComponent(ownerId)}`, { cache: 'no-store' }).catch(() => null)
  if (!r || !r.ok) return null
  const j = await json<{ profile: RemoteProfile<T> | null }>(r)
  if (!j?.profile) return null
  return { ...j.profile, data: withMediaArrays((j.profile.data ?? {}) as Record<string, unknown>) as T }
}

/** همه‌ی پروفایل‌های تأییدشده‌ی یک نوع */
export async function fetchProfiles<T>(kind: ProfileKind): Promise<RemoteProfile<T>[]> {
  const r = await fetch(`/api/profiles/${kind}`, { cache: 'no-store' }).catch(() => null)
  if (!r) return []
  const j = await json<{ profiles: RemoteProfile<T>[] }>(r)
  return j?.profiles ?? []
}

/* ⚠️ `fetchProfiles` خطا را می‌بلعد و `[]` می‌دهد، پس مصرف‌کننده
   نمی‌تواند «هیچ متخصصی نیست» را از «سرور جواب نداد» جدا کند و
   روی سایت زنده جمله‌ی غلط نشان می‌دهد. این یکی حالت را برمی‌گرداند. */
/** نگاشتِ فهرست که یک ردیفِ ناقص (آرایه‌ی نبوده و…) را کنار می‌گذارد، نه کلِ صفحه را —
 *  نگاشت حالا هنگامِ رندرِ سرور هم اجرا می‌شود و پرتابش صفحه را می‌شکست */
export function mapSafely<A, B>(xs: readonly A[], f: (x: A) => B): B[] {
  const out: B[] = []
  for (const x of xs) {
    try { out.push(f(x)) } catch (e) { console.warn('[profiles] ردیفِ ناقص کنار رفت', e instanceof Error ? e.message : e) }
  }
  return out
}

export type ProfilesResult<T> =
  | { state: 'ok'; profiles: RemoteProfile<T>[] }
  | { state: 'error' }

export async function fetchProfilesResult<T>(kind: ProfileKind): Promise<ProfilesResult<T>> {
  const r = await fetch(`/api/profiles/${kind}`, { cache: 'no-store' }).catch(() => null)
  if (!r || !r.ok) return { state: 'error' }
  const j = await json<{ profiles: RemoteProfile<T>[] }>(r)
  return j ? { state: 'ok', profiles: j.profiles ?? [] } : { state: 'error' }
}

export interface SaveResult<T> {
  ok: boolean; profile: RemoteProfile<T> | null; message?: string
  /** صفحه‌ی همین کسب‌وکار را مدیر پیش‌تر ساخته ⟵ نشانیِ آن برای «درخواست مالکیت» (آذرِ ۱۴۰۵) */
  claimHref?: string
}

/** ذخیره‌ی پروفایل خود کاربر */
export async function saveProfileRemote<T extends Record<string, unknown>>(
  kind: ProfileKind,
  slug: string,
  data: T,
  license?: { number?: string; url?: string },
  /* مبلغ و مدت جلسه ستون ردیف‌اند نه داخل `data`؛ چون مسیر
     درخواست جلسه مبلغ را از دیتابیس برمی‌دارد. */
  session?: { price?: number; minutes?: number },
): Promise<SaveResult<T>> {
  try {
    const r = await apiFetch(`/api/profiles/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug, data,
        ...(license?.number !== undefined ? { licenseNumber: license.number } : {}),
        ...(license?.url !== undefined ? { licenseUrl: license.url } : {}),
        ...(session?.price !== undefined ? { sessionPrice: session.price } : {}),
        ...(session?.minutes !== undefined ? { sessionMin: session.minutes } : {}),
      }),
    })
    const j = await r.json().catch(() => ({})) as { profile?: RemoteProfile<T>; message?: string; code?: string; href?: string }
    if (!r.ok) {
      const claimHref = j?.code === 'claimable_exists' && typeof j.href === 'string' && j.href.startsWith('/') ? j.href : undefined
      return { ok: false, profile: null, message: j?.message || 'ذخیره روی سرور انجام نشد', ...(claimHref ? { claimHref } : {}) }
    }

    /* ── «ثبت نهایی» ──
       ذخیره‌ی پروفایل همان لحظه‌ای است که کاربر کارش را تمام کرده، پس
       همین‌جا درخواست نقشش هم از `draft` به `pending` می‌رود و روی
       میز ادمین می‌نشیند.

       این‌جا انجام می‌شود نه در شش صفحه‌ی داشبورد، چون تنها نقطه‌ی
       مشترک ذخیره‌ی پروفایل همین است؛ تکرارش در هر صفحه یعنی روزی
       یکی جا می‌ماند و نقش آن کاربر هرگز به ادمین نمی‌رسد.

       بی‌صداست: اگر کاربر آن نقش را انتخاب نکرده باشد (۴۰۴) یا شبکه
       قطع باشد، ذخیره‌ی پروفایل نباید شکست بخورد. */
    void apiFetch('/api/roles/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: kind, docUrl: license?.url }),
    }).catch(() => { })

    return { ok: true, profile: j.profile ?? null }
  } catch {
    return { ok: false, profile: null, message: 'خطا در ارتباط با سرور' }
  }
}
