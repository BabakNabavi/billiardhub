/* ─────────────────────────────────────────────────────────────
   کارتِ مربی در فهرست — شبکه‌ای و فهرستی (از CoachesClient جدا شد، آذرِ ۱۴۰۵).

   بی‌state و بی‌'use client': صفحه‌های شهری (سرور) هم همین را رندر می‌کنند.
   ظاهرِ قبلیِ کارت (استایلِ درون‌خطی) دست نخورده؛ ردیفِ تازه‌ی «امتیاز،
   سالِ شروع و هزینه» با Tailwind است.

   ── چرا بدونِ واژه‌ی نقش و با خطِ عمودی ──
   کارت قبلا «اسنوکر · پاکت بیلیارد · هی‌بال» با واژه‌ی نقش جلویش
   بود: آن واژه روی صفحه‌ی مربیان تکراری است و نقطه‌ها بینِ
   عبارت‌های دوکلمه‌ای گم می‌شدند.
   ───────────────────────────────────────────────────────────── */

import Link from 'next/link'
import { Star } from 'lucide-react'
import VerifiedBadge from '@/components/VerifiedBadge'
import RoleAvatar from '@/components/profile/RoleAvatar'
import { SPEC_SEP, PIN_GREEN } from '@/lib/profile-cards'
import { disciplineLabel } from '@/lib/coach/meta'
import { priceShort, type CoachCardData } from '@/lib/coach/list-card'
import { toFaDigits } from '@/lib/jalali'
import { cardCitiesLabel } from '@/lib/coach/cities'

const GOLD = '#0A66C2'
const TEXT = '#111110'
/* 0.52 measured 3.9:1 on the card (Lighthouse contrast, Nov 2026); 0.64 passes 4.5:1 */
const TEXT_S = 'rgba(17,17,16,0.64)'
const TEXT_M = 'rgba(17,17,16,0.28)'

const faRating = (n: number) => n.toLocaleString('fa-IR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** «★ ۴٫۸ (۱۲)» و «از ۱۳۹۸» — فقط چیزی که واقعاً ثبت شده؛ امتیازِ بی‌نظر نشان داده نمی‌شود */
function MetaRow({ c, center }: { c: CoachCardData; center?: boolean }) {
  const hasRating = c.ratingCount > 0
  if (!hasRating && !c.since) return null
  return (
    <p className={`m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2 ${center ? 'justify-center' : ''}`}>
      {hasRating && (
        <span className="inline-flex items-center gap-1"
          aria-label={`امتیاز ${faRating(c.ratingAvg)} از ۵، از ${toFaDigits(c.ratingCount)} نظر`}>
          <Star size={12} aria-hidden className="fill-gold text-gold" />
          <b className="font-semibold text-ink" aria-hidden>{faRating(c.ratingAvg)}</b>
          <span aria-hidden>({toFaDigits(c.ratingCount)})</span>
        </span>
      )}
      {c.since && <span>مربیگری از {toFaDigits(c.since)}</span>}
    </p>
  )
}

/** هزینه — مبلغی که مربی گذاشته، وگرنه «توافقی» (تصمیمِ مالک) */
function PriceText({ c }: { c: CoachCardData }) {
  return c.sessionPrice > 0
    ? <><span className="font-normal text-ink-2">هر جلسه </span>{priceShort(c.sessionPrice)}</>
    : <><span className="font-normal text-ink-2">هزینه: </span>توافقی</>
}

/** آواتارِ استوری‌دار مستقیم به استوریِ پروفایل می‌رود (`?story=1` آن را باز می‌کند) —
 *  حلقه‌ی رنگی استوری را وعده می‌دهد؛ بی استوری همان آواتارِ ساده */
function StoryLink({ coach, href, grid, children }: { coach: CoachCardData; href: string; grid?: boolean; children: React.ReactNode }) {
  if (!coach.hasStory) return <>{children}</>
  return (
    <Link href={`${href}?story=1`} aria-label={`مشاهده استوری ${coach.name}`}
      className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
      style={grid ? { width: '58%' } : undefined}>
      {children}
    </Link>
  )
}

export function CoachCard({ coach, view, idx }: { coach: CoachCardData; view: 'grid' | 'list'; idx: number }) {
  const specText = coach.disciplines.length ? coach.disciplines.map(disciplineLabel).join(SPEC_SEP) : 'بیلیارد'
  const href = `/coaches/${encodeURIComponent(coach.slug)}`
  /* تأخیرِ ورود نسبت به جای کارت در *همان دسته*، نه کلِ فهرست — دسته‌ی دهم با
     تأخیرِ چند ثانیه‌ای ظاهر می‌شد */
  const delay = idx % 20

  if (view === 'list') {
    return (
      <article className="ccard-list" style={{
        display:'flex', alignItems:'center', gap:14, padding:'11px 13px',
        borderRadius:12, background: 'rgba(255,255,255,0.78)', border:'1px solid rgba(0,0,0,0.08)',
        boxShadow:'0 1px 3px rgba(0,0,0,0.05)',
        animation:`fadeUp .34s ${(delay * 0.04).toFixed(2)}s ease both`,
      }}>
        <div style={{ position:'relative', zIndex:2 }}>
          <StoryLink coach={coach} href={href}>
            <RoleAvatar kind="coach" photo={coach.photo || undefined} name={coach.name} size="58px" priority={idx < 4} story={coach.hasStory} />
          </StoryLink>
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:5, marginBottom:2, minWidth:0 }}>
            <h2 style={{ fontSize:15, fontWeight:600, color:TEXT, lineHeight:1.2, letterSpacing:'-0.02em', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{coach.name}</h2>
            {coach.verified && <VerifiedBadge title="مربی تأیید شده" style={{ marginInlineStart: 0 }} />}
          </div>
          <p style={{ fontSize:12, color:TEXT_S, marginBottom:5 }}>{specText}</p>
          <div style={{ display:'flex', alignItems:'center', gap:5, color:TEXT_M }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={PIN_GREEN} strokeWidth="2" aria-hidden><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            <span style={{ fontSize:11.5, color:TEXT_S, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{cardCitiesLabel(coach.cities)}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <MetaRow c={coach} />
            <p className="m-0 text-xs font-semibold text-ink"><PriceText c={coach} /></p>
          </div>
        </div>
        <Link href={href} className="btnConnect" aria-label={`مشاهده پروفایل ${coach.name}`} style={{
          flexShrink:0, textDecoration:'none', display:'flex', alignItems:'center', justifyContent:'center',
          width:40, height:40, border:'1px solid rgba(10,102,194,0.34)', borderRadius:10, color:'#0A66C2', background:'rgba(10,102,194,0.12)' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><polyline points="15 18 9 12 15 6"/></svg>
        </Link>
      </article>
    )
  }

  return (
    <article className="ccard" style={{
      borderRadius:12, overflow:'hidden', background: 'rgba(255,255,255,0.78)',
      border:'1px solid rgba(0,0,0,0.08)',
      boxShadow:'0 1px 3px rgba(0,0,0,0.06), 0 8px 22px rgba(0,0,0,0.04)',
      animation:`fadeUp .38s ${(delay * 0.05).toFixed(2)}s ease both`,
      display:'flex', flexDirection:'column',
    }}>
      {/* cover — default coach poster */}
      <div style={{ position:'relative', paddingTop:'46%', flexShrink:0, overflow:'hidden', background:'linear-gradient(115deg,#0c1424 0%,#17253f 55%,#1e2f4d 100%)' }}>
        <div style={{ position:'absolute', inset:0, backgroundImage:'radial-gradient(circle, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize:'14px 14px' }}/>
        <div style={{ position:'absolute', left:'-12%', top:'-40%', width:'52%', height:'180%', background:'radial-gradient(ellipse, rgba(10,102,194,0.20) 0%, transparent 64%)', filter:'blur(14px)', pointerEvents:'none' }}/>
        <div style={{ position:'absolute', top:'-20%', bottom:'-20%', left:'56%', width:'1px', background:'linear-gradient(180deg,transparent,rgba(10,102,194,0.5),transparent)', transform:'rotate(-12deg)', pointerEvents:'none' }}/>
        <img loading="lazy" decoding="async" src="/images/Logo/bh-mark-white-v13.png" alt="" style={{ position:'absolute', top:'9px', insetInlineEnd:'10px', height:'22%', width:'auto', opacity:0.9 }}/>
        <div style={{ position:'absolute', bottom:0, left:0, right:0, height:'2px', background:`linear-gradient(90deg,transparent,${GOLD},transparent)`, opacity:0.55 }}/>
      </div>
      {/* avatar */}
      <div style={{ display:'flex', justifyContent:'center', marginTop:'-31%', position:'relative', zIndex:2 }}>
        <StoryLink coach={coach} href={href} grid>
          <RoleAvatar kind="coach" photo={coach.photo || undefined} name={coach.name} size={coach.hasStory ? '100%' : '58%'} priority={idx < 4} story={coach.hasStory} />
        </StoryLink>
      </div>
      {/* body */}
      <div style={{ padding:'12px 14px 18px', flex:1, display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:5, marginBottom:4 }}>
          <h2 style={{ fontSize:16, fontWeight:600, color:TEXT, lineHeight:1.2, letterSpacing:'-0.02em' }}>{coach.name}</h2>
          {coach.verified && <VerifiedBadge title="مربی تأیید شده" style={{ marginInlineStart: 0 }} />}
        </div>
        <p style={{ fontSize:12.5, color:TEXT_S, lineHeight:1.35, marginBottom:9, minHeight:'2.7em', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{specText}</p>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:5, marginBottom:8, color:TEXT_M }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={PIN_GREEN} strokeWidth="2" aria-hidden><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span style={{ fontSize:11.5, color:TEXT_S, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{cardCitiesLabel(coach.cities)}</span>
        </div>
        <div className="mb-3 flex flex-col items-center gap-1">
          <MetaRow c={coach} center />
          <p className="m-0 text-xs font-semibold text-ink"><PriceText c={coach} /></p>
        </div>
        <div style={{ flex:1 }}/>
        <Link href={href} className="btnConnect" style={{ alignSelf:'stretch', textDecoration:'none', display:'flex', alignItems:'center', justifyContent:'center', gap:5, padding:'9px 8px', whiteSpace:'nowrap', border:'1px solid rgba(10,102,194,0.34)', borderRadius:10, fontSize:13, fontWeight:600, color:'#0A66C2', background:'rgba(10,102,194,0.12)' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          مشاهده پروفایل
        </Link>
      </div>
    </article>
  )
}
