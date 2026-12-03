import { NextResponse, type NextRequest } from 'next/server'
import { looksLikeVpn } from '@/lib/net/vpn'

/* GET /api/net/region — «VPN روشن است؟» برای پیامِ یک‌باره‌ی components/net/VpnNotice.
   فقط یک بولی؛ نشانیِ IP برگردانده نمی‌شود. */
export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  return NextResponse.json({ vpn: looksLikeVpn(req) }, { headers: { 'Cache-Control': 'no-store' } })
}
