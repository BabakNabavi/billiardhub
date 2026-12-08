import { TournamentPublicClient } from './TournamentPublicClient'
import { getTournament, seatsLeft, VIEWABLE_STATUSES } from '@/lib/tournaments/server'
import { toTournament } from '@/lib/tournaments/shape'
import type { Tournament } from '@/lib/mock-tournaments'
import { TIMED_OUT, withTimeout } from '@/lib/seo/timeout'
import type { AlbumPhoto } from '@/lib/clubs/tournament-album'
import { loadTournamentAlbum } from '@/lib/clubs/tournament-album-server'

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

/* The tournament photo album lives in the organising club's `albums` (no migration;
   see lib/clubs/tournament-album). Only the small photo list is cached, not the
   whole column (other albums hold base64 photos). null = not loaded here: the
   browser asks the API. */
async function loadAlbum(clubId: string, id: string): Promise<AlbumPhoto[] | null> {
  try {
    const r = await withTimeout(loadTournamentAlbum(clubId, id), 800)
    return r === TIMED_OUT ? null : r
  } catch (e) {
    console.error('[tournaments/[id]] album load', e instanceof Error ? e.message : e)
    return null
  }
}

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const initial = await loadInitial(id)
  const album = initial?.clubId ? await loadAlbum(initial.clubId, initial.id) : null
  return <TournamentPublicClient key={id} initial={initial} initialAlbum={album} />
}
