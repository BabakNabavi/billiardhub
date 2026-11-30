import { TournamentPublicClient } from './TournamentPublicClient'
import { getTournament, seatsLeft, VIEWABLE_STATUSES } from '@/lib/tournaments/server'
import { toTournament } from '@/lib/tournaments/shape'
import type { Tournament } from '@/lib/mock-tournaments'
import { TIMED_OUT, withTimeout } from '@/lib/seo/timeout'

/* SEO: the public tournament is rendered on the server (title, H1, dates, venue in
   the initial HTML). Before this the page was client-only and the initial HTML
   held only "در حال بارگذاری…". Drafts and errors fall back to the old browser
   path, so the organiser's draft view is unchanged. Seats change by the minute,
   so every request is fresh. */
export const dynamic = 'force-dynamic'

async function loadInitial(id: string): Promise<Tournament | null> {
  try {
    const r = await withTimeout(Promise.all([getTournament(id), seatsLeft(id)]), 1500)
    if (r === TIMED_OUT) return null
    const [row, left] = r
    /* the same set the public API serves to anyone (incl. cancelled) */
    if (!row || !VIEWABLE_STATUSES.has(row.status)) return null
    return toTournament({ ...row, seatsLeft: left })
  } catch (e) {
    console.error('[tournaments/[id]] initial load', e instanceof Error ? e.message : e)
    return null
  }
}

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const initial = await loadInitial(id)
  return <TournamentPublicClient key={id} initial={initial} />
}
