/* ═══════════════════════════════════════════════════════════════
   ۱۲۲ — رشدِ کسب‌وکارها: آمارِ واقعی، درخواستِ مالکیت، صفحه‌ی ساخته‌ی مدیر
   (آذرِ ۱۴۰۵)

   فقط افزودنی است: هیچ ردیف یا ستونی عوض یا پاک نمی‌شود. کد پیش از اجرای
   این مهاجرت هم کار می‌کند — شمارنده‌ها بی‌صدا لاگ می‌کنند، گزارشِ ادمین
   «—» نشان می‌دهد (نه صفرِ ساختگی) و درخواستِ مالکیت پیامِ «هنوز فعال نشده».

   ۱) business_events_daily — شمارِ روزانه‌ی رویدادهای صفحه‌ی هر کسب‌وکار
      (بازدید، کلیکِ تماس، نقشه، شبکه‌ی اجتماعی، وب‌سایت) و «شروعِ ثبت‌نام»ِ
      سایت. بی‌دادهٔ شخصی: نه نشانی، نه کاربر — فقط شمار. همان الگوی
      profile_views_daily (۱۱۹): افزایشِ اتمی با تابع، فقط service_role.
      بازدیدِ مربی همچنان در profile_views_daily است (دوبار شمرده نمی‌شود).

   ۲) business_claims — «این صفحه مالِ من است». مدیر تأیید یا رد می‌کند؛
      با تأیید، مالکیتِ ردیف به درخواست‌دهنده می‌رسد (کدِ اپ، نه تریگر).
      هر کاربر برای هر صفحه فقط یک درخواستِ باز.

   ۳) claimable روی clubs و profiles — صفحه‌ای که مدیر ساخته و هنوز صاحب
      ندارد. فقط همین صفحه‌ها دکمه‌ی «درخواست مالکیت» دارند؛ صفحه‌ای که
      صاحبش خودش ساخته هرگز قابلِ ادعا نیست.

   برگشت:
     DROP FUNCTION IF EXISTS public.bh_business_event(text, text, text);
     DROP TABLE IF EXISTS public.business_events_daily, public.business_claims;
     ALTER TABLE public.clubs DROP COLUMN IF EXISTS claimable;
     ALTER TABLE public.profiles DROP COLUMN IF EXISTS claimable;
   ═══════════════════════════════════════════════════════════════ */

BEGIN;

CREATE TABLE IF NOT EXISTS public.business_events_daily (
  kind      text    NOT NULL CHECK (kind IN ('club', 'coach', 'seller', 'site')),
  entity_id text    NOT NULL,            -- شناسه‌ی باشگاه/پروفایل؛ '' برای رویدادِ سایت
  event     text    NOT NULL CHECK (event IN ('view', 'call', 'map', 'social', 'website', 'register_start')),
  day       date    NOT NULL,
  count     integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (kind, entity_id, event, day)
);
CREATE INDEX IF NOT EXISTS business_events_daily_day ON public.business_events_daily (day);
ALTER TABLE public.business_events_daily ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.bh_business_event(p_kind text, p_entity text, p_event text) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO public.business_events_daily (kind, entity_id, event, day, count)
  VALUES (p_kind, p_entity, p_event, (now() AT TIME ZONE 'Asia/Tehran')::date, 1)
  ON CONFLICT (kind, entity_id, event, day)
  DO UPDATE SET count = public.business_events_daily.count + 1;
$$;
REVOKE ALL ON FUNCTION public.bh_business_event(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bh_business_event(text, text, text) TO service_role;

CREATE TABLE IF NOT EXISTS public.business_claims (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text        NOT NULL CHECK (kind IN ('club', 'coach', 'seller')),
  entity_id     uuid        NOT NULL,
  user_id       uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  note          text        CHECK (char_length(note) <= 1000),
  status        text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason text        CHECK (char_length(reject_reason) <= 500),
  reviewed_by   uuid,
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS business_claims_one_open
  ON public.business_claims (kind, entity_id, user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS business_claims_status ON public.business_claims (status, created_at DESC);
ALTER TABLE public.business_claims ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.clubs    ADD COLUMN IF NOT EXISTS claimable boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS claimable boolean NOT NULL DEFAULT false;

COMMIT;

NOTIFY pgrst, 'reload schema';
