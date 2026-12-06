/* ─────────────────────────────────────────────────────────────
   سازنده‌ی کدِ QR — دست‌نویس، بی‌وابستگی (آذرِ ۱۴۰۵، خواستِ مالک).

   فقط آنچه لینکِ پروفایل لازم دارد: حالتِ بایتی (UTF-8)، سطحِ تصحیحِ خطای M
   (۱۵٪)، نسخه‌ی ۱ تا ۲۰ (تا ۶۶۶ بایت — نشانیِ پروفایل با نامکِ فارسیِ
   درصدکدشده، هر حرف شش نویسه، هم جا می‌شود). طبقِ ISO/IEC 18004:
     ۱) بیت‌ها: حالت ۰۱۰۰، طول، داده، پایان‌دهنده، پرکننده‌ی 0xEC/0x11
     ۲) Reed-Solomon روی GF(256) با چندجمله‌ایِ 0x11D، تقسیم به بلوک و درهم‌چینی
     ۳) الگوهای ثابت: سه یاب، زمان‌بندی، هم‌ترازی، ماژولِ تیره، اطلاعاتِ قالب و نسخه
     ۴) چیدنِ زیگزاگیِ داده، و از هشت ماسک آن‌که کمترین جریمه را دارد.

   جدولِ بلوک‌ها فقط برای M و نسخه‌ی ۱ تا ۲۰ است؛ ظرفیتِ هر نسخه با جدولِ
   استاندارد سنجیده شده (scripts/test-qr.mjs) و خروجی با یک decoderِ مستقل
   (jsQR) برای نسخه‌های ۱ تا ۲۰ خوانده شده.
   ───────────────────────────────────────────────────────────── */

export interface QrMatrix {
  size: number
  /** [y][x] — true یعنی تیره */
  modules: boolean[][]
}

const MAX_VERSION = 20
/* سطحِ M، نسخه‌ی ۱ تا ۲۰ (اندیسِ ۰ بی‌استفاده) */
const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]
const NUM_BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]
/* بیت‌های سطحِ خطا در اطلاعاتِ قالب: L=01, M=00, Q=11, H=10 */
const ECL_FORMAT_BITS = 0

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0

/** ماژول‌های خامِ داده (بی الگوهای ثابت) */
function rawDataModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2
    r -= (25 * n - 10) * n - 55
    if (ver >= 7) r -= 36
  }
  return r
}

export function dataCodewords(ver: number): number {
  return Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK[ver]! * NUM_BLOCKS[ver]!
}

/* ── Reed-Solomon روی GF(2^8)، چندجمله‌ایِ x^8+x^4+x^3+x^2+1 ── */
function gfMul(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function rsDivisor(degree: number): number[] {
  const r: number[] = new Array(degree - 1).fill(0)
  r.push(1)
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = gfMul(r[j]!, root)
      if (j + 1 < r.length) r[j]! ^= r[j + 1]!
    }
    root = gfMul(root, 0x02)
  }
  return r
}

function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const r = divisor.map(() => 0)
  for (const b of data) {
    const factor = b ^ r.shift()!
    r.push(0)
    divisor.forEach((coef, i) => { r[i]! ^= gfMul(coef, factor) })
  }
  return r
}

/** بلوک‌بندی، افزودنِ تصحیحِ خطا و درهم‌چینیِ بلوک‌ها */
function withEcc(data: readonly number[], ver: number): number[] {
  const numBlocks = NUM_BLOCKS[ver]!
  const eccLen = ECC_PER_BLOCK[ver]!
  const raw = Math.floor(rawDataModules(ver) / 8)
  const numShort = numBlocks - (raw % numBlocks)
  const shortLen = Math.floor(raw / numBlocks)
  const div = rsDivisor(eccLen)
  const blocks: number[][] = []
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1))
    k += dat.length
    const ecc = rsRemainder(dat, div)
    if (i < numShort) dat.push(0) // جای خالی تا همه‌ی بلوک‌ها هم‌طول شوند؛ در درهم‌چینی رد می‌شود
    blocks.push(dat.concat(ecc))
  }
  const out: number[] = []
  for (let i = 0; i < blocks[0]!.length; i++) {
    blocks.forEach((b, j) => {
      if (i !== shortLen - eccLen || j >= numShort) out.push(b[i]!)
    })
  }
  return out
}

function alignmentPositions(ver: number, size: number): number[] {
  if (ver === 1) return []
  const n = Math.floor(ver / 7) + 2
  const step = Math.floor((ver * 8 + n * 3 + 5) / (n * 4 - 4)) * 2
  const r = [6]
  for (let pos = size - 7; r.length < n; pos -= step) r.splice(1, 0, pos)
  return r
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

class Grid {
  readonly m: boolean[][]
  readonly fn: boolean[][]
  constructor(readonly size: number) {
    this.m = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
    this.fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  }
  setFn(x: number, y: number, dark: boolean) { this.m[y]![x] = dark; this.fn[y]![x] = true }
}

function drawFinder(g: Grid, cx: number, cy: number) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy))
      const x = cx + dx, y = cy + dy
      if (x >= 0 && x < g.size && y >= 0 && y < g.size) g.setFn(x, y, d !== 2 && d !== 4)
    }
  }
}

function drawAlignment(g: Grid, cx: number, cy: number) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) g.setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }
}

/** اطلاعاتِ قالب (سطحِ خطا + ماسک) با BCH(15,5) — دو نسخه، و ماژولِ همیشه‌تیره */
function drawFormat(g: Grid, mask: number) {
  const data = (ECL_FORMAT_BITS << 3) | mask
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  const bits = ((data << 10) | rem) ^ 0x5412
  const s = g.size
  for (let i = 0; i <= 5; i++) g.setFn(8, i, bit(bits, i))
  g.setFn(8, 7, bit(bits, 6))
  g.setFn(8, 8, bit(bits, 7))
  g.setFn(7, 8, bit(bits, 8))
  for (let i = 9; i < 15; i++) g.setFn(14 - i, 8, bit(bits, i))
  for (let i = 0; i < 8; i++) g.setFn(s - 1 - i, 8, bit(bits, i))
  for (let i = 8; i < 15; i++) g.setFn(8, s - 15 + i, bit(bits, i))
  g.setFn(8, s - 8, true)
}

/** اطلاعاتِ نسخه با BCH(18,6) — فقط نسخه‌ی ۷ به بالا */
function drawVersion(g: Grid, ver: number) {
  if (ver < 7) return
  let rem = ver
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  const bits = (ver << 12) | rem
  for (let i = 0; i < 18; i++) {
    const dark = bit(bits, i)
    const a = g.size - 11 + (i % 3), b = Math.floor(i / 3)
    g.setFn(a, b, dark)
    g.setFn(b, a, dark)
  }
}

function drawFunctionPatterns(g: Grid, ver: number) {
  const s = g.size
  for (let i = 0; i < s; i++) { g.setFn(6, i, i % 2 === 0); g.setFn(i, 6, i % 2 === 0) }
  drawFinder(g, 3, 3)
  drawFinder(g, s - 4, 3)
  drawFinder(g, 3, s - 4)
  const pos = alignmentPositions(ver, s)
  const n = pos.length
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      /* سه گوشه‌ی یاب‌ها جای هم‌ترازی نیست */
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue
      drawAlignment(g, pos[i]!, pos[j]!)
    }
  }
  drawFormat(g, 0) // موقت — فقط تا ماژول‌هایش «ثابت» علامت بخورند
  drawVersion(g, ver)
}

/** زیگزاگ از گوشه‌ی پایین-راست، دو ستون دو ستون، با پرش از ستونِ زمان‌بندی */
function drawCodewords(g: Grid, data: readonly number[]) {
  const s = g.size
  let i = 0
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < s; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? s - 1 - vert : vert
        if (!g.fn[y]![x] && i < data.length * 8) {
          g.m[y]![x] = bit(data[i >>> 3]!, 7 - (i & 7))
          i++
        }
      }
    }
  }
}

function applyMask(g: Grid, mask: number) {
  const f = MASKS[mask]!
  for (let y = 0; y < g.size; y++) {
    for (let x = 0; x < g.size; x++) if (!g.fn[y]![x] && f(x, y)) g.m[y]![x] = !g.m[y]![x]
  }
}

/* ── جریمه‌ی ماسک (قواعدِ N1 تا N4ِ استاندارد) — فقط انتخابِ ماسک به آن بسته است ── */
function penalty(g: Grid): number {
  const s = g.size
  const at = (x: number, y: number, col: boolean) => (col ? g.m[x]![y]! : g.m[y]![x]!)
  let score = 0

  const finderLike = (h: number[]) => {
    const n = h[1]!
    const core = n > 0 && h[2] === n && h[3] === n * 3 && h[4] === n && h[5] === n
    return (core && h[0]! >= n * 4 && h[6]! >= n ? 1 : 0) + (core && h[6]! >= n * 4 && h[0]! >= n ? 1 : 0)
  }
  const push = (len: number, h: number[]) => {
    if (h[0] === 0) len += s // حاشیه‌ی روشنِ پیش از ردیف
    h.pop()
    h.unshift(len)
  }

  for (const col of [false, true]) {
    for (let a = 0; a < s; a++) {
      let runColor = false, run = 0
      const h = [0, 0, 0, 0, 0, 0, 0]
      for (let b = 0; b < s; b++) {
        const c = at(b, a, col)
        if (c === runColor) {
          run++
          if (run === 5) score += 3
          else if (run > 5) score++
        } else {
          push(run, h)
          if (!runColor) score += finderLike(h) * 40
          runColor = c
          run = 1
        }
      }
      if (runColor) { push(run, h); run = 0 }
      push(run + s, h) // حاشیه‌ی روشنِ پس از ردیف
      score += finderLike(h) * 40
    }
  }

  for (let y = 0; y < s - 1; y++) {
    for (let x = 0; x < s - 1; x++) {
      const c = g.m[y]![x]
      if (c === g.m[y]![x + 1] && c === g.m[y + 1]![x] && c === g.m[y + 1]![x + 1]) score += 3
    }
  }

  let dark = 0
  for (const row of g.m) for (const c of row) if (c) dark++
  const total = s * s
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
  return score
}

/** متن ⟵ ماتریسِ QR. متنِ بلندتر از ظرفیتِ نسخه‌ی ۲۰ ⟵ خطا. */
export function encodeQr(text: string): QrMatrix {
  const bytes = Array.from(new TextEncoder().encode(text))
  let ver = 1
  for (; ver <= MAX_VERSION; ver++) {
    const countBits = ver <= 9 ? 8 : 16
    if (4 + countBits + bytes.length * 8 <= dataCodewords(ver) * 8) break
  }
  if (ver > MAX_VERSION) throw new Error(`QR: متن برای نسخه‌ی ${MAX_VERSION} بلند است (${bytes.length} بایت)`)

  /* ── رشته‌ی بیت ── */
  const bits: number[] = []
  const put = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
  put(0b0100, 4)
  put(bytes.length, ver <= 9 ? 8 : 16)
  for (const b of bytes) put(b, 8)
  const cap = dataCodewords(ver) * 8
  put(0, Math.min(4, cap - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))

  /* ── ماتریس ── */
  const g = new Grid(ver * 4 + 17)
  drawFunctionPatterns(g, ver)
  drawCodewords(g, withEcc(data, ver))

  let best = 0, bestScore = Infinity
  for (let mask = 0; mask < 8; mask++) {
    applyMask(g, mask)
    drawFormat(g, mask)
    const sc = penalty(g)
    if (sc < bestScore) { best = mask; bestScore = sc }
    applyMask(g, mask) // برگرداندن (XOR)
  }
  applyMask(g, best)
  drawFormat(g, best)
  return { size: g.size, modules: g.m }
}

/** مسیرِ SVG (هر ردیف، تکه‌های پیوسته‌ی تیره) با حاشیه‌ی روشنِ \`border\` ماژول */
export function qrSvgPath(q: QrMatrix, border = 4): string {
  const parts: string[] = []
  for (let y = 0; y < q.size; y++) {
    let x = 0
    while (x < q.size) {
      if (!q.modules[y]![x]) { x++; continue }
      const start = x
      while (x < q.size && q.modules[y]![x]) x++
      parts.push(`M${start + border} ${y + border}h${x - start}v1h-${x - start}z`)
    }
  }
  return parts.join('')
}
