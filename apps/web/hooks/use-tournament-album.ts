'use client'

import { useCallback, useEffect, useState } from 'react'
import { TOURNAMENT_ALBUM_MAX, type AlbumPhoto } from '@/lib/clubs/tournament-album'
import { compressPhoto } from '@/lib/images/compress-photo'
import { uploadFile } from '@/lib/supabase'
import { apiFetch } from '@/lib/http'
import { ask, notify } from '@/lib/ui/dialogs'
import { faNum } from '@/lib/jalali'
import { useAuthStore } from '@/store/auth.store'

/* داده و کارهای آلبومِ عکسِ مسابقه (components/tournaments/TournamentAlbum).
   اجازه‌ی نوشتن را سرور می‌دهد (`canEdit`)، نه حدسِ مرورگر. */

const PER_BATCH = 20

type Payload = { photos?: AlbumPhoto[]; canEdit?: boolean; max?: number; message?: string }

export function useTournamentAlbum(tournamentId: string, clubId: string, initial: AlbumPhoto[] | null) {
  const loggedIn = !!useAuthStore(s => s.user)
  const [photos, setPhotos] = useState<AlbumPhoto[]>(initial ?? [])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(initial ? 'ready' : 'loading')
  const [canEdit, setCanEdit] = useState(false)
  const [max, setMax] = useState(TOURNAMENT_ALBUM_MAX)
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await apiFetch(`/api/tournaments/${tournamentId}/album`, { cache: 'no-store' })
      const j = await r.json().catch(() => ({})) as Payload
      if (!r.ok) throw new Error(j.message ?? String(r.status))
      setPhotos(j.photos ?? []); setCanEdit(!!j.canEdit); setMax(j.max ?? TOURNAMENT_ALBUM_MAX); setState('ready')
    } catch (e) {
      console.warn('[tournament-album] load:', e instanceof Error ? e.message : e)
      setState(s => (s === 'ready' ? s : 'error'))
    }
  }, [tournamentId])

  /* بازدیدکننده‌ی ناشناس با نسخه‌ی سرور تمام است؛ فقط کاربرِ واردشده
     می‌پرسد که آیا می‌تواند بنویسد */
  useEffect(() => {
    if (initial && !loggedIn) return
    void load()
  }, [initial, loggedIn, load])

  const send = async (init: RequestInit, query = '') => {
    const r = await apiFetch(`/api/tournaments/${tournamentId}/album${query}`, init)
    const j = await r.json().catch(() => ({})) as Payload
    if (!r.ok) { notify(j.message ?? 'ذخیره‌ی آلبوم انجام نشد'); return false }
    setPhotos(j.photos ?? []); return true
  }

  const add = async (list: FileList | null) => {
    const files = Array.from(list ?? []).filter(f => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name))
    if (!files.length) return
    const room = Math.max(0, max - photos.length)
    if (!room) { notify(`آلبوم هر مسابقه حداکثر ${faNum(max)} عکس دارد`); return }
    const pick = files.slice(0, Math.min(room, PER_BATCH))
    setBusy({ done: 0, total: pick.length })
    const urls: string[] = []
    for (const f of pick) {
      try {
        const small = await compressPhoto(f)
        const name = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
        const url = await uploadFile('club-media', small, `clubs/${clubId}/tournaments/${tournamentId}/${name}`)
        if (url) urls.push(url)
      } catch (e) {
        console.warn('[tournament-album] upload:', e instanceof Error ? e.message : e)
      }
      setBusy(b => (b ? { ...b, done: b.done + 1 } : b))
    }
    const saved = urls.length > 0 && await send(
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls }) })
    setBusy(null)

    /* چرا کم شد — هر دلیل جدا */
    const lines: string[] = []
    const failed = pick.length - urls.length
    if (failed > 0) lines.push(`${faNum(failed)} عکس بارگذاری نشد`)
    const skipped = files.length - pick.length
    if (skipped > 0) {
      lines.push(room < PER_BATCH
        ? `${faNum(skipped)} عکس جا نشد — آلبوم هر مسابقه حداکثر ${faNum(max)} عکس دارد`
        : `${faNum(skipped)} عکس اضافه نشد — هر بار حداکثر ${faNum(PER_BATCH)} عکس`)
    }
    if (lines.length && (saved || !urls.length)) notify(lines.join('؛ '))
  }

  const remove = async (i: number) => {
    const p = photos[i]
    if (!p || !(await ask('این عکس از آلبوم مسابقه حذف شود؟', { confirmLabel: 'حذف' }))) return
    await send({ method: 'DELETE' }, `?itemId=${encodeURIComponent(p.id)}`)
  }

  const retry = () => { setState('loading'); void load() }

  return { photos, state, canEdit, busy, loggedIn, add, remove, retry }
}
