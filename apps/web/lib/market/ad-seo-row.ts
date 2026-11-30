import 'server-only'
import { cache } from 'react'
import { sb } from '@/lib/finance/db'
import { TIMED_OUT, withTimeout } from '@/lib/seo/timeout'

/* The ad row behind the metadata and JSON-LD of /shop/[id] (layout.tsx).

   Shared with page.tsx on purpose: the page awaits this same cached read
   before it renders. Without that, Next 16 streams the metadata of a
   dynamic page and, when this read finished after the shell, the
   <meta name="description"> landed in <body> instead of <head>
   (Lighthouse "no meta description", Nov 2026; 1 of 3 curl runs).
   React `cache` makes it one query per request for all three callers. */

export type AdSeoRow = {
  title?: string; brand?: string; model?: string
  price?: number | string | null; discountPrice?: number | string | null; negotiable?: boolean | null
  condition?: string | null; city?: string | null
  status?: string | null; createdAt?: string | null; expiresAt?: string | null; images?: unknown; description?: string | null
}

export const loadAdSeoRow = cache(async (id: string): Promise<AdSeoRow | null> => {
  const res = await withTimeout(sb().from('products')
    .select('title,brand,model,price,"discountPrice",negotiable,condition,city,status,"createdAt","expiresAt",images,description')
    .eq('id', id).maybeSingle())
  if (res === TIMED_OUT) return null
  if (res.error) throw new Error(res.error.message)
  return res.data as AdSeoRow | null
})
