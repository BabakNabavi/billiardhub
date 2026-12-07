/* ─────────────────────────────────────────────────────────────
   دلیل رد شدن — فهرست بسته، مشترک نقش و باشگاه.

   ── چرا بسته ──
   این متن داخل پیامک می‌رود و سرویس پیامک می‌خواهد بداند یک متغیر
   چه مقدارهایی می‌تواند بگیرد. متن آزاد ادمین یعنی مقدار نامعلوم
   در پیامکی که از طرف سایت می‌رود.

   جدا از آن، فهرست بسته خودش بهتر است: دلیل‌ها یکدست می‌مانند، و
   ادمینی که عجله دارد نمی‌تواند چیزی بنویسد که کاربر نفهمد یا
   بی‌ادبانه به نظر برسد.

   یادداشت آزاد ادمین حذف نشده — در داشبورد و ممیزی می‌ماند، فقط
   داخل پیامک نمی‌رود.
   ───────────────────────────────────────────────────────────── */

export interface RejectReason { code: string; label: string }

/* ⚠️ هر تغییری در `label`ها باید از طریق تیکت به سرویس پیامک هم
   اعلام شود، وگرنه ارسال با مقدار اعلام‌نشده رد می‌شود. */
export const REJECT_REASONS: RejectReason[] = [
  { code: 'doc_unreadable',  label: 'ناخوانا بودن مدرک' },
  { code: 'doc_expired',     label: 'منقضی بودن مدرک' },
  { code: 'doc_mismatch',    label: 'مغایرت مدرک با مشخصات' },
  { code: 'doc_missing',     label: 'ارائه نشدن مدرک معتبر' },
  { code: 'info_incomplete', label: 'ناقص بودن اطلاعات' },
  { code: 'info_wrong',      label: 'نادرست بودن اطلاعات' },
  { code: 'photo_unsuitable', label: 'نامناسب بودن تصاویر' },
  { code: 'duplicate',       label: 'تکراری بودن ثبت' },
  { code: 'other',           label: 'موارد دیگر' },
]

const BY_CODE = new Map(REJECT_REASONS.map(r => [r.code, r.label]))
const LABELS = new Set(REJECT_REASONS.map(r => r.label))

/**
 * برچسب امن برای پیامک — همیشه یکی از مقدارهای اعلام‌شده.
 *
 * ورودی ناشناخته به «موارد دیگر» می‌افتد، نه این‌که خودش برود. این
 * عمدی است: تنها راه تضمین این‌که هرگز مقدار اعلام‌نشده‌ای به سرویس
 * نرود، همین است — حتی اگر روزی یک مسیر قدیمی متن آزاد بفرستد.
 */
export function rejectLabel(input: unknown): string {
  const s = String(input ?? '').trim()
  if (BY_CODE.has(s)) return BY_CODE.get(s)!
  /* خود برچسب هم پذیرفته است — بعضی مسیرها متن می‌فرستند نه کد */
  if (LABELS.has(s)) return s
  return 'موارد دیگر'
}

/* ─────────────────────────────────────────────────────────────
   دلیل گزارش تخلف — همان قاعده، همان تنگنا.

   این فهرست تا امروز **دو نسخه** داشت: یکی در `ReportButton.tsx` و
   یکی در `app/api/reports/route.ts`. هر تغییری باید در هر دو انجام
   می‌شد وگرنه کاربر دلیلی می‌دید که سرور نمی‌شناخت و گزارش با
   «دلیل گزارش را انتخاب کنید» رد می‌شد. حالا یک نسخه است.

   ── ⚠️ فیلتر واژه در سرویس پیامک ──
   ملی‌پیامک دو واژه را در متغیرها فیلتر می‌کند و پیامک را رد:
       «کلاهبرداری»  و  «خلاف»
   پس دو برچسب با مترادف بازنویسی شدند. معنی دست‌نخورده مانده و
   `code`ها هم عوض نشده‌اند تا داده‌ی ثبت‌شده معتبر بماند.

   هر تغییر بعدی در این `label`ها باید با تیکت به سرویس اعلام شود.
   ───────────────────────────────────────────────────────────── */
export const REPORT_REASONS: RejectReason[] = [
  { code: 'fake',      label: 'آگهی جعلی یا گمراه‌کننده' },
  { code: 'sold',      label: 'کالا فروخته شده / موجود نیست' },
  { code: 'price',     label: 'قیمت غیرواقعی یا فریب‌آمیز' },
  { code: 'duplicate', label: 'آگهی تکراری' },
  /* بود: «کلاهبرداری یا درخواست بیعانه» */
  { code: 'scam',      label: 'درخواست بیعانه یا وجه پیش از معامله' },
  { code: 'contact',   label: 'شماره تماس اشتباه یا پاسخگو نیست' },
  /* بود: «کالای غیرمجاز یا خلاف قوانین» */
  { code: 'illegal',   label: 'کالای غیرمجاز یا مغایر با قوانین' },
  { code: 'abuse',     label: 'محتوای توهین‌آمیز یا نامناسب' },
  { code: 'other',     label: 'موارد دیگر' },
]

/* ─────────────────────────────────────────────────────────────
   دلیلِ گزارشِ پروفایلِ مربی (آذرِ ۱۴۰۵) — فهرستِ بالا همه درباره‌ی آگهی و
   کالاست («کالا فروخته شده»، «آگهی تکراری») و برای مربی بی‌معنا بود.

   سه کدِ مشترک (`contact`، `abuse`، `other`) با *همان* برچسبِ فهرستِ بالا
   مانده‌اند. بقیه تازه‌اند و هنوز به ملی‌پیامک اعلام نشده‌اند، پس پیامکِ
   هشدارِ ادمین برایشان نزدیک‌ترین مقدارِ اعلام‌شده را می‌گوید (`reportLabel`
   و `SMS_ALIAS`) و دلیلِ واقعی در پنلِ گزارش‌ها می‌ماند — docs/sms-patterns.md.
   ⚠️ همان فیلترِ واژه: «کلاهبرداری» و «خلاف» در هیچ برچسبی نیاید.
   ───────────────────────────────────────────────────────────── */
export const COACH_REPORT_REASONS: RejectReason[] = [
  { code: 'coach_fake',    label: 'پروفایل جعلی یا جعل هویت' },
  { code: 'coach_cred',    label: 'مدرک یا سابقه مربیگری نادرست' },
  /* فوری‌ترین دلیل (شاگردِ نوجوان) — در پیامکِ ادمین با «موارد دیگر» یکی نشود (SMS_ALIAS) */
  { code: 'coach_conduct', label: 'رفتار نامناسب یا ناامن با شاگرد' },
  { code: 'coach_price',   label: 'قیمت متفاوت با پروفایل' },
  { code: 'coach_noshow',  label: 'حاضر نشدن سر کلاس یا لغو بی‌خبر' },
  { code: 'contact',       label: 'شماره تماس اشتباه یا پاسخگو نیست' },
  { code: 'abuse',         label: 'محتوای توهین‌آمیز یا نامناسب' },
  { code: 'other',         label: 'موارد دیگر' },
]

/** فهرستِ دلیل برای هر نوعِ گزارش — مربی فهرستِ خودش را دارد، بقیه فهرستِ آگهی */
export const reportReasonsFor = (targetType: string): RejectReason[] =>
  targetType === 'coach' ? COACH_REPORT_REASONS : REPORT_REASONS

/** پیش از دیپلوی بازشده (زبانه‌ی باز، اپِ نصب‌شده) دلیلِ فهرستِ دیگر را می‌فرستد؟ */
export const reportReasonOfOtherList = (targetType: string, code: string) =>
  !reportReasonsFor(targetType).some(r => r.code === code)
  && [...REPORT_REASONS, ...COACH_REPORT_REASONS].some(r => r.code === code)

const REPORT_BY_CODE = new Map(REPORT_REASONS.map(r => [r.code, r.label]))
const REPORT_LABELS = new Set(REPORT_REASONS.map(r => r.label))

/* دلیل‌های تازه‌ی مربی ⟵ نزدیک‌ترین مقدارِ *اعلام‌شده* برای پیامکِ ادمین، تا
   «رفتارِ ناامن با شاگرد» در پیامک با «موارد دیگر» یکی نشود. پس از تأییدِ تیکت
   (docs/sms-patterns.md) برچسبِ خودشان جایگزینِ این‌ها می‌شود. */
const SMS_ALIAS: Record<string, string> = {
  coach_fake:    'fake',
  coach_cred:    'fake',
  coach_conduct: 'abuse',
  coach_price:   'price',
}

/** همتای `rejectLabel` برای گزارش تخلف — برچسبِ امن برای پیامک: فقط مقدارهای
    اعلام‌شده به ملی‌پیامک (`REPORT_REASONS`)؛ دلیلِ تازه‌ی مربی ⇒ نزدیک‌ترینِ
    اعلام‌شده، و ناشناخته ⇒ «موارد دیگر». */
export function reportLabel(input: unknown): string {
  const raw = String(input ?? '').trim()
  const s = SMS_ALIAS[raw] ?? raw
  if (REPORT_BY_CODE.has(s)) return REPORT_BY_CODE.get(s)!
  if (REPORT_LABELS.has(s)) return s
  return 'موارد دیگر'
}
