import 'server-only'
import { cache } from 'react'
import { sb } from '@/lib/finance/db'
import { TIMED_OUT, withTimeout } from './timeout'

/* Does a row with this primary key exist at all (any status)?
   Used to tell a real 404 apart from "hidden / not public / slow DB".

   true  = the row exists (it may still be hidden; the page decides)
   false = definitely no such row -> the page must answer 404
   null  = unknown (timeout or DB error) -> never 404; a slow moment
           during a crawl must not drop a real page from the index.

   Without this the detail pages answered 200 with the hub's canonical
   for ids that never existed, which Search Console reported as
   "Duplicate, Google chose different canonical" (soft 404). */
export const rowExists = cache(async (table: 'products' | 'tournaments', id: string): Promise<boolean | null> => {
  try {
    const res = await withTimeout(sb().from(table).select('id').eq('id', id).maybeSingle(), 1500)
    if (res === TIMED_OUT) return null
    /* logged: "unknown" never 404s, so a lasting failure would silently bring soft 404s back */
    if (res.error) { console.error('[seo] rowExists', table, res.error.message); return null }
    return !!res.data
  } catch (e) {
    console.error('[seo] rowExists', table, e instanceof Error ? e.message : e)
    return null
  }
})
