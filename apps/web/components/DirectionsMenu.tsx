'use client'

/* ─────────────────────────────────────────────────────────────
   دکمه‌ی «مسیریابی» با انتخابِ اپ: گوگل مپ، نشان، بلد، ویز.
   ظاهرِ دکمه مالِ صفحه است (className/style/children)؛ این‌جا فقط فهرست.
   دسکتاپ: منوی کوچک زیر (یا بالای) دکمه. موبایل (زیرِ ۶۴۰): برگه‌ی پایینِ صفحه با
   safe-area، چون منوی شناور کنارِ لبه‌ی گوشی بیرون می‌زد.
   لینک‌ها و قالب‌ها: lib/directions.ts
   ───────────────────────────────────────────────────────────── */

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DIRECTIONS_LABEL, directionsLinks, type DirectionsApp, type DirectionsTarget } from '../lib/directions'

/* رنگِ نشانِ هر اپ — فقط یک نقطه‌ی رنگی، نه لوگوی برند */
const DOT: Record<DirectionsApp, string> = {
  google: '#1A73E8', neshan: '#0E7CF4', balad: '#16A34A', waze: '#33CCFF',
}

const ITEM = 'flex min-h-11 w-full items-center gap-3 rounded-field px-3 text-sm font-semibold text-ink no-underline transition-colors hover:bg-ink/[.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep'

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
  const open = pos !== null
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const links = directionsLinks(target)

  /* منو با پورتال در body رندر می‌شود: کارت‌های شیشه‌ای overflow:hidden و
     backdrop-filter دارند و منوی درونشان بریده می‌شد، و fixed هم به‌جای صفحه
     به کارت می‌چسبید (اندازه‌گیری شد، صفحه‌ی باشگاه، آذرِ ۱۴۰۵). */
  const toggle = () => {
    if (open) { setPos(null); return }
    if (window.matchMedia('(max-width: 639px)').matches) { setPos('sheet'); return }
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const W = 224
    const left = Math.min(Math.max(8, r.right - W), window.innerWidth - W - 8)
    setPos(window.innerHeight - r.bottom > 260 ? { top: r.bottom + 8, left } : { bottom: window.innerHeight - r.top + 8, left })
  }

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const close = () => setPos(null)
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!wrap.current?.contains(t) && !menu.current?.contains(t)) close()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btn.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    /* منوی شناور جای ثابت دارد؛ با اسکرول یا تغییرِ اندازه بسته می‌شود، نه جابه‌جا */
    const onMove = () => { if (pos !== 'sheet') close() }
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', close)
    }
  }, [open, pos])

  if (!links.length) return null

  const sheet = pos === 'sheet'
  return (
    <div ref={wrap} className={wrapClassName}>
      <button ref={btn} type="button" className={className} style={style} aria-label={ariaLabel}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={toggle}>
        {children}
      </button>
      {pos && createPortal(
        <>
          {sheet && <div aria-hidden className="fixed inset-0 z-[999] bg-black/30" />}
          <div ref={menu} id={menuId} role="menu" aria-label="مسیریابی با" dir="rtl"
            style={sheet ? undefined : { top: pos.top, bottom: pos.bottom, left: pos.left }}
            className={sheet
              ? 'fixed inset-x-0 bottom-0 z-[1000] rounded-t-2xl border border-line/[.10] bg-surface p-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-xl'
              : 'fixed z-[1000] w-56 rounded-2xl border border-line/[.10] bg-surface p-2 shadow-xl'}>
            <p className="px-3 pb-2 pt-1 text-xs font-semibold text-ink-3">مسیریابی با</p>
            {links.map(l => (
              <a key={l.app} role="menuitem" href={l.href} target="_blank" rel="noopener noreferrer"
                className={ITEM} onClick={() => setPos(null)}>
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOT[l.app] }} />
                {DIRECTIONS_LABEL[l.app]}
                <span className="sr-only"> (در پنجره‌ی جدید)</span>
              </a>
            ))}
          </div>
        </>,
        document.body,
      )}
    </div>
  )
}
