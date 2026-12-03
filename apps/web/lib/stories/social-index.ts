import 'server-only'
import { DAY, P, readJsonStrict, writeJsonStrict, removeStoryMedia } from '@/lib/social-server'

/* ─────────────────────────────────────────────────────────────
   فایلِ فهرستِ استوری‌های اجتماعی (social/stories/index.json) — نوشتنِ امن

   فهرست یک فایلِ JSON است: هر نوشتن «بخوان ⟵ تغییر بده ⟵ کلِ فایل را
   بنویس». دو نوشتنِ هم‌زمان یعنی یکی گم می‌شود. تا آذرِ ۱۴۰۵ دو نویسنده
   بود: انتشارِ استوری، و هر GETِ عمومی که منقضی‌ها را پاک می‌کرد — و GET
   هر ۲۵ ثانیه از هر گوشیِ باز می‌آمد. GETی که پیش از یک انتشار خوانده و
   پس از آن نوشته بود، استوریِ تازه را پاک می‌کرد: «استوری گذاشتم، کسی ندید».

   حالا:
   - همه‌ی نوشتن‌ها از این صف می‌گذرند (یک فرایندِ Node روی سرور است).
   - خواندنِ پیش از نوشتن سخت‌گیر است: خطای Storage ⟵ throw، نه «فهرستِ خالی»
     که روی همه‌ی استوری‌ها نوشته شود.
   - پاک‌سازیِ منقضی‌ها از GET جدا شد: حداکثر هر ۱۰ دقیقه، پشتِ همین صف،
     و بی اثر بر پاسخِ GET.
   ───────────────────────────────────────────────────────────── */

export interface IndexedStory { createdAt: number; mediaUrl: string }

let chain: Promise<unknown> = Promise.resolve()

/* سقفِ هر کار: یک تماسِ آویزانِ Storage/PostgREST نباید صف را تا ری‌استارت ببندد.
   پس از سقف، کار با خطا رد و صف آزاد می‌شود (کارِ آویزان اگر بعدا تمام شود
   ممکن است با کارِ بعدی هم‌پوشانی کند — بدتر از بسته‌ماندنِ همه‌ی انتشارها نیست) */
const JOB_TIMEOUT_MS = 15_000

export class StoryIndexTimeout extends Error {}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new StoryIndexTimeout('story index job timed out')), JOB_TIMEOUT_MS)
  })
  return Promise.race([p, t]).finally(() => clearTimeout(timer))
}

/** کارِ «بخوان ⟵ بنویس» روی فهرست، یکی‌یکی */
export function withStoryIndex<T>(fn: () => Promise<T>): Promise<T> {
  const job = () => withTimeout(fn())
  const run = chain.then(job, job)
  chain = run.catch(() => undefined)
  return run
}

const PURGE_EVERY_MS = 10 * 60 * 1000
let lastPurge = 0

/** منقضی‌ها (۲۴ ساعت) از فهرست و فایلشان از Storage — بی‌صدا، پشتِ صف.
 *  فقط فایل‌های زیرِ social/stories/ پاک می‌شوند (removeStoryMedia). */
export function purgeExpiredStories(): void {
  const now = Date.now()
  if (now - lastPurge < PURGE_EVERY_MS) return
  lastPurge = now
  void withStoryIndex(async () => {
    const all = await readJsonStrict<IndexedStory[]>(P.stories, [])
    const t = Date.now()
    const live = all.filter(s => t - s.createdAt < DAY)
    if (live.length === all.length) return
    await writeJsonStrict(P.stories, live)
    void removeStoryMedia(all.filter(s => t - s.createdAt >= DAY).map(s => s.mediaUrl))
  }).catch(e => {
    /* بارِ بعد دوباره امتحان شود، نه ۱۰ دقیقه بعد */
    lastPurge = 0
    console.error('[stories] purge failed:', e instanceof Error ? e.message : e)
  })
}
