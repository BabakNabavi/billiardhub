import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

/* ─────────────────────────────────────────────────────────────
   اعتماد و شفافیت + دعوتِ پایانی.
   فهرستِ حقیقت‌ها همان جدولِ مالکیتِ نسخه‌ی قبل است (جمله‌ی مالک، آبانِ ۱۴۰۵)
   به‌اضافه‌ی دو حقیقتِ قابلِ سنجش: نمادِ اعتماد و پرداختِ بانکی. شماره‌ی ثبت،
   جایزه یا آمارِ ساختگی عمداً نیست.
   ───────────────────────────────────────────────────────────── */

const ROWS: Array<{ k: string; v: string; href?: string; ext?: boolean; ltr?: boolean }> = [
  { k: 'مالک', v: 'شرکت بازرگانی آرتا تجارت بین‌الملل آپادانا' },
  { k: 'برند', v: 'بیلیارد هاب، برند ثبت‌شده این شرکت' },
  { k: 'وب‌سایت شرکت', v: 'www.artaintl.com', href: 'https://www.artaintl.com', ext: true, ltr: true },
  { k: 'نماد اعتماد', v: 'دارای نماد اعتماد الکترونیکی (اینماد)' },
  { k: 'پرداخت', v: 'از طریق درگاه بانکی؛ اطلاعات کارت در بیلیارد هاب ذخیره نمی‌شود' },
  { k: 'قوانین', v: 'قوانین و مقررات و حریم خصوصی', href: '/terms' },
]

export function CompanyTrust() {
  return (
    <>
      <section className="co-section co-mist" aria-labelledby="co-trust-h">
        <div className="co-wrap co-trust">
          <div className="co-head co-head-flush ab-reveal">
            <div className="co-trust-marks" aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element -- نشانِ ثابت */}
              <img src="/images/Logo/bh-tile-256-v13.webp" alt="" width={56} height={56} loading="lazy" decoding="async" />
              {/* eslint-disable-next-line @next/next/no-img-element -- نشانِ ثابت */}
              <img src="/images/Logo/Arta.svg" alt="" width={56} height={56} loading="lazy" decoding="async" className="co-mark-wide" />
            </div>
            <p className="co-eyebrow">اعتماد و شفافیت</p>
            <h2 id="co-trust-h" className="co-h2">بیلیارد هاب متعلق به شرکت بازرگانی آرتا تجارت بین‌الملل آپادانا می‌باشد</h2>
          </div>
          <dl className="co-dl ab-reveal">
            {ROWS.map(r => (
              <div key={r.k} className="co-dl-row">
                <dt>{r.k}</dt>
                <dd>
                  {r.href ? (
                    r.ext
                      ? <a href={r.href} target="_blank" rel="noopener noreferrer"><span dir="ltr">{r.v}</span><span className="sr-only"> (در پنجره جدید)</span></a>
                      : <Link href={r.href} prefetch={false}>{r.v}</Link>
                  ) : r.v}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="co-section" aria-labelledby="co-close-h">
        <div className="co-wrap">
          <div className="co-close ab-reveal">
            <div className="co-head co-head-flush">
              <h2 id="co-close-h" className="co-h2">جای شما در بیلیارد هاب است</h2>
              <p className="co-lead">باشگاه دارید، مربی یا داورید، یا تجهیزات می‌سازید و می‌فروشید؟ پروفایل حرفه‌ای خودتان را بسازید</p>
            </div>
            <div className="co-close-actions">
              <Link href="/register" prefetch={false} className="co-btn co-btn-light">ساخت حساب</Link>
              <Link href="/contact" prefetch={false} className="co-btn co-btn-ghost">تماس با ما <ArrowLeft size={16} aria-hidden /></Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
