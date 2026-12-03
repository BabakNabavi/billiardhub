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

/* ── قفل، هر بار ──
   تا وقتی IP غیرِایرانی است، هیچ سفارشِ پولی ساخته نمی‌شود و کاربر به درگاه
   نمی‌رود. نسخه‌ی قبلی فقط بارِ اول هشدار می‌داد و تلاشِ دوم را رد می‌کرد به
   درگاه؛ مالک آن را باگ گزارش کرد (آذرِ ۱۴۰۵): «پیام را بستم، دوباره زدم و به
   درگاه رفت».

   ⚠️ داده‌ی IP عکسِ ثابتی از RIPE است (lib/net/ir-ip-ranges). اگر کاربری بی VPN
   این پیام را گرفت، یعنی بازه‌ی IPِ اینترنتش در فایل نیست: فایل را با
   scripts/gen-ir-ip-ranges.cjs تازه کنید. لاگِ سرور هر قفل را ثبت می‌کند. */

/** پیش از ساختِ سفارشِ پولی: پاسخِ ۴۰۹ اگر VPN روشن است، وگرنه null.
 *  بی درگاهِ واقعی (mock، توسعه) هیچ‌وقت جلو نمی‌گیرد. */
export function vpnPaymentBlock(req: NextRequest): NextResponse | null {
  if (!hasRealGateway() || !looksLikeVpn(req)) return null
  console.info('[vpn] payment blocked: non-Iranian IP')
  return NextResponse.json({ message: VPN_PAY_MESSAGE, code: 'VPN_ON' }, { status: 409 })
}
