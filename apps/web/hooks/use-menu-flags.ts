'use client'
import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/http'
import type { MenuFlags } from '../lib/menu-flags'

/* ─────────────────────────────────────────────────────────────
   «این کاربر درخواستِ کلاس / علاقه‌مندی دارد؟» برای منوی کاربر.

   · تا پاسخ نیامده، هر دو `false` است: گزینه‌ی خالی پیش از پاسخ نمی‌آید و
     بعد غیب نمی‌شود (پرشِ منو). پاسخِ قبلیِ همین کاربر از sessionStorage
     خوانده می‌شود تا بازکردنِ دوباره‌ی منو بی‌درنگ درست باشد.
   · یک‌بار برای هر کاربر، و از آن پس هر بار که منو باز می‌شود (`open`) دوباره پرسیده می‌شود: کاربری که
     همین الان قلب زده، با بازکردنِ منو «علاقه‌مندی‌ها» را می‌بیند.
   · خطا ⟵ `null` از سرور ⟵ گزینه نشان داده می‌شود (مسیرِ menu-flags).
   ───────────────────────────────────────────────────────────── */

export type MenuVisibility = { coachRequests: boolean; favorites: boolean }

const HIDDEN: MenuVisibility = { coachRequests: false, favorites: false }
const keyOf = (userId: string) => `bh-menu-flags:${userId}`

function readCache(userId: string): MenuVisibility | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(keyOf(userId))
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<MenuVisibility>
    return { coachRequests: v.coachRequests === true, favorites: v.favorites === true }
  } catch {
    return null /* حافظه‌ی مرورگر در دسترس نیست — از سرور خوانده می‌شود */
  }
}

function writeCache(userId: string, v: MenuVisibility) {
  try { window.sessionStorage.setItem(keyOf(userId), JSON.stringify(v)) } catch { /* حالتِ خصوصی/پر — فقط کش است */ }
}

export function useMenuFlags(userId: string | null | undefined, open: boolean): MenuVisibility {
  const [flags, setFlags] = useState<{ user: string; v: MenuVisibility } | null>(null)
  const askedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!userId) return
    /* بستنِ منو چیزی را عوض نمی‌کند؛ فقط بارِ اول و هر بازشدن */
    if (!open && askedFor.current === userId) return
    askedFor.current = userId
    let alive = true
    void (async () => {
      try {
        const r = await apiFetch('/api/users/menu-flags', { cache: 'no-store' })
        if (!r.ok || !alive) return
        const j = await r.json() as MenuFlags
        const v: MenuVisibility = { coachRequests: j.coachRequests !== false, favorites: j.favorites !== false }
        writeCache(userId, v)
        if (alive) setFlags({ user: userId, v })
      } catch {
        /* شبکه قطع — همان وضعیتِ قبلی می‌ماند */
      }
    })()
    return () => { alive = false }
  }, [userId, open])

  if (flags && flags.user === userId) return flags.v
  /* منو فقط پس از کلیک (سمتِ مرورگر) رسم می‌شود، پس خواندنِ sessionStorage این‌جا ناهمخوانیِ هیدریشن نمی‌سازد */
  return (userId ? readCache(userId) : null) ?? HIDDEN
}
