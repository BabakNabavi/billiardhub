/* ─────────────────────────────────────────────────────────────
   «ویرایش پروفایل» روی صفحه‌ی عمومیِ خودِ صاحبِ پروفایل (آذرِ ۱۴۰۵، خواستِ مالک).

   مربی‌ای پرسید «چطور پروفایلم را ویرایش کنم؟»: پنلِ ویرایش فقط از داشبورد
   پیدا می‌شد و صاحبِ صفحه روی صفحه‌ی خودش هیچ راهی به آن نمی‌دید. حالا
   همان‌جا، کنارِ کنش‌های هدر. فقط وقتی سرور مالکیت را تأیید کرده (isOwner).
   پیوندِ هر نقش: lib/profile-edit-links
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { Pencil } from 'lucide-react'

export function OwnerEditLink({ href, label = 'ویرایش پروفایل', className = 'ch-hero-cta' }: {
  href: string
  label?: string
  className?: string
}) {
  return (
    <Link href={href} prefetch={false} className={className}>
      <Pencil size={16} aria-hidden />{label}
    </Link>
  )
}
