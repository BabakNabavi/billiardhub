import Link from 'next/link'
import { ArrowLeft, Trophy, Megaphone, Building2, Newspaper } from 'lucide-react'
import { IMG } from './imagery'
import { Photo } from './Photo'
import { PARTNER_SUBJECT, PRESS_SUBJECT, COOP_SUBJECT, contactHref } from '@/lib/contact-subjects'

/* ─────────────────────────────────────────────────────────────
   همکاری با بیلیارد هاب — مسیرِ جدا برای اسپانسر، تبلیغ‌دهنده، شریکِ تجاری
   و رسانه (الگوی Stripe/Microsoft: هر مخاطب کارتِ خودش). هر کارت فرمِ «تماس
   با ما» را با موضوعِ همان نیاز باز می‌کند، تبلیغات به صفحه‌ی خودش می‌رود.
   ⚠️ هیچ وعده‌ی مشخصی (بازدید، مخاطب، قیمت) این‌جا داده نمی‌شود.
   ───────────────────────────────────────────────────────────── */

const ITEMS = [
  { Icon: Trophy, title: 'اسپانسری مسابقات و رویدادها', text: 'از مسابقات و رویدادهای بیلیارد حمایت کنید و نام برندتان را کنار جامعه این ورزش ببینید', href: contactHref(PARTNER_SUBJECT), go: 'درخواست همکاری' },
  { Icon: Megaphone, title: 'تبلیغات و جایگاه‌های ویژه', text: 'جایگاه‌های تبلیغاتی سایت با تعرفه مشخص، برای دیده‌شدن نزد علاقه‌مندان بیلیارد', href: '/advertise', go: 'جایگاه‌ها و تعرفه‌ها' },
  { Icon: Building2, title: 'همکاری تجاری', text: 'برای برندها، واردکنندگان و باشگاه‌هایی که می‌خواهند در کنار بیلیارد هاب رشد کنند', href: contactHref(COOP_SUBJECT), go: 'گفت‌وگو با ما' },
  { Icon: Newspaper, title: 'رسانه و مطبوعات', text: 'درخواست مصاحبه، اطلاعات و تصاویر رسمی بیلیارد هاب برای رسانه‌ها', href: contactHref(PRESS_SUBJECT), go: 'ارتباط با روابط عمومی' },
]

export function CompanyPartner() {
  return (
    <section className="co-section co-partner" aria-labelledby="co-partner-h">
      <div className="co-partner-bg" aria-hidden><Photo img={IMG.break} sizes="100vw" alt="" /></div>
      <div className="co-wrap">
        <div className="co-head ab-reveal">
          <p className="co-eyebrow">همکاری با ما</p>
          <h2 id="co-partner-h" className="co-h2">در رشد بیلیارد ایران شریک شوید</h2>
          <p className="co-lead">برای اسپانسرها، برندها و رسانه‌ها مسیرهای مشخصی ساخته‌ایم؛ هر درخواست مستقیم به تیم همکاری‌های بیلیارد هاب می‌رسد</p>
        </div>
        <ul className="co-pcards" role="list">
          {ITEMS.map(({ Icon, title, text, href, go }) => (
            <li key={title} className="ab-reveal">
              <Link href={href} prefetch={false} className="co-pcard">
                <span className="co-pcard-ic" aria-hidden><Icon size={22} /></span>
                <h3 className="co-h3">{title}</h3>
                <p className="co-text">{text}</p>
                <span className="co-pcard-go">{go}<ArrowLeft size={16} aria-hidden /></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
