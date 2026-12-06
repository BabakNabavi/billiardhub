/* آزمونِ سازنده‌ی QRِ دست‌نویس (lib/qr.ts) — بی‌دیتابیس، بی‌شبکه، بی‌وابستگی.
       node scripts/test-qr.mjs

   عددها و بیت‌ها از جدول‌های استانداردِ ISO/IEC 18004 است، نه از خودِ کد:
     · ظرفیتِ بایتیِ سطحِ M برای نسخه‌ی ۱ تا ۲۰ (کوچک‌ترین نسخه‌ای که متن را جا می‌دهد)
     · رشته‌ی ۱۵ بیتیِ اطلاعاتِ قالب برای M و هشت ماسک
     · رشته‌ی ۱۸ بیتیِ اطلاعاتِ نسخه برای ۷ تا ۲۰
     · یاب‌ها، خطِ زمان‌بندی و ماژولِ همیشه‌تیره
   (هنگامِ نوشتن، خروجیِ نسخه‌های ۱ تا ۲۰ با decoderِ مستقلِ jsQR هم خوانده شد.) */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const js = ts.transpileModule(readFileSync(join(ROOT, 'lib/qr.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
const Q = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

/* ظرفیتِ بایتیِ M، نسخه‌ی ۱ تا ۲۰ */
const CAP_M = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666]
const FORMAT_M = ['101010000010010', '101000100100101', '101111001111100', '101101101001011',
  '100010111111001', '100000011001110', '100111110010111', '100101010100000'].map(b => parseInt(b, 2))
const VERSION_INFO = { 7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3, 11: 0x0bbf6, 12: 0x0c762, 13: 0x0d847,
  14: 0x0e60d, 15: 0x0f928, 16: 0x10b78, 17: 0x1145d, 18: 0x12a17, 19: 0x13532, 20: 0x149a6 }

const verOf = m => (m.size - 17) / 4
const readFormat = m => {
  let v = 0
  const at = (x, y) => (m.modules[y][x] ? 1 : 0)
  for (let i = 0; i <= 5; i++) v |= at(8, i) << i
  v |= at(8, 7) << 6
  v |= at(8, 8) << 7
  v |= at(7, 8) << 8
  for (let i = 9; i < 15; i++) v |= at(14 - i, 8) << i
  return v
}
const readFormat2 = m => {
  let v = 0
  const s = m.size, at = (x, y) => (m.modules[y][x] ? 1 : 0)
  for (let i = 0; i < 8; i++) v |= at(s - 1 - i, 8) << i
  for (let i = 8; i < 15; i++) v |= at(8, s - 15 + i) << i
  return v
}

check('کوچک‌ترین نسخه همان ظرفیتِ جدولِ استاندارد است (M، ۱ تا ۲۰)', () => {
  CAP_M.forEach((cap, i) => {
    assert.equal(verOf(Q.encodeQr('a'.repeat(cap))), i + 1, `${cap} بایت ⟵ نسخه‌ی ${i + 1}`)
    if (i + 1 < CAP_M.length) assert.equal(verOf(Q.encodeQr('a'.repeat(cap + 1))), i + 2, `${cap + 1} بایت ⟵ نسخه‌ی ${i + 2}`)
  })
  assert.throws(() => Q.encodeQr('a'.repeat(667)), 'بیش از نسخه‌ی ۲۰ خطا می‌دهد')
})

check('اطلاعاتِ قالب: یکی از هشت رشته‌ی M، و دو نسخه‌اش یکسان', () => {
  const seen = new Set()
  for (const t of ['A', 'https://www.billiardhub.net/coaches/miladkashani', 'x'.repeat(100), 'سلام', 'b'.repeat(300), 'c'.repeat(37)]) {
    const m = Q.encodeQr(t)
    const f = readFormat(m)
    assert.ok(FORMAT_M.includes(f), `قالبِ ناشناخته ${f.toString(2)}`)
    assert.equal(readFormat2(m), f, 'دو نسخه‌ی اطلاعاتِ قالب')
    seen.add(f)
  }
  assert.ok(seen.size >= 2, 'ماسک واقعا انتخاب می‌شود، نه ثابت')
})

check('اطلاعاتِ نسخه (۷ تا ۲۰) همان BCH(18,6)ِ جدول، در هر دو گوشه', () => {
  for (let v = 7; v <= 20; v++) {
    const m = Q.encodeQr('a'.repeat(CAP_M[v - 1]))
    assert.equal(verOf(m), v)
    let a = 0, b = 0
    for (let i = 0; i < 18; i++) {
      const p = m.size - 11 + (i % 3), q = Math.floor(i / 3)
      a |= (m.modules[q][p] ? 1 : 0) << i
      b |= (m.modules[p][q] ? 1 : 0) << i
    }
    assert.equal(a, VERSION_INFO[v], `نسخه‌ی ${v}، بالا-راست`)
    assert.equal(b, VERSION_INFO[v], `نسخه‌ی ${v}، پایین-چپ`)
  }
})

check('یاب‌ها، خطِ زمان‌بندی و ماژولِ همیشه‌تیره', () => {
  const m = Q.encodeQr('https://www.billiardhub.net/coaches/test')
  const s = m.size, at = (x, y) => m.modules[y][x]
  for (const [cx, cy] of [[3, 3], [s - 4, 3], [3, s - 4]]) {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy))
      assert.equal(at(cx + dx, cy + dy), d !== 2, `یاب (${cx},${cy})`)
    }
  }
  for (let i = 8; i < s - 8; i++) { assert.equal(at(i, 6), i % 2 === 0); assert.equal(at(6, i), i % 2 === 0) }
  assert.equal(at(8, s - 8), true)
})

check('مسیرِ SVG فقط ماژولِ تیره را می‌کشد، با حاشیه', () => {
  const m = Q.encodeQr('A')
  const path = Q.qrSvgPath(m, 4)
  const dark = m.modules.flat().filter(Boolean).length
  const drawn = [...path.matchAll(/h(\d+)v1/g)].reduce((a, x) => a + Number(x[1]), 0)
  assert.equal(drawn, dark)
  assert.ok(path.startsWith('M4 4'), 'گوشه‌ی یاب از (۴،۴)')
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
