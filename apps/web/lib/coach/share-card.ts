/* ─────────────────────────────────────────────────────────────
   کارتِ تصویریِ مربی برای واتساپ و استوری — ساخت در مرورگر (آذرِ ۱۴۰۵).

   ── چرا Canvas و نه next/og ──
   ImageResponseِ Next (Satori) حروفِ فارسی را به هم نمی‌چسباند و راست‌به‌چپ
   را درست نمی‌چیند؛ Canvasِ خودِ مرورگر هر دو را با موتورِ متنِ سیستم انجام
   می‌دهد. بی‌وابستگیِ تازه، بی‌بارِ سرور، و فقط وقتی مربی «ساخت کارت» را می‌زند
   بارگذاری می‌شود (import پویا در CoachShareKit).

   ۱۰۸۰×۱۳۵۰ (۴:۵) — اندازه‌ای که واتساپ و پستِ اینستاگرام بی‌برش نشان می‌دهند.
   ───────────────────────────────────────────────────────────── */

export interface ShareCardInput {
  name: string
  photo: string
  disciplines: string[]   // برچسب‌ها
  grade: string           // «درجه ۲» یا خالی
  city: string
  since: number | null
  priceText: string       // «هر جلسه ۵۰۰ هزار تومان» یا «هزینه: توافقی»
  url: string             // billiardhub.net/coaches/slug
}

const W = 1080
const H = 1350
const FONT = 'Dana, Vazirmatn, Tahoma, sans-serif'
const GOLD = '#C7A66A'
const GOLD_L = '#E8D3A6'

const fa = (n: number) => n.toLocaleString('fa-IR', { useGrouping: false })

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    if (!src) { resolve(null); return }
    const im = new Image()
    /* عکسِ Storage روی دامنه‌ی خودِ سایت است؛ روی localhost بیگانه می‌شود و بی‌CORS
       بوم را «آلوده» می‌کرد (toBlob خطا می‌داد). بی‌عکس هم کارت ساخته می‌شود. */
    if (!src.startsWith('data:')) im.crossOrigin = 'anonymous'
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = src
  })
}

/** متن را تا جایی کوچک می‌کند که در عرض جا شود */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, start: number, min: number, maxW: number): number {
  let size = start
  for (; size > min; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`
    if (ctx.measureText(text).width <= maxW) break
  }
  ctx.font = `${weight} ${size}px ${FONT}`
  return size
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export async function renderShareCard(input: ShareCardInput): Promise<Blob> {
  /* فونتِ سایت باید پیش از کشیدن بارگذاری شده باشد، وگرنه بوم با فونتِ پیش‌فرض می‌کشد */
  try { await Promise.all([document.fonts.load(`800 72px Dana`), document.fonts.load(`500 40px Dana`)]) } catch { /* فونتِ جایگزین */ }
  const [photo, logo] = await Promise.all([
    loadImage(input.photo),
    loadImage('/images/Logo/bh-mark-white-v13.png'),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  /* پس‌زمینه — همان سرمه‌ایِ کاورِ کارتِ مربی */
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#0c1424'); bg.addColorStop(0.55, '#17253f'); bg.addColorStop(1, '#1e2f4d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.2, H * 0.12, 0, W * 0.2, H * 0.12, 620)
  glow.addColorStop(0, 'rgba(199,166,106,0.26)'); glow.addColorStop(1, 'rgba(199,166,106,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  /* نشان و نام سایت */
  if (logo) {
    const lh = 84, lw = (logo.naturalWidth / logo.naturalHeight) * lh
    ctx.drawImage(logo, W - 72 - lw, 64, lw, lh)
  }
  ctx.textAlign = 'left'
  ctx.direction = 'ltr'
  ctx.fillStyle = GOLD_L
  ctx.font = `700 34px ${FONT}`
  ctx.fillText('BILLIARD HUB', 72, 106)
  ctx.direction = 'rtl'
  ctx.textAlign = 'center'

  /* عکس با حلقه‌ی طلایی */
  const cx = W / 2, cy = 430, r = 190
  ctx.beginPath(); ctx.arc(cx, cy, r + 14, 0, Math.PI * 2)
  const ring = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  ring.addColorStop(0, '#FFF6E2'); ring.addColorStop(1, GOLD)
  ctx.fillStyle = ring; ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip()
  if (photo) {
    const s = Math.max((2 * r) / photo.naturalWidth, (2 * r) / photo.naturalHeight)
    const pw = photo.naturalWidth * s, ph = photo.naturalHeight * s
    ctx.drawImage(photo, cx - pw / 2, cy - ph / 2, pw, ph)
  } else {
    ctx.fillStyle = '#22355a'; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r)
    ctx.fillStyle = GOLD_L; ctx.font = `800 150px ${FONT}`
    ctx.fillText(input.name.trim().charAt(0) || '؟', cx, cy + 8)
  }
  ctx.restore()

  /* نام و رشته‌ها */
  let y = 720
  ctx.fillStyle = '#FFFFFF'
  fitFont(ctx, input.name, 800, 76, 44, W - 160)
  ctx.fillText(input.name, cx, y)
  y += 84
  const role = `مربی ${input.disciplines.length ? input.disciplines.join(' | ') : 'بیلیارد'}`
  ctx.fillStyle = GOLD_L
  fitFont(ctx, role, 600, 42, 28, W - 160)
  ctx.fillText(role, cx, y)

  /* درجه */
  if (input.grade) {
    y += 86
    ctx.font = `700 36px ${FONT}`
    const gw = Math.min(ctx.measureText(input.grade).width + 72, W - 200)
    roundRect(ctx, cx - gw / 2, y - 34, gw, 68, 34)
    ctx.fillStyle = 'rgba(199,166,106,0.16)'; ctx.fill()
    ctx.strokeStyle = 'rgba(199,166,106,0.55)'; ctx.lineWidth = 2; ctx.stroke()
    ctx.fillStyle = GOLD_L
    ctx.fillText(input.grade, cx, y + 2)
  }

  /* شهر · سالِ شروع */
  const meta = [input.city, input.since ? `مربیگری از ${fa(input.since)}` : ''].filter(Boolean).join('  ·  ')
  if (meta) {
    y += 84
    ctx.fillStyle = 'rgba(255,255,255,0.82)'
    fitFont(ctx, meta, 500, 36, 26, W - 160)
    ctx.fillText(meta, cx, y)
  }

  /* هزینه */
  y += 72
  ctx.fillStyle = '#FFFFFF'
  fitFont(ctx, input.priceText, 700, 38, 26, W - 160)
  ctx.fillText(input.priceText, cx, y)

  /* پایین: دعوت و نشانی */
  const by = H - 190
  ctx.strokeStyle = 'rgba(199,166,106,0.45)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(140, by - 70); ctx.lineTo(W - 140, by - 70); ctx.stroke()
  ctx.fillStyle = GOLD_L
  ctx.font = `700 38px ${FONT}`
  ctx.fillText('درخواست کلاس در بیلیارد هاب', cx, by)
  ctx.direction = 'ltr'
  ctx.fillStyle = '#FFFFFF'
  fitFont(ctx, input.url, 600, 36, 24, W - 160)
  ctx.fillText(input.url, cx, by + 70)

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
  })
}
