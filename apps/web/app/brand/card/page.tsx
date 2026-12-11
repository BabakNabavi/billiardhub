import type { Metadata } from 'next'
import { BusinessCardButton } from '../../../components/business-card/BusinessCardButton'

/* کارتِ ویزیتِ QRِ خودِ بیلیارد هاب — برای چاپ و پخش در باشگاه‌ها و
   مسابقات. صفحه‌ی داخلی است؛ در منو و نقشه‌ی سایت نیست. */

export const metadata: Metadata = {
  title: 'کارت ویزیت بیلیارد هاب',
  robots: { index: false, follow: false },
}

export default function BrandCardPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <h1 className="text-3xl font-semibold">کارت ویزیت بیلیارد هاب</h1>
      <p className="text-sm text-gray-500">
        کارت را بسازید، روی A4 چاپ کنید (هشت کارت ۸۵×۵۵ میلی‌متری) یا تصویرش را ذخیره و ارسال کنید.
      </p>
      <BusinessCardButton
        card="brand"
        fileBase="بیلیارد-هاب"
        label="ساخت کارت ویزیت"
        className="inline-flex items-center gap-2 rounded-full bg-[#03492F] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#04583A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C7A66A]"
      />
    </main>
  )
}
