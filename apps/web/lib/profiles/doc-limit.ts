/* ── سقفِ PDFِ مدرک در پنل‌های نقش ──
   PDF فشرده نمی‌شود و به‌صورتِ data:URL داخلِ پروفایل می‌رود؛ سقفِ هر مقدار
   ۳ مگابایت است (lib/profiles/validate) — با base64 یعنی حدودِ ۲ مگابایت فایل.
   بی این پیش‌سنجی، خطای «یکی از مقدارها بیش از حد بزرگ است» تازه موقعِ ثبت
   می‌آمد. عکس مشمول نیست: پیش از ارسال کوچک می‌شود. */

export const MAX_INLINE_DOC_BYTES = 2 * 1024 * 1024

export const DOC_TOO_BIG = 'فایل PDF مدرک باید کمتر از ۲ مگابایت باشد — می‌توانید از مدرک عکس بگیرید و عکس را آپلود کنید'

export const docTooBig = (file: File): boolean =>
  !file.type.startsWith('image/') && file.size > MAX_INLINE_DOC_BYTES
