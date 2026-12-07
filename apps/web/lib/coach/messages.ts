/* ─────────────────────────────────────────────────────────────
   گفت‌وگوی درخواستِ کلاس (آذرِ ۱۴۰۵، فازِ ۲-۷) — منطقِ خالص.

   هر درخواست یک رشته پیامِ کوتاه بینِ همان شاگرد و صاحبِ پروفایلِ مربی دارد
   (مهاجرتِ ۱۲۰). سقف‌ها و «بسته» بودن در خودِ دیتابیس هم هست (BH431–BH433)؛
   این‌جا همان‌ها برای فرم و پیامِ خطا.
   ───────────────────────────────────────────────────────────── */

export const CHAT_MAX = 1000

export type ChatRole = 'coach' | 'student'

export interface ChatMessage { id: string; sender: ChatRole; body: string; createdAt: string }

/** فقط درخواستِ باز پیامِ تازه می‌گیرد؛ بسته و لغوشده فقط خواندنی‌اند */
export const chatOpen = (status: string) => status === 'new' || status === 'contacted'

/* نویسه‌های کنترلی بیرون (همان پاک‌سازیِ پیامِ درخواست)، بیش از دو خطِ خالیِ پشتِ‌سرِ‌هم یکی */
export const cleanChatBody = (s: string) =>
  /* eslint-disable-next-line no-control-regex -- عمدی: نویسه‌های کنترلی از متنِ آزاد پاک شوند */
  s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n').trim()

/** پیامِ نخوانده برای این طرف؟ — آخرین پیام از طرفِ دیگر و پس از آخرین دیدنِ این طرف */
export function chatUnread(
  role: ChatRole,
  r: { last_msg_at?: string | null; last_msg_by?: string | null; coach_seen_at?: string | null; student_seen_at?: string | null },
): boolean {
  if (!r.last_msg_at || !r.last_msg_by || r.last_msg_by === role) return false
  const seen = role === 'coach' ? r.coach_seen_at : r.student_seen_at
  return !seen || Date.parse(r.last_msg_at) > Date.parse(seen)
}

export const CHAT_CLOSED_MSG = 'این درخواست بسته شده و پیام تازه نمی‌گیرد'

/** خطای تریگرِ مهاجرتِ ۱۲۰ ⟵ وضعیت و پیامِ کاربر؛ ناشناخته ⟵ null.
    `closed` فقط برای «درخواست بسته شد» — فرم را می‌بندد؛ سقفِ پیام (هم ۴۰۹) نه. */
export function chatInsertError(code: string | undefined): { status: number; message: string; closed?: true } | null {
  switch (code) {
    case 'BH431': return { status: 429, message: 'در یک ساعت گذشته پیام‌های زیادی فرستادید؛ کمی بعد دوباره بنویسید' }
    case 'BH432': return { status: 409, message: 'سقف پیام‌های این درخواست پر شده است؛ برای ادامه تماس بگیرید' }
    case 'BH433': return { status: 409, message: CHAT_CLOSED_MSG, closed: true }
    default: return null
  }
}

/* PostgREST: PGRST205 جدول، 42P01 رابطه، 42703/PGRST204 ستون */
const MISSING_CODES = new Set(['PGRST205', '42P01', '42703', 'PGRST204'])

/** جدول یا ستون‌های مهاجرتِ ۱۲۰ هنوز نیستند؟ — کدِ «نبودن» *و* نامِ همین جدول یا
    ستون‌ها. فقط نام کافی نیست: پس از مهاجرت خطای واقعی (42501 «دسترسی»، 23503، …)
    هم نامِ جدول را دارد و گفت‌وگو را بی‌صدا پنهان می‌کرد. */
export const chatMissing = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && MISSING_CODES.has(e.code ?? '') && /coach_request_messages|last_msg_|_seen_at/.test(e.message ?? '')
