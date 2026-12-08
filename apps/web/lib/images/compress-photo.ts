/* کوچک‌کردنِ عکسِ گالری پیش از آپلود — بی‌برش، با حفظِ نسبت.
 *
 * عکسِ دوربینِ گوشی چند مگابایت است و روی شبکه‌ی کند هم آپلودش طول
 * می‌کشد هم Storage را پر می‌کند؛ بزرگ‌ترین ضلع ۱۶۰۰ پیکسل برای
 * تمام‌صفحه کافی است و بندانگشتی را `thumbUrl` از همان می‌سازد.
 * خروجی همیشه JPEG است، پس HEICِ آیفون هم (که سافاری می‌خواندش)
 * به قالبی می‌رسد که سرور می‌پذیرد.
 */

export const PHOTO_MAX_SIDE = 1600
export const PHOTO_QUALITY = 0.8

export function compressPhoto(file: File, name = 'photo.jpg'): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(PHOTO_MAX_SIDE / img.width, PHOTO_MAX_SIDE / img.height, 1)
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * scale))
      c.height = Math.max(1, Math.round(img.height * scale))
      const ctx = c.getContext('2d')
      if (!ctx) { reject(new Error('canvas')); return }
      ctx.drawImage(img, 0, 0, c.width, c.height)
      c.toBlob(
        b => (b ? resolve(new File([b], name, { type: 'image/jpeg' })) : reject(new Error('blob'))),
        'image/jpeg',
        PHOTO_QUALITY,
      )
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')) }
    img.src = url
  })
}
