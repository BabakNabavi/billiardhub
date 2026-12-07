/* ─────────────────────────────────────────────────────────────
   اطلاع‌رسانی رویدادهای رزرو — یک‌جا، تا مسیرهای مالی شلوغ نشوند.
   همه‌ی توابع بی‌صدا هستند: خطای پیامک نباید پرداخت یا لغو را بشکند.
   ───────────────────────────────────────────────────────────── */

import { sb } from './finance/db'
import { notifyPattern, faNum, registeredPatterns } from './sms-server'
import { faDate, faTimeRange } from './jalali'
import { rejectLabel, reportSmsSection } from './moderation/reasons'
import { firstNotice } from './sms/once'

/* نام فارسی نوع میز — برای متن پیامک */
const TABLE_LABEL: Record<string, string> = {
  snooker: 'میز اسنوکر', pocket: 'میز پاکت', highball: 'میز هی‌بال',
  vip_snooker: 'میز VIP اسنوکر', vip_pocket: 'میز VIP پاکت',
  airhockey: 'ایرهاکی', dart: 'دارت', playstation: 'پلی‌استیشن',
}

interface BookingRow {
  id: string
  userId: string
  clubId: string
  bookingDate: string
  timeSlots: string | null
  booking_reference: string | null
  tableId: string | null
}

async function loadBooking(bookingId: string) {
  const { data } = await sb().from('bookings')
    .select('id,"userId","clubId","bookingDate","timeSlots",booking_reference,"tableId"')
    .eq('id', bookingId).maybeSingle()
  return (data ?? null) as BookingRow | null
}

async function phoneOf(userId: string): Promise<string | null> {
  const { data } = await sb().from('users').select('phone').eq('id', userId).maybeSingle()
  return (data as { phone?: string } | null)?.phone ?? null
}

async function clubOf(clubId: string): Promise<{ name: string; ownerId: string | null; notifyPhone: string | null } | null> {
  const { data } = await sb().from('clubs').select('name,"ownerId","notifyPhone"').eq('id', clubId).maybeSingle()
  if (!data) return null
  const c = data as { name?: string; ownerId?: string; notifyPhone?: string }
  return { name: c.name ?? 'باشگاه', ownerId: c.ownerId ?? null, notifyPhone: c.notifyPhone || null }
}

/** نام نمایشی کاربر — برای پیامک باشگاه‌دار */
async function nameOf(userId: string): Promise<string> {
  const { data } = await sb().from('users').select('"firstName","lastName"').eq('id', userId).maybeSingle()
  const u = (data ?? {}) as { firstName?: string; lastName?: string }
  return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()
}

/** نام نمایشی میز برای پیامک باشگاه‌دار: نام ثبت‌شده، وگرنه «نوع میز + شماره» */
async function tableNameOf(tableId: string | null): Promise<string> {
  if (!tableId) return ''
  const { data } = await sb().from('tables').select('name,number,type').eq('id', tableId).maybeSingle()
  const t = data as { name?: string; number?: number; type?: string } | null
  const kind = TABLE_LABEL[t?.type ?? ''] ?? ''
  return t?.name
    || [kind, t?.number ? `شماره ${t.number}` : ''].filter(Boolean).join(' ')
    || ''
}

/* ── نقش حرفه‌ای ────────────────────────────────────────────────
   خط دوم پیامک، مخصوص هر نقش. عمدا این‌جاست نه در `lib/roles`:
   آن فایل به کلاینت هم می‌رود و این متن‌ها فقط سمت سرور لازم‌اند.

   «کاربر عادی» عمدا نیست — نقشی که بررسی نمی‌شود پیامک تأیید هم
   ندارد. */
/* ⚠️ هیچ‌کدام به «گرامی» ختم نمی‌شوند: خط اول از قبل «{نام} گرامی»
   است و «سارا رضایی گرامی / مربی گرامی» دو بار سلام‌کردن است. */
const ROLE_LINE: Record<string, string> = {
  referee: 'داور ارزنده‌ی کشور',
  coach: 'مربی ارجمند',
  player: 'بازیکن ارجمند',
  club_owner: 'مدیر محترم باشگاه',
  seller: 'فروشنده‌ی محترم',
  manufacturer: 'تولیدکننده‌ی محترم',
  technician: 'متخصص محترم',
}

/** نقش تأیید شد — با یا بدون تیک آبی */
export async function notifyRoleApproved(
  userId: string, role: string, withTick: boolean,
): Promise<void> {
  try {
    const phone = await phoneOf(userId)
    if (!phone) return
    notifyPattern(phone, withTick ? 'role_approved_tick' : 'role_approved',
      [await nameOf(userId), ROLE_LINE[role] ?? ''])
  } catch { /* اطلاع‌رسانی نباید تأیید را بشکند */ }
}

/* نقش رد شد — دلیل همیشه همراهش می‌رود.

   `reason` از فهرست بسته‌ی `REJECT_REASONS` می‌آید. سرویس پیامک
   مقدارهای ممکن این متغیر را از قبل می‌خواهد، پس متن آزاد این‌جا
   قابل ارسال نیست. `rejectLabel` هر ورودی ناشناخته را به «موارد
   دیگر» می‌برد — سد آخر، تا حتی یک مسیر قدیمی هم نتواند مقدار
   اعلام‌نشده بفرستد.

   یادداشت آزاد ادمین از بین نمی‌رود؛ در داشبورد و ممیزی می‌ماند. */
export async function notifyRoleRejected(
  userId: string, role: string, reason: string,
): Promise<void> {
  try {
    const phone = await phoneOf(userId)
    if (!phone) return
    notifyPattern(phone, 'role_rejected',
      [await nameOf(userId), ROLE_LINE[role] ?? '', rejectLabel(reason)])
  } catch { /* اطلاع‌رسانی نباید رد را بشکند */ }
}

/* ── گزارش تخلف ────────────────────────────────────────────────
   تا امروز گزارش فقط در جدول می‌نشست و ادمین تنها وقتی خبردار می‌شد
   که خودش سراغ صفحه‌ی گزارش‌ها می‌رفت. برای آگهی کلاهبرداری، آن
   فاصله همان مدتی است که آگهی روی سایت می‌ماند.

   شماره از تنظیمات `report_alert_phone` خوانده می‌شود، نه از کد:
   شماره‌ی ادمین عوض می‌شود و نباید دیپلوی بخواهد. خالی بودنش یعنی
   «پیامک نفرست» و هیچ خطایی نمی‌دهد.

   ── فقط «بخش»، نه عنوان و دلیل (آذرِ ۱۴۰۵) ──
   ملی‌پیامک دو بار رد کرد: «تخلف» در متن فیلتر است، و «متغیر دلیل مجاز
   نیست». عنوانِ آزاد هم همان ریسک را داشت (از بدنه‌ی درخواست می‌آید و فیلترِ
   واژه روی مقدارِ متغیر هم هست). پیامک فقط هشدار است؛ عنوان، دلیل و توضیح
   در پنلِ گزارش‌هاست. متغیرِ تنها یکی از شش مقدارِ ثابتِ `reportSmsSection`
   است — docs/sms-patterns.md بخشِ ۱۴. */
export async function notifyReportCreated(input: { targetType: string }): Promise<void> {
  try {
    const section = reportSmsSection(input.targetType)
    if (!section) return
    const { data } = await sb().from('app_settings')
      .select('value').eq('key', 'report_alert_phone').maybeSingle()
    const raw = (data as { value?: unknown } | null)?.value
    const phone = typeof raw === 'string' ? raw.trim() : ''
    if (!phone) return

    notifyPattern(phone, 'report_created', [section])
  } catch { /* اطلاع‌رسانی هرگز نباید ثبت گزارش را بشکند */ }
}

/** رزرو قطعی شد — به کاربر، و خبر رزرو جدید به باشگاه‌دار */
export async function notifyBookingConfirmed(bookingId: string): Promise<void> {
  /* دو کالبکِ هم‌زمان هر دو از «پرداخت PAID است؟» رد می‌شوند و
     `bh_confirm_payment` برای دومی هم رزروِ CONFIRMED برمی‌گرداند (lib/sms/once) */
  if (!firstNotice(`booking_confirmed:${bookingId}`)) return
  const b = await loadBooking(bookingId)
  if (!b) return
  const club = await clubOf(b.clubId)
  const date = faDate(b.bookingDate)
  const time = faTimeRange(b.timeSlots)

  const userPhone = await phoneOf(b.userId)
  const userName = await nameOf(b.userId)
  notifyPattern(userPhone, 'booking_confirmed',
    [userName, club?.name ?? 'باشگاه', date, time, b.booking_reference ?? '—'])

  /* باشگاه‌دار هم باید بداند میزش پر شده.

     مقصد لزوما شماره‌ی خود مالک نیست: بسیاری از باشگاه‌ها به نام یک
     نفر ثبت‌اند ولی کس دیگری اداره‌شان می‌کند. اگر «شماره‌ی
     اطلاع‌رسانی» تنظیم شده باشد، پیامک به همان می‌رود. */
  if (club && club.ownerId !== b.userId) {
    const tableName = await tableNameOf(b.tableId)
    const target = club.notifyPhone ?? (club.ownerId ? await phoneOf(club.ownerId) : null)
    /* نام خود مالک برای خطاب، و نام رزروکننده داخل متن */
    const ownerName = club.ownerId ? await nameOf(club.ownerId) : ''
    notifyPattern(target, 'booking_for_owner',
      [ownerName, tableName || 'یک میز', club.name, date, time, userName])
  }
}

/** فقط رقم‌های لاتین — برای مقایسه‌ی دو شماره‌ای که ممکن است یکی فارسی نوشته شده باشد */
const digitsOf = (m: string | null | undefined) =>
  String(m ?? '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '')

/** چه کسی رزرو را لغو کرد — تعیین می‌کند باشگاه‌دار خبر بگیرد یا نه */
export type CancelledBy = 'user' | 'owner' | 'admin'

/**
 * رزرو لغو شد.
 *
 * به کاربر همیشه پیامک می‌رود. متنش بی‌طرف است («رزرو شما … لغو شد»)، پس
 * وقتی باشگاه یا ادمین لغو کرده هم درست می‌خواند.
 *
 * به باشگاه‌دار فقط وقتی که:
 *  • لغو از سوی خودش نبود — او خودش می‌داند (جز اگر «شماره‌ی اطلاع‌رسانی»ِ
 *    دیگری برای مدیرِ باشگاه ثبت باشد؛ آن شماره از لغوِ مالک بی‌خبر است)؛
 *  • رزرو پرداخت‌شده بود — خبر «رزرو جدید» فقط بعد از پرداخت به او رفته
 *    (`notifyBookingConfirmed`)، پس لغوِ رزروِ پرداخت‌نشده خبری است که هرگز
 *    سابقه نداشته؛
 *  • رزروکننده خودِ مالک نبود (همان قاعده‌ی «رزرو جدید»).
 */
export async function notifyBookingCancelled(
  bookingId: string, refund: number,
  opts: { by: CancelledBy; wasPaid: boolean } = { by: 'user', wasPaid: false },
): Promise<void> {
  /* دو لغوِ هم‌زمان (دوبار زدن): `bh_cancel_booking` برای دومی بی‌خطا برمی‌گردد */
  if (!firstNotice(`booking_cancelled:${bookingId}`)) return
  const b = await loadBooking(bookingId)
  if (!b) return
  const club = await clubOf(b.clubId)
  /* دو الگوی جدا: پنل ملی‌پیامک شرط داخل متن نمی‌پذیرد، پس «با بازگشت
     وجه» و «بدون آن» دو متن ثبت‌شده‌ی متفاوت‌اند. */
  const who = await nameOf(b.userId)
  const cName = club?.name ?? 'باشگاه'
  const cDate = faDate(b.bookingDate)
  if (refund > 0) notifyPattern(await phoneOf(b.userId), 'booking_cancelled_refund', [who, cName, cDate, faNum(refund)])
  else notifyPattern(await phoneOf(b.userId), 'booking_cancelled', [who, cName, cDate])

  if (!opts.wasPaid) return
  if (!club || club.ownerId === b.userId) return
  const ownerPhone = club.ownerId ? await phoneOf(club.ownerId) : null
  const target = club.notifyPhone ?? ownerPhone
  /* مالک خودش لغو کرده ⟵ او می‌داند. ولی اگر «شماره‌ی اطلاع‌رسانی» دیگری
     (مدیرِ باشگاه) ثبت شده، آن آدم از لغوِ مالک خبر ندارد و باید بگیرد. */
  if (opts.by === 'owner' && (!club.notifyPhone || digitsOf(club.notifyPhone) === digitsOf(ownerPhone))) return
  const ownerName = club.ownerId ? await nameOf(club.ownerId) : ''
  /* «توسط {5}»: نامِ رزروکننده وقتی خودش لغو کرده؛ وقتی ادمین یا مالک
     لغو کرده نامِ رزروکننده غلط می‌بود. */
  const by = opts.by === 'admin' ? 'پشتیبانی سایت'
    : opts.by === 'owner' ? 'مالک باشگاه'
    : (who || 'رزروکننده')
  notifyPattern(target, 'booking_cancelled_for_owner',
    [ownerName, (await tableNameOf(b.tableId)) || 'یک میز', cName, cDate, faTimeRange(b.timeSlots), by])
}

/** تسویه به حساب باشگاه‌دار واریز شد.
 *  `settlementId`: دو «تکمیل»ِ هم‌زمانِ همان تسویه یک پیامک (تکمیلِ دوباره‌ی
 *  تسویه‌ی از قبل تکمیل‌شده را خودِ مسیرِ ادمین پیش از این کنار می‌گذارد). */
export async function notifySettlementPaid(clubId: string, amount: number, settlementId: string): Promise<void> {
  if (!firstNotice(`settlement_paid:${settlementId}`)) return
  const club = await clubOf(clubId)
  if (!club?.ownerId) return
  notifyPattern(await phoneOf(club.ownerId), 'settlement_paid', [await nameOf(club.ownerId), faNum(amount)])
}

/* ─────────────────────────────────────────────────────────────
   رویدادهای ماژول باشگاه — تأیید، رد، و مسابقات.

   تا امروز هیچ‌کدام اعلانی نداشتند: ادمین باشگاهی را رد می‌کرد و
   مالک هیچ‌وقت خبردار نمی‌شد؛ فقط اگر تصادفا به داشبوردش سر می‌زد
   وضعیت را می‌دید — آن‌هم بدون علت.
   ───────────────────────────────────────────────────────────── */

async function ownerPhoneOf(clubId: string): Promise<{ phone: string | null; name: string; owner: string }> {
  const c = await clubOf(clubId)
  if (!c) return { phone: null, name: 'باشگاه', owner: '' }
  /* نام مالک برای خطاب پیامک؛ شماره‌ی اعلان باشگاه اگر ثبت شده،
     وگرنه موبایل مالک. */
  const owner = c.ownerId ? await nameOf(c.ownerId) : ''
  if (c.notifyPhone) return { phone: c.notifyPhone, name: c.name, owner }
  const phone = c.ownerId ? await phoneOf(c.ownerId) : null
  return { phone, name: c.name, owner }
}

/** باشگاه تأیید و منتشر شد */
export async function notifyClubApproved(clubId: string): Promise<void> {
  const { phone, name, owner } = await ownerPhoneOf(clubId)
  if (!phone) return
  notifyPattern(phone, 'club_approved', [owner, name])
}

/** باشگاه رد شد — علت حتما گفته می‌شود، وگرنه مالک نمی‌داند چه را اصلاح کند */
export async function notifyClubRejected(clubId: string, reason: string): Promise<void> {
  const { phone, name, owner } = await ownerPhoneOf(clubId)
  if (!phone) return
  /* علت از فهرست بسته می‌آید — سرویس پیامک مقدارهای ممکن این
     متغیر را از قبل می‌خواهد. `rejectLabel` خالی و ناشناخته را هم
     به «موارد دیگر» می‌برد، پس جای علت هیچ‌وقت خالی نمی‌ماند. */
  notifyPattern(phone, 'club_rejected', [owner, name, rejectLabel(reason)])
}

/** مسابقه‌ی تازه‌ای در باشگاه ثبت شد — به مالک، به‌عنوان رسید ثبت */
export async function notifyTournamentCreated(clubId: string, title: string): Promise<void> {
  const { phone, name, owner } = await ownerPhoneOf(clubId)
  if (!phone) return
  /* رسید ثبت مسابقه الگوی جدا ندارد: مالک همان لحظه در داشبورد
     می‌بیندش، پس یک الگوی تأییدشده‌ی دیگر ارزشش را ندارد. */
  void title; void phone; void name
}

/** مسابقه لغو شد — به همه‌ی ثبت‌نام‌کننده‌های قطعی.
 *
 *  ⚠️ `userIds` را `bh_tournament_cancel` پیش از تغییرِ وضعیت‌ها جمع
 *  می‌کند. خواندنِ «ثبت‌نام‌های CONFIRMED» **بعد از** لغو هیچ ردیفی
 *  برنمی‌گرداند (همه REFUNDED یا CANCELLED شده‌اند) — یعنی بی‌صدا به
 *  هیچ‌کس خبر نمی‌رسید. خواندن از جدول فقط پشتیبانِ فراخوانِ قدیمی است. */
export async function notifyTournamentCancelled(tournamentId: string, userIds?: string[]): Promise<void> {
  const { data: t } = await sb().from('tournaments').select('title').eq('id', tournamentId).maybeSingle()
  const title = (t as { title?: string } | null)?.title ?? 'مسابقه'

  let ids = userIds
  if (!ids) {
    const { data: regs } = await sb().from('tournament_registrations')
      .select('user_id').eq('tournament_id', tournamentId).eq('status', 'CONFIRMED')
    ids = ((regs ?? []) as { user_id: string | null }[]).map(r => r.user_id).filter((x): x is string => !!x)
  }

  const unique = [...new Set(ids)]
  if (!unique.length) return

  /* ── «مبلغ پرداختی بازگردانده می‌شود» فقط برای کسی که آنلاین پرداخته ──
     متنِ ۱۲ به همه می‌رفت؛ برای مسابقه‌ی رایگان یا ثبت‌نامِ حضوری (پولِ نقد
     دستِ باشگاه است) آن جمله نادرست است. `bh_tournament_cancel` (۱۰۹) فقط
     ثبت‌نامِ پرداختِ آنلاین را همان لحظه REFUNDED می‌کند؛ بقیه متنِ ۱۲ب
     (`tournament_cancelled_no_refund`) می‌گیرند.

     دو حالت به متنِ ۱۲ برمی‌گردند، چون بی‌خبر ماندن از لغو (بازیکنی که
     سرِ مسابقه می‌رود) از یک جمله‌ی اضافه بدتر است: کدِ ۱۲ب هنوز در پنل
     ثبت نشده، یا خواندنِ «چه کسی پول پس می‌گیرد» شکست خورد. */
  let refunded: Set<string> | null = null
  const { data: paid, error } = await sb().from('tournament_registrations')
    .select('user_id').eq('tournament_id', tournamentId).in('user_id', unique)
    .eq('payment_status', 'REFUNDED')
    /* بازپرداختِ همین لغو — نه بازپرداختِ انصرافِ قدیمیِ همان کاربر */
    .gte('refunded_at', new Date(Date.now() - 15 * 60_000).toISOString())
  if (!error) {
    refunded = new Set(((paid ?? []) as { user_id: string | null }[])
      .map(r => r.user_id).filter((x): x is string => !!x))
  }
  const noRefundReady = (await registeredPatterns(['tournament_cancelled_no_refund'])).size > 0

  for (const uid of unique) {
    const phone = await phoneOf(uid)
    if (!phone) continue
    const key = refunded && !refunded.has(uid) && noRefundReady
      ? 'tournament_cancelled_no_refund' : 'tournament_cancelled'
    notifyPattern(phone, key, [await nameOf(uid), title])
  }
}

/** ثبت‌نام مسابقه قطعی شد */
export async function notifyTournamentRegistered(registrationId: string): Promise<void> {
  const { data: r } = await sb().from('tournament_registrations')
    .select('user_id,tournament_id').eq('id', registrationId).maybeSingle()
  const reg = r as { user_id?: string; tournament_id?: string } | null
  if (!reg?.user_id) return

  const { data: t } = await sb().from('tournaments')
    .select('title,starts_at').eq('id', reg.tournament_id!).maybeSingle()
  const tt = (t ?? {}) as { title?: string; starts_at?: string }

  const phone = await phoneOf(reg.user_id)
  if (!phone) return
  const when = tt.starts_at ? `\nتاریخ: ${faDate(tt.starts_at)}` : ''
  void when
  notifyPattern(phone, 'tournament_registered',
    [await nameOf(reg.user_id), tt.title ?? 'مسابقه', tt.starts_at ? faDate(tt.starts_at) : '—'])
}

/** خبر ثبت‌نام تازه برای برگزارکننده — «فلانی ثبت‌نام کرد، نفر ۵ از ۱۶»
 *
 *  ── چرا شمارنده در متن است ──
 *  خبر خالی «یک نفر ثبت‌نام کرد» باشگاه‌دار را مجبور می‌کند پنل را
 *  باز کند تا بفهمد چقدر مانده. با «نفر ۵ از ۱۶» همان پیامک به
 *  سؤال اصلی جواب می‌دهد و اگر مسابقه دارد پر می‌شود، خودش را
 *  نشان می‌دهد.
 *
 *  شمارش شامل ثبت‌نام حضوری هم هست — همان عددی که ظرفیت را
 *  می‌بندد، نه فقط آنلاین‌ها. */
export async function notifyOrganizerOfRegistration(registrationId: string): Promise<void> {
  const { data: r } = await sb().from('tournament_registrations')
    .select('tournament_id,player_name,user_id,source').eq('id', registrationId).maybeSingle()
  const reg = r as {
    tournament_id?: string; player_name?: string | null
    user_id?: string | null; source?: string
  } | null
  if (!reg?.tournament_id) return

  const { data: t } = await sb().from('tournaments')
    .select('title,club_id,max_players').eq('id', reg.tournament_id).maybeSingle()
  const tt = (t ?? {}) as { title?: string; club_id?: string; max_players?: number }
  if (!tt.club_id) return

  const club = await clubOf(tt.club_id)
  /* `notifyPhone` شماره‌ای است که باشگاه برای اطلاع‌رسانی داده؛ اگر
     نداشت، شماره‌ی خود مالک. */
  const phone = club?.notifyPhone
    ?? (club?.ownerId ? await phoneOf(club.ownerId) : null)
  if (!phone) return

  /* همان قاعده‌ی ظرفیت که تابع دیتابیس دارد: رزروشده = قطعی +
     در انتظار پرداخت. */
  const { count } = await sb().from('tournament_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('tournament_id', reg.tournament_id)
    .in('status', ['PENDING_PAYMENT', 'CONFIRMED'])

  const who = (reg.player_name ?? '').trim()
    || (reg.user_id ? await nameOf(reg.user_id) : '')
    || 'یک بازیکن'

  /* خطاب به مالک، دقیقا مثل `booking_for_owner`. اگر شماره‌ی
     اطلاع‌رسانی دست کس دیگری باشد باز هم نام مالک نوشته می‌شود —
     همان رفتاری که آن الگو دارد و تأیید شده است. */
  const ownerName = club?.ownerId ? await nameOf(club.ownerId) : ''

  notifyPattern(phone, 'tournament_reg_for_owner', [
    ownerName || 'مدیر باشگاه',
    who,
    tt.title ?? 'مسابقه',
    faNum(count ?? 0),
    faNum(tt.max_players ?? 0),
  ])
}

/** نوبت کسی که در لیست انتظار بود رسید */
export async function notifyWaitlistPromoted(registrationId: string, needsPayment: boolean): Promise<void> {
  /* ── مسابقه‌ی رایگان: ثبت‌نام همین حالا قطعی شد ──
     متنِ ۱۳ می‌گوید «برای قطعی‌شدن، هزینه را پرداخت کنید» و تا امروز برای
     جای رایگان هم می‌رفت — جمله‌ای غلط، و بازیکن دنبالِ پرداختی می‌گشت که
     وجود نداشت. رسیدِ ۱۱ («ثبت‌نام شما در … قطعی شد») دقیقاً همین است، و
     برگزارکننده هم مثلِ هر ثبت‌نامِ قطعیِ دیگر خبر می‌گیرد. جای پولی این
     دو را بعد از پرداخت، کالبکِ مسابقه می‌فرستد. */
  if (!needsPayment) {
    await notifyTournamentRegistered(registrationId)
    await notifyOrganizerOfRegistration(registrationId)
    return
  }

  const { data: r } = await sb().from('tournament_registrations')
    .select('user_id,tournament_id').eq('id', registrationId).maybeSingle()
  const reg = r as { user_id?: string; tournament_id?: string } | null
  if (!reg?.user_id) return

  const { data: t } = await sb().from('tournaments')
    .select('title').eq('id', reg.tournament_id!).maybeSingle()
  const title = (t as { title?: string } | null)?.title ?? 'مسابقه'

  const phone = await phoneOf(reg.user_id)
  if (!phone) return
  notifyPattern(phone, 'waitlist_promoted', [await nameOf(reg.user_id), title])
}
