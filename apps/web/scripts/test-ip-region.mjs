/* تشخیصِ IPِ ایران (هشدارِ VPN) — بی‌شبکه، بی‌دیتابیس.
       npx tsx scripts/test-ip-region.mjs
   یا `npm run test:ip-region`.

   چرا تست دارد (آذرِ ۱۴۰۵): «نمی‌دانیم» (IPِ خصوصی، لوکال، نامعتبر) هرگز نباید
   VPN حساب شود، وگرنه پشتِ پراکسیِ اشتباه همه‌ی کاربران پیامِ VPN می‌گیرند. */

process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:1'
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test'

const { isIranIp, parseV4, parseV6 } = await import('../lib/net/ip-region.ts')

let pass = 0, fail = 0
const t = (name, ok, extra = '') => {
  ok ? pass++ : fail++
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ← ' + extra}`)
}
const head = s => console.log(`\n■ ${s}`)

head('ایران ⟵ true')
for (const ip of ['2.176.0.1', '185.143.232.1', '130.185.72.87', '::ffff:2.176.0.1']) {
  t(ip, isIranIp(ip) === true, String(isIranIp(ip)))
}

head('خارج ⟵ false')
for (const ip of ['8.8.8.8', '1.1.1.1', '2001:4860:4860::8888']) {
  t(ip, isIranIp(ip) === false, String(isIranIp(ip)))
}

head('نامعلوم ⟵ null (هرگز VPN)')
for (const ip of ['', 'unknown', '127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.5.5', '100.64.0.1',
  '::1', '::', 'fe80::1', 'fd00::1', '999.1.1.1', '1.2.3', '[2001:db8::1]:443']) {
  t(JSON.stringify(ip), isIranIp(ip) === null, String(isIranIp(ip)))
}

head('تجزیه')
t('parseV4 255.255.255.255', parseV4('255.255.255.255') === 0xffffffff)
t('parseV4 rejects 01.2.3.4 style junk', parseV4('1.2.3.4.5') === null)
t('parseV6 ::1', parseV6('::1') === 1n)
t('parseV6 compression', parseV6('2001:db8::1') === (0x20010db8n << 96n) + 1n)
t('parseV6 dotted tail', parseV6('::ffff:1.2.3.4') === (0xffffn << 32n) + 0x01020304n)
t('parseV6 rejects double ::', parseV6('1::2::3') === null)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
