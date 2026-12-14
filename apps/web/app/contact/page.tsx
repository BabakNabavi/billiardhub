import Link from 'next/link'
import { Mail, Phone, MapPin, ChevronDown, ArrowLeft } from 'lucide-react'
import { ContactForm } from '@/components/contact/ContactForm'
import { CopyEmailButton } from '@/components/contact/CopyEmailButton'
import { ContactIntents } from '@/components/contact/ContactIntents'
import { DirectionsMenu } from '@/components/DirectionsMenu'
import '@/styles/company.css'
import '@/styles/reveal.css'

/* ─────────────────────────────────────────────────────────────
   تماس با ما — بازطراحیِ آذرِ ۱۴۰۵ (هم‌خانواده‌ی «درباره ما»، styles/company.css).

   الگوی صفحه‌های Contactِ پلتفرم‌های جهانی (Stripe، Microsoft): اول «چه نیازی
   دارید؟» با کارت به تفکیکِ مخاطب — همکاری و اسپانسری، پشتیبانی، تبلیغات،
   رسانه، کسب‌وکارها — بعد راه‌های مستقیم، بعد فرم کنارِ پرسش‌های پرتکرار، و در
   پایان هویتِ حقوقی. کارتِ موضوع‌دار همان فرمِ این صفحه را با موضوعش پر می‌کند.
   Server Component؛ فقط فرم، کارت‌ها و دکمه‌ی کپی کلاینتی‌اند.
   ───────────────────────────────────────────────────────────── */

const EMAIL = 'info@billiardhub.net'
const PHONE = '۰۲۱-۲۲۸۵۹۵۵۱'
const PHONE_DIAL = '02122859551'
const ADDRESS = 'تهران، پاسداران، خیابان شهید محمود گل نبی، پلاک ۳۶'

const LINK = 'font-semibold text-gold-text underline-offset-4 hover:underline'
const FAQ = [
  {
    q: 'پاسخ پیام من کجا می‌آید؟',
    a: <>هر پیام یک تیکت می‌سازد؛ اگر هنگام ارسال وارد حساب باشید پاسخ در بخش <Link href="/support" className={LINK}>تیکت‌های من</Link> ثبت می‌شود و در غیر این صورت از راه ایمیل یا شماره‌ای که نوشته‌اید پیگیری می‌شود</>,
  },
  {
    q: 'کد پستی یا اطلاعات بانکی‌ام قفل شده، چطور تغییرش بدهم؟',
    a: <>این دو بعد از استعلام قفل می‌شوند؛ در فرم همین صفحه موضوع «درخواست تغییر کد پستی» یا «درخواست ویرایش اطلاعات بانکی» را انتخاب کنید</>,
  },
  {
    q: 'برای تبلیغات در سایت با چه کسی صحبت کنم؟',
    a: <>جایگاه‌های تبلیغاتی و تعرفه‌ها در صفحه <Link href="/advertise" className={LINK}>تبلیغات</Link> است و درخواست از همان‌جا ثبت می‌شود</>,
  },
  {
    q: 'چطور باشگاه یا پروفایل حرفه‌ای‌ام را ثبت کنم؟',
    a: <><Link href="/register" className={LINK}>حساب بسازید</Link> و از داشبورد، پروفایل باشگاه، مربی، داور یا فروشگاه خود را بسازید تا بعد از بررسی منتشر شود</>,
  },
]

export default function ContactPage() {
  return (
    <div className="co-page">
      {/* ═══ سربرگ + تماس به تفکیکِ نیاز ═══ */}
      <section className="co-hero" aria-labelledby="co-contact-h">
        <div className="co-wrap">
          <div className="co-head ab-in">
            <p className="co-eyebrow">تماس با ما</p>
            <h1 id="co-contact-h" className="co-h1">چطور می‌توانیم کمک کنیم؟</h1>
            <p className="co-lead">موضوع خود را انتخاب کنید تا درخواستتان با موضوع درست ثبت و سریع‌تر پیگیری شود</p>
          </div>
          <ContactIntents />
        </div>
      </section>

      {/* ═══ راه‌های مستقیم ═══ */}
      <section className="co-wrap" aria-labelledby="co-channels-h">
        <h2 id="co-channels-h" className="co-h3 mb-4">راه‌های مستقیم ارتباط</h2>
        <ul className="co-channels" role="list">
          <li className="co-channel ab-reveal">
            <span className="co-value-ic" aria-hidden><Mail size={22} /></span>
            <div className="co-channel-body">
              <span className="co-text">ایمیل</span>
              <a href={`mailto:${EMAIL}`} dir="ltr" className="co-channel-v self-start">{EMAIL}</a>
              <div className="-ms-3"><CopyEmailButton email={EMAIL} /></div>
            </div>
          </li>
          <li className="co-channel ab-reveal">
            <span className="co-value-ic" aria-hidden><Phone size={22} /></span>
            <div className="co-channel-body">
              <span className="co-text">تلفن</span>
              <a href={`tel:${PHONE_DIAL}`} dir="ltr" className="co-channel-v self-start">{PHONE}</a>
              <a href={`tel:${PHONE_DIAL}`} className="co-link self-start">تماس مستقیم</a>
            </div>
          </li>
          <li className="co-channel ab-reveal">
            <span className="co-value-ic" aria-hidden><MapPin size={22} /></span>
            <div className="co-channel-body">
              <span className="co-text">دفتر مرکزی</span>
              <address className="co-channel-v not-italic">{ADDRESS}</address>
              {/* انتخابِ اپ: گوگل، نشان، ویز (آذرِ ۱۴۰۵) */}
              <DirectionsMenu target={{ address: ADDRESS }} wrapClassName="relative self-start" className="co-link">
                مسیریابی در نقشه
              </DirectionsMenu>
            </div>
          </li>
        </ul>
      </section>

      {/* ═══ فرم + پرسش‌های پرتکرار ═══ */}
      <section id="form" className="co-section scroll-mt-24" aria-labelledby="co-form-h">
        <div className="co-wrap grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="ab-reveal rounded-hero bg-surface p-6 shadow-e2 sm:p-8 lg:col-span-7 lg:p-12">
            <h2 id="co-form-h" className="co-h2">پیام بگذارید</h2>
            <p className="co-text mb-8 mt-2">برای دیدن پاسخ در تیکت‌های من، پیش از ارسال وارد حساب شوید</p>
            <ContactForm />
          </div>

          <aside className="flex flex-col gap-6 lg:col-span-5" aria-labelledby="ct-faq">
            <h2 id="ct-faq" className="co-h3 ab-reveal">پیش از نوشتن، شاید جوابتان اینجا باشد</h2>
            <div className="flex flex-col gap-3">
              {FAQ.map(item => (
                <details key={item.q} className="ab-reveal group rounded-panel border border-line/10 bg-surface open:shadow-e1">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-panel px-6 py-4 text-body font-semibold text-ink transition-colors duration-base hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <ChevronDown size={18} aria-hidden className="shrink-0 text-ink-2 transition-transform duration-base group-open:rotate-180" />
                  </summary>
                  <p className="px-6 pb-6 text-body text-ink-2">{item.a}</p>
                </details>
              ))}
            </div>
            <Link href="/about" prefetch={false} className="co-link ab-reveal self-start">
              بیشتر درباره بیلیارد هاب بدانید <ArrowLeft size={16} aria-hidden />
            </Link>
          </aside>
        </div>
      </section>

      {/* ═══ هویتِ حقوقی ═══ */}
      <section className="co-wrap pb-16" aria-label="مالک پلتفرم">
        <p className="co-text border-t border-line/10 pt-6">
          بیلیارد هاب برند ثبت‌شده شرکت بازرگانی آرتا تجارت بین‌الملل آپادانا است و نماد اعتماد الکترونیکی دارد
        </p>
      </section>
    </div>
  )
}
