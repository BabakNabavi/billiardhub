import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { IMG } from './imagery'
import { Photo } from './Photo'
import { PARTNER_SUBJECT, contactHref } from '@/lib/contact-subjects'

/* ─────────────────────────────────────────────────────────────
   هیروی «درباره ما» — الگوی صفحه‌های About جهانی (Microsoft، Stripe):
   یک جمله‌ی مأموریت، یک جمله‌ی دامنه، و دو کنش — همکاری (برای اسپانسر و
   شریکِ تجاری، مخاطبِ اصلیِ این صفحه) و آشنایی با پلتفرم. هیروی جمع‌وجور و
   روشن (سلیقه‌ی مالک)، عکس در قاب کنارش.
   ───────────────────────────────────────────────────────────── */

export function CompanyHero() {
  return (
    <section className="co-hero" aria-labelledby="co-hero-h">
      <div className="co-wrap co-hero-grid">
        <div className="co-hero-copy ab-in">
          <p className="co-eyebrow">درباره بیلیارد هاب</p>
          <h1 id="co-hero-h" className="co-h1">زیرساخت دیجیتال بیلیارد ایران را می‌سازیم</h1>
          <p className="co-lead">
            بیلیارد هاب باشگاه‌ها، بازیکنان، مربیان، داوران، فروشگاه‌ها و سازندگان را در یک پلتفرم حرفه‌ای کنار هم می‌آورد؛ از رزرو آنلاین میز و مسابقات تا رنکینگ و بازار تجهیزات
          </p>
          <div className="co-hero-actions">
            <Link href={contactHref(PARTNER_SUBJECT)} prefetch={false} className="co-btn co-btn-primary">
              همکاری و اسپانسری
            </Link>
            <a href="#co-eco" className="co-btn co-btn-gold">
              آشنایی با پلتفرم <ArrowLeft size={16} aria-hidden />
            </a>
          </div>
        </div>
        <div className="co-hero-media ab-in">
          <Photo img={IMG.hero} priority sizes="(min-width: 1024px) 55vw, 100vw" />
          <span className="co-hero-tag">
            {/* eslint-disable-next-line @next/next/no-img-element -- نشانِ ثابت */}
            <img src="/images/Logo/bh-tile-256-v13.webp" alt="" width={20} height={20} />
            <span dir="ltr">billiardhub.net</span>
          </span>
        </div>
      </div>
    </section>
  )
}
