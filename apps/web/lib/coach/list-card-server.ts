/* ─────────────────────────────────────────────────────────────
   کارت‌های فهرستِ مربیان، سمتِ سرور (آذرِ ۱۴۰۵) — /coaches و صفحه‌های شهری.

   پروفایل‌های پیش از ذخیره‌ی استان فقط \`city\` دارند؛ فیلترِ استان آن‌ها را
   پنهان می‌کرد. استان این‌جا با \`provinceOfCity\` پر می‌شود (قاعده‌ی ۲ِ
   CLAUDE.md) — فقط سرور: لودرِ استان/شهر (~۱۰۰KB) نباید به باندلِ کلاینتِ
   فهرست برود. تازه‌سازیِ مرورگر استانِ همین‌جا را نگه می‌دارد (CoachesClient).
   ───────────────────────────────────────────────────────────── */

import 'server-only'
import { loadPublicProfiles } from '../profiles/public-list'
import { provinceOfCity } from '../iran-geo'
import { toCoachCards, type CoachCardData } from './list-card'
import type { CoachProfile } from '../coach-store'

export function withProvince(cards: CoachCardData[]): CoachCardData[] {
  return cards.map(c => (c.province || !c.city ? c : { ...c, province: provinceOfCity(c.city) }))
}

/** null ⟵ خواندن نشد (صفحه حالتِ خطای خودش را نشان می‌دهد) */
export async function loadCoachCards(): Promise<CoachCardData[] | null> {
  const rows = await loadPublicProfiles<CoachProfile>('coach')
  return rows ? withProvince(toCoachCards(rows)) : null
}
