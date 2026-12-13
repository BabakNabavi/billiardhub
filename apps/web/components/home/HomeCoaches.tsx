/* ─────────────────────────────────────────────────────────────
   سکشنِ «مربیان» صفحه‌ی اصلی، بینِ بیلیارد بازار و فروشندگان (آذرِ ۱۴۰۵).

   چهار مربیِ تازه‌ثبت‌نام (lib/home-coaches)، در موبایل دوتایی‌دوتایی و بی
   اسکرولِ افقی، با «نمایش همه» زیرش — به سبکِ کارت‌های پیشنهادِ لینکدین
   (خواستِ مالک): نوارِ کاور، عکسِ گرد روی لبه‌اش، نام، رشته‌ها و قرصِ آبی.
   Server Component است؛ هیچ JSای به باندلِ صفحه‌ی اصلی اضافه نمی‌کند.
   مربی‌ای نباشد ⟵ کلِ سکشن نمی‌آید.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { ArrowLeft, MapPin, Star } from 'lucide-react'
import { faDec, toFaDigits } from '../../lib/jalali'
import VerifiedBadge from '../VerifiedBadge'
import type { HomeCoach } from '../../lib/home-coaches'
import './home-coaches.css'

function CoachCard({ c }: { c: HomeCoach }) {
  return (
    <Link prefetch={false} href={`/coaches/${encodeURIComponent(c.slug)}`} className="hco-card">
      {c.cover
        ? <span className="hco-cover" aria-hidden style={{ backgroundImage: `url("${c.cover.replace(/"/g, '%22')}")` }} />
        : (
          /* بی‌کاور ⟵ همان پوسترِ کارتِ /coaches (components/coach/list/CoachCard) به رنگِ زرد */
          <span className="hco-cover hco-poster" aria-hidden>
            <span className="hco-poster-hair" />
            <img className="hco-poster-mark" src="/images/Logo/bh-mark-white-v13.webp" alt="" loading="lazy" decoding="async" />
          </span>
        )}
      <span className="hco-av">
        {c.photo
          ? <img src={c.photo} alt="" loading="lazy" decoding="async" />
          : <span className="hco-av-glyph" aria-hidden>{c.name.charAt(0)}</span>}
      </span>
      <span className="hco-name">
        {c.name}
        {c.verified && <VerifiedBadge title="مربی تأیید شده" />}
      </span>
      {c.ratingCount > 0 && c.ratingAvg > 0 && (
        <span className="home-rate hco-rate" aria-label={`امتیاز ${faDec(c.ratingAvg, 1)} از ۵، از ${toFaDigits(c.ratingCount)} نظر`}>
          <Star size={12} style={{ color: '#F5A623', fill: '#F5A623' }} aria-hidden />
          <b aria-hidden>{faDec(c.ratingAvg, 1)}</b>
          <span aria-hidden>({toFaDigits(c.ratingCount)} نظر)</span>
        </span>
      )}
      {c.disciplines.length > 0 && <span className="hco-sub">{c.disciplines.join(' · ')}</span>}
      {c.city && (
        <span className="hco-city"><MapPin size={12} aria-hidden />{c.city}</span>
      )}
      <span className="hco-fill" aria-hidden />
      <span className="hco-cta">مشاهده پروفایل</span>
    </Link>
  )
}

export function HomeCoaches({ coaches }: { coaches: HomeCoach[] }) {
  if (!coaches.length) return null
  return (
    <section className="hco-section" aria-labelledby="hco-title">
      <div className="hco-in">
        <div className="hco-hd home-sec-hd">
          <h2 id="hco-title" className="sec-title" style={{ fontSize: 'clamp(20px,2.84vw,37px)' }}>مربیان</h2>
          <Link prefetch={false} href="/coaches" className="see-all-lq home-hd-link">
            مشاهده همه <ArrowLeft size={12} aria-hidden />
          </Link>
        </div>
        <ul className="hco-grid" role="list">
          {coaches.map(c => <li key={c.slug}><CoachCard c={c} /></li>)}
        </ul>
        <Link prefetch={false} href="/coaches" className="home-show-all hco-show-all">نمایش همه</Link>
      </div>
    </section>
  )
}
