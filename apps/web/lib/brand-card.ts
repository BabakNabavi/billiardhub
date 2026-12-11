/* ─────────────────────────────────────────────────────────────
   کارتِ ویزیتِ QRِ خودِ بیلیارد هاب (آذرِ ۱۴۰۵).

   همان قالبِ ۸۵×۵۵ میلی‌متر و ۶۰۰dpiِ کارت‌های باشگاه/مربی/فروشگاه
   (lib/business-card)، ولی طرحِ خودش: کاغذِ کرم و ماهوتِ سبز که با یک برشِ
   مورب و خطِ طلایی به هم می‌رسند، و توپ‌های بیلیارد روی همان برش. QR روی
   کاغذ است (تیره روی روشن، حاشیه‌ی آرامِ چهار ماژولی) و به صفحه‌ی اول می‌رود.
   ───────────────────────────────────────────────────────────── */

import { encodeQr, qrSvgPath } from './qr'
import { CARD_H, CARD_W, FONT, loadImage, roundRect, setSpacing } from './business-card'
import { SITE_URL } from './site-url'

const GOLD = '#C7A66A'
const GOLD_L = '#E8D3A6'
const GOLD_D = '#8F6531'
const CREAM = '#F7F1E5'
const INK_GREEN = '#04301F'

/** توپ با سایه‌روشنِ کروی؛ `num` ⟵ دایره‌ی سفیدِ شماره */
function ball(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, base: string, dark: string, num?: string) {
  ctx.save()
  ctx.beginPath(); ctx.ellipse(x + r * 0.18, y + r * 0.95, r * 0.9, r * 0.22, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill()
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r)
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.16, base); g.addColorStop(1, dark)
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill()
  if (num) {
    ctx.beginPath(); ctx.arc(x, y, r * 0.46, 0, Math.PI * 2); ctx.fillStyle = '#FBFAF6'; ctx.fill()
    ctx.fillStyle = '#111'; ctx.font = `800 ${Math.round(r * 0.56)}px ${FONT}`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr'
    ctx.fillText(num, x, y + r * 0.04)
  }
  ctx.restore()
}

export async function renderBrandCard(): Promise<Blob> {
  try {
    await Promise.all([document.fonts.load(`900 130px Dana`), document.fonts.load(`600 48px Dana`), document.fonts.load(`500 34px Dana`)])
  } catch { /* فونتِ جایگزین */ }
  const mark = await loadImage('/images/Logo/bh-mark-white-v13.png', false)

  const W = CARD_W, H = CARD_H
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  /* ── کاغذ ── */
  const paper = ctx.createLinearGradient(0, 0, 0, H)
  paper.addColorStop(0, '#FBF7EE'); paper.addColorStop(1, CREAM)
  ctx.fillStyle = paper; ctx.fillRect(0, 0, W, H)

  /* ── ماهوت: برشِ مورب ── */
  const topX = 1010, botX = 820
  ctx.save()
  ctx.beginPath(); ctx.moveTo(topX, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(botX, H); ctx.closePath()
  const felt = ctx.createLinearGradient(botX, H, W, 0)
  felt.addColorStop(0, '#011A11'); felt.addColorStop(0.55, '#033A27'); felt.addColorStop(1, '#06573D')
  ctx.fillStyle = felt; ctx.fill()
  ctx.clip()
  const glow = ctx.createRadialGradient(W * 0.72, H * 0.38, 0, W * 0.72, H * 0.38, 760)
  glow.addColorStop(0, 'rgba(76,175,114,0.22)'); glow.addColorStop(1, 'rgba(76,175,114,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(255,255,255,0.022)'; ctx.lineWidth = 2
  for (let x = -H; x < W; x += 22) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke() }
  ctx.restore()
  /* خطِ طلاییِ برش */
  ctx.beginPath(); ctx.moveTo(topX, 0); ctx.lineTo(botX, H)
  ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke()
  ctx.beginPath(); ctx.moveTo(topX - 22, 0); ctx.lineTo(botX - 22, H)
  ctx.strokeStyle = 'rgba(199,166,106,0.35)'; ctx.lineWidth = 2; ctx.stroke()

  /* ── قابِ مو ── */
  roundRect(ctx, 40, 40, W - 80, H - 80, 34)
  ctx.strokeStyle = 'rgba(143,101,49,0.45)'; ctx.lineWidth = 3; ctx.stroke()

  /* ── QR روی کاغذ ── */
  const m = encodeQr(SITE_URL)
  const n = m.size + 8
  const qrBox = 600
  const mod = Math.floor(qrBox / n)
  const qrPx = mod * n
  const qcx = 470, qcy = 560
  const qx = Math.round(qcx - qrPx / 2), qy = Math.round(qcy - qrPx / 2)
  /* کاشیِ سفیدِ زیرِ کد — حاشیه‌ی آرام روشن‌تر از کرم، با قابِ طلاییِ نازک */
  roundRect(ctx, qx - 26, qy - 26, qrPx + 52, qrPx + 52, 40)
  ctx.fillStyle = '#FFFFFF'; ctx.fill()
  ctx.strokeStyle = 'rgba(143,101,49,0.35)'; ctx.lineWidth = 3; ctx.stroke()
  ctx.save()
  ctx.translate(qx, qy); ctx.scale(mod, mod)
  ctx.fillStyle = INK_GREEN
  ctx.fill(new Path2D(qrSvgPath(m, 4)))
  ctx.restore()

  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillStyle = INK_GREEN
  ctx.font = `800 50px ${FONT}`
  ctx.fillText('اسکن کنید', qcx, qy + qrPx + 104)
  ctx.fillStyle = GOLD_D
  ctx.font = `500 34px ${FONT}`
  ctx.fillText('و وارد دنیای بیلیارد شوید', qcx, qy + qrPx + 168)

  /* ── توپ‌ها روی برش ── */
  ball(ctx, 958, 1118, 62, '#F4F1E8', '#A9A496')            // سفید
  ball(ctx, 1060, 1168, 54, '#E23B2E', '#7A120B', '3')     // قرمز
  ball(ctx, 860, 1190, 46, '#F2C230', '#8A6200', '1')      // زرد

  /* ── نام و معرفی (ماهوت) ── */
  const cx = 1495, colW = 760
  if (mark) {
    const mh = 150, mw = (mark.naturalWidth / mark.naturalHeight) * mh
    ctx.drawImage(mark, cx - mw / 2, 150, mw, mh)
  }
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `900 138px ${FONT}`
  ctx.fillText('بیلیارد هاب', cx, 438)

  ctx.direction = 'ltr'
  ctx.fillStyle = GOLD_L
  ctx.font = `700 44px ${FONT}`
  setSpacing(ctx, 14)
  ctx.fillText('BILLIARD HUB', cx + 7, 548)
  setSpacing(ctx, 0)
  ctx.direction = 'rtl'

  const dg = ctx.createLinearGradient(cx - 230, 0, cx + 230, 0)
  dg.addColorStop(0, 'rgba(199,166,106,0)'); dg.addColorStop(0.5, GOLD); dg.addColorStop(1, 'rgba(199,166,106,0)')
  ctx.fillStyle = dg; ctx.fillRect(cx - 230, 614, 460, 3)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 56px ${FONT}`
  ctx.fillText('پلتفرم جامع و تخصصی بیلیارد', cx, 706)

  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = `500 36px ${FONT}`
  const services = 'باشگاه‌ها · مربیان · مسابقات · رنکینگ · بیلیارد بازار'
  let size = 36
  while (ctx.measureText(services).width > colW && size > 26) { size -= 2; ctx.font = `500 ${size}px ${FONT}` }
  ctx.fillText(services, cx, 800)

  /* نشانیِ سایت در قرصِ طلایی */
  const site = 'www.billiardhub.net'
  ctx.direction = 'ltr'
  ctx.font = `700 50px ${FONT}`
  setSpacing(ctx, 2)
  const sw = ctx.measureText(site).width + 96
  roundRect(ctx, cx - sw / 2, 960, sw, 100, 50)
  ctx.fillStyle = 'rgba(199,166,106,0.14)'; ctx.fill()
  ctx.strokeStyle = 'rgba(199,166,106,0.75)'; ctx.lineWidth = 3; ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(site, cx, 1012)
  setSpacing(ctx, 0)

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
  })
}
