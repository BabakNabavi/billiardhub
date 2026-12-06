'use client'

/* ─────────────────────────────────────────────────────────────
   حلقه و نمایشگرِ استوریِ مربی روی پروفایل (آذرِ ۱۴۰۵).

   استوری‌ها را سرور می‌دهد (lib/coach/stories) — بی‌درخواستِ اضافه در مرورگر.
   خروجی: پراپِ \`story\`ِ ProfileHero (حلقه‌ی رنگی و کلیک روی آواتار) و خودِ
   نمایشگر — همان ClubStoryModalِ باشگاه و فروشگاه، با برچسبِ «مربی»، که فقط
   وقتی استوری هست بارگذاری می‌شود.
   `?story=1` (آواتارِ کارتِ فهرست) استوری را همان اول باز می‌کند و *همیشه* از
   نشانی برداشته می‌شود — حتی وقتی استوری تا رسیدن منقضی شده (حلقه‌ی فهرست تا
   یک دقیقه کش است)، تا لینکِ اشتراکی یا نشانک آن را با خود نبرد.
   نمایش با `fit="contain"`: کلِ عکس، مثلِ نوارِ استوری که از آن منتشر شده.
   ───────────────────────────────────────────────────────────── */

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import type { CoachStory } from '../../lib/coach/stories'

const ClubStoryModal = dynamic(() => import('../ClubStoryModal'), { ssr: false })

export function useCoachStory(stories: readonly CoachStory[], name: string, photo?: string) {
  const [idx, setIdx] = useState<number | null>(null)
  const has = stories.length > 0

  useEffect(() => {
    const u = new URL(window.location.href)
    if (u.searchParams.get('story') !== '1') return
    u.searchParams.delete('story')
    window.history.replaceState(window.history.state, '', `${u.pathname}${u.search}${u.hash}`)
    if (has) setIdx(0)
  }, [has])

  const hero = has ? { onOpen: () => setIdx(0), label: `مشاهده استوری ${name}` } : undefined
  const cur = idx != null ? stories[idx] : undefined
  const viewer = cur && idx != null ? (
    <ClubStoryModal
      club={{ name, logo: photo, storyMediaUrl: cur.mediaUrl, storyType: 'image', storyText: cur.caption || undefined, badge: 'مربی' }}
      fit="contain"
      index={idx}
      count={stories.length}
      onNext={() => setIdx(i => (i != null && i + 1 < stories.length ? i + 1 : null))}
      onPrev={() => setIdx(i => (i != null && i > 0 ? i - 1 : 0))}
      onClose={() => setIdx(null)}
    />
  ) : null

  return { hero, viewer }
}
