import type {
  PaymentProvider, CreatePaymentInput, CreatePaymentResult,
  VerifyPaymentInput, VerifyPaymentResult, RefundInput, RefundResult,
} from './provider'

/* ─────────────────────────────────────────────────────────────
   آداپتور پی‌پینگ — نسخه‌ی ۳ سرویس پرداخت.

   ── واحد پول ──
   پی‌پینگ **تومان** می‌گیرد، پس برخلاف زرین‌پال هیچ تبدیلی لازم
   نیست. این را از مستنداتشان گرفته‌ام («واحد پول در تمام سرویس‌ها
   تومان می‌باشد») و عمدا این‌جا نوشته شده: یک ضربدر ده اشتباهی
   یعنی ده برابر گرفتن از مشتری.

   ── بازگشت از درگاه ──
   پی‌پینگ مثل بقیه با GET و پارامتر کوئری برنمی‌گردد؛ به `returnUrl`
   یک **POST با `application/x-www-form-urlencoded`** می‌زند. خواندن
   آن در `readGatewayReturn` انجام می‌شود، نه این‌جا.

   ── تأیید ──
   تأیید به سه چیز نیاز دارد: `paymentCode` (همان authority ما)،
   `paymentRefId` (کد رهگیری که در بازگشت می‌آید) و مبلغ. برای همین
   `VerifyPaymentInput.refId` اضافه شد.
   ───────────────────────────────────────────────────────────── */

const BASE = 'https://api.payping.ir'

interface PayPingError {
  detail?: string; title?: string
  metaData?: { code?: number; message?: string; errors?: { message?: string }[] }
}

export class PayPingProvider implements PaymentProvider {
  readonly name = 'payping'
  private token = process.env.PAYPING_TOKEN || ''

  isConfigured() { return this.token.length > 0 }

  private headers() {
    return {
      'Authorization': `Bearer ${this.token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    }
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    if (!this.isConfigured()) return { ok: false, message: 'توکن پی‌پینگ تنظیم نشده است' }
    try {
      const r = await fetch(`${BASE}/v3/pay`, {
        method: 'POST', headers: this.headers(),
        body: JSON.stringify({
          amount: Math.round(input.amount),          // تومان — بدون تبدیل
          returnUrl: input.callbackUrl,
          description: input.description.slice(0, 200),
          /* شناسه‌ی خودمان. مستندات صریحا می‌گوید در بازگشت باید با
             همین در پایگاه داده جست‌وجو شود — پس اگر روزی پارامتر
             کوئری `returnUrl` گم شود، باز هم می‌دانیم کدام پرداخت
             است. */
          clientRefId: input.paymentId,
          ...(input.mobile ? { payerIdentity: input.mobile } : {}),
          /* بازگشت وجه فقط تا ۳۰ دقیقه پس از پرداخت ممکن است و باید
             از همین‌جا فعال شود. پیش‌فرض خاموش است چون رفتار تسویه را
             عوض می‌کند و باید آگاهانه روشن شود. */
          ...(process.env.PAYPING_REVERSIBLE === 'on' ? { isReversible: true } : {}),
        }),
      })

      const j = await r.json().catch(() => null) as
        ({ paymentCode?: string; url?: string } & PayPingError) | null

      if (r.ok && j?.paymentCode && j?.url) {
        return { ok: true, authority: j.paymentCode, redirectUrl: j.url, raw: j }
      }
      /* کد HTTP در پاسخ خطا نیست ولی برای تشخیص حیاتی است: ۴۰۱ یعنی
         توکن، ۴۰۳ یعنی دسترسی، ۴۰۰ یعنی خود درخواست. بدون آن، یک
         «PolicyException» تنها هیچ نمی‌گوید. */
      return {
        ok: false,
        message: errText(j) || 'ایجاد پرداخت در پی‌پینگ ناموفق بود',
        raw: { httpStatus: r.status, body: j },
      }
    } catch { return { ok: false, message: 'خطا در اتصال به پی‌پینگ' } }
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    if (!this.isConfigured()) return { ok: false, paid: false, message: 'توکن پی‌پینگ تنظیم نشده است' }

    const refId = String(input.refId ?? '').replace(/[^0-9]/g, '')
    if (!refId) return { ok: false, paid: false, message: 'کد رهگیری پرداخت نامعتبر است' }

    try {
      const r = await fetch(`${BASE}/v3/pay/verify`, {
        method: 'POST', headers: this.headers(),
        body: JSON.stringify({
          paymentRefId: Number(refId),
          paymentCode: input.authority,
          amount: Math.round(input.amount),
        }),
      })
      const j = await r.json().catch(() => null) as
        ({ amount?: number; paymentRefId?: number; cardNumber?: string } & PayPingError) | null

      if (r.ok) {
        return {
          ok: true, paid: true,
          refId: String(j?.paymentRefId ?? Number(refId)),
          amount: typeof j?.amount === 'number' ? j.amount : input.amount,
          raw: j,
        }
      }

      /* ۴۰۹ با کد ۱۱۰ یعنی «قبلا تأیید شده». این خطا نیست — پول
         گرفته شده و کالبک تکراری نباید سفارش را ناموفق کند. */
      if (r.status === 409 && j?.metaData?.code === 110) {
        /* ⚠️ کدِ پیگیری به شکلِ متعارف برمی‌گردد، نه آن‌طور که در
           بازگشت تایپ شده. درخواست `Number(refId)` می‌فرستد، پس
           «000123» و «123» یک پرداخت‌اند؛ ولی اگر رشته‌ی خام ذخیره شود،
           حفاظِ «یک کدِ پیگیری فقط یک سفارش» (ایندکسِ یکتا روی
           provider_ref_id) آن دو را دو کد می‌بیند و یک پرداختِ قبلا
           تأییدشده می‌تواند سفارشِ دومی را هم تأیید کند. */
        return { ok: true, paid: true, refId: String(Number(refId)), amount: input.amount, raw: j }
      }

      /* ۲۰۲ و ۵۰۲ یعنی «در حال پردازش، دوباره تلاش کنید». نه تأیید
         است نه رد؛ `ok: false` برمی‌گردد تا سفارش «ناموفق» علامت
         نخورد و بشود دوباره امتحان کرد. */
      if (r.status === 202 || r.status === 502) {
        return { ok: false, paid: false, message: 'تأیید پرداخت در حال پردازش است؛ لحظاتی بعد دوباره تلاش کنید', raw: j }
      }

      /* ── «قطعا پرداخت نشد» در برابر «نتوانستم بفهمم» ──
         تا امروز هر پاسخِ ناموفقی `paid: false` می‌شد؛ توکنِ منقضی
         (۴۰۱)، سقفِ درخواست (۴۲۹) و خطای خودِ درگاه (۵xx) از «کاربر
         پول نداد» جدا نبودند.

         فقط ۴۰۰ و ۴۰۴ با بدنه‌ی خوانده‌شده قطعی‌اند — بدنه‌ی
         خوانده‌نشده ممکن است صفحه‌ی خطای HTMLِ یک پروکسی باشد.

         ⚠️ یک استثنا: مغایرتِ مبلغ هم ۴۰۰ می‌گیرد، ولی آن یعنی پول
         **گرفته شده** (با مبلغی دیگر). آزادکردنِ ساعت در آن حالت یعنی
         فروشِ دوباره‌ی ساعتی که پولش رفته. */
      const AMOUNT_MISMATCH = new Set([104, 105])
      const code = j?.metaData?.code
      const definitive = (r.status === 400 || r.status === 404) && j !== null
        && !(typeof code === 'number' && AMOUNT_MISMATCH.has(code))
      return {
        ok: true, paid: false, definitive,
        message: errText(j) || 'پرداخت تأیید نشد', raw: j,
      }
    } catch { return { ok: false, paid: false, message: 'خطا در تأیید پرداخت' } }
  }

  async getPaymentStatus(_authority: string): Promise<VerifyPaymentResult> {
    /* پی‌پینگ استعلام وضعیت بدون کد رهگیری ندارد؛ گزارش تراکنش‌ها
       مسیر جداست و برای این کاربرد لازم نشده. */
    return { ok: false, paid: false, message: 'استعلام وضعیت در این آداپتور پیاده نشده است' }
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    /* پیش از تماس با درگاه هر «نه» قطعی است: پولی جابه‌جا نشده */
    if (!this.isConfigured()) return { ok: false, definitive: true, message: 'توکن پی‌پینگ تنظیم نشده است' }
    if (!input.authority || !input.refId) {
      return { ok: false, definitive: true, message: 'برای بازگشت وجه، کد پرداخت و کد رهگیری لازم است' }
    }
    /* `pay/reverse` مبلغ نمی‌گیرد و کلِ تراکنش را برمی‌گرداند. لغوِ ۲ تا ۴
       ساعت مانده به شروع فقط ۵۰ یا ۷۵ درصد بازپرداخت دارد؛ برگرداندنِ کل،
       سهمِ جریمه را هم به کاربر پس می‌داد. پس فقط وقتی مبلغ دقیقاً همان
       پرداخت است؛ بقیه دستی. */
    if (input.paidAmount == null || input.amount !== input.paidAmount) {
      return { ok: false, definitive: true, message: 'پی‌پینگ فقط کل تراکنش را برمی‌گرداند؛ بازپرداخت جزئی دستی انجام می‌شود' }
    }
    try {
      const r = await fetch(`${BASE}/v3/pay/reverse`, {
        method: 'POST', headers: this.headers(),
        body: JSON.stringify({
          paymentRefId: Number(String(input.refId).replace(/[^0-9]/g, '')),
          paymentCode: input.authority,
        }),
        signal: AbortSignal.timeout(15_000),
      })
      if (r.status === 200) return { ok: true, providerRef: String(input.refId) }

      const j = await r.json().catch(() => null) as PayPingError | null
      /* فقط ۴xxِ خوانا یعنی «قطعاً برنگشت». ۵xx، ۲۰۲، پاسخِ ناخوانا یا قطعِ
         اتصال یعنی «نمی‌دانیم» — شاید درگاه برگردانده باشد، و آن‌وقت واریزِ
         دستیِ ادمین یعنی دوبار پرداخت. */
      const definitive = r.status >= 400 && r.status < 500 && j !== null
      /* محدودیت ۳۰ دقیقه‌ی پی‌پینگ در عمل یعنی بازگشت خودکار فقط
         برای لغو بلافاصله کار می‌کند. پیام باید این را روشن بگوید،
         وگرنه ادمین فکر می‌کند خرابی است. */
      return { ok: false, definitive, message: errText(j) || 'بازگشت وجه ناموفق بود — بازه‌ی ۳۰ دقیقه‌ای ممکن است گذشته باشد', raw: j }
    } catch { return { ok: false, definitive: false, message: 'خطا در اتصال به پی‌پینگ' } }
  }
}

/* ── پیام خطای پی‌پینگ ──
   در چند جای مختلف می‌آید و ترتیب مهم است. `metaData.errors[].message`
   متن فارسی و دقیق است («مبلغ تراکنش برای مشتری آزمایشی معتبر
   نیست»)، ولی `title` یک نام فنی انگلیسی است («PolicyException»).

   پیش‌تر `errors` خوانده نمی‌شد، پس همان «PolicyException» تا صفحه‌ی
   کاربر می‌رفت — که نه فارسی است، نه چیزی می‌گوید، نه راهی نشان
   می‌دهد. */
function errText(j: PayPingError | null): string {
  const list = (j?.metaData?.errors ?? [])
    .map(e => String(e?.message ?? '').trim())
    .filter(Boolean)
  if (list.length) return list.join(' · ')

  const m = String(j?.metaData?.message || j?.detail || '').trim()
  if (m) return m

  /* آخرین چاره: نام فنی. تنها چیزی که مانده، ولی به کاربر نشان
     دادنش بی‌فایده است — پس به فارسی ترجمه‌اش می‌کنیم. */
  const title = String(j?.title ?? '').trim()
  return TITLE_FA[title] ?? (title ? 'درگاه پرداخت این درخواست را نپذیرفت' : '')
}

const TITLE_FA: Record<string, string> = {
  PolicyException: 'درگاه پرداخت این درخواست را نپذیرفت',
  ValidationException: 'اطلاعات پرداخت مورد قبول درگاه نبود',
  UnauthorizedException: 'دسترسی به درگاه پرداخت تأیید نشد',
}
