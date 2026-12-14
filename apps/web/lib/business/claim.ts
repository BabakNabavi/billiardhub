/* ─────────────────────────────────────────────────────────────
   صفحه‌ی کسب‌وکارِ ساخته‌ی مدیر، تشخیصِ تکراری و انتقالِ مالکیت (آذرِ ۱۴۰۵).
   جدول‌ها و ستون‌ها در مهاجرتِ ۱۲۲ است.

   ── چرخه ──
   ۱) مدیر صفحه‌ی کسب‌وکاری را می‌سازد که هنوز در سایت نیست: صاحبِ ردیف خودِ
      مدیر است و `claimable = true`. صفحه عمومی و ایندکس‌شدنی است (برخلافِ
      «محتوای نمایشی» که is_demo دارد) چون کسب‌وکارِ واقعی است.
   ۲) صاحبِ واقعی روی همان صفحه «درخواست مالکیت» می‌دهد (business_claims).
   ۳) مدیر تأیید می‌کند ⟵ مالکیتِ ردیف به او می‌رسد، claimable خاموش می‌شود،
      نقشِ متناظر (club_owner / coach / seller) به حسابش داده می‌شود و بقیه‌ی
      درخواست‌های بازِ همان صفحه رد می‌شوند.

   صفحه‌ای که صاحبش خودش ساخته هرگز claimable نیست، پس از این راه نمی‌شود
   صفحه‌ی کسی را گرفت.
   ───────────────────────────────────────────────────────────── */

import 'server-only'
import { sb } from '../finance/db'
import { lockState } from '../roles/revoke'
import { makeSlug, withDefaults } from '../profiles/defaults'
import type { BusinessKind } from './completeness'

/* آذرِ ۱۴۰۵: داور و بازیکن هم (مهاجرتِ ۱۲۳) */
export const CLAIM_KINDS: BusinessKind[] = ['club', 'coach', 'seller', 'referee', 'player']
export const ROLE_OF: Record<BusinessKind, string> = { club: 'club_owner', coach: 'coach', seller: 'seller', referee: 'referee', player: 'player' }
export const KIND_LABEL: Record<BusinessKind, string> = { club: 'باشگاه', coach: 'مربی', seller: 'فروشگاه', referee: 'داور', player: 'بازیکن' }
export const PUBLIC_PATH: Record<BusinessKind, string> = { club: '/clubs', coach: '/coaches', seller: '/sellers', referee: '/referees', player: '/players' }

/** پیامِ مشترک وقتی مهاجرتِ ۱۲۲ هنوز اجرا نشده */
export const NOT_READY = 'این امکان هنوز فعال نشده است؛ چند روز دیگر دوباره سر بزنید'
/** خطای «جدول/ستون نیست» از PostgREST — یعنی مهاجرت اجرا نشده */
export const missingSchema = (msg?: string | null) =>
  !!msg && /(does not exist|could not find|schema cache|claimable|business_claims)/i.test(msg)

import { normalizeName, displayNameOf } from './normalize'
export { normalizeName }
const sameCity = (a: unknown, b: unknown) =>
  normalizeName(String(a ?? '')) !== '' && normalizeName(String(a ?? '')) === normalizeName(String(b ?? ''))

export interface DupHit { kind: BusinessKind; id: string; slug: string | null; name: string; claimable: boolean }

/** صفحه‌های هم‌نام در همان شهر؛ نامِ خیلی کوتاه (کمتر از ۲ نویسه پس از پاک‌سازی) سنجیده نمی‌شود */
export async function findDuplicates(kind: BusinessKind, name: string, city: string): Promise<DupHit[]> {
  const key = normalizeName(name)
  if ([...key].length < 2) return []
  if (kind === 'club') {
    const { data, error } = await sb().from('clubs').select('*').eq('is_demo', false).limit(2000)
    if (error) { console.error('[business/claim] dup clubs:', error.message); return [] }
    return ((data ?? []) as Record<string, unknown>[])
      .filter(c => normalizeName(String(c.name ?? '')) === key && sameCity(c.city, city))
      .map(c => ({ kind, id: String(c.id), slug: (c.slug as string | null) ?? null, name: String(c.name), claimable: c.claimable === true }))
  }
  const { data, error } = await sb().from('profiles').select('*').eq('kind', kind).eq('is_demo', false).limit(2000)
  if (error) { console.error('[business/claim] dup profiles:', error.message); return [] }
  return ((data ?? []) as Record<string, unknown>[])
    .filter(p => {
      const d = (p.data ?? {}) as Record<string, unknown>
      return normalizeName(displayNameOf(kind, d)) === key && sameCity(d.city, city)
    })
    .map(p => {
      const d = (p.data ?? {}) as Record<string, unknown>
      return {
        kind, id: String(p.id), slug: String(p.slug), claimable: p.claimable === true,
        name: displayNameOf(kind, d),
      }
    })
}

export interface NewPage { kind: BusinessKind; name: string; lastName?: string; province: string; city: string; address?: string; phone?: string }

/** ساختِ صفحه‌ی بی‌صاحب. صاحبِ موقتِ ردیف خودِ مدیر است تا ستون‌های NOT NULL پر شوند */
export async function createClaimablePage(p: NewPage, adminId: string): Promise<{ id: string; slug: string | null }> {
  const s = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
  if (p.kind === 'club') {
    const { data, error } = await sb().from('clubs').insert({
      name: s(p.name, 160), city: s(p.city, 80), address: s(p.address, 400), province: s(p.province, 80) || null,
      /* همان مقادیرِ فرمِ ثبتِ باشگاه؛ مختصاتِ صفر یعنی «هنوز روی نقشه نیست» */
      country: 'Iran', latitude: 0, longitude: 0, timezone: 'Asia/Tehran',
      phone: s(p.phone, 40) || null,
      ownerId: adminId, isActive: true, verificationStatus: 'approved', is_demo: false, claimable: true,
    }).select('id,slug').single()
    if (error) throw new Error(error.message)
    const r = data as { id: string; slug: string | null }
    return { id: r.id, slug: r.slug }
  }
  const geo = { city: s(p.city, 80), province: s(p.province, 80), phone: s(p.phone, 40) }
  const raw: Record<string, unknown> = p.kind === 'seller'
    ? { ...geo, title: s(p.name, 120), name: s(p.name, 120), address: s(p.address, 400), contactPhone: s(p.phone, 40) }
    /* بازیکن یک فیلدِ نام دارد (lib/player-store) */
    : p.kind === 'player'
      ? { ...geo, name: `${s(p.name, 60)} ${s(p.lastName, 60)}`.trim() }
      : { ...geo, firstNameFa: s(p.name, 60), lastNameFa: s(p.lastName, 60) }
  const slug = makeSlug(p.kind === 'seller' ? s(p.name, 60) : '', p.kind)
  const d = withDefaults(p.kind, raw)
  /* withDefaults برای محتوای نمایشی «مربی آزاد» و بیوی پرشده می‌گذارد؛ صفحه‌ی واقعی خالی می‌ماند تا صاحبش بنویسد */
  const data = { ...d, slug, fullBio: '', shortBio: '', description: '', intro: '', desc: '', ...(p.kind === 'coach' ? { freeCoach: false } : {}) }
  const { data: row, error } = await sb().from('profiles').insert({
    kind: p.kind, slug, owner_id: adminId, data, status: 'approved', verified: false,
    is_demo: false, claimable: true, updated_at: new Date().toISOString(),
  }).select('id,slug').single()
  if (error) throw new Error(error.message)
  const r = row as { id: string; slug: string }
  return { id: r.id, slug: r.slug }
}

/* ── هر حساب یک پروفایل از هر نوع (profiles_owner_uniq روی kind, owner_id) ──
   آزمونِ چرخه (آذرِ ۱۴۰۵) نشان داد: کسی که پیش‌تر خودش پروفایلی از همان نوع
   ساخته — حتی ردشده یا پنهان — نمی‌تواند صاحبِ صفحه‌ی ساخته‌ی مدیر شود و تأیید
   با «duplicate key» شکست می‌خورد. حالا هم هنگامِ درخواست و هم هنگامِ تأیید از پیش
   سنجیده می‌شود. باشگاه چنین قیدی ندارد (یک نفر چند باشگاه می‌تواند داشته باشد). */
export const STATUS_FA: Record<string, string> = { approved: 'منتشرشده', pending: 'در انتظار بررسی', rejected: 'ردشده یا پنهان' }
export async function ownProfileOf(kind: BusinessKind, userId: string): Promise<{ slug: string; status: string } | null> {
  if (kind === 'club') return null
  const { data, error } = await sb().from('profiles').select('slug,status')
    .eq('kind', kind).eq('owner_id', userId).eq('is_demo', false).limit(1)
  if (error) { console.error('[business/claim] own profile:', error.message); return null }
  const r = ((data ?? []) as { slug: string; status: string }[])[0]
  return r ?? null
}

/** نقش را به ستون‌های کاربر می‌دهد (همان قاعده‌ی /api/roles/request) */
async function grantRole(userId: string, role: string): Promise<void> {
  if (await lockState(userId, role) !== 'free') return
  const { data } = await sb().from('users').select('"primaryRole","secondaryRoles"').eq('id', userId).maybeSingle()
  const u = (data ?? {}) as { primaryRole?: string; secondaryRoles?: string[] }
  const sec = Array.isArray(u.secondaryRoles) ? u.secondaryRoles : []
  if (u.primaryRole === role || sec.includes(role)) return
  const patch: Record<string, unknown> = { secondaryRoles: [...new Set([...sec, role])], updatedAt: new Date().toISOString() }
  if (!u.primaryRole || u.primaryRole === 'user') patch.primaryRole = role
  const { error } = await sb().from('users').update(patch).eq('id', userId)
  if (error) console.error('[business/claim] grant role:', error.message)
}

/** انتقالِ مالکیت پس از تأییدِ مدیر. فقط ردیفی که هنوز claimable است — دوباره‌کاری بی‌اثر است */
export async function transferOwnership(kind: BusinessKind, entityId: string, userId: string): Promise<boolean> {
  const q = kind === 'club'
    ? sb().from('clubs').update({ ownerId: userId, claimable: false, updatedAt: new Date().toISOString() }).eq('id', entityId).eq('claimable', true).select('id')
    : sb().from('profiles').update({ owner_id: userId, claimable: false, updated_at: new Date().toISOString() }).eq('id', entityId).eq('kind', kind).eq('claimable', true).select('id')
  const { data, error } = await q
  if (error) { console.error('[business/claim] transfer:', error.message); return false }
  if (!(data ?? []).length) return false
  await grantRole(userId, ROLE_OF[kind])
  return true
}
