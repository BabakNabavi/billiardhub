'use client'
import Link from 'next/link'
import { useId, useState } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import type { ProfileEditLink } from '../../lib/profile-edit-links'

/* ─────────────────────────────────────────────────────────────
   «ویرایش پروفایل» — یک گزینه در منوی آدمک که ویرایشِ همه‌ی نقش‌ها و
   حسابِ کاربری را در خودش جمع می‌کند (آذرِ ۱۴۰۵).

   کاربرِ چندنقشی (باشگاه‌دار + فروشنده + مربی + …) هر «ویرایش …» را یک
   ردیفِ جدا می‌دید؛ منو روی گوشی از صفحه بیرون می‌زد. حالا:
   · فقط یک مقصد ⟵ پیوندِ مستقیمِ «ویرایش پروفایل»
   · بیشتر ⟵ دکمه‌ی بازشونده با زیرفهرست (aria-expanded)

   پیوندهای حساب فقط در منوی آدمک‌اند؛ منوی همبرگری فقط بخش‌های سایت را دارد
   (خواستِ مالک — تکرارِ همان فهرست در دو جا اضافه بود).
   ───────────────────────────────────────────────────────────── */

const ACCOUNT = { href: '/profile/me', short: 'حساب کاربری (نام و شماره)' }
const TITLE = 'ویرایش پروفایل'

/** ردیفِ منوی آدمک — همه‌ی ردیف‌های آن منو همین کلاس را می‌گیرند (Navbar) */
export const MENU_ROW = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-ink/55 no-underline transition-colors hover:bg-ink/[.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
const SUB_ROW = 'block rounded-lg px-3 py-2 text-sm font-medium text-ink/60 no-underline transition-colors hover:bg-ink/[.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

type Props = {
  edits: readonly ProfileEditLink[]
  onNavigate: () => void
}

export function EditProfileMenu({ edits, onNavigate }: Props) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const items = [...edits.map(e => ({ href: e.href, short: e.short })), ACCOUNT]
  const icon = <Pencil size={13} aria-hidden className="shrink-0 text-gold-deep" />

  /* یک مقصد ⟵ زیرمنو بی‌معناست */
  const [only] = items
  if (only && items.length === 1) {
    return (
      <Link prefetch={false} href={only.href} onClick={onNavigate} className={MENU_ROW}>
        {icon}<span className="min-w-0 leading-tight">{TITLE}</span>
      </Link>
    )
  }

  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(o => !o)}
        className={`${MENU_ROW} cursor-pointer border-0 bg-transparent`}>
        {icon}
        <span className="min-w-0 flex-1 leading-tight">{TITLE}</span>
        <ChevronDown size={14} aria-hidden className={`shrink-0 text-ink/40 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id={panelId} className="m-0 mb-1 ms-4 list-none border-s-2 border-gold/30 p-0 ps-1">
          {items.map(it => (
            <li key={it.href}>
              <Link prefetch={false} href={it.href} onClick={onNavigate} className={SUB_ROW}>{it.short}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
