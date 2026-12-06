/* ─────────────────────────────────────────────────────────────
   آواتار کارت فهرست — یک قاب برای مربی و داور.

   ── چرا مشترک ──
   این قاب دو بار، حرف‌به‌حرف، در `app/coaches/page.tsx` و
   `app/referees/page.tsx` کپی شده بود؛ تنها فرقشان نام پراپ بود.
   حالت بدون عکس هم در هر دو یک سایه‌ی خاکستری هاردکد بود که با
   نشان هیروی پروفایل (`RoleGlyph`) فرق داشت — یعنی یک نفر در دو
   صفحه‌ی سایت دو جای‌گزین متفاوت می‌گرفت.

   ⚠️ `size` می‌تواند درصد باشد (`"58%"`): کارت شبکه‌ای اندازه‌اش را
   نسبت به عرض خودش می‌دهد و کارت فهرستی پیکسل ثابت.
   ───────────────────────────────────────────────────────────── */

import RoleGlyph, { type RoleGlyphKind } from './RoleGlyph'
import { thumbUrl } from '../../lib/media/thumb'
import { STORY_RING } from '../../lib/stories/ring'

const GOLD_D = '#8F6531'

/* The grid avatar is 58% of a card (about 175px at most); 360 covers 2x
   screens. Lighthouse (Nov 2026): the raw upload took 5.4s on /coaches. */
const AVATAR_W = 360

export default function RoleAvatar({ kind, photo, name, size, priority = false, story = false }: {
  kind: RoleGlyphKind
  /** نبودنش یعنی نشان نقش نشان داده شود */
  photo?: string
  name: string
  size: string
  /** First cards of a list hold the largest image on the page (LCP): not lazy */
  priority?: boolean
  /** استوریِ زنده ⟵ حلقه‌ی رنگی به‌جای قابِ طلایی (۴px: گرادیانِ چندرنگ در ۳px گِلی می‌شود) */
  story?: boolean
}) {
  return (
    <div
      className="cavatar"
      style={{ width: size, aspectRatio: '1 / 1', borderRadius: '50%', padding: story ? '4px' : '3px', flexShrink: 0,
        background: story ? STORY_RING : 'linear-gradient(150deg,#FFFDF8,#EBDFC6)',
        boxShadow: story ? '0 6px 18px rgba(214,41,118,0.30)' : '0 4px 16px rgba(0,0,0,0.12)', display: 'flex' }}>
      <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden',
        border: '2.5px solid #FFFFFF', background: '#E7ECF1',
        display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {photo ? (
          <img loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined}
            decoding="async" src={thumbUrl(photo, AVATAR_W)} alt={name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'linear-gradient(150deg,rgba(199,166,106,0.16),rgba(255,255,255,0.55))', color: GOLD_D }}>
            <RoleGlyph kind={kind} size="58%" />
          </div>
        )}
      </div>
    </div>
  )
}
