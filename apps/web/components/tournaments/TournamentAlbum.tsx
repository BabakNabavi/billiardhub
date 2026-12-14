'use client'

/* آلبومِ عکسِ مسابقه — پایینِ صفحه‌ی عمومیِ مسابقه.

   داده در `clubs.albums`ِ باشگاهِ برگزارکننده است (lib/clubs/tournament-album)،
   پس همین عکس‌ها در گالریِ باشگاه هم یک آلبوم‌اند. بازدیدکننده فقط وقتی
   این بخش را می‌بیند که عکسی باشد؛ مالکِ باشگاه همیشه، تا اولین عکس را
   بگذارد. اجازه‌ی نوشتن را سرور می‌دهد (`canEdit`)، نه حدسِ مرورگر. */

import { useRef } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import type { AlbumPhoto } from '@/lib/clubs/tournament-album'
import { thumbUrl } from '@/lib/media/thumb'
import { faNum } from '@/lib/jalali'
import { useProfileImageViewer } from '@/components/ProfileImageViewer'
import { useTournamentAlbum } from '@/hooks/use-tournament-album'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2'

export function TournamentAlbum({ tournamentId, clubId, title, initial }: {
  tournamentId: string; clubId: string; title: string
  /** از سرور؛ null یعنی سرور نرسید و مرورگر خودش می‌خواند */
  initial: AlbumPhoto[] | null
}) {
  const { photos, state, canEdit, busy, loggedIn, add, remove, retry } =
    useTournamentAlbum(tournamentId, clubId, initial)
  const fileRef = useRef<HTMLInputElement>(null)
  const { open, viewer } = useProfileImageViewer()

  const pick = async (list: FileList | null) => {
    await add(list)
    if (fileRef.current) fileRef.current.value = ''
  }

  if (state === 'ready' && !photos.length && !canEdit) return null
  if (state === 'error' && !photos.length && !loggedIn) return null

  return (
    <section aria-labelledby="t-album" className="mx-auto max-w-[1100px] px-4 pb-8 md:px-8">
      <div className="rounded-panel border border-line/10 bg-white p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="t-album" className="text-base font-semibold text-ink">آلبوم عکس مسابقه</h2>
            {photos.length > 0 && <p className="mt-1 text-xs text-ink-3">{faNum(photos.length)} عکس</p>}
          </div>
          {canEdit && (
            <button type="button" disabled={!!busy} onClick={() => fileRef.current?.click()}
              className={`inline-flex items-center gap-2 rounded-field border border-gold/40 bg-gold/10 px-4 py-2 text-sm font-semibold text-gold-text transition-colors hover:bg-gold/20 disabled:cursor-wait disabled:opacity-60 ${FOCUS}`}>
              {busy
                ? <><Loader2 size={16} className="animate-spin" aria-hidden /> {faNum(busy.done)} از {faNum(busy.total)}</>
                : <><ImagePlus size={16} aria-hidden /> افزودن عکس</>}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden
            aria-label="انتخاب عکس برای آلبوم مسابقه" onChange={e => void pick(e.target.files)} />
        </div>

        {state === 'loading' && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6" aria-hidden>
            {[0, 1, 2].map(k => <div key={k} className="aspect-square animate-pulse rounded-card bg-mist" />)}
          </div>
        )}

        {state === 'error' && !photos.length && (
          <p className="text-sm text-ink-2">
            آلبوم بارگذاری نشد.{' '}
            <button type="button" onClick={retry}
              className={`font-semibold text-gold-text underline ${FOCUS}`}>تلاش دوباره</button>
          </p>
        )}

        {state !== 'loading' && !photos.length && canEdit && (
          <p className="rounded-card border border-dashed border-line/20 px-4 py-6 text-center text-sm text-ink-2">
            هنوز عکسی از این مسابقه نگذاشته‌اید. عکس‌ها این‌جا و در گالری باشگاه دیده می‌شوند.
          </p>
        )}

        {photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {photos.map((p, i) => (
              <li key={p.id}>
                <button type="button" aria-label={`عکس ${faNum(i + 1)} از ${faNum(photos.length)}`}
                  onClick={() => open(photos.map(x => thumbUrl(x.url, 1280, 75)), {
                    index: i, title: 'آلبوم مسابقه', alt: title,
                    ...(canEdit ? { onDelete: remove } : {}),
                  })}
                  className={`block aspect-square w-full overflow-hidden rounded-card bg-mist ${FOCUS}`}>
                  <img src={thumbUrl(p.url, 320)} alt="" loading="lazy" decoding="async"
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-105" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {viewer}
    </section>
  )
}
