import { CompanyHero } from '@/components/about/CompanyHero'
import { CompanyFacts } from '@/components/about/CompanyFacts'
import { CompanyEcosystem } from '@/components/about/CompanyEcosystem'
import { CompanyPartner } from '@/components/about/CompanyPartner'
import { CompanyTrust } from '@/components/about/CompanyTrust'
import '@/styles/company.css'
import '@/styles/reveal.css'

/* ─────────────────────────────────────────────────────────────
   درباره ما — بازطراحیِ پنجم (آذرِ ۱۴۰۵): صفحه‌ی شرکتی در سطحِ پلتفرم‌های جهانی،
   برای اسپانسر و شریکِ تجاری (خواستِ مالک).

   ترتیب، از الگوی About پلتفرم‌های بزرگ (Microsoft، Stripe، Airbnb، Amazon):
   ۱) هیرو: جمله‌ی مأموریت + کنشِ همکاری   ۲) در یک نگاه: حقیقت‌های تاریخ‌دار
   ۳) داستان   ۴) هشت بخشِ پلتفرم   ۵) ارزش‌ها   ۶) همکاری با ما (اسپانسر، تبلیغ،
   تجاری، رسانه)   ۷) اعتماد و شفافیت (مالکیت، اینماد، پرداخت)   ۸) دعوت.
   نسخه‌ی قبل (صحنه‌ی WebGL و روایتِ GSAP) برداشته شد؛ متن‌های تأییدشده‌اش ماندند.
   Server Component — بی جاوااسکریپتِ اختصاصی؛ حرکت فقط CSS (styles/reveal.css).
   ───────────────────────────────────────────────────────────── */

export default function AboutPage() {
  return (
    <div className="co-page">
      <CompanyHero />
      <CompanyFacts />
      <CompanyEcosystem />
      <CompanyPartner />
      <CompanyTrust />
    </div>
  )
}
