-- ─────────────────────────────────────────────────────────────
-- گفت‌وگوی هر درخواستِ کلاس بینِ مربی و شاگرد — آذرِ ۱۴۰۵، فازِ ۲-۷.
--
-- ── چرا جدا از دایرکتِ سایت ──
-- دایرکت (social/dm) فایل‌های Storage است و با پرچمِ «تعاملات اجتماعی» خاموش
-- است؛ مالک تصمیم گرفت آن خاموش بماند. این گفت‌وگو فقط به یک درخواست بسته
-- است: دو طرفش همان شاگرد و صاحبِ پروفایلِ مربی‌اند، و چون در Postgres است
-- ادمینِ «تأیید مربیان» در اختلاف می‌خواندش (api/coach/requests/[id]/messages).
-- دکمه‌ی واتس‌اپ و تماس سرِ جایشان می‌مانند.
--
-- ── قاعده‌ها داخلِ خودِ دیتابیس (مثلِ ۱۱۸) ──
--   BH431: بیش از ۲۰ پیام از یک طرف در یک ساعت
--   BH432: سقفِ ۳۰۰ پیام برای هر درخواست
--   BH433: درخواستِ بسته یا لغوشده پیامِ تازه نمی‌گیرد
-- `last_msg_*` و `*_seen_at` برای «پیامِ نخوانده» در صندوق‌هاست — بی شمردنِ
-- پیام‌ها برای هر ردیف.
--
-- ⚠️ همان قراردادِ ۱۱۸/۱۱۹: کد پیش از این مهاجرت هم کار می‌کند و گفت‌وگو
-- فقط پنهان است (api: `unavailable`).
--
-- ⚠️ دستی و فقط با تأییدِ مالک اجرا شود (deploy.sh مهاجرت اجرا نمی‌کند):
--   docker exec -i supabase-db psql -v ON_ERROR_STOP=1 -U postgres -d postgres < 120_coach_request_messages.sql
-- همه‌ی تغییرها افزایشی‌اند (جدول، ستون‌های تهی‌پذیرِ بی‌پیش‌فرض، تریگر)؛ هیچ ردیفی
-- پاک یا عوض نمی‌شود. همه در یک تراکنش: اگر نیمه‌کاره بماند، ستون‌ها بی‌تریگر
-- نمی‌مانند (رابط روشن می‌شد و قاعده‌ها نبودند).
-- ─────────────────────────────────────────────────────────────

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.coach_request_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id   uuid NOT NULL REFERENCES public.coach_requests(id) ON DELETE CASCADE,
  sender       text NOT NULL,
  sender_user  uuid REFERENCES public.users(id) ON DELETE SET NULL,
  body         text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT coach_request_messages_sender_chk CHECK (sender IN ('coach','student')),
  CONSTRAINT coach_request_messages_body_chk   CHECK (length(btrim(body)) BETWEEN 1 AND 1000)
);

CREATE INDEX IF NOT EXISTS coach_request_messages_req_idx
  ON public.coach_request_messages (request_id, created_at);

ALTER TABLE public.coach_requests
  ADD COLUMN IF NOT EXISTS last_msg_at     timestamptz,
  ADD COLUMN IF NOT EXISTS last_msg_by     text,
  ADD COLUMN IF NOT EXISTS coach_seen_at   timestamptz,
  ADD COLUMN IF NOT EXISTS student_seen_at timestamptz;

DO $$ BEGIN
  ALTER TABLE public.coach_requests ADD CONSTRAINT coach_requests_last_by_chk
    CHECK (last_msg_by IS NULL OR last_msg_by IN ('coach','student'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- «ادمین: گفت‌وگوهای اخیر» — فقط ردیف‌های دارای پیام
CREATE INDEX IF NOT EXISTS coach_requests_last_msg_idx
  ON public.coach_requests (last_msg_at DESC) WHERE last_msg_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.bh_coach_request_message() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
  -- قفلِ ردیفِ درخواست تا پایانِ تراکنش: درج‌های هم‌زمانِ یک درخواست پشتِ‌سرِ‌هم‌اند
  -- (شمارش‌ها «بخوان، بعد بنویس» نیستند) و بستن یا لغوِ هم‌زمان هم منتظر می‌ماند —
  -- پیام به درخواستی که همین لحظه بسته شد نمی‌رسد.
  SELECT status INTO st FROM public.coach_requests WHERE id = NEW.request_id FOR UPDATE;
  IF st IS NULL OR st NOT IN ('new','contacted') THEN
    RAISE EXCEPTION 'coach_message_closed' USING ERRCODE = 'BH433';
  END IF;
  -- زمان پس از گرفتنِ قفل، نه آغازِ تراکنش (now()): ترتیبِ زمان همان ترتیبِ ثبت است،
  -- پس last_msg_* عقب نمی‌رود و «پس از آخرین پیام» (since) پیامی را جا نمی‌اندازد.
  NEW.created_at := clock_timestamp();
  IF (SELECT count(*) FROM public.coach_request_messages
      WHERE request_id = NEW.request_id AND sender = NEW.sender
        AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'coach_message_rate' USING ERRCODE = 'BH431';
  END IF;
  IF (SELECT count(*) FROM public.coach_request_messages WHERE request_id = NEW.request_id) >= 300 THEN
    RAISE EXCEPTION 'coach_message_cap' USING ERRCODE = 'BH432';
  END IF;
  -- فرستنده پیامِ خودش را دیده
  UPDATE public.coach_requests SET
    last_msg_at     = NEW.created_at,
    last_msg_by     = NEW.sender,
    coach_seen_at   = CASE WHEN NEW.sender = 'coach'   THEN NEW.created_at ELSE coach_seen_at   END,
    student_seen_at = CASE WHEN NEW.sender = 'student' THEN NEW.created_at ELSE student_seen_at END
  WHERE id = NEW.request_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS coach_request_messages_ins ON public.coach_request_messages;
CREATE TRIGGER coach_request_messages_ins
BEFORE INSERT ON public.coach_request_messages
FOR EACH ROW EXECUTE FUNCTION public.bh_coach_request_message();

ALTER TABLE public.coach_request_messages ENABLE ROW LEVEL SECURITY;
-- خواندن/نوشتن فقط سرورساید با service-role — مثلِ بقیه‌ی جدول‌ها.

COMMIT;

NOTIFY pgrst, 'reload schema';
