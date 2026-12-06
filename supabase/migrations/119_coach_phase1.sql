-- ─────────────────────────────────────────────────────────────
-- فازِ یکِ بخشِ مربیان — آذرِ ۱۴۰۵.
--
-- ⚠️ دستی و فقط با تأییدِ مالک اجرا شود (deploy.sh مهاجرت اجرا نمی‌کند):
--   docker exec -i supabase-db psql -U postgres -d postgres < 119_coach_phase1.sql
-- همه‌ی تغییرها افزایشی‌اند (ستون/جدول/تابعِ تازه، CHECKِ گشادتر)؛ هیچ ردیفی
-- پاک یا عوض نمی‌شود. باید *پیش از* دیپلوی کدِ همین فاز اجرا شود: فرمِ تازه‌ی
-- درخواست ستون‌های روز و ساعت را می‌نویسد.
--
-- ۱) روز و ساعتِ پیشنهادیِ شاگرد
--    شاگرد زمان تعیین نمی‌کند (تصمیمِ مالک)، ولی روزهای آزاد و یک بازه‌ی ساعت
--    را *پیشنهاد* می‌دهد («شنبه و دوشنبه، ۱۷ تا ۲۰») و مربی تصمیم می‌گیرد.
--    `availability`ِ قدیمی (صبح/عصر/شب/آخرِ هفته) برای ردیف‌های قبلی می‌ماند.
--
-- ۲) کارامبول
--    رشته‌ی تازه‌ی پروفایل (lib/coach/meta). CHECKِ رشته در ۱۱۸ فقط سه رشته را
--    می‌پذیرفت و درخواست به مربیِ کارامبول با خطا رد می‌شد.
--
-- ۳) `review_asked_at`
--    پیامکِ «نظرتان درباره‌ی کلاس» یک‌بار برای هر درخواستِ تماس‌گرفته‌شده
--    (api/cron/coach-review-ask). ستون جلوی پیامکِ دوباره را می‌گیرد.
--
-- ۴) شمارِ بازدیدِ پروفایل
--    آمارِ پنلِ مربی («چند نفر پروفایلم را دیدند»). یک ردیف برای هر پروفایل در
--    هر روز (به وقتِ تهران)، نه یک ردیف برای هر بازدید — جدول کوچک می‌ماند.
-- ─────────────────────────────────────────────────────────────

BEGIN;

-- ── ۱) روز و ساعت ──
ALTER TABLE public.coach_requests ADD COLUMN IF NOT EXISTS preferred_days text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.coach_requests ADD COLUMN IF NOT EXISTS hour_from smallint;
ALTER TABLE public.coach_requests ADD COLUMN IF NOT EXISTS hour_to smallint;

ALTER TABLE public.coach_requests DROP CONSTRAINT IF EXISTS coach_requests_days_chk;
ALTER TABLE public.coach_requests ADD CONSTRAINT coach_requests_days_chk
  CHECK (preferred_days <@ ARRAY['sat','sun','mon','tue','wed','thu','fri']::text[]);

-- بازه یا کامل است یا نیست؛ ۶ صبح تا ۱۲ شب؛ شروع پیش از پایان
ALTER TABLE public.coach_requests DROP CONSTRAINT IF EXISTS coach_requests_hours_chk;
ALTER TABLE public.coach_requests ADD CONSTRAINT coach_requests_hours_chk
  CHECK (
    (hour_from IS NULL AND hour_to IS NULL)
    OR (hour_from BETWEEN 6 AND 23 AND hour_to BETWEEN 7 AND 24 AND hour_from < hour_to)
  );

-- ── ۲) کارامبول ──
ALTER TABLE public.coach_requests DROP CONSTRAINT IF EXISTS coach_requests_disc_chk;
ALTER TABLE public.coach_requests ADD CONSTRAINT coach_requests_disc_chk
  CHECK (discipline IS NULL OR discipline IN ('snooker','pocket','highball','carom'));

-- ── ۳) پیامکِ درخواستِ نظر ──
ALTER TABLE public.coach_requests ADD COLUMN IF NOT EXISTS review_asked_at timestamptz;
-- همان پرس‌وجوی کرون: تماس‌گرفته، هنوز پیامک نگرفته
CREATE INDEX IF NOT EXISTS coach_requests_review_ask_idx
  ON public.coach_requests (contacted_at)
  WHERE contacted_at IS NOT NULL AND review_asked_at IS NULL;

-- ── ۴) بازدیدِ پروفایل ──
CREATE TABLE IF NOT EXISTS public.profile_views_daily (
  profile_id uuid    NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day        date    NOT NULL,
  views      integer NOT NULL DEFAULT 0 CHECK (views >= 0),
  PRIMARY KEY (profile_id, day)
);
ALTER TABLE public.profile_views_daily ENABLE ROW LEVEL SECURITY;
-- خواندن/نوشتن فقط سرورساید با service-role — مثلِ بقیه‌ی جدول‌ها.

-- افزایشِ اتمی: دو بازدیدِ هم‌زمان هر دو شمرده می‌شوند (خواندن-بعد-نوشتن یکی را می‌انداخت)
CREATE OR REPLACE FUNCTION public.bh_profile_view(p_profile uuid) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO public.profile_views_daily (profile_id, day, views)
  VALUES (p_profile, (now() AT TIME ZONE 'Asia/Tehran')::date, 1)
  ON CONFLICT (profile_id, day) DO UPDATE SET views = public.profile_views_daily.views + 1;
$$;
REVOKE ALL ON FUNCTION public.bh_profile_view(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bh_profile_view(uuid) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
