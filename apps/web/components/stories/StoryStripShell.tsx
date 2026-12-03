import type { FeedGroup } from '@/lib/story-feed-client'
import { Plus } from 'lucide-react'
import { StoryBubble } from './StoryBubble'

/* ─────────────────────────────────────────────────────────────
   نسخه‌ی سروریِ نوارِ استوری — فقط صفحه‌ی اصلی (آذرِ ۱۴۰۵)

   نوارِ تعاملی (components/Stories، داخلِ Navbar) فقط پس از hydration ساخته
   می‌شود؛ روی گوشیِ کند چند ثانیه بعد از خودِ صفحه. هر بارِ تازه‌ی صفحه —
   به‌خصوص بازبارگذاریِ اپِ نصب‌شده پس از برگشت (AppBoot) — یعنی «استوری‌ها
   غیب می‌شوند و دوباره می‌آیند» (گزارشِ مالک).

   این همان حباب‌ها را از همان داده‌ای که صفحه در HTML جاسازی کرده، در خودِ
   HTML می‌گذارد. وقتی نوارِ تعاملی نقاشی شد، `html[data-stories-live]` این را
   پنهان می‌کند (story-strip.css). ترتیب همان نوار است: استوری‌های کاربران
   (به ترتیبِ فهرست)، بعد باشگاه‌ها و فروشگاه‌ها. حالتِ «دیده‌شده» مالِ هر
   بیننده است و فقط در نوارِ تعاملی می‌آید؛ جای دکمه‌ی «جدید» با
   html[data-story-poster] (اسکریپتِ layout) نگه داشته می‌شود.
   ───────────────────────────────────────────────────────────── */

interface SocialRow {
  ownerKey?: unknown; userName?: unknown; logoUrl?: unknown
  roleKey?: unknown; roleColor?: unknown; createdAt?: unknown
}

interface Bubble { key: string; name: string; avatar?: string; roleColor: string; official: boolean }

const DAY = 24 * 60 * 60 * 1000
const str = (v: unknown) => (typeof v === 'string' ? v : '')

function bubbles(social: SocialRow[], feed: FeedGroup[], now: number): Bubble[] {
  const out: Bubble[] = []
  const seen = new Set<string>()
  for (const s of social) {
    const owner = str(s.ownerKey)
    const at = Number(s.createdAt)
    if (!owner || seen.has(owner) || !(now - at < DAY)) continue
    seen.add(owner)
    out.push({
      key: `srv-${owner}`, name: str(s.userName), avatar: str(s.logoUrl) || undefined,
      roleColor: str(s.roleColor) || '#8F6531', official: s.roleKey === 'admin',
    })
  }
  for (const g of feed) {
    if (!g.stories.some(x => new Date(x.expiresAt).getTime() > now)) continue
    out.push({
      key: `api-${g.kind}-${g.id}`, name: g.name, avatar: g.logo || undefined,
      roleColor: g.kind === 'club' ? '#8F6531' : '#f59e0b', official: false,
    })
  }
  return out
}

export function StoryStripShell({ social, feed }: { social: Record<string, unknown>[] | null; feed: FeedGroup[] | null }) {
  /* Date.now در Server Component: فقط برای کنار گذاشتنِ منقضی‌ها در HTMLِ ISR */
  const list = bubbles((social ?? []) as SocialRow[], feed ?? [], Date.now())
  /* فهرستِ خالی هم رندر می‌شود: نوارِ Navbar گرادیانش را همیشه دارد و دکمه‌ی
     «جدید» (برای نقش‌های ناشر) بی استوری هم هست */
  return (
    <div className="st-shell" aria-hidden="true">
      <div className="st-shell-in">
        <div className="st-strip">
          {/* جاخالیِ دکمه‌ی «جدید» — فقط با html[data-story-poster] دیده می‌شود */}
          <div className="st-item-shell st-shell-new">
            <div className="st-ring st-new-ring">
              <div className="st-inner st-new-inner">
                <Plus size={18} color="var(--brand)" />
              </div>
            </div>
            <span className="st-name st-new-name">جدید</span>
          </div>
          {list.map(b => (
            <StoryBubble key={b.key} name={b.name} avatar={b.avatar} roleColor={b.roleColor}
              official={b.official} seen={false} inert />
          ))}
        </div>
      </div>
    </div>
  )
}
