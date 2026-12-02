import { IMG } from './imagery'
import { Photo } from './Photo'

/* ─────────────────────────────────────────────────────────────
   «در یک نگاه» + روایت.

   ⚠️ فقط حقیقت‌های قابلِ دفاع، تاریخ‌دار (الگوی Airbnb): شمارِ بخش‌های
   پلتفرم، استان‌هایی که ثبت از آن‌ها ممکن است، رزروِ شبانه‌روزی و اپِ رسمی.
   شمارِ کاربر یا باشگاه عمداً نیست — عددِ ساختگی یا گردشده ممنوع است و
   عددِ واقعیِ پیش از رونمایی هنوز کوچک است. هر حقیقتی که عوض شد، این‌جا هم.
   ───────────────────────────────────────────────────────────── */

const FACTS = [
  { n: '۸', l: 'بخش تخصصی در یک پلتفرم، از باشگاه تا خدمات فنی' },
  { n: '۳۱', l: 'استان کشور که ثبت‌نام و معرفی از آن‌ها ممکن است' },
  /* «۲۴ ساعته» نه: خانه‌های رزرو از ساعتِ کاریِ هر باشگاه می‌آیند — فقط *ثبتِ* رزرو شبانه‌روزی است */
  { n: 'آنلاین', l: 'رزرو میز در هر ساعت از شبانه‌روز، با پرداخت از درگاه بانکی' },
  { n: 'اندروید و iOS', l: 'اپ رسمی در کافه‌بازار و وب‌اپ آیفون' },
]

export function CompanyFacts() {
  return (
    <>
      <section className="co-wrap" aria-labelledby="co-facts-h">
        <h2 id="co-facts-h" className="sr-only">بیلیارد هاب در یک نگاه</h2>
        <div className="co-facts ab-reveal">
          {FACTS.map(f => (
            <div key={f.l} className="co-fact">
              <span className="co-fact-n">{f.n}</span>
              <span className="co-fact-l">{f.l}</span>
            </div>
          ))}
        </div>
        <p className="co-facts-note">به‌روزرسانی آذر ۱۴۰۵</p>
      </section>

      <section className="co-section" aria-labelledby="co-story-h">
        <div className="co-wrap co-story">
          <div className="co-story-copy ab-reveal">
            <p className="co-eyebrow">داستان ما</p>
            <h2 id="co-story-h" className="co-h2">یک جای مشترک برای همه بیلیارد ایران</h2>
            <p className="co-lead">
              بیلیارد در ایران بازیکن دارد، باشگاه دارد، مربی و داور دارد، فروشگاه و متخصص فنی هم دارد؛ اما هرکدام جدا از دیگری کار می‌کرد و جایی نبود که همه همدیگر را پیدا کنند و به هم اعتماد کنند
            </p>
            <p className="co-story-quote">
              بیلیارد هاب برای همین ساخته شد، تا این بخش‌های جدا در یک پلتفرم حرفه‌ای به هم وصل شوند و صنعت بیلیارد ایران با ابزار امروزی رشد کند
            </p>
          </div>
          <div className="co-story-media ab-reveal" aria-hidden>
            <figure><Photo img={IMG.handshake} sizes="(min-width: 1024px) 28vw, 60vw" alt="" /></figure>
            <figure><Photo img={IMG.chalk} sizes="(min-width: 1024px) 18vw, 40vw" alt="" /></figure>
            <figure><Photo img={IMG.pocket} sizes="(min-width: 1024px) 18vw, 40vw" alt="" /></figure>
          </div>
        </div>
      </section>
    </>
  )
}
