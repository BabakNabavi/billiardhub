export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sb, audit, clientIp } from '@/lib/finance/db';
import { actorOf, ownsClub, UNAUTHENTICATED, FORBIDDEN, type Actor } from '@/lib/auth/ownership';
import { getSupabaseServer } from '@/lib/supabase-server';
import { VIEWABLE_STATUSES } from '@/lib/tournaments/server';
import { faNum } from '@/lib/jalali';
import {
  addTournamentPhotos, removeTournamentPhoto, isTournamentPhotoUrl, albumsCorrupt,
  TOURNAMENT_ALBUM_MAX, type AlbumPhoto,
} from '@/lib/clubs/tournament-album';
import {
  loadTournamentAlbum, readAlbumsSnapshot, writeAlbumsIfUnchanged,
} from '@/lib/clubs/tournament-album-server';

/* آلبومِ عکسِ مسابقه. داده در `clubs.albums`ِ باشگاهِ برگزارکننده است؛
   چرایی‌اش در `lib/clubs/tournament-album.ts`، کش و نوشتنِ شرطی در
   `lib/clubs/tournament-album-server.ts`.

   ── چه کسی می‌نویسد ──
   مالکِ همان باشگاه، یا ادمین با کلیدِ «باشگاه‌ها» — همان کسانی که
   `PUT /api/clubs/:id` و آپلود در پوشه‌ی باشگاه را مجازند. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { 'Cache-Control': 'no-store' };
const BUCKET = 'club-media';

interface TRow { id: string; club_id: string; title: string | null; status: string }

const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status, headers: NO_STORE });

async function loadTournament(id: string): Promise<TRow | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await sb().from('tournaments')
    .select('id,club_id,title,status').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data ?? null) as TRow | null;
}

/* پیشوندِ نشانیِ عمومیِ Storage — همانی که مسیرِ آپلود برمی‌گرداند */
function storagePrefix(): string {
  const { data } = getSupabaseServer().storage.from(BUCKET).getPublicUrl('x');
  return data.publicUrl.endsWith('/x') ? data.publicUrl.slice(0, -1) : '';
}

/** مسابقه + اجازه‌ی نوشتن؛ پاسخِ خطا اگر نشد */
async function editable(req: NextRequest, id: string):
  Promise<{ t: TRow; actor: Actor } | { res: NextResponse }> {
  const actor = await actorOf(req);
  if (!actor) return { res: NextResponse.json(UNAUTHENTICATED, { status: 401 }) };
  const t = await loadTournament(id);
  if (!t) return { res: fail('مسابقه پیدا نشد', 404) };
  if (!(await ownsClub(actor, t.club_id, 'clubs'))) {
    return { res: NextResponse.json(FORBIDDEN, { status: 403 }) };
  }
  return { t, actor };
}

/* ── خواندن، تغییر، نوشتنِ شرطی؛ اگر هم‌زمان کسی نوشت، از نو ──
   `step` یا پاسخِ نهایی می‌دهد (خطا/هیچ تغییر) یا آرایه‌ی تازه را. */
type Step<T> = { res: NextResponse } | { albums: unknown[]; value: T };

async function mutateAlbums<T>(clubId: string, step: (albums: unknown) => Step<T>):
  Promise<{ res: NextResponse } | { value: T }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const snap = await readAlbumsSnapshot(clubId);
    if (!snap) return { res: fail('آلبوم خوانده نشد', 500) };
    if (albumsCorrupt(snap.albums)) {
      console.error(`[tournaments/:id/album] clubs.albums of ${clubId} is not an array — left untouched`);
      return { res: fail('آلبوم‌های این باشگاه قابلِ ویرایش نیست؛ به پشتیبانی خبر دهید', 409) };
    }
    const s = step(snap.albums);
    if ('res' in s) return s;
    const w = await writeAlbumsIfUnchanged(clubId, s.albums, snap.stamp);
    if (w === 'ok') return { value: s.value };
    if (w === 'error') return { res: fail('ذخیره‌ی آلبوم انجام نشد', 500) };
  }
  return { res: fail('آلبوم هم‌زمان جای دیگری تغییر کرد؛ دوباره امتحان کنید', 409) };
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const t = await loadTournament(id);
    if (!t) return fail('مسابقه پیدا نشد', 404);

    const actor = await actorOf(req);
    const canEdit = actor ? await ownsClub(actor, t.club_id, 'clubs') : false;
    /* پیش‌نویس فقط برای برگزارکننده؛ بقیه همان ۴۰۴ِ صفحه‌ی مسابقه را می‌بینند */
    if (!VIEWABLE_STATUSES.has(t.status) && !canEdit) return fail('مسابقه پیدا نشد', 404);

    const photos = await loadTournamentAlbum(t.club_id, t.id);
    return NextResponse.json({ photos, canEdit, max: TOURNAMENT_ALBUM_MAX }, { headers: NO_STORE });
  } catch (e) {
    console.error('[tournaments/:id/album] GET:', e instanceof Error ? e.message : e);
    return fail('آلبوم خوانده نشد', 500);
  }
}

const AddBody = z.object({ urls: z.array(z.string().max(600)).min(1).max(20) });

/* POST { urls } — عکس‌هایی که پیش‌تر در پوشه‌ی همین مسابقه آپلود شده‌اند */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const g = await editable(req, id);
    if ('res' in g) return g.res;
    const { t, actor } = g;

    const parsed = AddBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail('درخواست نامعتبر است', 400);

    const prefix = storagePrefix();
    if (!parsed.data.urls.every(u => isTournamentPhotoUrl(u, prefix, t.club_id, t.id))) {
      return fail('نشانیِ عکس معتبر نیست', 400);
    }

    const out = await mutateAlbums<AlbumPhoto[]>(t.club_id, albums => {
      const r = addTournamentPhotos(
        albums, { id: t.id, title: String(t.title ?? '') }, parsed.data.urls,
        new Date().toISOString(), () => crypto.randomUUID().slice(0, 12));
      if (r.ok) return { albums: r.albums, value: r.photos };
      if (r.reason === 'full') return { res: fail(`آلبوم هر مسابقه حداکثر ${faNum(TOURNAMENT_ALBUM_MAX)} عکس دارد`, 409) };
      if (r.reason === 'corrupt') return { res: fail('آلبوم‌های این باشگاه قابلِ ویرایش نیست', 409) };
      return { res: fail('عکسی برای افزودن نبود', 400) };
    });
    if ('res' in out) return out.res;

    void audit({
      actorId: actor.id, actorRole: actor.role, action: 'TOURNAMENT_ALBUM_ADDED',
      entityType: 'tournament', entityId: t.id,
      newValue: { count: parsed.data.urls.length }, ip: clientIp(req) ?? undefined,
    });
    return NextResponse.json({ photos: out.value }, { headers: NO_STORE });
  } catch (e) {
    console.error('[tournaments/:id/album] POST:', e instanceof Error ? e.message : e);
    return fail('ذخیره‌ی آلبوم انجام نشد', 500);
  }
}

/* DELETE ?itemId= — حذفِ یک عکس از آلبومِ مسابقه، و فایلش از Storage */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const g = await editable(req, id);
    if ('res' in g) return g.res;
    const { t, actor } = g;

    const itemId = String(req.nextUrl.searchParams.get('itemId') ?? '');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(itemId)) return fail('شناسه‌ی عکس نامعتبر است', 400);

    const out = await mutateAlbums<{ photos: AlbumPhoto[]; url: string | null }>(t.club_id, albums => {
      const r = removeTournamentPhoto(albums, t.id, itemId);
      if (!r.removed) return { res: fail('این عکس پیدا نشد', 404) };
      return { albums: r.albums, value: { photos: r.photos, url: r.removedUrl } };
    });
    if ('res' in out) return out.res;

    /* فایل فقط وقتی پاک می‌شود که در پوشه‌ی همین مسابقه باشد */
    const prefix = storagePrefix();
    const url = out.value.url;
    if (url && isTournamentPhotoUrl(url, prefix, t.club_id, t.id)) {
      const { error } = await getSupabaseServer().storage.from(BUCKET).remove([url.slice(prefix.length)]);
      if (error) console.error('[tournaments/:id/album] storage remove:', error.message);
    }

    void audit({
      actorId: actor.id, actorRole: actor.role, action: 'TOURNAMENT_ALBUM_REMOVED',
      entityType: 'tournament', entityId: t.id, newValue: { itemId }, ip: clientIp(req) ?? undefined,
    });
    return NextResponse.json({ photos: out.value.photos }, { headers: NO_STORE });
  } catch (e) {
    console.error('[tournaments/:id/album] DELETE:', e instanceof Error ? e.message : e);
    return fail('حذف انجام نشد', 500);
  }
}
