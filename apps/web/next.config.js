import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/* این فایل ESM است (`"type": "module"` در package.json)، پس نه
   `require` دارد نه `__dirname`. */
const HERE = dirname(fileURLToPath(import.meta.url));

/* صفحه‌هایی که `export const revalidate` دارند (ISR) — سندشان no-cache می‌گیرد،
   توضیح در headers(). صفحه‌ی ISRِ تازه ⟵ این‌جا هم اضافه شود */
const ISR_DOCS = [
  '/', '/clubs', '/coaches', '/live', '/manufacturers', '/media/channels',
  '/media/playlist/:slug', '/news/:id', '/ranking', '/referees', '/sellers',
  '/services', '/shop', '/terms', '/tournaments',
];

/* شناسه‌ی این build — از فایلی که `deploy.sh` می‌نویسد. نبودنش یعنی
   محیطِ توسعه، و آن‌جا بازبارگذاریِ خودکار لازم نیست. */
function buildSha() {
  try {
    return readFileSync(join(HERE, '.build-sha'), 'utf8').trim() || 'dev';
  } catch { return 'dev'; }
}

/* پوشه‌ی بیلد — deploy.sh روی سرور `.next-build` می‌دهد؛ محلی و CI خالی. */
const DIST_DIR = process.env.NEXT_DIST_DIR;

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* ── چرا مقصدِ build قابل تنظیم است ──
     دیپلوی روی سرور، build را در همان پوشه‌ای اجرا می‌کرد که سرورِ
     در حالِ اجرا از آن می‌خواند. یعنی در دو دقیقه‌ی build، `.next`
     نصفه‌کاره بود و هر بازدیدکننده‌ای که همان لحظه صفحه‌ای باز
     می‌کرد «Internal Server Error» می‌گرفت — از جمله کسی که تازه
     از درگاهِ پرداخت برمی‌گشت.

     حالا build در پوشه‌ی دیگری انجام می‌شود و فقط در پایان، با یک
     rename، جایش عوض می‌شود. */
  distDir: DIST_DIR || '.next',
  /* ── کشِ دیسکیِ build خاموش ──
     از Next 16.3 پیش‌فرض روشن است و ~۲۰۰ مگابایت در `<distDir>/cache`
     می‌نویسد. `deploy.sh` پیش از هر build پوشه‌ی `.next-build` را پاک
     می‌کند، پس روی سرور این کش هرگز دوباره خوانده نمی‌شود — فقط دیسک
     می‌گیرد (دو برابر، با `.next-old`) و زمانِ نوشتنش به build اضافه
     می‌شود. خاموش‌بودنش همچنین یعنی build محلی همان چیزی را می‌سازد که
     سرور می‌سازد، نه خروجیِ کشِ کهنه را. */
  experimental: { turbopackFileSystemCacheForBuild: false },
  /* ── تایپ‌چکِ بیلدِ سرور، بدونِ پوشه‌ی بیلدِ زنده ──
     `tsconfig.json` صریحاً `.next/types/**` را include می‌کند. روی سرور بیلد در
     `.next-build` ساخته می‌شود در حالی که `.next`ِ نسخه‌ی زنده هنوز سرِ جایش
     است — و `types/validator.ts`ِ آن صفحه‌هایی را import می‌کند که همین دیپلوی
     پاکشان کرده. مهرِ ۱۴۰۵ با حذفِ صفحه‌ی برندها دقیقاً همین شد: «Cannot find
     module …/shop/brands/page.js» و بیلدِ سرور شکست (محلی و CI سبز، چون آن‌جا
     `.next`ِ کهنه‌ای نیست). بیلدِ deploy.sh به‌جایش `tsconfig.deploy.json` را
     می‌خواند که تایپ‌های *همین* بیلد (`.next-build/types`) را می‌سنجد — نام
     همان‌جا هاردکد است، پس فقط برای همین نام. */
  ...(DIST_DIR === '.next-build' ? { typescript: { tsconfigPath: 'tsconfig.deploy.json' } } : {}),
  transpilePackages: ["@repo/ui"],
  serverExternalPackages: ["bcrypt"],
  // نسخه‌ی build را به کلاینت هم می‌دهیم تا PWA بتواند کد کهنه را تشخیص و reload کند
  env: {
    /* ── چرا از فایل و نه از `VERCEL_GIT_COMMIT_SHA` ──
       سایت از Vercel به سرورِ خودمان منتقل شد و آن متغیر دیگر وجود
       ندارد. نتیجه‌اش این بود که هم این مقدار و هم پاسخِ
       `/api/version` برابرِ 'dev' می‌شدند، و شرطِ بازبارگذاری — که
       دقیقاً برای همین ساخته شده بود — همیشه رد می‌شد.

       یعنی از روزِ مهاجرت، مرورگری که نسخه‌ی کهنه‌ی صفحه را داشت
       هیچ‌وقت خودش را تازه نمی‌کرد؛ اولین ناوبری به دنبالِ chunkی
       می‌رفت که دیگر روی سرور نبود و صفحه سفید می‌ماند. */
    NEXT_PUBLIC_BUILD_SHA: buildSha(),
  },
  async redirects() {
    return [
      // «آموزش» به «بیلیارد مدیا» تغییر نام داد — لینک‌های قدیمی منتقل می‌شوند
      { source: '/education', destination: '/media', permanent: true },
      { source: '/education/:path*', destination: '/media', permanent: true },
      // خدمات فنی روی /services یکپارچه شد؛ /installers قدیمی منتقل می‌شود
      { source: '/installers', destination: '/services', permanent: true },
      { source: '/installers/:path*', destination: '/services', permanent: true },
      // نسخه‌ی آزمایشی بازار تأیید و جایگزین /shop شد
      { source: '/market-new', destination: '/shop', permanent: true },
      // صفحه‌ی برندها یتیم بود (از جایی لینک نمی‌شد) با محتوای هاردکدِ نادرست؛ حذف شد
      { source: '/shop/brands/:path*', destination: '/shop', permanent: true },
    ];
  },
  /* ⚠️ هدرِ `X-Powered-By: Next.js` نسخه‌ی فریم‌ورک را به هر
     بازدیدکننده‌ای می‌گوید. خودش آسیب‌پذیری نیست، ولی کارِ کسی که
     دنبالِ آسیب‌پذیریِ شناخته‌شده‌ی همان نسخه می‌گردد را راحت
     می‌کند. حذفش هیچ هزینه‌ای ندارد. */
  poweredByHeader: false,

  /* ── بهینه‌سازِ تصویرِ Next خاموش است ──
     هیچ‌جای سایت `next/image` ندارد — تصویرها `<img>` با `thumbUrl()`
     از Storage‌اند — ولی مسیرِ `/_next/image` به‌طورِ پیش‌فرض باز بود و
     روی سایتِ زنده ۲۰۰ می‌داد. چند آسیب‌پذیریِ جدیِ منتشرشده‌ی Next
     (SSRF، اجرای کد با AVIF، DoS با SVG) دقیقاً همین مسیر را هدف
     می‌گیرند. سطحی که استفاده نمی‌شود نباید باز بماند: با این گزینه آن
     مسیر ۴۰۴ می‌دهد و `sharp` هم هرگز بارگذاری نمی‌شود.

     ⚠️ اگر روزی `next/image` اضافه شد، این را برندار مگر عمداً — و
     همان روز `sharp` را هم به نسخه‌ی وصله‌شده ببر. */
  images: { unoptimized: true },

  async headers() {
    return [
      {
        /* ── کش تصاویر ──
           تا امروز `no-cache, must-revalidate` بود، یعنی هر بازدیدکننده
           در هر بازدید کل تصاویر را دوباره دانلود می‌کرد. PageSpeed این
           را ۱٫۷ مگابایت صرفه‌جویی ازدست‌رفته گزارش کرد.

           این هدر احتمالاً وقتی گذاشته شده بود که تصویری با همان نام
           عوض می‌شد و نسخه‌ی قدیمی در مرورگر می‌ماند. راه درست آن
           مشکل، خاموش‌کردن کش نیست — عوض‌کردن نام فایل است.

           هفت روز تازه می‌ماند و تا سی روز نسخه‌ی قدیمی سرو می‌شود در
           حالی که نسخه‌ی نو در پس‌زمینه گرفته می‌شود؛ پس حتی اگر
           تصویری با همان نام عوض شود، بازدید دوم کاربر آن را می‌بیند.

           ⚠️ هنگام جایگزینی یک تصویر، یا نامش را عوض کنید یا
           `?v=2` به انتهای نشانی‌اش اضافه کنید. */
        source: '/images/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' },
        ],
      },
      /* ── سندِ HTML: مرورگر هر بار از سرور بپرسد (آذرِ ۱۴۰۵) ──
           Next برای صفحه‌های ISR (صفحه‌ی اصلی، فهرست‌ها) می‌فرستد
           `s-maxage=…, stale-while-revalidate=31536000`. s-maxage مالِ کشِ مشترک
           است و مرورگر نادیده‌اش می‌گیرد؛ ولی stale-while-revalidateِ یک‌ساله را
           مرورگر و اپِ نصب‌شده‌ی آیفون روی *سند* اجرا می‌کنند: صفحه‌ی بازدیدِ
           قبلی بی‌تماس با سرور نشان داده می‌شود و تازه‌اش فقط بارِ بعد می‌رسد.
           گزارشِ مالک: «استوری را فقط بعد از بستن و بازکردنِ دوباره می‌بینم» و
           AppBoot برای همین در هر اجرای سرد یک بازبارگذاری می‌کرد («صفحه می‌آید و
           می‌رود»). nginx کشِ پراکسی ندارد، پس s-maxage جای دیگری به کار نمی‌آید.

           no-cache = هر بار با ETag بپرس؛ صفحه‌ی بی‌تغییر ۳۰۴ِ چندصدبایتی است.
           فقط درخواستِ سند (Accept: text/html)، نه RSC، تصویر یا فایلِ ثابت.

           ⚠️ فقط صفحه‌های ISR (ISR_DOCS بالای فایل). هدرِ این‌جا بر هدرِ خودِ Next
           می‌چربد؛ روی صفحه‌ی پویا/خصوصی (داشبورد، دایرکت، ادمین) no-storeِ Next را
           برمی‌داشت و صفحه‌ی کاربرِ قبلی بعد از خروج با «برگشت» دیده می‌شد. صفحه‌ی
         تازه با `export const revalidate` ⟵ به ISR_DOCS اضافه شود */
      ...ISR_DOCS.map(source => ({
        source,
        has: [{ type: 'header', key: 'accept', value: '(.*)text/html(.*)' }],
        headers: [{ key: 'Cache-Control', value: 'private, no-cache' }],
      })),
      {
        /* فونت‌ها هرگز عوض نمی‌شوند ⇒ کش یک‌ساله‌ی تغییرناپذیر */
        source: '/fonts/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        // هدرهای امنیتی پایه — تا امروز هیچ‌کدام ست نمی‌شدند.
        source: '/:path*',
        headers: [
          // HTTPS اجباری برای یک سال (گواهی و ریدایرکت را nginx می‌دهد)
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          // جلوگیری از قاب‌شدن سایت در iframe (clickjacking)
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // مرورگر نوع فایل را حدس نزند
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // نشانی کامل صفحه به سایت مقصد نشت نکند
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // دوربین/میکروفن برای پخش زنده (GoLive) و موقعیت برای «نزدیک‌ترین
          // باشگاه» لازم‌اند، پس فقط برای خود دامنه باز می‌مانند؛ سایت
          // جاسازی‌شده‌ی ثالث نمی‌تواند از آن‌ها استفاده کند.
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self), payment=()' },

          /* ── Content-Security-Policy ──
             عمداً `'unsafe-inline'` برای style باز است: کل این پروژه با
             استایل اینلاین و <style> داخل کامپوننت نوشته شده و بستنش
             یعنی شکستن همه‌ی صفحه‌ها. برای script هم Next به inline
             نیاز دارد (بوت‌استرپ و داده‌ی صفحه).

             پس این CSP «سخت‌گیرترین ممکن» نیست، ولی چیزهای واقعی را
             می‌بندد: تزریق <object>/<embed>، بازنویسی <base>، فرم به
             دامنه‌ی بیگانه، و قاب‌شدن در سایت دیگر.

             ── مقصدهای شبکه ──
             فقط دامنه‌ی خودمان. Storage هم روی همان دامنه است
             (Supabase خودمیزبان). درگاه پرداخت و پیامک و استعلام
             همگی از سرور صدا زده می‌شوند و به مرورگر نمی‌رسند؛
             ریدایرکتِ درگاه هم ناوبری است نه fetch، پس تحتِ CSP
             نیست.

             ── چرا STUN این‌جا نیست ──
             یک بازبینی هشدار داد که پخشِ زنده
             (lib/live/webrtc.ts) نشانیِ سرورهای STUN را به
             RTCPeerConnection می‌دهد و connect-src آن‌ها را می‌بندد.
             با آزمایشِ واقعی در کرومیوم بررسی شد و **درست نبود**:
             بدونِ هیچ اجازه‌ی STUN، جمع‌آوریِ کاندیدا کامل شد و یک
             کاندیدای srflx گرفت — همانی که فقط از سرورِ STUN می‌آید.
             هیچ رویدادِ securitypolicyviolation هم ثبت نشد.

             افزودنشان علاوه بر بی‌فایده‌بودن، ضرر داشت: گرامرِ
             منبعِ CSP شکلِ `stun:host:port` را نمی‌پذیرد و مرورگر
             برای هر کدام یک خطای «invalid source» در کنسولِ **هر
             صفحه** می‌نوشت.

             در پروداکشن 'self' خودش کافی است چون مبدأ صفحه همان
             billiardhub.net است. نامِ صریح برای محیطِ توسعه لازم
             است: آن‌جا مبدأ localhost است و بدونِ این خط، تصویرها
             بی‌صدا بلاک می‌شوند و هر بازبینیِ ظاهری بی‌عکس دیده
             می‌شود.

             سفت‌کردن بیشتر (nonce به‌جای unsafe-inline) نیازمند
             بازنویسی استایل‌هاست و کار جداگانه‌ای است. */
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'self'",
              "form-action 'self'",
              /* `statics.payping.ir` — نشانِ اعتمادِ پرداختِ پی‌پینگ در
                 فوتر. برخلافِ اینماد که فقط یک تصویر است، پی‌پینگ یک
                 اسکریپت می‌دهد که خودش تصویر و لینک را می‌سازد؛ پس
                 هم این‌جا و هم در `img-src` لازم است. */
              /* GA4 و Clarity (components/seo/Analytics) — فقط وقتی شناسه‌شان در
                 lib/seo/config پر باشد بار می‌شوند؛ اجازه‌ی CSP بی‌شناسه بی‌اثر است. */
              "script-src 'self' 'unsafe-inline' https://statics.payping.ir https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms",
              "style-src 'self' 'unsafe-inline'",
              /* `trustseal.enamad.ir` — نشانِ اعتمادِ الکترونیکی در فوتر.
                 تصویرِ نشان مستقیم از سرورِ اینماد می‌آید و بدونِ این
                 اجازه، CSP آن را می‌بندد و به‌جای نشان یک قابِ شکسته
                 دیده می‌شود — یعنی نشان باطل می‌شود، چون اینماد دوره‌ای
                 وجودش را بررسی می‌کند. میزبانیِ محلیِ تصویر هم مجاز
                 نیست؛ باید از دامنه‌ی خودشان بیاید. */
              "img-src 'self' data: blob: https://billiardhub.net https://trustseal.enamad.ir https://statics.payping.ir https://www.googletagmanager.com https://*.google-analytics.com https://stats.g.doubleclick.net https://www.google.com https://*.clarity.ms https://c.bing.com",
              /* پخش زنده (lib/streaming): HLSِ آروان. hls.js با fetch می‌خواند (connect-src)،
                 سافاری مستقیم به <video> می‌دهد (media-src) */
              "media-src 'self' data: blob: https://billiardhub.net https://*.arvanlive.ir",
              "font-src 'self' data:",
              /* آمار: ارسالِ رویدادهای GA4 و Clarity */
              "connect-src 'self' https://billiardhub.net wss://billiardhub.net https://*.arvanlive.ir https://*.arvancloud.ir https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://stats.g.doubleclick.net https://www.google.com https://*.clarity.ms https://c.bing.com",
              /* ── نقشه‌ی باشگاه ──
                 صفحه‌ی باشگاه نقشه را در یک iframe از گوگل می‌آورد.
                 `frame-src` تعریف نشده بود، پس `default-src 'self'`
                 جایش می‌نشست و نقشه بلاک می‌شد — کنسول دقیقاً همین را
                 می‌گفت: «Framing maps.google.com violates default-src».

                 فقط دامنه‌های نقشه باز می‌شوند، نه هر قابی. */
              "frame-src 'self' https://maps.google.com https://www.google.com https://maps.googleapis.com",
              "worker-src 'self' blob:",
              "manifest-src 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;