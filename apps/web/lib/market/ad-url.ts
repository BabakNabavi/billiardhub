/* ─────────────────────────────────────────────────────────────
   Readable ad URLs: /shop/<slug>-<uuid>

   The slug comes from the same one-line title the page shows
   (productTitle: type + brand + model), so the URL carries the words
   people search for. The UUID stays at the end and is the only part
   the server reads, so:
   - no DB column, no migration, no slug collisions (two ads with the
     same title still get different URLs);
   - an old /shop/<uuid> link keeps working (the page 308s it to the
     slug form, one hop);
   - a title edit changes the slug, and the old slug URL 308s to the
     new one, so there is always exactly one indexable URL per ad.

   Pure (no React, no server-only): used by list cards on the client,
   by the sitemap and by the detail page.
   ───────────────────────────────────────────────────────────── */

import { productTitle, type ProductTitleFields } from './title'

const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const PARAM = new RegExp(`^(?:(.+)-)?(${UUID_RE})$`, 'i')

/* long enough for type + brand + model, short enough that the
   percent-encoded Persian URL stays reasonable */
const MAX_SLUG = 60

const faDigit = (d: string) => String(d.charCodeAt(0) - 0x06F0)
const arDigit = (d: string) => String(d.charCodeAt(0) - 0x0660)

/** «چوب اسنوکر O'min Classic» ⟵ «چوب-اسنوکر-omin-classic». Persian letters
 *  stay (they are the search terms); digits become Latin; everything else
 *  (spaces, ZWNJ, punctuation, Arabic diacritics) folds into single hyphens. */
export function adSlug(name: string): string {
  const s = name
    .normalize('NFKC')
    /* accented Latin keeps its base letter (café ⟵ cafe); NFKD then NFC so
       Persian letters with madda/hamza recompose untouched */
    .normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, faDigit).replace(/[٠-٩]/g, arDigit)
    .toLowerCase()
    /* apostrophes join the word (O'min ⟵ omin), they don't split it */
    .replace(/['’`]/g, '')
    /* Arabic diacritics and tatweel: not part of the word */
    .replace(/[ً-ٰٟـ]/g, '')
    /* Arabic-block punctuation (، ؛ ؟ ٪ …) is a separator, not a letter */
    .replace(/[،؛؟٪-٭۔]/g, '-')
    .replace(/[^a-z0-9ؠ-يٮ-ۓەۺ-ۿ]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (s.length <= MAX_SLUG) return s
  const cut = s.slice(0, MAX_SLUG)
  const at = cut.lastIndexOf('-')
  return (at > MAX_SLUG / 2 ? cut.slice(0, at) : cut).replace(/-+$/, '')
}

/** Canonical path of an ad. Without title fields it falls back to the bare
 *  UUID form, which the page redirects to the slug form. */
export function adPath(id: string | number, t?: ProductTitleFields | null): string {
  const slug = t ? adSlug(productTitle(t)) : ''
  return slug ? `/shop/${encodeURIComponent(slug)}-${id}` : `/shop/${id}`
}

/* decoded to a fixed point (at most twice): a double-encoded param must not
   compare unequal forever and redirect to itself */
function safeDecode(v: string): string {
  let out = v
  for (let i = 0; i < 2; i++) {
    let next: string
    try { next = decodeURIComponent(out) } catch { break }
    if (next === out) break
    out = next
  }
  return out
}

/** The ad UUID inside a /shop/[id] param (bare UUID or slug-UUID), or null. */
export function adIdFromParam(param: string): string | null {
  const m = PARAM.exec(safeDecode(param))
  /* lowercase: a mixed-case UUID must not become a second canonical URL */
  return m ? m[2]!.toLowerCase() : null
}

/** Is this param already the canonical form of `path`? Compared decoded,
 *  because the router may hand the param over encoded or decoded. */
export function isCanonicalAdParam(param: string, path: string): boolean {
  return safeDecode(param) === safeDecode(path.slice('/shop/'.length))
}
