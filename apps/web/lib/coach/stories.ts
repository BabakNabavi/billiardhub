/* ─────────────────────────────────────────────────────────────
   استوریِ زنده‌ی مربی — حلقه‌ی رنگی روی پروفایل و کارتِ فهرست (آذرِ ۱۴۰۵).

   مربی از نوارِ استوریِ صفحه‌ی اول استوری می‌گذارد (api/social/stories)، ولی
   پروفایل و فهرستش هیچ نشانی از آن نداشتند. منبع همان فهرستِ عمومیِ نوار است
   (lib/stories/public-social): قاعده‌ی دیده‌شدن، انقضای ۲۴ ساعته و هویتِ زنده
   همان‌جا اعمال شده. کلیدِ صاحب در آن فهرست هش است؛ این‌جا کلیدِ خامِ صاحبِ
   پروفایل (شناسه‌ی کاربر — انتشار با `actor.id` است) با همان هش سنجیده می‌شود.

   کش در حافظه، چون HTMLِ پروفایل منتظرِ همین خواندن است و فایلِ استوری‌ها در
   Storage است، نه دیتابیس:
   · تازه (۳۰ ثانیه): همان نتیجه.
   · کهنه (تا ۵ دقیقه): نتیجه‌ی قبلی فوراً، تازه‌سازی در پس‌زمینه — هیچ
     بازدیدکننده‌ای هزینه‌ی دانلود را نمی‌دهد. سقفِ ۵ دقیقه تا استوریِ
     منقضی یا حذف‌شده مدتِ زیادی حلقه نماند.
   · خطا: ۱۰ ثانیه همان نتیجه‌ی قبلی (یا هیچ) بی‌پرسیدنِ دوباره — قطعیِ Storage
     هر بازدید را منتظرِ مهلت و یک خواندنِ شکستِ دیگر نمی‌کند.
   ───────────────────────────────────────────────────────────── */

import 'server-only'
import { listPublicSocialStories } from '../stories/public-social'
import { publicOwnerKey } from '../privacy'

export interface CoachStory { id: string; mediaUrl: string; caption: string }

type Raw = { id?: unknown; ownerKey?: unknown; mediaUrl?: unknown; caption?: unknown; createdAt?: unknown }

const FRESH_MS = 30_000
const STALE_MS = 5 * 60_000
const FAIL_MS = 10_000

let last: { at: number; rows: Raw[] } | null = null
let inflight: Promise<Raw[]> | null = null
let failedAt = 0

function refresh(): Promise<Raw[]> {
  if (inflight) return inflight
  /* purge: false — خواندنِ صرف؛ پاک‌سازیِ منقضی‌ها کارِ مسیرِ GETِ نوار است */
  const run = async (): Promise<Raw[]> => {
    try {
      const rows = (await listPublicSocialStories({ purge: false })) as Raw[]
      last = { at: Date.now(), rows }
      return rows
    } catch (e) {
      failedAt = Date.now()
      console.error('[coach-stories]', e instanceof Error ? e.message : e)
      return last?.rows ?? []
    } finally {
      inflight = null
    }
  }
  inflight = run()
  return inflight
}

/** هرگز reject نمی‌شود: خطا ⟵ نتیجه‌ی قبلی یا فهرستِ خالی */
function liveStories(): Promise<Raw[]> {
  const now = Date.now()
  const age = last ? now - last.at : Infinity
  if (last && age < FRESH_MS) return Promise.resolve(last.rows)
  if (now - failedAt < FAIL_MS) return Promise.resolve(last && age < STALE_MS ? last.rows : [])
  if (last && age < STALE_MS) { void refresh(); return Promise.resolve(last.rows) }
  return refresh()
}

/* نشانیِ عکسِ بارگذاری‌شده، نه data URL: هر استوری در HTML و payloadِ پروفایل
   جاسازی می‌شود و کلاینتِ قدیمی گاهی عکسِ کامل را data URL می‌فرستاد */
const playable = (r: Raw) =>
  typeof r.mediaUrl === 'string' && r.mediaUrl.length <= 2048 && /^(https?:\/\/|\/)/.test(r.mediaUrl)

/** استوری‌های زنده‌ی یک کاربر، قدیمی به تازه (ترتیبِ پخش) */
export async function storiesOfOwner(ownerId: string): Promise<CoachStory[]> {
  if (!ownerId) return []
  const key = publicOwnerKey(ownerId)
  const rows = await liveStories()
  return rows
    .filter(r => r.ownerKey === key && playable(r))
    .sort((a, b) => Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0))
    .map(r => ({ id: String(r.id ?? r.mediaUrl), mediaUrl: String(r.mediaUrl), caption: typeof r.caption === 'string' ? r.caption : '' }))
}

/** کلیدِ (هش‌شده‌ی) صاحبانِ استوریِ زنده — یک خواندن برای کلِ فهرست؛
 *  جدا از تطبیق تا فهرست بتواند آن را هم‌زمان با خواندنِ پروفایل‌ها شروع کند */
export async function liveOwnerKeys(): Promise<ReadonlySet<string>> {
  const rows = await liveStories()
  return new Set(rows.filter(playable).map(r => String(r.ownerKey ?? '')))
}

export function ownsLiveStory(keys: ReadonlySet<string>, ownerId: string): boolean {
  return !!ownerId && keys.has(publicOwnerKey(ownerId))
}
