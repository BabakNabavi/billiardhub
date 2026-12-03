/* ساختِ lib/net/ir-ip-ranges.ts از فایلِ رسمیِ RIPE (بازه‌های IPِ ثبت‌شده برای ایران).
   استفاده (از apps/web):
     curl -o delegated.txt https://ftp.ripe.net/pub/stats/ripencc/delegated-ripencc-latest
     node scripts/gen-ir-ip-ranges.cjs delegated.txt lib/net/ir-ip-ranges.ts
   فایلِ RIPE را در مخزن نگذارید (۸ مگابایت). سالی یکی دو بار تازه‌اش کنید. */
const fs = require('fs')
const [src, out] = process.argv.slice(2)
const lines = fs.readFileSync(src, 'utf8').split('\n')
const head = lines[0].split('|')
const v4 = [], v6 = []
for (const l of lines) {
  const p = l.split('|')
  if (p[1] !== 'IR' || !(p[6] === 'allocated' || p[6] === 'assigned')) continue
  if (p[2] === 'ipv4') {
    const s = p[3].split('.').reduce((a, o) => a * 256 + Number(o), 0)
    v4.push([s, s + Number(p[4]) - 1])
  } else if (p[2] === 'ipv6') v6.push(`${p[3]}/${p[4]}`)
}
v4.sort((a, b) => a[0] - b[0])
const merged = []
for (const r of v4) { const last = merged[merged.length - 1]; if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]); else merged.push([...r]) }
const total = merged.reduce((a, r) => a + r[1] - r[0] + 1, 0)
const v4s = merged.map(r => r[0].toString(36) + '-' + (r[1] - r[0] + 1).toString(36)).join(',')
const body = `/* ─────────────────────────────────────────────────────────────
   نشانی‌های IPِ ثبت‌شده برای ایران — داده‌ی تولیدشده، دستی ویرایش نشود.

   منبع: RIPE NCC، فایلِ رسمیِ delegated-ripencc-latest
   (https://ftp.ripe.net/pub/stats/ripencc/)، تاریخِ فایل ${head[5]}،
   ردیف‌های IR با وضعیتِ allocated/assigned.
   IPv4: ${v4.length} ردیف ⟵ ${merged.length} بازه‌ی ادغام‌شده، ${total.toLocaleString('en')} نشانی
   IPv6: ${v6.length} پیشوند

   قالبِ IPv4: «شروع-تعداد» در مبنای ۳۶، به‌ترتیبِ شروع، بی‌هم‌پوشانی.
   ساختِ دوباره: اسکریپتِ scripts/gen-ir-ip-ranges.cjs با همان فایلِ RIPE.
   ───────────────────────────────────────────────────────────── */

export const IR_IP_SOURCE_DATE = '${head[5]}'

export const IR_V4 = '${v4s}'

export const IR_V6: readonly string[] = ${JSON.stringify(v6)}
`
fs.writeFileSync(out, body)
console.log('v4 rows', v4.length, 'merged', merged.length, 'addrs', total, 'v6', v6.length, 'bytes', body.length)
