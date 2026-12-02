import 'server-only'
import { sb } from '../finance/db'
import { getStreamProvider, providerForChannel, StreamProviderError, type StreamProvider } from './index'
import {
  canCreateChannel, canGoLive, channelLimitOf, isStale, PRO_DEFAULT_LIMIT,
  type ChannelAccess, type ChannelKind, type ClubTier,
} from './policy'
import {
  LiveError, must, channelById, clubChannels, clubSettings, patchChannel, toBroadcast, toChannel,
  type Channel,
} from './repo'
import { seal } from './secret'
import { finishTally, reset } from './viewers'
import { hasPicture, NO_PICTURE_GRACE_MS } from './probe'
import { relayChannels, isBrowserChannel, clearBrowserChannel } from './relay-state'
import { liveChanged } from './live-changed'

/* ─────────────────────────────────────────────────────────────
   عملیاتِ پخش زنده — هر تغییرِ وضعیت فقط از این‌جا.
   مسیرها (route.ts) فقط هویت و ورودی را می‌سنجند و این‌ها را صدا می‌زنند.
   ───────────────────────────────────────────────────────────── */

function provider(): StreamProvider {
  const p = getStreamProvider()
  if (!p) throw new LiveError('سرویس پخش زنده هنوز وصل نشده است', 503)
  return p
}

function providerOf(ch: Channel): StreamProvider {
  const p = providerForChannel(ch.provider)
  if (!p) throw new LiveError('سرویس پخش این کانال در دسترس نیست', 503)
  return p
}

/* خطای سرویس پیامِ فارسیِ خودش را دارد؛ بقیه پیامِ عمومی */
async function viaProvider<T>(what: string, fn: () => Promise<T>): Promise<T> {
  try { return await fn() } catch (e) {
    if (e instanceof StreamProviderError) throw new LiveError(e.message, e.status)
    console.error(`[streaming] provider ${what} failed`, e)
    throw new LiveError('ارتباط با سرویس پخش برقرار نشد؛ کمی بعد دوباره تلاش کنید', 502)
  }
}

export interface NewChannel {
  clubId: string; kind: ChannelKind; title: string; tableLabel?: string | null
  tournamentId?: string | null; access: ChannelAccess; record: boolean; actorId: string
}

export async function createChannel(n: NewChannel): Promise<Channel> {
  const [settings, existing] = await Promise.all([clubSettings(n.clubId), clubChannels(n.clubId)])
  let tournamentHasChannel = false
  if (n.kind === 'tournament') {
    if (!n.tournamentId) throw new LiveError('مسابقه انتخاب نشده است')
    const t = must(await sb().from('tournaments').select('id,club_id,status')
      .eq('id', n.tournamentId).maybeSingle(), 'tournament') as { club_id?: string; status?: string } | null
    if (!t || String(t.club_id) !== n.clubId) throw new LiveError('این مسابقه متعلق به این باشگاه نیست', 403)
    /* همان فیلترِ فهرستِ پنل: پیش‌نویس، تمام‌شده و لغوشده کانال نمی‌گیرند */
    if (['cancelled', 'completed', 'draft'].includes(String(t.status))) throw new LiveError('برای این مسابقه نمی‌شود کانال پخش ساخت')
    tournamentHasChannel = existing.some(c => c.tournamentId === n.tournamentId)
  }
  const v = canCreateChannel(settings, existing, n.kind, { tournamentHasChannel })
  if (!v.ok) throw new LiveError(v.reason, 409)

  const p = provider()
  const made = await viaProvider('create', () => p.createChannel({ title: `bh-${n.clubId.slice(0, 8)}-${n.title}`, record: n.record }))
  const r = await sb().from('live_channels').insert({
    club_id: n.clubId, kind: n.kind, tournament_id: n.kind === 'tournament' ? n.tournamentId : null,
    title: n.title, table_label: n.kind === 'table' ? (n.tableLabel || null) : null,
    access: n.access, record: n.record, provider: p.name,
    provider_channel_id: made.providerChannelId, ingest_url: made.ingestUrl,
    stream_key_enc: seal(made.streamKey), playback_url: made.playbackUrl, created_by: n.actorId,
  }).select('*').single()
  if (r.error) {
    /* ردیف نشست ⇒ کانالِ سرویس یتیم نماند */
    await p.deleteChannel(made.providerChannelId).catch(() => undefined)
    if (/duplicate|unique/i.test(r.error.message)) throw new LiveError('این مسابقه از قبل کانال پخش دارد', 409)
    must(r, 'insert channel')
  }
  const id = String((r.data as { id: string }).id)
  /* دو «ساخت»ِ هم‌زمان هر دو از سنجشِ سقف رد می‌شوند (دیتابیس قیدی ندارد) —
     پس از درج دوباره شمرده می‌شود و اگر از سقف گذشت، همین ردیف برمی‌گردد */
  if (n.kind !== 'tournament') {
    const after = (await clubChannels(n.clubId)).filter(c => c.kind !== 'tournament')
    const rank = after.findIndex(c => c.id === id)
    if (rank >= channelLimitOf(settings)) {
      await sb().from('live_channels').delete().eq('id', id)
      await p.deleteChannel(made.providerChannelId).catch(() => undefined)
      throw new LiveError(`سقف کانال‌های این باشگاه (${channelLimitOf(settings)}) پر است`, 409)
    }
  }
  return (await channelById(id))!
}

export interface ManualChannel {
  clubId: string; kind: 'club' | 'table'; title: string; tableLabel?: string | null
  access: ChannelAccess; ingestUrl: string; streamKey: string; playbackUrl: string; actorId: string
}

/** وصلِ دستیِ کانالی که در پنلِ سرویس ساخته شده — فقط مدیرِ سایت.
 *  نه در ساخت و نه در «شروع» به سقف و سطحِ باشگاه بند نیست (canGoLive با
 *  adminAttached)؛ مسدودیِ باشگاه و کانال اما همچنان اعمال می‌شود. */
export async function attachManualChannel(m: ManualChannel): Promise<Channel> {
  if ((await clubSettings(m.clubId)).blocked) throw new LiveError('پخش این باشگاه مسدود است', 409)
  const r = await sb().from('live_channels').insert({
    club_id: m.clubId, kind: m.kind, title: m.title, table_label: m.kind === 'table' ? (m.tableLabel || null) : null,
    access: m.access, record: false, provider: 'manual', provider_channel_id: `manual-${Date.now()}`,
    ingest_url: m.ingestUrl, stream_key_enc: seal(m.streamKey), playback_url: m.playbackUrl, created_by: m.actorId,
  }).select('id').single()
  return (await channelById(String((must(r, 'attach manual') as { id: string }).id)))!
}

export async function updateChannel(ch: Channel, patch: { title?: string; access?: ChannelAccess; record?: boolean; tableLabel?: string | null }) {
  const row: Record<string, unknown> = {}
  if (patch.title !== undefined) row.title = patch.title
  if (patch.access !== undefined) row.access = patch.access
  if (patch.record !== undefined) row.record = patch.record
  if (patch.tableLabel !== undefined && ch.kind === 'table') row.table_label = patch.tableLabel
  if (Object.keys(row).length) await patchChannel(ch.id, row)
}

export async function rotateKey(ch: Channel): Promise<void> {
  const p = providerOf(ch)
  const k = await viaProvider('rotate', () => p.rotateKey(ch.providerChannelId))
  await patchChannel(ch.id, { stream_key_enc: seal(k.streamKey), ...(k.ingestUrl ? { ingest_url: k.ingestUrl } : {}) })
}

/** «شروعِ پخش»: کانال روی سایت زنده می‌شود و ورودیِ سرویس باز */
/** همان سنجشِ «شروعِ پخش» — برای دادنِ توکنِ پخش از مرورگر هم (یک قاعده، نه دو) */
export async function goLiveVerdict(ch: Channel) {
  const [settings, siblings] = await Promise.all([clubSettings(ch.clubId), clubChannels(ch.clubId)])
  const rank = siblings.filter(c => c.kind !== 'tournament').findIndex(c => c.id === ch.id)
  return canGoLive({ adminBlocked: ch.adminBlocked, archived: !!ch.archivedAt, isLive: ch.isLive, kind: ch.kind, rank: Math.max(0, rank), adminAttached: ch.provider === 'manual' }, settings)
}

export async function startBroadcast(ch: Channel, actorId: string, title?: string): Promise<void> {
  const v = await goLiveVerdict(ch)
  if (!v.ok) throw new LiveError(v.reason, 409)
  const p = providerOf(ch)
  await viaProvider('enable', () => p.setEnabled(ch.providerChannelId, true))
  const r = await sb().from('live_broadcasts').insert({
    channel_id: ch.id, club_id: ch.clubId, title: (title || ch.title).slice(0, 120), started_by: actorId,
  }).select('id').single()
  /* ایندکسِ یکتا: پخشِ بازِ دیگری هست — دو کلیکِ هم‌زمان، یا پخشی که ردیفش
     باز ماند ولی کانال «خاموش» شد (شکستِ نیمه‌کاره). همان را به کانال وصل
     می‌کنیم؛ وگرنه کانال تا ۱۲ ساعت نه شروع می‌شد نه دکمه‌ی پایان داشت. */
  if (r.error && /duplicate|unique/i.test(r.error.message)) {
    const open = must(await sb().from('live_broadcasts').select('id')
      .eq('channel_id', ch.id).is('ended_at', null).maybeSingle(), 'adopt broadcast') as { id: string } | null
    if (open) { await patchChannel(ch.id, { is_live: true, current_broadcast_id: open.id }); liveChanged() }
    return
  }
  const id = String((must(r, 'insert broadcast') as { id: string }).id)
  await patchChannel(ch.id, { is_live: true, current_broadcast_id: id })
  liveChanged()
}

export type EndReason = 'owner' | 'admin' | 'timeout' | 'blocked'

/** پایانِ پخش + برداشتنِ ضبط برای آرشیو (اگر سرویس داد) */
export async function stopBroadcast(ch: Channel, reason: EndReason): Promise<void> {
  const open = must(await sb().from('live_broadcasts').select('*')
    .eq('channel_id', ch.id).is('ended_at', null).maybeSingle(), 'open broadcast') as Record<string, unknown> | null
  const now = new Date().toISOString()
  if (open) {
    const b = toBroadcast(open)
    const t = finishTally(b.id)
    let recordingUrl: string | null = null
    const p = providerForChannel(ch.provider)
    if (ch.record && p) {
      const recs = await p.recordings(ch.providerChannelId, new Date(b.startedAt)).catch(() => [])
      recordingUrl = recs[0]?.url ?? null
    }
    must(await sb().from('live_broadcasts').update({
      ended_at: now, ended_reason: reason,
      peak_viewers: Math.max(b.peakViewers, t?.peak ?? 0),
      viewer_seconds: Math.max(b.viewerSeconds, t?.seconds ?? 0),
      ...(recordingUrl ? { recording_url: recordingUrl } : {}),
    }).eq('id', b.id), 'close broadcast')
  }
  await patchChannel(ch.id, { is_live: false, current_broadcast_id: null })
  reset(ch.id)
  clearBrowserChannel(ch.id)
  liveChanged()
  /* بستنِ ورودیِ سرویس؛ شکستش پایانِ پخش روی سایت را برنمی‌گرداند */
  await providerForChannel(ch.provider)?.setEnabled(ch.providerChannelId, false)
    .catch(e => console.error('[streaming] disable after stop failed', e))
}

export async function archiveChannel(ch: Channel, opts: { byAdmin?: boolean } = {}): Promise<void> {
  /* وگرنه حذف + ساختِ دوباره، مسدودیِ مدیریت را دور می‌زد (مدیر خودش می‌تواند) */
  if (ch.adminBlocked && !opts.byAdmin) throw new LiveError('کانال مسدود را نمی‌توان حذف کرد؛ با پشتیبانی تماس بگیرید', 409)
  if (ch.isLive) await stopBroadcast(ch, opts.byAdmin ? 'admin' : 'owner')
  await providerForChannel(ch.provider)?.deleteChannel(ch.providerChannelId)
    .catch(e => console.error('[streaming] provider delete failed', e))
  await patchChannel(ch.id, { archived_at: new Date().toISOString(), is_live: false })
}

export async function setChannelBlocked(ch: Channel, blocked: boolean, reason: string | null, actorId: string) {
  if (blocked && ch.isLive) await stopBroadcast(ch, 'blocked')
  await patchChannel(ch.id, {
    admin_blocked: blocked, block_reason: blocked ? reason : null,
    blocked_at: blocked ? new Date().toISOString() : null, blocked_by: blocked ? actorId : null,
  })
}

export async function setClubSettings(
  clubId: string,
  patch: { tier?: ClubTier; channelLimit?: number; blocked?: boolean; blockReason?: string | null },
  actorId: string,
) {
  const cur = await clubSettings(clubId)
  const tier = patch.tier ?? cur.tier
  const limit = tier === 'pro' ? (patch.channelLimit ?? (cur.tier === 'pro' ? cur.channelLimit : PRO_DEFAULT_LIMIT)) : 1
  const blocked = patch.blocked ?? cur.blocked
  must(await sb().from('live_club_settings').upsert({
    club_id: clubId, tier, channel_limit: limit, blocked,
    block_reason: blocked ? (patch.blockReason ?? cur.blockReason) : null,
    blocked_at: blocked ? new Date().toISOString() : null, blocked_by: blocked ? actorId : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'club_id' }), 'upsert settings')
  if (blocked && !cur.blocked) {
    for (const ch of await clubChannels(clubId)) if (ch.isLive) await stopBroadcast(ch, 'blocked')
  }
}

/* ── پخشِ مرده‌ای که روی سایت «زنده» مانده (آذرِ ۱۴۰۵) ──
   رله هیچ نشستی برای کانال ندارد، و یا کانال از مرورگر زنده شده بود (علامتِ
   relay-state) یا مانیفستِ HLS همین حالا تصویری ندارد ⟵ پخش واقعاً تمام شده و فقط
   دیتابیس خبر ندارد. رله «نمی‌دانم» گفت (null) ⟵ دست نمی‌زنیم.
   پخشِ OBS/دوربینِ سالن هرگز در رله نیست ولی تصویر دارد و علامتِ مرورگر ندارد،
   پس بسته نمی‌شود. */
export async function closeIfDead(ch: Channel): Promise<boolean> {
  if (!ch.isLive) return false
  const relay = await relayChannels()
  if (!relay || relay.has(ch.id)) return false
  const dead = isBrowserChannel(ch.id) || !(await hasPicture(ch.playbackUrl, Date.now(), { fresh: true }))
  if (!dead) return false
  await stopBroadcast(ch, 'timeout')
  return true
}

/** پخشِ مرورگریِ تازه‌شروع‌شده تا این مدت (از لحظه‌ی شروع) از این پاک‌سازی معاف است */
const RELAY_GONE_GRACE_MS = 30_000

/* ── پخش‌های رهاشده ──
   باشگاه‌داری که «پایان» را نزند، کانالش تا ابد «زنده» می‌ماند. با هر
   خواندنِ فهرست (حداکثر هر دقیقه یک‌بار) پخش‌های بیش از ۱۲ ساعت بسته می‌شوند. */
let lastSweep = 0
export async function sweepStale(now = Date.now()): Promise<void> {
  if (now - lastSweep < 60_000) return
  lastSweep = now
  const r = await sb().from('live_broadcasts').select('channel_id,started_at').is('ended_at', null)
  if (r.error) { console.error('[streaming] sweep read', r.error.message); return }
  /* پخشِ مرورگری که رله دیگر ندارد — بی‌انتظارِ ۳ دقیقه‌ی «بی‌تصویر» (آذرِ ۱۴۰۵) */
  const rows = (r.data ?? []) as { channel_id: string; started_at: string }[]
  /* همین دور بسته شد ⟵ پایینْ دوباره بسته نشود (پخشِ تازه‌ای که وسطِ کار شروع شده را نکُشد) */
  const closed = new Set<string>()
  const browserOpen = rows.filter(b => isBrowserChannel(b.channel_id) && now - Date.parse(b.started_at) >= RELAY_GONE_GRACE_MS)
  if (browserOpen.length) {
    const relay = await relayChannels()
    const gone = relay ? browserOpen.filter(b => !relay.has(b.channel_id)) : []
    for (const b of gone) {
      const ch = await channelById(b.channel_id).catch(e => { console.error('[streaming] sweep relay-gone read', e); return null })
      if (ch?.isLive) {
        await stopBroadcast(ch, 'timeout').catch(e => console.error('[streaming] sweep relay-gone failed', e))
        closed.add(b.channel_id)
      }
    }
  }
  /* «شروع» زده شد ولی چند دقیقه است تصویری به سرویس نرسیده — دوربینی وصل
     نیست یا پخش بی‌خبر قطع شد. بیننده نباید کانالِ سیاه را «زنده» ببیند. */
  const due = ((r.data ?? []) as { channel_id: string; started_at: string }[])
    .filter(b => now - Date.parse(b.started_at) >= NO_PICTURE_GRACE_MS)
  if (due.length === 0) return
  const cr = await sb().from('live_channels').select('*').in('id', due.map(b => b.channel_id))
  if (cr.error) { console.error('[streaming] sweep channels', cr.error.message); return }
  const byId = new Map((cr.data as Record<string, unknown>[]).map(row => [String(row.id), toChannel(row)]))
  for (const b of due) {
    if (closed.has(b.channel_id)) continue
    const stale = isStale(Date.parse(b.started_at), now)
    const ch = byId.get(b.channel_id)
    if (!ch) continue
    if (!stale && await hasPicture(ch.playbackUrl)) continue
    await stopBroadcast(ch, 'timeout').catch(e => console.error('[streaming] sweep failed', e))
  }
}
