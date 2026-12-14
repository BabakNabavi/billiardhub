'use client'

/* پوسته‌ی پنلِ باشگاه روی BizCompletenessCard: عدد را از سرور می‌گیرد
   (app/api/business/completeness) چون پنل چند تبِ جدا دارد و شیءِ باشگاهِ
   صفحه پس از ذخیره‌ی هر تب تازه نمی‌شود. با هر بار باز شدنِ تبِ «داشبورد»
   دوباره سوار می‌شود و عدد تازه می‌آید. خطا ⟵ کارت نشان داده نمی‌شود؛
   این کارت راهنماست و نبودنش چیزی را خراب نمی‌کند. */

import { useEffect, useState } from 'react'
import { apiFetch } from '../../lib/http'
import type { BizCompleteness } from '../../lib/business/completeness'
import { BizCompletenessCard } from './BizCompletenessCard'

export function ClubCompleteness({ clubId, onGo }: { clubId: string; onGo: (tab: string) => void }) {
  const [data, setData] = useState<BizCompleteness | null>(null)
  useEffect(() => {
    let live = true
    setData(null)
    void (async () => {
      try {
        const r = await apiFetch(`/api/business/completeness?club=${encodeURIComponent(clubId)}`, { cache: 'no-store' })
        if (!r.ok) return
        const j = await r.json() as BizCompleteness
        if (live && Array.isArray(j.items)) setData(j)
      } catch { /* کارتِ راهنما؛ خطایش صفحه را آزار نمی‌دهد */ }
    })()
    return () => { live = false }
  }, [clubId])
  if (!data) return null
  return <BizCompletenessCard subject="باشگاه" data={data} onGo={onGo} />
}
