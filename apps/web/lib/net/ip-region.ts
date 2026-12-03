/* بی 'server-only' تا تستِ بی‌Next (scripts/test-ip-region.mjs) بارش کند. راهِ ورود
   از lib/net/vpn است که server-only دارد، پس ۲۸ کیلوبایت داده به باندلِ کلاینت نمی‌رود */
import { IR_V4, IR_V6 } from './ir-ip-ranges'

/* ─────────────────────────────────────────────────────────────
   «این درخواست از IPِ ایران آمده؟» — برای پیامِ «VPN را خاموش کنید».

   ── چرا لازم است (آذرِ ۱۴۰۵، خواستِ مالک) ──
   کاربرانِ سایت تقریباً همه در ایران‌اند. IPِ خارجی یعنی تقریباً همیشه VPN.
   درگاهِ بانکی (شاپرک/پی‌پینگ) با IPِ خارجی باز نمی‌شود، و مسیرِ «ایران ⟵
   سرورِ VPNِ خارج ⟵ سرورِ ما در ایران» سایت را کند می‌کند.

   ⚠️ سه‌حالته: true ایران، false خارج، null «نمی‌دانیم» (IPِ خصوصی/لوکال،
   خالی یا نامعتبر). هر تصمیمی روی null باید مثلِ «ایران» رفتار کند — هیچ
   کاربری به‌خاطرِ ندانستنِ ما نباید پیام بگیرد یا از پرداخت بماند.
   ───────────────────────────────────────────────────────────── */

type Range = readonly [start: number, end: number]

let v4: Range[] | null = null
let v6: { base: bigint; mask: bigint }[] | null = null

function v4Ranges(): Range[] {
  if (v4) return v4
  v4 = IR_V4.split(',').map(p => {
    const [s, n] = p.split('-')
    const start = parseInt(s!, 36)
    return [start, start + parseInt(n!, 36) - 1] as const
  })
  return v4
}

function v6Prefixes() {
  if (v6) return v6
  v6 = IR_V6.flatMap(c => {
    const [addr, len] = c.split('/')
    const base = parseV6(addr!)
    const bits = Number(len)
    if (base === null || !(bits >= 0 && bits <= 128)) return []
    const mask = bits === 0 ? 0n : ((1n << BigInt(bits)) - 1n) << BigInt(128 - bits)
    return [{ base: base & mask, mask }]
  })
  return v6
}

export function parseV4(ip: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (!m) return null
  const o = m.slice(1).map(Number)
  if (o.some(x => x > 255)) return null
  return ((o[0]! * 256 + o[1]!) * 256 + o[2]!) * 256 + o[3]!
}

export function parseV6(ip: string): bigint | null {
  if (!ip.includes(':') || !/^[0-9a-f:.]+$/i.test(ip)) return null
  const halves = ip.split('::')
  if (halves.length > 2) return null
  const part = (s: string) => (s ? s.split(':') : [])
  let head = part(halves[0]!)
  let tail = halves.length === 2 ? part(halves[1]!) : []
  /* IPv4 در انتها (مثلِ ::ffff:1.2.3.4) ⟵ دو گروهِ ۱۶بیتی */
  const fixV4 = (arr: string[]) => {
    const last = arr[arr.length - 1]
    if (!last || !last.includes('.')) return arr
    const n = parseV4(last)
    if (n === null) return null
    return [...arr.slice(0, -1), (Math.floor(n / 65536)).toString(16), (n % 65536).toString(16)]
  }
  if (halves.length === 2) { const t = fixV4(tail); if (!t) return null; tail = t }
  else { const h = fixV4(head); if (!h) return null; head = h }
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail]
  let n = 0n
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) return null
    n = (n << 16n) | BigInt(parseInt(g, 16))
  }
  return n
}

/* شبکه‌های خصوصی/لوکال — یعنی «نمی‌دانیم»، نه «خارج» */
function isPrivateV4(n: number): boolean {
  const a = Math.floor(n / 16777216), b = Math.floor(n / 65536) % 256
  return a === 10 || a === 127 || a === 0
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 169 && b === 254)
    || (a === 100 && b >= 64 && b <= 127)   // CGNATِ اپراتورها
}

/** true = ایران · false = خارج · null = نمی‌دانیم */
export function isIranIp(raw: string | null | undefined): boolean | null {
  const ip = (raw || '').trim()
  if (!ip) return null

  const n4 = parseV4(ip)
  if (n4 !== null) {
    if (isPrivateV4(n4)) return null
    const r = v4Ranges()
    let lo = 0, hi = r.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const [s, e] = r[mid]!
      if (n4 < s) hi = mid - 1
      else if (n4 > e) lo = mid + 1
      else return true
    }
    return false
  }

  const n6 = parseV6(ip)
  if (n6 === null) return null
  /* ::ffff:a.b.c.d ⟵ همان IPv4 */
  if (n6 >> 32n === 0xffffn) return isIranIp([24n, 16n, 8n, 0n].map(s => Number((n6 >> s) & 255n)).join('.'))
  /* نامشخص (::)، لوکال، link-local، ULA */
  if (n6 === 0n || n6 === 1n || n6 >> 118n === 0x3fan || n6 >> 121n === 0x7en) return null
  return v6Prefixes().some(p => (n6 & p.mask) === p.base)
}
