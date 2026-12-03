import { NextResponse } from 'next/server'
import { loadStoryFeed } from '@/lib/story-feed'

/* همه‌ی استوری‌های فعالِ باشگاه‌ها و فروشگاه‌ها در یک پاسخ — جای
   آبشارِ «فهرستِ باشگاه + فهرستِ فروشگاه + یک درخواست برای هرکدام»
   (lib/story-feed). عمومی و بی‌نشست؛ کش فقط در حافظه‌ی سرور (۲۰ ثانیه، با انتشار شکسته می‌شود). */
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const groups = await loadStoryFeed()
    return NextResponse.json(groups, {
      /* بی کشِ مرورگر: استوریِ تازه باید با تازه‌سازیِ بعدیِ نوار برسد، نه ۱۵+۶۰ ثانیه بعد.
         بار روی سرور را کشِ ۲۰ ثانیه‌ایِ حافظه (lib/story-feed) نگه می‌دارد که با انتشار شکسته می‌شود */
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (e) {
    console.error('[stories/feed] ساختنِ فید شکست خورد:', e)
    /* no-store: آرایه‌ی خالیِ ناشی از خطا نباید در مرورگر/پراکسی بماند */
    return NextResponse.json([], { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
