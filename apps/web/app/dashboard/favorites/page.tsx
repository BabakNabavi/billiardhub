import type { Metadata } from 'next'
import { MyFavorites } from '@/components/favorites/MyFavorites'

/* «علاقه‌مندی‌ها» (آذرِ ۱۴۰۵) — فهرستِ خصوصی، سمتِ کلاینت خوانده می‌شود؛
   noindex از layoutِ داشبورد */
export const metadata: Metadata = { title: 'علاقه‌مندی‌ها' }

export default function FavoritesPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <MyFavorites />
    </div>
  )
}
