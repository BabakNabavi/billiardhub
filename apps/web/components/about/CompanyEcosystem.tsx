import Link from 'next/link'
import { Users, ShieldCheck, TrendingUp, Handshake } from 'lucide-react'
import { IMG, type Img } from './imagery'
import { Photo } from './Photo'
import { isClosedSection } from '@/lib/nav-gates'

/* ─────────────────────────────────────────────────────────────
   هشت بخشِ پلتفرم (کارت‌های عکس‌دار، الگوی «Learn more»ِ Amazon) و
   چهار ارزش در یک جمله (الگوی Microsoft).
   متنِ هر بخش و سه ارزشِ اول همان متنِ تأییدشده‌ی نسخه‌ی قبلِ «درباره ما» است.
   بخشِ بسته (lib/nav-gates، فعلاً بازیکنان) به رنکینگ می‌رود، نه به صفحه‌ی بسته.
   ───────────────────────────────────────────────────────────── */

const AREAS: Array<{ img: Img; name: string; href: string; line: string }> = [
  { img: IMG.clubs, name: 'باشگاه‌ها', href: '/clubs', line: 'ساعت کاری، میزها و رزرو آنلاین میز' },
  { img: IMG.tournaments, name: 'مسابقات', href: '/tournaments', line: 'ثبت‌نام آنلاین، جدول و نتایج' },
  { img: IMG.players, name: 'بازیکنان', href: '/players', line: 'پروفایل، سابقه مسابقات و جایگاه در رنکینگ' },
  { img: IMG.coaches, name: 'مربیان', href: '/coaches', line: 'مربیان با سطح و سابقه برای آموزش حرفه‌ای' },
  { img: IMG.referees, name: 'داوران', href: '/referees', line: 'داوری که مدرکش بررسی شده، نه فقط ادعا' },
  { img: IMG.sellers, name: 'فروشگاه‌ها', href: '/sellers', line: 'فروشگاه‌های تخصصی با محصولات و تماس مستقیم' },
  { img: IMG.manufacturers, name: 'تولیدکنندگان', href: '/manufacturers', line: 'سازندگان میز و تجهیزات با محصولات و گواهینامه' },
  { img: IMG.services, name: 'خدمات فنی', href: '/services', line: 'نصب، تعمیر و نگهداری میز و تجهیزات' },
]

const VALUES = [
  { Icon: Users, title: 'پیوند', line: 'جامعه بیلیارد را کنار هم می‌آوریم' },
  { Icon: ShieldCheck, title: 'حرفه‌ای‌گری', line: 'محیطی قابل اعتماد و ساختارمند می‌سازیم' },
  { Icon: TrendingUp, title: 'توسعه', line: 'از رشد و آینده این صنعت پشتیبانی می‌کنیم' },
  { Icon: Handshake, title: 'اعتماد', line: 'هویت اعضا تأیید می‌شود و پرداخت‌ها از درگاه بانکی انجام می‌شود' },
]

export function CompanyEcosystem() {
  return (
    <>
      <section id="co-eco" className="co-section co-mist scroll-mt-24" aria-labelledby="co-eco-h">
        <div className="co-wrap">
          <div className="co-head ab-reveal">
            <p className="co-eyebrow">پلتفرم</p>
            <h2 id="co-eco-h" className="co-h2">یک جامعه، هشت بخش</h2>
            <p className="co-lead">هر نقش صفحه خودش را دارد و همه در یک جا همدیگر را پیدا می‌کنند</p>
          </div>
          <ul className="co-eco" role="list">
            {AREAS.map(a => {
              const closed = isClosedSection(a.href)
              return (
                <li key={a.name} className="ab-reveal">
                  <Link href={closed ? '/ranking' : a.href} prefetch={false} className="co-eco-card">
                    <div className="co-eco-img"><Photo img={a.img} sizes="(min-width: 900px) 22vw, 46vw" alt="" /></div>
                    <div className="co-eco-body">
                      <h3 className="co-h3">{a.name}</h3>
                      <p className="co-eco-line">{closed ? 'جایگاه بازیکنان در رنکینگ' : a.line}</p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      <section className="co-section" aria-labelledby="co-values-h">
        <div className="co-wrap">
          <div className="co-head ab-reveal">
            <p className="co-eyebrow">ارزش‌ها</p>
            <h2 id="co-values-h" className="co-h2">اصولی که کنار نمی‌گذاریم</h2>
          </div>
          <ul className="co-values" role="list">
            {VALUES.map(({ Icon, title, line }) => (
              <li key={title} className="co-value ab-reveal">
                <span className="co-value-ic" aria-hidden><Icon size={22} /></span>
                <h3 className="co-h3">{title}</h3>
                <p className="co-text">{line}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
