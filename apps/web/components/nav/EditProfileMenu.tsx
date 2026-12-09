'use client'
import Link from 'next/link'
import { useId, useState } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import type { ProfileEditLink } from '../../lib/profile-edit-links'

/* ─────────────────────────────────────────────────────────────
   «ویرایش پروفایل» — یک گزینه در منوی کاربر که ویرایشِ همه‌ی نقش‌ها و
   حسابِ کاربری را در خودش جمع می‌کند (آذرِ ۱۴۰۵).

   کاربرِ چندنقشی (باشگاه‌دار + فروشنده + مربی + …) هر «ویرایش …» را یک
   ردیفِ جدا می‌دید؛ منو روی گوشی از صفحه بیرون می‌زد. حالا:
   · فقط یک مقصد ⟵ پیوندِ مستقیمِ «ویرایش پروفایل»
   · بیشتر ⟵ دکمه‌ی بازشونده با زیرفهرست (aria-expanded)

   دو نما: `list` برای منوی آدمک و `tile` برای کاشی‌های منوی همبرگری.
   ───────────────────────────────────────────────────────────── */

const ACCOUNT = { href: '/profile/me', short: 'حساب کاربری (نام و شماره)' }

type Props = {
  edits: readonly ProfileEditLink[]
  onNavigate: () => void
  variant: 'list' | 'tile'
}

const TITLE = 'ویرایش پروفایل'

/** ردیفِ منوی آدمک — همه‌ی ردیف‌های آن منو همین کلاس را می‌گیرند (Navbar) */
export const MENU_ROW = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-ink/55 no-underline transition-colors hover:bg-ink/[.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
const TILE = 'flex min-h-11 w-full items-center gap-2 rounded-xl border border-line/[.08] bg-white/70 px-3 text-start text-sm font-semibold text-ink no-underline transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

export function EditProfileMenu({ edits, onNavigate, variant }: Props) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const items = [...edits.map(e => ({ href: e.href, short: e.short })), ACCOUNT]
  const icon = <Pencil size={13} aria-hidden className="shrink-0 text-gold-deep" />

  /* یک مقصد ⟵ زیرمنو بی‌معناست */
  const [only] = items
  if (only && items.length === 1) {
    const link = (
      <Link prefetch={false} href={only.href} onClick={onNavigate} className={variant === 'list' ? MENU_ROW : TILE}>
        {icon}<span className="min-w-0 leading-tight">{TITLE}</span>
      </Link>
    )
    return variant === 'list' ? link : <li>{link}</li>
  }

  const toggle = (
    <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(o => !o)}
      className={`${variant === 'list' ? MENU_ROW : TILE} cursor-pointer border-solid ${variant === 'list' ? 'border-0 bg-transparent' : ''}`}>
      {icon}
      <span className="min-w-0 flex-1 leading-tight">{TITLE}</span>
      <ChevronDown size={14} aria-hidden className={`shrink-0 text-ink/40 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
    </button>
  )

  const panel = open && (
    <ul id={panelId} className={`m-0 list-none p-0 ${variant === 'list' ? 'mb-1 border-s-2 border-gold/30 ms-4 ps-1' : 'grid grid-cols-2 gap-2 rounded-xl bg-gold/[.06] p-2'}`}>
      {items.map(it => (
        <li key={it.href}>
          <Link prefetch={false} href={it.href} onClick={onNavigate}
            className={variant === 'list'
              ? 'block rounded-lg px-3 py-2 text-sm font-medium text-ink/60 no-underline transition-colors hover:bg-ink/[.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
              : 'flex min-h-11 items-center rounded-lg bg-white/80 px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'}>
            {it.short}
          </Link>
        </li>
      ))}
    </ul>
  )

  if (variant === 'list') return <div>{toggle}{panel}</div>
  return (
    <>
      <li>{toggle}</li>
      {panel && <li className="col-span-2">{panel}</li>}
    </>
  )
}
