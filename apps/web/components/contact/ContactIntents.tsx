'use client'

import Link from 'next/link'
import type { ComponentType } from 'react'
import { ArrowLeft, LifeBuoy, Handshake, Megaphone, Newspaper, Store, MessageSquareHeart } from 'lucide-react'
import { PARTNER_SUBJECT, PRESS_SUBJECT, COOP_SUBJECT, CONTACT_SUBJECT_EVENT, type ContactSubject } from '@/lib/contact-subjects'

/* ─────────────────────────────────────────────────────────────
   تماس به تفکیکِ نیاز (الگوی Stripe/Microsoft) — به‌جای یک فرمِ همه‌کاره،
   هر مخاطب کارتِ خودش را دارد. کارتِ موضوع‌دار فرمِ همین صفحه را با همان
   موضوع پر می‌کند و به آن می‌رود، بی بارگذاریِ دوباره: نشانی با
   history.replaceState عوض می‌شود (قابلِ اشتراک) و رویدادِ
   `bh:contact-subject` را ContactForm می‌شنود.
   ───────────────────────────────────────────────────────────── */

type Intent = {
  Icon: ComponentType<{ size?: number }>
  title: string
  text: string
  go: string
  feature?: boolean
} & ({ subject: ContactSubject; href?: never } | { href: string; subject?: never })

const INTENTS: Intent[] = [
  { Icon: Handshake, title: 'همکاری و اسپانسری', text: 'حمایت از مسابقات و رویدادها و همکاری برندها با بیلیارد هاب', go: 'ارسال درخواست همکاری', subject: PARTNER_SUBJECT, feature: true },
  { Icon: LifeBuoy, title: 'پشتیبانی کاربران', text: 'حساب کاربری، رزرو، پرداخت یا هر مشکلی در استفاده از سایت', go: 'ثبت درخواست پشتیبانی', subject: 'پشتیبانی' },
  { Icon: Megaphone, title: 'تبلیغات', text: 'جایگاه‌های تبلیغاتی سایت، تعرفه‌ها و ثبت مستقیم درخواست', go: 'جایگاه‌ها و تعرفه‌ها', href: '/advertise' },
  { Icon: Newspaper, title: 'رسانه و مطبوعات', text: 'درخواست مصاحبه، اطلاعات و تصاویر رسمی بیلیارد هاب', go: 'ارتباط با روابط عمومی', subject: PRESS_SUBJECT },
  { Icon: Store, title: 'باشگاه‌ها و کسب‌وکارها', text: 'ثبت باشگاه، فروشگاه یا تولیدی و همکاری تجاری با پلتفرم', go: 'گفت‌وگو با ما', subject: COOP_SUBJECT },
  { Icon: MessageSquareHeart, title: 'پیشنهاد و انتقاد', text: 'نظرتان درباره بیلیارد هاب را مستقیم به تیم ما برسانید', go: 'نوشتن پیشنهاد', subject: 'پیشنهاد و انتقاد' },
]

function pick(subject: ContactSubject) {
  history.replaceState(null, '', `?subject=${encodeURIComponent(subject)}#form`)
  window.dispatchEvent(new CustomEvent<string>(CONTACT_SUBJECT_EVENT, { detail: subject }))
}

export function ContactIntents() {
  return (
    <ul className="co-intents" role="list">
      {INTENTS.map(it => {
        const cls = `co-intent${it.feature ? ' co-intent-feature' : ''}`
        const inner = (
          <>
            <span className="co-value-ic" aria-hidden><it.Icon size={22} /></span>
            <span className="co-h3 co-block">{it.title}</span>
            <span className="co-text co-block">{it.text}</span>
            <span className="co-pcard-go">{it.go}<ArrowLeft size={16} aria-hidden /></span>
          </>
        )
        return (
          <li key={it.title} className="ab-reveal">
            {it.href !== undefined
              ? <Link href={it.href} prefetch={false} className={cls}>{inner}</Link>
              : <button type="button" className={cls} onClick={() => { if (it.subject) pick(it.subject) }}>{inner}</button>}
          </li>
        )
      })}
    </ul>
  )
}
