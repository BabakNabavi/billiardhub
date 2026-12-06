/* یک ردیف در «علاقه‌مندی‌ها» — عکس، نام، نوع و شهر، و حذف از فهرست */

import Link from 'next/link'
import { HeartOff } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { Button } from '../ui/Button'
import { thumbUrl } from '../../lib/media/thumb'

export interface FavItem { type: 'club' | 'coach'; id: string; name: string; city: string; photo: string; href: string }

/* data URLِ بزرگ (پروفایل‌های قدیمی) ⟵ آدمک؛ نشانیِ Storage ⟵ نسخه‌ی کوچک */
const avatarSrc = (s: string) => /^https?:|^\//.test(s) ? thumbUrl(s, 96, 70) : s.startsWith('data:') && s.length < 40_000 ? s : ''

export function FavoriteRow({ it, busy, onRemove }: { it: FavItem; busy: boolean; onRemove: (it: FavItem) => void }) {
  const kind = it.type === 'club' ? 'باشگاه' : 'مربی'
  return (
    <li className="flex items-center gap-3 rounded-card border border-line/10 bg-surface p-3">
      <Link href={it.href} className="flex min-w-0 flex-1 items-center gap-3 rounded-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
        <Avatar src={avatarSrc(it.photo)} size={48} className="shrink-0" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">{it.name}</span>
          <span className="mt-1 block text-xs text-ink-3">{[kind, it.city].filter(Boolean).join(' · ')}</span>
        </span>
      </Link>
      <Button size="sm" variant="ghost" loading={busy} onClick={() => onRemove(it)} aria-label={`حذف ${it.name} از علاقه‌مندی‌ها`}>
        <HeartOff size={16} aria-hidden />
        <span className="hidden sm:inline">حذف</span>
      </Button>
    </li>
  )
}
