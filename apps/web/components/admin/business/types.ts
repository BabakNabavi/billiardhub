/* شکلِ پاسخِ GET /api/admin/businesses — یک‌جا تا صفحه و تکه‌هایش یکی بمانند */
export type BizKind = 'club' | 'coach' | 'seller' | 'referee' | 'player'
export const BIZ_KINDS: BizKind[] = ['club', 'coach', 'seller', 'referee', 'player']
export interface BizRow {
  kind: BizKind; id: string; slug: string; name: string; city: string
  status: 'active' | 'inactive' | 'rejected' | 'pending'
  verified: boolean; claimable: boolean; score: number; missing: string[]
  createdAt: string; href: string
  owner: { name: string; phone: string } | null
  stats: { views: number | null; call: number | null; map: number | null; social: number | null; request?: number | null; share?: number | null }
}
export interface NoPageRow { kind: BizKind; userId: string; at: string; person: { name: string; phone: string } | null }
export interface ClaimRow {
  id: string; kind: BizKind; entityId: string; note: string; createdAt: string
  page: { name: string; href: string; city: string } | null
  person: { name: string; phone: string } | null
  /** درخواست‌دهنده از قبل پروفایلِ همین نوع را دارد — تأیید ممکن نیست */
  conflict?: { href: string; status: string } | null
}
export interface Report {
  rows: BizRow[]; noPage: NoPageRow[]; claims: ClaimRow[]
  months: { key: string; users: number; club: number; coach: number; seller: number; referee?: number; player?: number }[]
  funnel: { registerStart: number | null; registered: number | null; businessRole: number; pageCreated: number; profileComplete: number }
  ready: { events: boolean; claims: boolean }
  incompleteBelow: number
}
export const KIND_FA: Record<BizKind, string> = { club: 'باشگاه', coach: 'مربی', seller: 'فروشگاه', referee: 'داور', player: 'بازیکن' }
export const ADMIN_PAGE: Record<BizKind, string> = { club: '/admin/clubs', coach: '/admin/coaches', seller: '/admin/sellers', referee: '/admin/referees', player: '/admin/players' }
export const fa = (v: unknown) => String(v ?? '').replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)
/** عددِ آمار؛ null یعنی «هنوز اندازه نمی‌گیریم» — هرگز صفرِ ساختگی */
export const statFa = (n: number | null) => (n === null ? '—' : fa(n))
export const dateFa = (iso: string) => (iso ? new Date(iso).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' }) : '—')
