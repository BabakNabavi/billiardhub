/* ═══════════════════════════════════════════════════════════════
   ۱۲۳ — داور و بازیکن در چرخه‌ی کسب‌وکار، و دو رویدادِ تازه (آذرِ ۱۴۰۵)

   فقط قیدهای CHECKِ مهاجرتِ ۱۲۲ گشادتر می‌شوند؛ هیچ ردیفی تغییر نمی‌کند و
   هر ردیفِ موجود با قیدِ تازه هم سازگار است (فهرستِ تازه ابرمجموعه‌ی قبلی است).

   · kind: + referee, player — صفحه‌ی ساخته‌ی مدیر، درخواستِ مالکیت و آمار
     برای داور و بازیکن هم.
   · event: + request (کلیکِ «درخواست کلاس» و مانندِ آن)،
             + share   (بازکردنِ کارتِ QR و اشتراک‌گذاری).

   برگشت: همان قیدهای ۱۲۲ — فقط اگر ردیفی با مقدارهای تازه نباشد.
   ═══════════════════════════════════════════════════════════════ */

BEGIN;

ALTER TABLE public.business_events_daily
  DROP CONSTRAINT IF EXISTS business_events_daily_kind_check,
  DROP CONSTRAINT IF EXISTS business_events_daily_event_check;
ALTER TABLE public.business_events_daily
  ADD CONSTRAINT business_events_daily_kind_check
    CHECK (kind IN ('club', 'coach', 'seller', 'referee', 'player', 'site')),
  ADD CONSTRAINT business_events_daily_event_check
    CHECK (event IN ('view', 'call', 'map', 'social', 'website', 'request', 'share', 'register_start'));

ALTER TABLE public.business_claims
  DROP CONSTRAINT IF EXISTS business_claims_kind_check;
ALTER TABLE public.business_claims
  ADD CONSTRAINT business_claims_kind_check
    CHECK (kind IN ('club', 'coach', 'seller', 'referee', 'player'));

COMMIT;

NOTIFY pgrst, 'reload schema';
