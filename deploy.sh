#!/bin/bash
# دیپلوی روی سرورِ ایران.
#     bash deploy.sh
#
# گیت‌هاب از سرور در دسترس نیست، پس کد از همین‌جا فرستاده می‌شود.
# `.env.local` عمداً فرستاده نمی‌شود — نسخه‌ی سرور مقدارهای خودش را دارد.
set -e
SRV=root@130.185.72.87
KEY=~/.ssh/billiardhub_parspack
cd "$(dirname "$0")"

# ── چرا این گزینه‌ها ──
# لینک از پشتِ VPN می‌رود و دوبار وسطِ همین ارسالِ چندمگابایتی با
# «Connection closed by ... port 22» افتاد، در حالی که دستورهای کوتاه
# روی همان کلید کار می‌کردند — یعنی نشست بی‌صدا می‌مُرد، نه اینکه
# احراز هویت رد شود.
#   ServerAliveInterval/CountMax : هر ۱۰ ثانیه یک ضربان، تا ۶ بار.
#     نشست تا یک دقیقه سکوت را تحمل می‌کند به‌جای آنکه بیفتد.
#   IPQoS=throughput : برچسبِ پیش‌فرضِ ssh برای بارِ حجیم `lowdelay`
#     است و بعضی مسیرها آن را بد شکل می‌دهند. در ارسالِ دستیِ همان
#     بسته، این تنها تفاوتی بود که کار را تا آخر رساند.
#
# ⚠️ آرایه است نه رشته: رشته‌ی دارای فاصله موقعِ بسط دوباره تکه
#   می‌شود و مسیرِ کلید را می‌شکند.
SSH=(ssh -i "$KEY" -o ServerAliveInterval=10 -o ServerAliveCountMax=6 -o IPQoS=throughput)

# ── چرا `public` جدا می‌رود ──
# بیست مگابایت از بیست‌ودو مگابایتِ بسته، عکس‌های ثابتِ
# `apps/web/public` است که ماه‌ها دست‌نخورده می‌مانند. لینکِ VPN چند
# بار پشتِ‌سرِ هم وسطِ همان آپلود قطع شد («Connection reset by peer»)
# و هیچ دیپلویی تمام نشد.
#
# حالا اثرِ انگشتِ محتوای پوشه با نسخه‌ی سرور مقایسه می‌شود و فقط
# وقتی چیزی عوض شده باشد فرستاده می‌شود. بسته‌ی معمولی حدودِ دو
# مگابایت می‌ماند — ده برابر کوچک‌تر، و در همین لینکِ لرزان تمام
# می‌شود.
#
# امن است چون `tar -xzf` روی پوشه‌ی موجود می‌ریزد و چیزی پاک نمی‌کند:
# نبودنِ `public` در بسته یعنی نسخه‌ی سرور دست‌نخورده می‌ماند.
#
# ── تله‌ی خروجیِ `sha1sum` ──
# نسخه‌ی Git Bash روی ویندوز فایل را باینری می‌بیند و می‌نویسد
# `hash *./path`، ولی لینوکس `hash  ./path` (دو فاصله). بدونِ
# یکسان‌سازی، دو اثرِ انگشت **هرگز** برابر نمی‌شوند و این بهینه‌سازی
# بی‌صدا بی‌اثر می‌ماند — بسته هر بار کامل می‌رود و کسی نمی‌فهمد چرا.
# `LC_ALL=C` هم برای ترتیبِ یکسانِ مرتب‌سازی لازم است.
PUB_FP="find . -type f -exec sha1sum {} + | sed 's/^\([0-9a-f]*\) \*/\1  /' | LC_ALL=C sort -k2 | sha1sum | cut -d' ' -f1"

echo "── بررسیِ public ──"
PUB_SHA=$(cd apps/web/public && eval "$PUB_FP")
REMOTE_PUB=$("${SSH[@]}" -n "$SRV" 'cat /opt/billiardhub/.public-sha 2>/dev/null || true')
if [ "$PUB_SHA" = "$REMOTE_PUB" ]; then
  PUB_EXCLUDE="--exclude=apps/web/public"
  echo "   بدون تغییر — فرستاده نمی‌شود"
else
  PUB_EXCLUDE=""
  echo "   عوض شده — همراهِ بسته می‌رود"
fi

echo "── بسته‌بندی ──"
tar --exclude-vcs --exclude='node_modules' --exclude='.next' --exclude='backups' \
    --exclude='.turbo' --exclude='*.log' --exclude='.env*' $PUB_EXCLUDE \
    -czf /tmp/bh-deploy.tgz apps packages package.json package-lock.json turbo.json cron-tick.sh
# ⚠️ `cron-tick.sh` عمدا در بسته است. زمان‌بندِ چهار کرونِ اپ پیش‌تر
# `apps/web/vercel.json` بود و از زمانِ مهاجرت به VPS مرده ماند — یعنی
# ماه‌ها هیچ رزروی COMPLETED نشد و تسویه با باشگاه‌ها غیرممکن بود.
# نگه‌داشتنِ اسکریپت فقط روی سرور، همان تله را از نو می‌ساخت: نسخه‌ی
# ریپو و نسخه‌ی سرور بی‌صدا از هم دور می‌افتادند.
# (خطِ crontab دستی نصب می‌شود؛ این‌جا فقط خودِ فایل به‌روز می‌ماند.)
# ── چرا فهرستِ فایل‌ها هم می‌رود ──
# `tar -xzf` روی پوشه‌ی موجود می‌ریزد و چیزی پاک نمی‌کند. این برای
# `public` عمدی و لازم است، ولی برای کد یک تله بود: فایلی که در ریپو
# **حذف** شده بود روی سرور می‌ماند و بیلدِ سرور را می‌شکست، در حالی
# که بیلدِ محلی سبز بود — یک‌بار همین شد و فایلِ کهنه دستی پاک شد.
#
# پس فهرستِ دقیقِ چیزی که فرستاده می‌شود همراهش می‌رود و سمتِ سرور،
# هر فایلِ کدی که در فهرست نیست کنار گذاشته می‌شود — با استثناهای صریح.
tar -tzf /tmp/bh-deploy.tgz | grep -v '/$' | sed 's|^\./||' | LC_ALL=C sort > /tmp/bh-manifest.txt
# ── چرا نگهبانِ انتها ──
# فهرست هم مثلِ بسته با `cat` روی ssh می‌رود و «نصفه رسیدن» همان‌جا
# هم ممکن است. چون هر دو سمت `LC_ALL=C sort` شده‌اند، بریدنِ انتها
# یعنی *دنباله‌ی* فهرست گم شود — و دقیقاً همان فایل‌ها «اضافی» به‌نظر
# می‌رسند و پاک می‌شوند. یک خطِ نگهبان ته فهرست، این را قطعی می‌کند.
echo '__EOF__' >> /tmp/bh-manifest.txt
echo "   $(du -h /tmp/bh-deploy.tgz | cut -f1) · $(($(wc -l < /tmp/bh-manifest.txt) - 1)) فایل"

# ── چرا ssh و نه scp ──
# ترافیکِ این لپ‌تاپ از VPN رد می‌شود و سرورِ ایرانی از آن مسیر در دسترس
# نیست. در تنظیماتِ Happ فقط `ssh.exe` مستقیم شده؛ `scp.exe` فایلِ
# اجراییِ جداگانه‌ای است و همچنان داخلِ تونل می‌ماند — پس اتصالش برقرار
# می‌شود ولی وسطِ دست‌دادن می‌خوابد. با لوله‌کردن روی ssh، همان یک
# باینریِ مستثناشده کارِ انتقال را هم می‌کند.
#
# ── چرا سه بار تلاش ──
# قطعِ وسطِ آپلود عیبِ گذرای همین مسیر است، نه عیبِ بسته. بدونِ تلاشِ
# دوباره، یک ریستِ اتفاقی کلِ دیپلوی را باطل می‌کرد و باید دستی از نو
# شروع می‌شد. اندازه‌ی فایل روی سرور با اندازه‌ی محلی سنجیده می‌شود،
# چون `cat` نصفه هم با موفقیت تمام می‌شود.
echo "── ارسال ──"
LOCAL_SZ=$(stat -c%s /tmp/bh-deploy.tgz)
SENT=0
for try in 1 2 3; do
  if "${SSH[@]}" "$SRV" 'cat > /tmp/bh-deploy.tgz' < /tmp/bh-deploy.tgz; then
    REMOTE_SZ=$("${SSH[@]}" -n "$SRV" 'stat -c%s /tmp/bh-deploy.tgz 2>/dev/null || echo 0')
    if [ "$REMOTE_SZ" = "$LOCAL_SZ" ]; then SENT=1; break; fi
    echo "   ناقص رسید ($REMOTE_SZ از $LOCAL_SZ) — تلاشِ $((try+1))"
  else
    echo "   قطع شد — تلاشِ $((try+1))"
  fi
  sleep 3
done
if [ "$SENT" != "1" ]; then
  echo "✗ ارسال بعد از سه تلاش انجام نشد — دوباره اجرا کن"
  rm -f /tmp/bh-deploy.tgz
  exit 1
fi
rm -f /tmp/bh-deploy.tgz

# فهرست چند ده کیلوبایت است و از همان مسیرِ ssh می‌رود
"${SSH[@]}" "$SRV" 'cat > /tmp/bh-manifest.txt' < /tmp/bh-manifest.txt
rm -f /tmp/bh-manifest.txt

echo "── نصب و بیلد (چند دقیقه) ──"
"${SSH[@]}" "$SRV" 'bash -s' <<'REMOTE'
set -e
# ── چرا pipefail ──
# خطِ build از یک لوله به `tail -3` می‌گذرد، و بدونِ این گزینه خروجیِ
# لوله همان خروجیِ `tail` است — یعنی همیشه صفر. `set -e` بیلدِ شکسته
# را نمی‌دید و اجرا ادامه پیدا می‌کرد: `.next` سالم به `.next-old`
# می‌رفت، `mv .next-build .next` شکست می‌خورد و سرور **بدونِ** پوشه‌ی
# `.next` می‌ماند. یعنی یک بیلدِ ناموفق، سایتِ زنده را از کار
# می‌انداخت — دقیقاً برعکسِ کاری که این ساختار برای انجامش هست.
set -o pipefail
cd /opt/billiardhub
cp apps/web/.env.local /tmp/.env.keep          # env سرور نباید گم شود
# اثرِ انگشتِ کدی که رله *همین حالا اجرا می‌کند* (نه کدِ روی دیسک) — دیپلویی که به‌خاطرِ پخشِ
# زنده ری‌استارت را رد کرد، کدِ تازه را روی دیسک گذاشته؛ مقایسه با دیسک آن را برای همیشه گم می‌کرد
RELAY_OLD=$(cat /opt/billiardhub/.relay-running-sha 2>/dev/null) || true
tar -xzf /tmp/bh-deploy.tgz && rm /tmp/bh-deploy.tgz
mv /tmp/.env.keep apps/web/.env.local && chmod 600 apps/web/.env.local

# ── فایل‌هایی که دیگر در ریپو نیستند ──
# فقط زیرِ apps/ و packages/، و فقط چیزی که در فهرستِ بسته نیست.
# استثناها: وابستگی‌ها، خروجیِ بیلد، env، و `public` وقتی همراهِ بسته
# نرفته (در آن حالت فهرست هم نداردش و بدونِ این استثنا همه‌ی عکس‌های
# سایت قربانی می‌شدند).
if [ "$(tail -1 /tmp/bh-manifest.txt 2>/dev/null)" != "__EOF__" ]; then
  # فهرست ناقص رسیده. پاک‌سازی انجام نمی‌شود — بدترین حالت این است که
  # فایلِ کهنه بماند (همان وضعِ قبل)، نه اینکه فایلِ سالم برود.
  echo "⚠ فهرستِ بسته ناقص رسید — پاک‌سازی انجام نشد"
else
  # ⚠️ نگهبان باید پیش از مقایسه برداشته شود: `comm` هر دو ورودی را
  # مرتب می‌خواهد و `__EOF__` ته فایل، ترتیبِ C را می‌شکند — یعنی
  # مقایسه بی‌سروصدا نتیجه‌ی غلط می‌دهد.
  grep -v '^__EOF__$' /tmp/bh-manifest.txt > /tmp/bh-manifest.clean
  PUB_SKIP=""
  grep -q '^apps/web/public/' /tmp/bh-manifest.clean || PUB_SKIP="-path ./apps/web/public -prune -o"
  # ⚠️ این فیلترها باید آینه‌ی `--exclude`های همان tar بالا باشند.
  # `backups/` نمونه‌ی زنده‌اش بود: پشتیبانِ آلبومِ باشگاه‌هاست، در
  # ریپو نیست، پس «اضافی» به‌نظر می‌رسید و پاک می‌شد.
  find ./apps ./packages $PUB_SKIP -type f -print \
    | grep -v '/node_modules/' | grep -v '/\.next' | grep -v '/\.turbo' \
    | grep -v '/\.env' | grep -v '\.build-sha' \
    | grep -v '/backups/' | grep -v '\.log$' | grep -v '/\.git' \
    | sed 's|^\./||' | LC_ALL=C sort > /tmp/bh-have.txt
  comm -23 /tmp/bh-have.txt /tmp/bh-manifest.clean > /tmp/bh-stale.txt
  STALE_N=$(wc -l < /tmp/bh-stale.txt)
  # فیوزِ ایمنی. دلتای واقعی چند فایل است؛ عددِ بزرگ یعنی چیزی در
  # مقایسه غلط است، نه اینکه واقعاً این‌همه فایل حذف شده. آن‌وقت
  # دیپلوی باید *بایستد*، نه اینکه با یک هشدارِ کوچک ادامه بدهد و
  # آخرش «✅ تمام شد» چاپ کند.
  if [ "$STALE_N" -gt 25 ]; then
    echo "✗ $STALE_N فایلِ اضافی — بیش از حدِ انتظار. پاک‌سازی و دیپلوی متوقف شد."
    sed 's/^/   /' /tmp/bh-stale.txt | head -30
    exit 1
  elif [ "$STALE_N" -gt 0 ]; then
    echo "── کنارگذاشتنِ $STALE_N فایلِ حذف‌شده ──"
    sed 's/^/   /' /tmp/bh-stale.txt
    # ⚠️ `xargs` بدونِ `-0` روی فاصله می‌شکند و نقل‌قول را تفسیر می‌کند.
    # همین ریپو `apps/web/Color code.txt` دارد؛ یعنی فرضی نیست.
    tr '\n' '\0' < /tmp/bh-stale.txt | xargs -0 -r rm -f --
  fi
fi
rm -f /tmp/bh-manifest.txt /tmp/bh-manifest.clean /tmp/bh-have.txt /tmp/bh-stale.txt

# ── اولویتِ پایین برای نصب و بیلد (آذرِ ۱۴۰۵، با تأییدِ مالک) ──
# سرور ۲ هسته دارد و بیلد هر دو را پر می‌کند؛ با اولویتِ عادی، ffmpegِ پخشِ زنده‌ی
# در جریان (رله) عقب می‌افتاد و رله پخش را با «backlog» قطع می‌کرد — تستِ واقعیِ
# مالک ۱۲ آذر. سایتِ در حالِ اجرا و رله جلوتر از بیلد نوبت می‌گیرند.
nice -n 15 npm install --no-audit --no-fund --silent
cd apps/web

# ── چرا build در پوشه‌ی جدا ──
# تا امروز build در همان `.next`ی اجرا می‌شد که سرورِ در حالِ اجرا از
# آن می‌خواند. در آن دو دقیقه، فایل‌های manifest و chunk نصفه‌کاره
# بودند و هر بازدیدکننده‌ای که همان لحظه صفحه‌ای باز می‌کرد
# «Internal Server Error» می‌گرفت — از جمله کسی که تازه از درگاهِ
# پرداخت برمی‌گشت. حالا سرورِ قدیمی تا آخرین لحظه پوشه‌ی سالمِ خودش
# را دارد و جابه‌جایی یک `mv` است.
# ── شناسه‌ی این build ──
# `NEXT_PUBLIC_BUILD_SHA` و `/api/version` هر دو همین فایل را می‌خوانند.
# تا امروز از `VERCEL_GIT_COMMIT_SHA` می‌آمد که روی این سرور وجود
# ندارد، پس هر دو 'dev' بودند و بازبارگذاریِ خودکارِ مرورگرِ کهنه —
# که دقیقاً برای رفعِ صفحه‌ی سفید ساخته شده بود — هیچ‌وقت اجرا نشد.
date +%Y%m%d-%H%M%S > .build-sha

rm -rf .next-build .next-old
NEXT_DIST_DIR=.next-build nice -n 15 npm run build 2>&1 | tail -3

# ── هیچ‌چیز پیش از داشتنِ خروجیِ سالم جابه‌جا نمی‌شود ──
# با pipefail بالا، بیلدِ شکسته همین‌جا اجرا را تمام می‌کند و `.next`
# دست‌نخورده می‌ماند. این بررسی برای حالتِ نادرتر است: بیلدی که با
# کدِ صفر تمام شود ولی پوشه‌ای نساخته باشد.
if [ ! -d .next-build ]; then
  echo "✗ بیلد خروجی نساخت — .next دست‌نخورده ماند و سرویس ری‌استارت نشد"
  exit 1
fi

# `if` به‌جای `[ … ] && …`: آن شکل وقتی `.next` وجود نداشت (دیپلویِ
# نخست) کلِ لیست را ناموفق می‌کرد و `set -e` همان‌جا خارج می‌شد.
if [ -d .next ]; then mv .next .next-old; fi
mv .next-build .next
systemctl restart billiardhub
# ── رله‌ی پخش زنده (آذرِ ۱۴۰۵، با تأییدِ مالک) ──
# تا امروز هر دیپلوی رله را ری‌استارت می‌کرد و پخشِ از مرورگرِ در جریان قطع می‌شد
# (تستِ مالک ۱۲ آذر: reason=shutdown). حالا فقط وقتی کدِ رله عوض شده، و فقط وقتی
# هیچ پخشی در جریان نیست. پخش در جریان ⟵ رله ری‌استارت نمی‌شود و پیامش چاپ می‌شود.
if systemctl is-enabled billiardhub-relay >/dev/null 2>&1; then
  RELAY_NEW=$(cat ../live-relay/server.mjs ../live-relay/token.mjs ../live-relay/package.json 2>/dev/null | sha256sum | cut -c1-16) || true
  RELAY_LIVE=$(curl -s --max-time 3 http://127.0.0.1:4100/live-relay/health | grep -o '"live":[0-9]*' | grep -o '[0-9]*$') || true
  if [ "$RELAY_OLD" = "$RELAY_NEW" ]; then
    echo "رله‌ی پخش: کدش عوض نشده، ری‌استارت لازم نبود"
  # فقط با «صفر پخش»ِ قطعی، یا رله‌ای که اصلاً بالا نیست. پاسخ نداد ⟵ ری‌استارت نه (پخش ممکن است در جریان باشد)
  elif [ "$RELAY_LIVE" = "0" ] || ! systemctl is-active --quiet billiardhub-relay; then
    systemctl restart billiardhub-relay
    echo "$RELAY_NEW" > /opt/billiardhub/.relay-running-sha
  else
    echo "⚠ رله‌ی پخش: کدِ تازه دارد ولی پخشِ زنده در جریان است (یا وضعیتش معلوم نشد) — ری‌استارت نشد؛ پس از پایانِ پخش دوباره دیپلوی کنید"
  fi
fi
rm -rf .next-old
sleep 12
echo "سرویس: $(systemctl is-active billiardhub)"
if systemctl is-enabled billiardhub-relay >/dev/null 2>&1; then echo "رله‌ی پخش: $(systemctl is-active billiardhub-relay)"; fi
curl -s -o /dev/null -w "پاسخ محلی: HTTP %{http_code}\n" --max-time 60 http://127.0.0.1:3000/
REMOTE

# اثرِ انگشتِ `public` **بعد از** موفقیتِ بیلد ثبت می‌شود. اگر دیپلوی
# وسطِ کار بشکند، دفعه‌ی بعد دوباره کاملش را می‌فرستد.
"${SSH[@]}" -n "$SRV" "echo '$PUB_SHA' > /opt/billiardhub/.public-sha"
echo "✅ دیپلوی تمام شد — https://billiardhub.net"
