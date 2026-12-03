import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import { ipOf } from '@/lib/auth/rate-limit'
import { hasRealGateway } from '@/lib/payments'
import { isIranIp } from './ip-region'

/* ─────────────────────────────────────────────────────────────
   VPN — فقط پیام، نه محدودیتِ سایت (آذرِ ۱۴۰۵، خواستِ مالک)

   سایت با VPN هم کامل کار می‌کند. تنها جایی که VPN واقعاً مانع است
   پرداخت است: درگاهِ بانکی (شاپرک) با IPِ خارجی باز نمی‌شود و کاربر
   وسطِ راه بی‌پیام می‌ماند. پس پیش از ساختنِ سفارش، همین‌جا می‌گوییم.

   «VPN» = IPِ غیرِایرانی (lib/net/ip-region). «نمی‌دانیم» (IPِ خصوصی،
   لوکال) هرگز VPN حساب نمی‌شود.
   ───────────────────────────────────────────────────────────── */

export function looksLikeVpn(req: NextRequest): boolean {
  return isIranIp(ipOf(req)) === false
}

export const VPN_PAY_MESSAGE = 'درگاه بانکی با VPN باز نمی‌شود، لطفا VPN را خاموش کنید و دوباره پرداخت را بزنید'

/* ── هشدار، نه قفل ──
   داده‌ی IP یک عکسِ ثابت از RIPE است. اگر بازه‌ای ایرانی در آن نباشد (ثبت‌شده
   به نامِ کشورِ دیگر، یا تازه‌تر از فایل)، قفلِ سخت مشتریِ واقعی را کاملا پشتِ
   در نگه می‌داشت. پس بارِ اول پیام می‌دهیم؛ اگر همان دستگاه ظرفِ ۱۰ دقیقه
   دوباره بزند، به درگاه می‌رود — یا VPN را خاموش کرده، یا ما اشتباه کرده‌ایم،
   یا خودش خواسته؛ در هر حال تصمیم با کاربر است. */
const WARNED_FOR_MS = 10 * 60 * 1000
const warned = new Map<string, number>()

function deviceKey(req: NextRequest): string {
  return `${ipOf(req)}|${req.headers.get('user-agent') ?? ''}`
}

/** پیش از ساختِ سفارشِ پولی: پاسخِ ۴۰۹ اگر VPN روشن است و این دستگاه تازگی
 *  هشدار نگرفته، وگرنه null. بی درگاهِ واقعی (mock، توسعه) هیچ‌وقت جلو نمی‌گیرد. */
export function vpnPaymentBlock(req: NextRequest): NextResponse | null {
  if (!hasRealGateway() || !looksLikeVpn(req)) return null
  const now = Date.now()
  const key = deviceKey(req)
  const at = warned.get(key)
  if (at !== undefined && now - at < WARNED_FOR_MS) {
    console.info('[vpn] payment continued after warning: non-Iranian IP')
    return null
  }
  if (warned.size > 5000) {
    for (const [k, t] of warned) if (now - t >= WARNED_FOR_MS) warned.delete(k)
  }
  warned.set(key, now)
  console.info('[vpn] payment warned: non-Iranian IP')
  return NextResponse.json({ message: VPN_PAY_MESSAGE, code: 'VPN_ON' }, { status: 409 })
}
