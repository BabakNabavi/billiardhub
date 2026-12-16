'use client'

/* ─────────────────────────────────────────────────────────────
   دکمه‌ی «مسیریابی» با انتخابِ اپ: نشان، بلد، گوگل مپ، ویز (+ «اپ‌های دیگر» در اندروید).
   ظاهرِ دکمه مالِ صفحه است (className/style/children)؛ این‌جا فقط انتخابِ اپ.
   دسکتاپ: منوی کوچک زیر (یا بالای) دکمه.
   موبایل (زیرِ ۶۴۰): برگه‌ی پایینِ صفحه — «انتخاب مسیریاب» با لوگوی هر اپ، کارت‌های
   بزرگِ لمسی، دستگیره‌ی بالا که با کشیدن به پایین می‌بندد (دی ۱۴۰۵، خواستِ مالک).
   لوگوها: public/images/map-apps (۹۶ پیکسل، از نشانیِ رسمیِ خودِ هر اپ).
   لینک‌ها و قالب‌ها: lib/directions.ts
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal } from 'lucide-react'
import { DIRECTIONS_LABEL, directionsLinks, type DirectionsApp, type DirectionsTarget } from '../lib/directions'

const LOGO: Partial<Record<DirectionsApp, string>> = {
  neshan: '/images/map-apps/neshan.webp', balad: '/images/map-apps/balad.webp',
  google: '/images/map-apps/google.webp', waze: '/images/map-apps/waze.webp',
}

function AppLogo({ app, size }: { app: DirectionsApp; size: number }) {
  const src = LOGO[app]
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ width: size, height: size }}>
      {src
        // eslint-disable-next-line @next/next/no-img-element -- لوگوی ۳ کیلوبایتیِ ثابت؛ next/image برایش فقط هزینه است
        ? <img src={src} alt="" width={size} height={size} className="h-full w-full object-contain" />
        : <MoreHorizontal size={Math.round(size * 0.6)} className="text-[#14532D]" />}
    </span>
  )
}

const ITEM = 'flex min-h-11 w-full items-center gap-3 rounded-field px-3 text-sm font-semibold text-ink no-underline transition-colors hover:bg-ink/[.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'
const CARD = 'flex min-h-16 w-full items-center gap-3 rounded-2xl border border-black/[.09] bg-white px-4 text-[15px] font-semibold text-ink no-underline transition-colors hover:bg-black/[.03] active:bg-black/[.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

export function DirectionsMenu({ target, children, className, style, ariaLabel, wrapClassName = 'relative inline-block' }: {
  target: DirectionsTarget
  children: ReactNode
  className?: string
  style?: CSSProperties
  /** وقتی محتوای دکمه متن ندارد (مثلاً پیش‌نمایشِ نقشه) */
  ariaLabel?: string
  /** قابِ دکمه و منو؛ برای دکمه‌ی تمام‌عرض «relative block» بدهید */
  wrapClassName?: string
}) {
  /* null = بسته؛ sheet = برگه‌ی پایینِ موبایل؛ وگرنه جای منو کنارِ دکمه */
  const [pos, setPos] = useState<null | 'sheet' | { top?: number; bottom?: number; left: number }>(null)
  const [android, setAndroid] = useState(false)
  /* کشیدنِ برگه به پایین (پیکسل) و بسته‌شدنِ نرم */
  const [dy, setDy] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<number | null>(null)
  const open = pos !== null
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const titleId = useId()
  const links = directionsLinks(target, { android })
  const sheet = pos === 'sheet'

  const close = useCallback(() => {
    if (pos !== 'sheet' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPos(null); setDy(0); return }
    setLeaving(true)
    window.setTimeout(() => { setPos(null); setLeaving(false); setDy(0) }, 200)
  }, [pos])

  /* منو با پورتال در body رندر می‌شود: کارت‌های شیشه‌ای overflow:hidden و
     backdrop-filter دارند و منوی درونشان بریده می‌شد، و fixed هم به‌جای صفحه
     به کارت می‌چسبید (اندازه‌گیری شد، صفحه‌ی باشگاه، آذرِ ۱۴۰۵). */
  const toggle = () => {
    if (open) { close(); return }
    setAndroid(/Android/i.test(navigator.userAgent))
    if (window.matchMedia('(max-width: 639px)').matches) { setPos('sheet'); return }
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const W = 240
    const left = Math.min(Math.max(8, r.right - W), window.innerWidth - W - 8)
    setPos(window.innerHeight - r.bottom > 280 ? { top: r.bottom + 8, left } : { bottom: window.innerHeight - r.top + 8, left })
  }

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!wrap.current?.contains(t) && !menu.current?.contains(t)) close()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btn.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    /* منوی شناور جای ثابت دارد؛ با اسکرول یا تغییرِ اندازه بسته می‌شود، نه جابه‌جا.
       برگه‌ی موبایل صفحه را قفل می‌کند تا پشتش اسکرول نخورد. */
    const onMove = () => { if (pos !== 'sheet') close() }
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', close)
    const html = document.documentElement
    const prevOverflow = html.style.overflow
    if (pos === 'sheet') html.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', close)
      html.style.overflow = prevOverflow
    }
  }, [open, pos, close])

  if (!links.length) return null

  /* کشیدنِ دستگیره: بیش از ۹۰ پیکسل ⟵ بسته؛ کمتر ⟵ برمی‌گردد */
  const onDragStart = (e: RPointerEvent<HTMLDivElement>) => { drag.current = e.clientY; setDragging(true); e.currentTarget.setPointerCapture(e.pointerId) }
  const onDragMove = (e: RPointerEvent<HTMLDivElement>) => { if (drag.current !== null) setDy(Math.max(0, e.clientY - drag.current)) }
  const onDragEnd = () => { if (drag.current === null) return; drag.current = null; setDragging(false); if (dy > 90) close(); else setDy(0) }

  return (
    <div ref={wrap} className={wrapClassName}>
      <button ref={btn} type="button" className={className} style={style} aria-label={ariaLabel}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={toggle}>
        {children}
      </button>
      {pos && createPortal(
        sheet ? (
          <>
            <div aria-hidden className={`bh-dir-backdrop fixed inset-0 z-[999] bg-black/45 transition-opacity duration-200 ${leaving ? 'opacity-0' : ''}`} />
            <div ref={menu} id={menuId} role="menu" aria-labelledby={titleId} dir="rtl"
              className="bh-dir-sheet fixed inset-x-0 bottom-0 z-[1000] rounded-t-3xl bg-white px-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.18)]"
              style={{
                transform: leaving ? 'translateY(100%)' : dy ? `translateY(${dy}px)` : undefined,
                transition: dragging ? 'none' : 'transform .2s cubic-bezier(.22,.9,.3,1)',
              }}>
              {/* دستگیره و سرتیتر — جای کشیدن به پایین */}
              <div className="cursor-grab touch-none select-none pb-4 pt-3" onPointerDown={onDragStart} onPointerMove={onDragMove}
                onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
                <div aria-hidden className="mx-auto mb-4 h-1 w-12 rounded-full bg-black/15" />
                <p id={titleId} className="text-lg font-bold text-ink">انتخاب مسیریاب</p>
                <p className="mt-1 text-sm text-ink-3">مسیر را با برنامه‌ی دلخواهت باز کن</p>
              </div>
              <div className="grid gap-3 pb-2">
                {links.map(l => (
                  <a key={l.app} role="menuitem" href={l.href}
                    {...(l.app === 'geo' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    className={CARD} onClick={() => setPos(null)}>
                    <AppLogo app={l.app} size={36} />
                    {DIRECTIONS_LABEL[l.app]}
                    {l.app !== 'geo' && <span className="sr-only"> (در پنجره‌ی جدید)</span>}
                  </a>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div ref={menu} id={menuId} role="menu" aria-labelledby={titleId} dir="rtl"
            style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
            className="fixed z-[1000] w-60 rounded-2xl border border-line/[.10] bg-surface p-2 shadow-xl">
            <p id={titleId} className="px-3 pb-2 pt-1 text-xs font-semibold text-ink-3">مسیریابی با</p>
            {links.map(l => (
              <a key={l.app} role="menuitem" href={l.href}
                {...(l.app === 'geo' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                className={ITEM} onClick={() => setPos(null)}>
                <AppLogo app={l.app} size={28} />
                {DIRECTIONS_LABEL[l.app]}
                {l.app !== 'geo' && <span className="sr-only"> (در پنجره‌ی جدید)</span>}
              </a>
            ))}
          </div>
        ),
        document.body,
      )}
    </div>
  )
}
