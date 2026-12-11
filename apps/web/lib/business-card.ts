/* ─────────────────────────────────────────────────────────────
   کارتِ ویزیتِ QR برای باشگاه، مربی و فروشگاه (آذرِ ۱۴۰۵).

   اندازه‌ی استانداردِ کارتِ ویزیت: ۸۵×۵۵ میلی‌متر، با ۶۰۰ نقطه در اینچ
   (۲۰۰۸×۱۳۰۰ پیکسل) تا چاپش روی هر چاپگری تیز باشد. یک تصویر برای همه‌چیز:
   پیش‌نمایش، ذخیره در گالری، ارسال، و برگه‌ی چاپ (components/business-card).

   ── چرا Canvas ──
   همان دلیلِ lib/coach/share-card: موتورِ متنِ مرورگر فارسی را درست
   می‌چسباند و راست‌به‌چپ می‌چیند؛ Satori نه. بی‌وابستگی، بی‌بارِ سرور، و فقط
   با بازشدنِ پنجره‌ی کارت بارگذاری می‌شود (import پویا).

   ── خوانایی QR ──
   سطحِ تصحیحِ M (lib/qr)، ماژول‌های تیره‌ی خالص روی سفید، حاشیه‌ی آرامِ
   چهار ماژولی، اندازه‌ی ماژولِ صحیح (لبه‌ی تیز) و بی‌لوگو روی ماژول‌ها —
   لوگو کنارِ کد است، نه رویش، تا هیچ دوربینی در خواندن نماند. در چاپِ واقعی
   کد حدودِ ۳۰ میلی‌متر است؛ از فاصله‌ی یک میز به‌راحتی خوانده می‌شود.
   ───────────────────────────────────────────────────────────── */

import { encodeQr, qrSvgPath } from './qr'

export type BusinessCardKind = 'club' | 'coach' | 'seller'

export interface BusinessCardInput {
  kind: BusinessCardKind
  name: string
  /** لوگو یا عکس؛ خالی ⟵ حرفِ اولِ نام */
  image?: string
  /** خطِ دوم: رشته‌ها، برندها، … */
  subtitle?: string
  location?: string
  /** فقط شماره‌ای که خودِ صفحه هم عمومی نشان می‌دهد */
  phone?: string
  /** نشانیِ کامل که QR به آن می‌رود — خام، نه درصدکدشده (همین‌جا `encodeURI` می‌شود) */
  url: string
}

export const CARD_W = 2008
export const CARD_H = 1300
/** ابعادِ چاپ — میلی‌متر */
export const CARD_MM = { w: 85, h: 55 } as const

export const FONT = 'Dana, Vazirmatn, Tahoma, sans-serif'
const GOLD = '#C7A66A'
const GOLD_L = '#E8D3A6'
const PAPER = '#FBFAF6'
const QR_INK = '#0B0F0D'

export const KIND_LABEL: Record<BusinessCardKind, string> = {
  club: 'باشگاه بیلیارد',
  coach: 'مربی بیلیارد',
  seller: 'فروشگاه تجهیزات بیلیارد',
}

const toFa = (s: string) => s.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d)

export function loadImage(src: string, cors: boolean): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const im = new Image()
    if (cors) im.crossOrigin = 'anonymous'
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = src
  })
}

/** تصویرِ بیگانه بی‌CORS بوم را «آلوده» می‌کند و ذخیره شکست می‌خورد؛ پس اول خودِ
 *  نشانی با CORS، بعد از راهِ بهینه‌سازِ تصویرِ خودِ سایت (هم‌مبدأ)، و در نهایت
 *  بی‌تصویر — کارت همیشه ساخته می‌شود. */
async function loadSafeImage(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null
  if (src.startsWith('data:') || src.startsWith('/')) return loadImage(src, false)
  const direct = await loadImage(src, true)
  if (direct) return direct
  return loadImage(`/_next/image?url=${encodeURIComponent(src)}&w=384&q=90`, false)
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, start: number, min: number, maxW: number): void {
  let size = start
  for (; size > min; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`
    if (ctx.measureText(text).width <= maxW) return
  }
  ctx.font = `${weight} ${min}px ${FONT}`
}

/** اگر با کوچک‌ترین اندازه هم جا نشد، با «…» کوتاه می‌شود */
function clip(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1)
  return `${t.trim()}…`
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function setSpacing(ctx: CanvasRenderingContext2D, px: number) {
  /* letterSpacing در مرورگرهای قدیمی نیست؛ بی‌آن هم متن درست است */
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`
}

function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.fillStyle = GOLD
  ctx.beginPath()
  ctx.arc(x, y - s * 0.25, s * 0.42, Math.PI, 0)
  ctx.lineTo(x, y + s * 0.62)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#02301F'
  ctx.beginPath(); ctx.arc(x, y - s * 0.25, s * 0.16, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

export async function renderBusinessCard(input: BusinessCardInput): Promise<Blob> {
  try {
    await Promise.all([
      document.fonts.load(`800 96px Dana`), document.fonts.load(`600 44px Dana`), document.fonts.load(`500 40px Dana`),
    ])
  } catch { /* فونتِ جایگزین */ }
  const [photo, mark] = await Promise.all([
    loadSafeImage(input.image),
    loadImage('/images/Logo/bh-mark-white-v13.png', false),
  ])

  const W = CARD_W, H = CARD_H
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  /* ── زمینه: ماهوتِ سبزِ تیره‌ی نشانِ بیلیارد هاب ── */
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#05553C'); bg.addColorStop(0.5, '#023524'); bg.addColorStop(1, '#011A11')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.1, 0, W * 0.78, H * 0.1, W * 0.55)
  glow.addColorStop(0, 'rgba(199,166,106,0.20)'); glow.addColorStop(1, 'rgba(199,166,106,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  /* بافتِ ریزِ ماهوت — خط‌های مورب، تقریباً نامرئی */
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.025)'
  ctx.lineWidth = 2
  for (let x = -H; x < W; x += 22) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke() }
  ctx.restore()

  /* ── قابِ طلایی ── */
  roundRect(ctx, 44, 44, W - 88, H - 88, 36)
  ctx.strokeStyle = 'rgba(199,166,106,0.62)'; ctx.lineWidth = 3; ctx.stroke()
  roundRect(ctx, 60, 60, W - 120, H - 120, 26)
  ctx.strokeStyle = 'rgba(199,166,106,0.18)'; ctx.lineWidth = 2; ctx.stroke()

  /* ── QR روی کاشیِ کاغذی (سمتِ چپ) ── */
  const tile = 790, tx = 150, ty = 160
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14
  roundRect(ctx, tx, ty, tile, tile, 44)
  ctx.fillStyle = PAPER; ctx.fill()
  ctx.restore()
  const m = encodeQr(encodeURI(input.url))
  const n = m.size + 8
  const mod = Math.floor((tile - 56) / n)
  const qrPx = mod * n
  const qx = tx + Math.round((tile - qrPx) / 2), qy = ty + Math.round((tile - qrPx) / 2)
  ctx.save()
  ctx.translate(qx, qy)
  ctx.scale(mod, mod)
  ctx.fillStyle = QR_INK
  ctx.fill(new Path2D(qrSvgPath(m, 4)))
  ctx.restore()

  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = GOLD_L
  ctx.font = `700 46px ${FONT}`
  ctx.fillText('اسکن کنید و وارد صفحه شوید', tx + tile / 2, ty + tile + 92)

  /* ── جداکننده ── */
  const sep = ctx.createLinearGradient(0, 180, 0, H - 180)
  sep.addColorStop(0, 'rgba(199,166,106,0)'); sep.addColorStop(0.5, 'rgba(199,166,106,0.5)'); sep.addColorStop(1, 'rgba(199,166,106,0)')
  ctx.fillStyle = sep
  ctx.fillRect(1052, 180, 2, H - 360)

  /* ── ستونِ نام (سمتِ راست) ── */
  const cx = 1500, colW = 760

  /* ── چیدمان: بلوکِ نام در فضای بالای خطِ نشان، عمودی وسط ──
     ردیف‌ها بسته به داده (زیرعنوان، مکان، تلفن) کم و زیاد می‌شوند؛ بی‌این
     جابه‌جایی، کارتِ بی‌تلفن زیرِ نام جای خالیِ بزرگی داشت. */
  const r = 112
  const rows: { h: number; draw: (y: number) => void }[] = []

  /* لوگو / عکس با حلقه‌ی طلایی؛ بی‌تصویر ⟵ نشانِ بیلیارد هاب (حرفِ اولِ نام
     برای «بیلیارد …» همیشه «ب» می‌شد و بی‌معنا بود) */
  rows.push({ h: 2 * r + 20, draw: y => {
    const ay = y + r + 10
    ctx.beginPath(); ctx.arc(cx, ay, r + 10, 0, Math.PI * 2)
    const ring = ctx.createLinearGradient(cx - r, ay - r, cx + r, ay + r)
    ring.addColorStop(0, '#FFF3D6'); ring.addColorStop(1, GOLD)
    ctx.fillStyle = ring; ctx.fill()
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, ay, r, 0, Math.PI * 2); ctx.clip()
    if (photo) {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(cx - r, ay - r, 2 * r, 2 * r)
      const s = Math.max((2 * r) / photo.naturalWidth, (2 * r) / photo.naturalHeight)
      const pw = photo.naturalWidth * s, ph = photo.naturalHeight * s
      ctx.drawImage(photo, cx - pw / 2, ay - ph / 2, pw, ph)
    } else {
      const g = ctx.createLinearGradient(cx - r, ay - r, cx + r, ay + r)
      g.addColorStop(0, '#0B5A3F'); g.addColorStop(1, '#03291C')
      ctx.fillStyle = g; ctx.fillRect(cx - r, ay - r, 2 * r, 2 * r)
      if (mark) {
        const mw = r * 1.25, mh = mw * (mark.naturalHeight / mark.naturalWidth)
        ctx.drawImage(mark, cx - mw / 2, ay - mh / 2, mw, mh)
      }
    }
    ctx.restore()
  } })

  rows.push({ h: 96, draw: y => {
    ctx.fillStyle = GOLD
    setSpacing(ctx, 2)
    ctx.font = `600 40px ${FONT}`
    ctx.fillText(KIND_LABEL[input.kind], cx, y + 62)
    setSpacing(ctx, 0)
  } })

  rows.push({ h: 118, draw: y => {
    ctx.fillStyle = '#FFFFFF'
    fitFont(ctx, input.name, 800, 100, 58, colW)
    ctx.fillText(clip(ctx, input.name, colW), cx, y + 56)
  } })

  const subtitle = input.subtitle
  if (subtitle) rows.push({ h: 78, draw: y => {
    ctx.fillStyle = 'rgba(255,255,255,0.80)'
    fitFont(ctx, subtitle, 500, 44, 32, colW)
    ctx.fillText(clip(ctx, subtitle, colW), cx, y + 44)
  } })

  const location = input.location
  if (location) rows.push({ h: 78, draw: y => {
    const ly = y + 44
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    fitFont(ctx, location, 500, 42, 30, colW - 70)
    const loc = clip(ctx, location, colW - 70)
    const lw = ctx.measureText(loc).width
    ctx.fillText(loc, cx - 24, ly)
    drawPin(ctx, cx - 24 + lw / 2 + 34, ly, 40)
  } })

  const phone = input.phone
  if (phone) rows.push({ h: 78, draw: y => {
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 46px ${FONT}`
    ctx.direction = 'ltr'
    ctx.fillText(toFa(phone), cx, y + 44)
    ctx.direction = 'rtl'
  } })

  const top = 110, bottom = H - 250
  let y = top + Math.max(0, (bottom - top - rows.reduce((t, row) => t + row.h, 0)) / 2)
  for (const row of rows) { row.draw(y); y += row.h }

  /* ── نشانِ بیلیارد هاب ── */
  const by = H - 150
  ctx.fillStyle = 'rgba(199,166,106,0.35)'
  ctx.fillRect(cx - 300, by - 74, 600, 2)
  ctx.direction = 'ltr'
  ctx.textAlign = 'left'
  ctx.font = `700 36px ${FONT}`
  setSpacing(ctx, 6)
  const brand = 'BILLIARD HUB'
  const bw = ctx.measureText(brand).width
  const mh = 58, mw = mark ? (mark.naturalWidth / mark.naturalHeight) * mh : 0
  const gap = mark ? 22 : 0
  const startX = cx - (mw + gap + bw) / 2
  if (mark) ctx.drawImage(mark, startX, by - mh / 2 - 4, mw, mh)
  ctx.fillStyle = GOLD_L
  ctx.fillText(brand, startX + mw + gap, by)
  setSpacing(ctx, 1)
  ctx.textAlign = 'center'
  ctx.font = `500 32px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.62)'
  ctx.fillText(input.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*/, ''), cx, by + 62)
  setSpacing(ctx, 0)

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
  })
}
