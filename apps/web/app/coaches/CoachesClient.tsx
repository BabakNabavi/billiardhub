'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchProfilesResult } from '@/lib/profiles/client'
import type { CoachProfile } from '@/lib/coach-store'
import { DISCIPLINES } from '@/lib/coach/meta'
import { toCoachCards, type CoachCardData } from '@/lib/coach/list-card'
import { EMPTY_FILTERS, activeFilterCount, matchesFilters, type CoachFilters } from '@/lib/coach/list-filter'
import { makeMatcher } from '@/lib/search/filter'
import { toFaDigits } from '@/lib/jalali'
import { ListSearch } from '@/components/ui/ListSearch'
import { CoachCard } from '@/components/coach/list/CoachCard'
import { CoachFilterPanel } from '@/components/coach/list/CoachFilterPanel'

/* رنگ پایه‌ی صفحه از کلاس مشترک lq-stage می‌آید */
const TEXT    = '#111110'
const TEXT_S  = 'rgba(17,17,16,0.64)'

/* هدرِ اسلایدیِ مربیان برداشته شد (خواستِ مالک، ۱۰ آبانِ ۱۴۰۵): صفحه مستقیم
   با جست‌وجو و فهرست شروع می‌شود. h1 به‌صورتِ sr-only ماند — تنها تیترِ
   صفحه بود و خزنده و صفحه‌خوان هنوز لازمش دارند. */

/* ── نمایشِ تدریجی (آذرِ ۱۴۰۵) ──
   فهرست تا ۲۰۰ مربی را یک‌جا رندر می‌کرد: روی گوشیِ ضعیف یعنی صدها گره و
   انیمیشنِ هم‌زمان. حالا ۲۰تا ۲۰تا، با «نمایش بیشتر» و بارگذاریِ خودکار وقتی
   انتهای فهرست به دید می‌آید. داده یک‌جا آمده (همراهِ HTML)؛ فقط رندر تکه‌تکه است. */
const PAGE = 20

/* ── تازه‌سازیِ مرورگر فقط وقتی نسخه‌ی سرور کهنه است ──
   فهرست با ISRِ ۶۰ ثانیه همراهِ HTML می‌آید و مرورگر پس از سوارشدن *همیشه*
   کلِ فهرست را دوباره از API می‌گرفت — روی شبکه‌ی کند یعنی همان داده دو بار
   (و نسخه‌ی API گالری و معرفی را هم دارد). نسخه‌ی سرور زمانِ ساختش را می‌گوید؛
   تازه‌تر از دو دقیقه ⟵ درخواستِ دوم لازم نیست. کهنه‌تر (صفحه‌ی ISR مدتی بی‌بازدید
   مانده بود) یا نبودنش ⟵ مثلِ قبل از API. */
const FRESH_MS = 2 * 60 * 1000

/** `initialCards`: فهرستِ تأییدشده از رندرِ سرور به شکلِ کارت؛ null یعنی سرور
 *  نتوانست بخواند و مرورگر خودش می‌گیرد. `generatedAt` زمانِ ساختِ همان نسخه. */
export function CoachesClient({ initialCards, generatedAt }: { initialCards: CoachCardData[] | null; generatedAt: number }) {
  const [filters, setFilters] = useState<CoachFilters>(EMPTY_FILTERS)
  /* جست‌وجوی نام یا شهر برگشت (خواستِ مالک، ۱۲ آبانِ ۱۴۰۵) — makeMatcher پایین‌تر */
  const [search, setSearch] = useState('')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [cards, setCards] = useState<CoachCardData[]>(() => initialCards ?? [])
  const [loading, setLoading] = useState(initialCards === null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)

  /* ⚠️ `fetchProfilesResult` نه `fetchProfiles`: دومی خطا را می‌بلعید و []
     می‌داد، پس قطعیِ شبکه روی صفحه «پیدا نشد» می‌گفت.
     پاسخِ سرور، حتی خالی، حقیقت است. */
  useEffect(() => {
    if (initialCards !== null && Date.now() - generatedAt < FRESH_MS) return
    let alive = true
    void (async () => {
      const res = await fetchProfilesResult<CoachProfile>('coach')
      if (!alive) return
      if (res.state === 'error') { setLoadFailed(true); setLoading(false); return }
      /* استانِ ردیف‌های قدیمیِ فقط‌شهر و حلقه‌ی استوری را سرور پر کرده بود
         (lib/coach/list-card-server)؛ نگاشتِ خامِ مرورگر آن‌ها را ندارد — از نسخه‌ی سرور */
      const prov = new Map((initialCards ?? []).filter(c => c.province && c.city).map(c => [c.city, c.province]))
      /* استانِ شهرهای دیگرِ تدریس را هم سرور پر کرده بود */
      const provs = new Map((initialCards ?? []).map(c => [c.slug, c.provinces]))
      const story = new Set((initialCards ?? []).filter(c => c.hasStory).map(c => c.slug))
      setCards(toCoachCards(res.profiles).map(c => ({
        ...c,
        province: c.province || prov.get(c.city) || '',
        provinces: c.provinces.map((p, i) => p || provs.get(c.slug)?.[i] || ''),
        hasStory: story.has(c.slug),
      })))
      setLoading(false)
    })().catch(err => { console.error('[profiles] list load failed', err); if (alive) { setLoadFailed(true); setLoading(false) } })
    return () => { alive = false }
  }, [initialCards, generatedAt])

  /* همان اشکال صفحه‌ی داوران: کارت هر سه رشته را نشان می‌داد ولی فیلتر فقط
     رشته‌ی اول را می‌سنجید — matchesFilters همه‌ی رشته‌ها را می‌سنجد. */
  const filtered = useMemo(() => {
    const hit = makeMatcher(search)
    return cards.filter(c => matchesFilters(c, filters) && hit(c.name, c.province, ...c.cities))
  }, [cards, filters, search])
  const visible = filtered.slice(0, shown)
  const more = filtered.length - visible.length

  /* فیلتر یا جست‌وجوی تازه ⟵ از دسته‌ی اول */
  useEffect(() => { setShown(PAGE) }, [filters, search])

  /* دسته‌ی بعد وقتی انتهای فهرست نزدیکِ دید است */
  useEffect(() => {
    const el = sentinel.current
    if (!el || more <= 0 || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setShown(s => s + PAGE) }, { rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [more, shown])

  /* تبِ رشته فقط برای رشته‌ای که مربی دارد — تبِ همیشه‌خالی بن‌بست است */
  const tabs = useMemo(() => [
    { k: 'all', l: 'همه مربیان' },
    ...DISCIPLINES.filter(d => cards.some(c => c.disciplines.includes(d.key))).map(d => ({ k: d.key, l: d.label })),
  ], [cards])

  const patch = (p: Partial<CoachFilters>) => setFilters(f => ({ ...f, ...p }))
  const clearPanel = () => setFilters(f => ({ ...EMPTY_FILTERS, discipline: f.discipline }))
  const narrowed = activeFilterCount(filters) > 0 || filters.discipline !== 'all' || !!search.trim()

  return (
    <>
      <style>{`
        *{box-sizing:border-box;margin:0;padding:0;}
        @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){.ccard,.ccard-list{animation:none!important;}}

        /* cards — LinkedIn style */
        .ccard{transition:transform .28s cubic-bezier(.4,0,.2,1),box-shadow .28s,border-color .28s;position:relative;}
        .ccard:hover{
          transform:translateY(-5px);
          border-color:rgba(10,102,194,0.38)!important;
          box-shadow:
            0 0 0 3px rgba(10,102,194,0.08),
            0 16px 40px rgba(28,28,26,0.12),
            0 6px 16px rgba(0,0,0,0.06) !important;
        }
        .cavatar{transition:transform .35s cubic-bezier(.4,0,.2,1);}
        .ccard:hover .cavatar{transform:scale(1.04);}
        .ccard-list{transition:transform .2s,box-shadow .2s,border-color .2s;}
        .ccard-list:hover{border-color:rgba(10,102,194,0.38)!important;box-shadow:0 6px 20px rgba(28,28,26,0.10)!important;}
        .btnConnect{transition:all .3s cubic-bezier(0.22,1,0.36,1);}
        .btnConnect:hover{transform:translateY(-2px);background:rgba(10,102,194,0.20)!important;box-shadow:0 6px 16px rgba(10,102,194,0.24)!important;}

        /* responsive */
        @media(max-width:1100px){.g5{grid-template-columns:repeat(3,1fr)!important;}}
        @media(max-width:700px) {.g5{grid-template-columns:repeat(2,1fr)!important;}}
        /* ⚠️ min-width:0 لازم است: این گروه خودش یک آیتم فلکس است و با
           min-width:auto کف min-content می‌گیرد — روی ۳۲۰px ۳۳۲ پیکسل
           می‌شد و دکمه‌های نما ۳۶ پیکسل بیرون قاب می‌افتادند.
           روی موبایل یک ردیفِ کامل زیرِ تب‌ها، از همان لبه‌ای که تب‌ها شروع
           می‌شوند (همان قاعده‌ی صفحه‌ی داوران). */
        .coach-search-group{min-width:0;}
        @media(max-width:640px){.coach-search-group{flex-basis:100%;margin-inline-start:0!important;}}
        /* list view: 2 cards per row on desktop, 1 on mobile */
        .coach-list-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
        @media(max-width:700px){.coach-list-grid{grid-template-columns:1fr;}}
      `}</style>

      <div className="lq-stage" style={{ direction:'rtl', fontFamily:"'Vazirmatn',Tahoma,sans-serif", minHeight:'100vh', color:TEXT }}>

        <h1 className="sr-only">مربیان بیلیارد</h1>

        {/* ══════════════ FILTER ══════════════ */}
        <div id="coaches" style={{
          position:'sticky', top:'var(--nav-offset)', zIndex:50,
          background:'rgba(246,244,240,0.90)',
          backdropFilter:'blur(20px)', WebkitBackdropFilter:'blur(20px)',
          borderBottom:'1px solid rgba(17,17,16,0.08)',
          boxShadow:'0 1px 8px rgba(17,17,16,0.05)',
        }}>
          <div style={{ maxWidth:1280, margin:'0 auto', padding:'10px clamp(24px,6vw,80px)',
            display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
            {/* ── رشته‌ها: همان کنترل بخش‌بندی گالری صفحه‌ی پروفایل (`lq-seg`) ── */}
            <div className="lq-seg" role="tablist" aria-label="فیلتر رشته">
              {tabs.map(({ k, l }) => (
                <button key={k} type="button" role="tab" aria-selected={filters.discipline === k}
                  onClick={() => patch({ discipline: k })}>{l}</button>
              ))}
            </div>

            {/* search + filter + toggles — own row under the pills on mobile */}
            <div className="coach-search-group" style={{ marginInlineStart:'auto', display:'flex', alignItems:'center', gap:8 }}>
              <ListSearch value={search} onChange={setSearch} placeholder="جست‌وجوی مربی یا شهر" className="flex-1 sm:w-64" />
              <CoachFilterPanel filters={filters} onChange={patch} onClear={clearPanel} cards={cards} />
              {/* view toggles — beside search */}
              <div style={{ display:'flex', gap:6, flexShrink:0 }}>
                {([['grid', <svg key="g" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>], ['list', <svg key="l" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.5" fill="currentColor" stroke="none"/></svg>]] as const).map(([v, icon]) => {
                  const on = view === v
                  return (
                    <button key={v} type="button" onClick={() => setView(v)} aria-pressed={on} aria-label={v === 'grid' ? 'نمای عادی' : 'نمای لیست'} style={{
                      width:38, height:38, borderRadius:10, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0,
                      border: on ? '1px solid rgba(10,102,194,0.40)' : '1px solid rgba(17,17,16,0.10)',
                      background: on ? 'rgba(10,102,194,0.12)' : 'rgba(255,255,255,0.78)',
                      color: on ? '#0A66C2' : TEXT_S,
                      boxShadow: on ? '0 4px 12px rgba(10,102,194,0.16)' : 'inset 0 1px 0 rgba(255,255,255,0.9)',
                    }}>{icon}</button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ── Divider + شمارِ نتیجه ── */}
        <div style={{ maxWidth:1280, margin:'22px auto 20px', padding:'0 clamp(24px,6vw,80px)' }}>
          <p className="m-0 text-xs font-semibold text-gold-text" aria-live="polite">
            {/* «مربیان فعال · ۴» خوانده می‌شد «۴۰» — نقطه‌ی وسط کنارِ رقم شبیهِ صفرِ فارسی است */}
            {narrowed ? `${toFaDigits(filtered.length)} مربی پیدا شد` : cards.length ? `${toFaDigits(cards.length)} مربی فعال` : 'مربیان فعال'}
          </p>
        </div>

        {/* ══════════════ GRID ══════════════ */}
        <div style={{ maxWidth:1280, margin:'0 auto', padding:'0 clamp(24px,6vw,80px) 64px' }}>
          {loading ? (
            <div className="g5 animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="در حال بارگذاری"
              style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12 }}>
              {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-72 rounded-card bg-line/[.06]" />)}
            </div>
          ) : visible.length > 0 ? (
            <>
              {view === 'list' ? (
                <div className="coach-list-grid">
                  {visible.map((coach, idx) => <CoachCard key={coach.slug} coach={coach} view="list" idx={idx} />)}
                </div>
              ) : (
                <div className="g5" style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12 }}>
                  {visible.map((coach, idx) => <CoachCard key={coach.slug} coach={coach} view="grid" idx={idx} />)}
                </div>
              )}
              {more > 0 && (
                <div ref={sentinel} className="mt-8 flex justify-center">
                  <button type="button" onClick={() => setShown(s => s + PAGE)}
                    className="min-h-11 rounded-field border border-gold/40 bg-gold/10 px-6 text-sm font-semibold text-gold-text transition-colors hover:bg-gold/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                    نمایش {toFaDigits(Math.min(PAGE, more))} مربی دیگر
                  </button>
                </div>
              )}
            </>
          ) : (
            <div style={{ textAlign:'center', padding:'60px 0', color:TEXT_S, fontSize:14 }}>
              {loadFailed
                ? 'فهرست بارگذاری نشد — اتصال اینترنت را بررسی کنید و صفحه را دوباره باز کنید'
                : cards.length === 0 ? 'هنوز مربی‌ای در سایت ثبت نشده است' : 'هیچ مربی با این فیلتر پیدا نشد'}
              {!loadFailed && narrowed && cards.length > 0 && (
                <div className="mt-4">
                  <button type="button" onClick={() => { setFilters(EMPTY_FILTERS); setSearch('') }}
                    className="min-h-11 rounded-field border border-gold/40 bg-gold/10 px-6 text-sm font-semibold text-gold-text hover:bg-gold/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                    پاک کردن فیلترها و جست‌وجو
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* بنرِ «هنوز مربی مناسب پیدا نکردی؟» برداشته شد (خواستِ مالک، ۱۰ آبانِ ۱۴۰۵) */}
      </div>
    </>
  )
}
