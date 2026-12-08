/* ─────────────────────────────────────────────────────────────
   «نشان»ِ آگهی — یک فهرست برای همه‌ی صفحه‌ها (آذرِ ۱۴۰۵).

   نشانِ گوشه‌ی عکسِ آگهی «ذخیره برای بعد» است، نه علاقه‌مندیِ حساب: روی همین
   مرورگر می‌ماند و در بیلیارد بازار با دکمه‌ی «نشان‌ها» دیده می‌شود. پیش‌تر
   فقط بازار در localStorage می‌نوشت و صفحه‌ی فروشگاه نشان را در حافظه‌ی همان
   بازدید نگه می‌داشت — با رفرش گم می‌شد و هرگز در «نشان‌ها» نمی‌آمد.

   کلید همان `db-<شناسه‌ی محصول>`ِ کارت‌های بازار است (ShopClient، key).
   ───────────────────────────────────────────────────────────── */

const STORE = 'bh_market_saved'
const keyOf = (productId: string) => `db-${productId}`

function readKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

/** شناسه‌ی محصول‌های نشان‌شده (بی‌پیشوند) */
export function readSavedAdIds(): Set<string> {
  const out = new Set<string>()
  for (const k of readKeys()) if (k.startsWith('db-')) out.add(k.slice(3))
  return out
}

/** نشان را برمی‌گرداند و فهرستِ تازه‌ی شناسه‌ها را می‌دهد */
export function toggleSavedAd(productId: string): Set<string> {
  const keys = readKeys()
  const k = keyOf(productId)
  if (keys.has(k)) keys.delete(k); else keys.add(k)
  try { localStorage.setItem(STORE, JSON.stringify([...keys])) } catch (err) { console.error('[saved-ads] write failed', err) }
  /* از همان مجموعه‌ی در حافظه، نه خواندنِ دوباره — حافظه‌ی پر/خاموش نباید دکمه را بی‌اثر کند */
  return new Set([...keys].filter(x => x.startsWith('db-')).map(x => x.slice(3)))
}
