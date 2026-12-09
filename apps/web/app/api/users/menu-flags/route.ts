export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { actorOf, UNAUTHENTICATED } from '@/lib/auth/ownership'
import { sb } from '@/lib/finance/db'
import type { MenuFlags } from '@/lib/menu-flags'

/* ─────────────────────────────────────────────────────────────
   پرچم‌های منوی کاربر (آذرِ ۱۴۰۵).

   منوی کاربر «درخواست‌های کلاس» و «علاقه‌مندی‌ها» را به همه نشان می‌داد،
   حتی کسی که هیچ درخواستی نفرستاده و چیزی را نشان نکرده بود؛ منو بلند و
   شلوغ می‌شد. این مسیر فقط می‌گوید هر کدام «چیزی دارد یا نه» — نه شمارش،
   نه فهرست — تا منو فقط گزینه‌های معنادار را نشان دهد.

   · هر پرسش `limit(1)` روی شاخصِ `user_id` است؛ ارزان.
   · خطای هر پرسش ⟵ `null` (نامعلوم)؛ منو در این حالت گزینه را *نشان
     می‌دهد* — پنهان‌شدنِ راهِ دسترسی بدتر از یک گزینه‌ی اضافه است.
   ───────────────────────────────────────────────────────────── */

async function hasAny(table: string, userId: string): Promise<boolean | null> {
  const { data, error } = await sb().from(table).select('id').eq('user_id', userId).limit(1)
  if (error) {
    console.error(`[menu-flags] ${table}:`, error.message)
    return null
  }
  return (data ?? []).length > 0
}

export async function GET(req: NextRequest) {
  const actor = await actorOf(req)
  if (!actor) return NextResponse.json(UNAUTHENTICATED, { status: 401 })

  const [coachRequests, favorites] = await Promise.all([
    hasAny('coach_requests', actor.id),
    hasAny('favorites', actor.id),
  ])
  const body: MenuFlags = { coachRequests, favorites }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
