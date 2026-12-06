/* ─────────────────────────────────────────────────────────────
   «باشگاه‌های محل تدریس» یک مربی — برای پروفایلِ عمومی (آذرِ ۱۴۰۵).

   پیوندِ باشگاه و مربی فقط از سمتِ باشگاه است (`clubs.coaches`، jsonb) و
   پروفایلِ مربی تا امروز هیچ باشگاهی را نشان نمی‌داد — شاگرد نمی‌فهمید کلاس
   کجاست، که در بیلیارد سؤالِ اول است.

   ── فقط پذیرفته‌ها ──
   افزودنِ مربی در پنلِ باشگاه یک *دعوت* است (api/clubs/[id]/coaches) و تا مربی
   نپذیرد در صفحه‌ی باشگاه هم دیده نمی‌شود؛ ردیفِ بی‌`status`ِ پیش از آن تغییر
   «پذیرفته» حساب می‌شود (همان قاعده‌ی api/coach/club-invites). باشگاه هم باید
   عمومی باشد (همان شرطِ lib/clubs/public-list).

   ── عضویت (club_members) این‌جا نیست ──
   انتخابگرِ «باشگاهی که عضو آن هستید» ادعای خودِ کاربر است و باشگاه تأییدش
   نکرده؛ «محلِ تدریس» فقط با پذیرشِ دو طرف معنا دارد.
   ───────────────────────────────────────────────────────────── */

import 'server-only'
import { sb } from '@/lib/finance/db'

export interface CoachClub { id: string; name: string; slug: string | null; city: string; logo: string }

type Entry = { id?: unknown; slug?: unknown; status?: unknown }
type Row = {
  id: string; name: string | null; slug: string | null; city: string | null; logo: string | null
  coaches: unknown; isActive: boolean | null; verificationStatus: string | null; is_demo: boolean | null
}

const COLS = 'id,name,slug,city,logo,coaches,"isActive","verificationStatus",is_demo'

const isPublic = (r: Row) =>
  r.isActive === true && (r.verificationStatus === 'verified' || r.verificationStatus === 'approved' || r.is_demo === true)

/** باشگاه‌هایی که این مربی را در فهرستشان دارند و او پذیرفته — خطا ⟵ پرتاب (صدازننده با مهلت می‌گیرد) */
export async function coachClubs(profileId: string, slug: string): Promise<CoachClub[]> {
  /* دو پرس‌وجوی «شاملِ» jsonb (شناسه یا نامک)، نه خواندنِ کلِ جدولِ باشگاه‌ها.
     ⚠️ رشته‌ی JSON، نه آرایه: postgrest-js آرایه را آرایه‌ی SQL می‌سازد
     (`cs.{[object Object]}`) و روی jsonb خطای تجزیه می‌دهد. */
  const [byId, bySlug] = await Promise.all([
    sb().from('clubs').select(COLS).contains('coaches', JSON.stringify([{ id: profileId }])).limit(30),
    slug ? sb().from('clubs').select(COLS).contains('coaches', JSON.stringify([{ slug }])).limit(30) : Promise.resolve({ data: [], error: null }),
  ])
  if (byId.error) throw new Error(byId.error.message)
  if (bySlug.error) throw new Error(bySlug.error.message)

  const seen = new Set<string>()
  const out: CoachClub[] = []
  for (const r of [...(byId.data ?? []), ...(bySlug.data ?? [])] as unknown as Row[]) {
    if (seen.has(r.id) || !isPublic(r)) continue
    const list = Array.isArray(r.coaches) ? (r.coaches as Entry[]) : []
    const mine = list.find(e => !!e && (String(e.id ?? '') === profileId || (!!slug && String(e.slug ?? '') === slug)))
    const status = typeof mine?.status === 'string' ? mine.status : 'accepted'
    if (!mine || status !== 'accepted') continue
    seen.add(r.id)
    out.push({ id: r.id, name: r.name || 'باشگاه', slug: r.slug, city: r.city ?? '', logo: r.logo ?? '' })
  }
  return out
}
