export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { lockState, LOCKED_MESSAGE, LOCK_UNKNOWN_MESSAGE } from '@/lib/roles/revoke';
import { acceptDocRef } from '@/lib/roles/doc-ref';
import { SUPABASE_URL } from '@/lib/supabase-config';

/* درخواست نقش از سوی کاربر.

   ── چرا این مسیر تازه ساخته شد ──
   صفحه‌ی `/profile/role` — همان جایی که کاربر نقشش را انتخاب می‌کند —
   این مسیر را صدا می‌زد، ولی مسیر اصلا وجود نداشت. `apiFetch` هم
   خطای ۴۰۴ را پرتاب نمی‌کند، پس صفحه بی‌هیچ پیامی به مرحله‌ی «تمام شد»
   می‌رفت و کاربر باور می‌کرد درخواستش ثبت شده. در همان حال جدول
   `role_requests` صفر ردیف داشت و صفحه‌ی «مدیریت نقش‌ها»ی ادمین هم
   چیزی برای بررسی نداشت. یعنی کل چرخه‌ی نقش روی کاغذ بود.

   ── قاعده‌ها ──
   · نقش هرگز این‌جا اعمال نمی‌شود؛ فقط «درخواست» ثبت می‌شود. اعمالش
     کار ادمین است. وگرنه هر کسی می‌توانست خودش را باشگاه‌دار کند.
   · `admin` از فهرست بیرون است. ادمین‌شدن فقط از /admin/access.
   · درخواست باز تکراری برای یک نقش دوباره ساخته نمی‌شود. */

const REQUESTABLE = new Set([
  'user', 'player', 'coach', 'referee',
  'technician', 'seller', 'manufacturer', 'club_owner',
]);


/** نقش را به ستون‌های کاربر می‌دهد. `primaryRole` فقط وقتی جابه‌جا می‌شود که
 *  کاربر هنوز نقش معناداری ندارد (شرحِ پایین). شکستِ خواندن/نوشتن ⟵ false */
async function grantRoleColumns(userId: string, role: string): Promise<boolean> {
  const { data: u, error: readErr } = await sb().from('users')
    .select('"primaryRole","secondaryRoles"').eq('id', userId).maybeSingle();
  if (readErr || !u) { console.error('[roles/request] read roles', readErr?.message ?? 'no user'); return false; }
  const cur = u as { primaryRole?: string; secondaryRoles?: string[] };
  const has = cur.primaryRole === role || (cur.secondaryRoles ?? []).includes(role);
  if (has) return true;
  const roles = [...new Set([...(cur.secondaryRoles ?? []), role])].filter(Boolean);
  const promote = !cur.primaryRole || cur.primaryRole === 'user';
  const { error } = await sb().from('users').update({
    secondaryRoles: roles,
    ...(promote ? { primaryRole: role } : {}),
    updatedAt: new Date().toISOString(),
  }).eq('id', userId);
  if (error) { console.error('[roles/request] grant', error.message); return false; }
  return true;
}

export async function POST(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });

  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const role = String(b.role ?? '').trim();
  if (!REQUESTABLE.has(role)) {
    return NextResponse.json({ message: 'این نقش قابل درخواست نیست' }, { status: 400 });
  }

  /* «کاربر عادی» نقش نیست، حالت نداشتن نقش است و هر حسابی از لحظه‌ی ثبت‌نام
     همین حالت را دارد. پس نه ردیفی می‌خواهد و نه تأییدی؛ ردیفش فقط ۷۲ ساعت
     می‌ماند تا نگهبان پاکش کند. */
  if (role === 'user') return NextResponse.json({ ok: true });

  /* نقشی که مدیریت برداشته، تا بازگرداندن از سوی خودِ مدیریت انتخاب‌شدنی نیست
     (lib/roles/revoke) — وگرنه برداشتن با یک کلیک خنثی می‌شد */
  /* «نامعلوم» هم بسته است: این مسیر نقش *می‌دهد* (fail closed) */
  const lock = await lockState(actor.id, role);
  if (lock === 'locked') return NextResponse.json({ message: LOCKED_MESSAGE }, { status: 403 });
  if (lock === 'unknown') return NextResponse.json({ message: LOCK_UNKNOWN_MESSAGE }, { status: 503 });

  /* مدرک باید از مسیر آپلود خودمان آمده باشد. پذیرفتن هر URLای یعنی
     می‌شد نشانی دلخواه — حتی یک سایت بیرونی — را به‌عنوان مدرک ثبت
     کرد و ادمین رویش کلیک می‌کرد. */
  /* ⚠️ تا آذرِ ۱۴۰۵ مسیرِ خصوصی‌ای که خودِ آپلود برمی‌گرداند رد می‌شد و
     هر نقشِ مدرک‌دار با «نشانی مدرک معتبر نیست» شکست می‌خورد
     (lib/roles/doc-ref). ارجاعِ ناپذیرفته حالا فقط کنار می‌رود. */
  const docUrl = acceptDocRef(b.docUrl, actor.id, SUPABASE_URL);
  if (b.docUrl && !docUrl) console.warn('[roles/request] doc ref ignored for', actor.id);

  /* ردیف باز همین نقش ⇒ همان را برگردان، ردیف تکراری نساز */
  const { data: open } = await sb().from('role_requests')
    .select('id,role,status,doc_url').eq('user_id', actor.id).eq('role', role)
    .in('status', ['draft', 'pending']).maybeSingle();
  if (open) {
    /* مدرکی که تازه آپلود شده روی ردیفِ بی‌مدرک می‌نشیند — وگرنه بی‌صدا گم می‌شد */
    const o = open as { id: string; doc_url: string | null };
    if (docUrl && !o.doc_url) {
      const { error: docErr } = await sb().from('role_requests')
        .update({ doc_url: docUrl }).eq('id', o.id).is('doc_url', null);
      if (docErr) console.error('[roles/request] attach doc:', docErr.message);
      else o.doc_url = docUrl;
    }
    /* ⚠️ تا آذرِ ۱۴۰۵ این شاخه فقط ردیفِ باز را برمی‌گرداند و نقش را به ستون‌ها
       نمی‌داد. اگر نقش از ستون افتاده بود ولی درخواستِ بازِ قدیمی مانده بود
       (پیش‌نویس/در انتظار)، صفحه «نقش‌های شما فعال شد» نشان می‌داد و بعد از
       همگام‌سازی نقش دوباره غیب می‌شد: کاربر هرگز نمی‌توانست دوباره مربی شود.
       قفلِ مدیریت بالاتر بررسی شده، پس دادنِ دوباره‌ی نقش این‌جا امن است. */
    const ok = await grantRoleColumns(actor.id, role);
    if (!ok) return NextResponse.json({ message: 'ثبت نقش انجام نشد' }, { status: 500 });
    return NextResponse.json({ ok: true, duplicate: true, request: open });
  }

  /* ── وضعیت draft ──
     انتخاب نقش خودش کاری نمی‌خواهد و روی میز ادمین نمی‌نشیند. کاربر
     نقش را می‌گیرد و می‌تواند شروع کند — باشگاه‌دار باشگاهش را بسازد.
     تا وقتی پروفایلش را تکمیل نکرده، عملا کاربر عادی است.

     ردیف وقتی `pending` می‌شود که پروفایل تکمیل و «ثبت نهایی» شود
     (مسیر `/api/roles/submit`). تا آن موقع نگهبان ۷۲ ساعت مراقبش
     است: نقش رهاشده پس گرفته می‌شود و کاربر می‌تواند دوباره انتخابش
     کند. */
  const requestedAt = new Date().toISOString();
  let { data, error } = await sb().from('role_requests').insert({
    user_id: actor.id, role, status: 'draft',
    doc_url: docUrl, requested_at: requestedAt,
  }).select().single();

  /* ── قیدِ قدیمیِ UNIQUE (user_id, role) ──
     جدولِ پروداکشن هنوز برای هر نقشِ هر کاربر فقط یک ردیف در کلِ عمر می‌پذیرد
     (مهاجرتِ ۱۲۱ آن را به «فقط درخواستِ باز» تبدیل می‌کند). تا آن اجرا نشده،
     کسی که یک‌بار نقشی را گرفته و از دست داده بود با «duplicate key» پاسخِ ۵۰۰
     می‌گرفت و دیگر هرگز نمی‌توانست همان نقش را انتخاب کند (مربیِ پاک‌شده، آذرِ
     ۱۴۰۵). ردیفِ بسته‌ی قبلی همین‌جا دوباره به پیش‌نویس برمی‌گردد. قفلِ
     مدیریت بالاتر رد شده، پس ردیفِ «برداشته‌ی مدیریت» به این‌جا نمی‌رسد. */
  if (error?.code === '23505') {
    const reopened = await sb().from('role_requests').update({
      status: 'draft', doc_url: docUrl, requested_at: requestedAt,
      submitted_at: null, reviewed_at: null, reviewed_by: null, rejection_note: null,
    }).eq('user_id', actor.id).eq('role', role).in('status', ['approved', 'rejected'])
      .select().maybeSingle();
    data = reopened.data;
    error = reopened.error ?? (reopened.data ? null : error);
  }

  if (error) {
    console.error('[roles/request]', error.message);
    return NextResponse.json({ message: 'ثبت درخواست انجام نشد' }, { status: 500 });
  }

  /* ── نقش همین‌جا داده می‌شود ──
     تا کاربر بتواند شروع کند: باشگاه‌دار باشگاهش را بسازد، فروشنده
     فروشگاهش را. این امن است چون هر چیزی که می‌سازد **صف تأیید
     خودش** را دارد — باشگاه با `isActive=false` متولد می‌شود و تا
     تأیید ادمین روی سایت نمی‌آید.

     `primaryRole` فقط وقتی جابه‌جا می‌شود که کاربر هنوز نقش معناداری
     ندارد؛ وگرنه انتخاب «داور» برای یک باشگاه‌دار، باشگاهش را از
     دستش درمی‌آورد. */
  /* دوباره، درست پیش از دادنِ نقش: برداشتنِ مدیریت در فاصله‌ی همین درخواست
     نباید با همین درخواست خنثی شود */
  if (await lockState(actor.id, role) !== 'free') {
    return NextResponse.json({ message: LOCKED_MESSAGE }, { status: 403 });
  }
  if (!(await grantRoleColumns(actor.id, role))) {
    return NextResponse.json({ message: 'ثبت نقش انجام نشد' }, { status: 500 });
  }
  /* پروفایلِ پنهان‌شده با «ثبت نهایی» (/api/roles/submit) به صفِ بررسی برمی‌گردد، نه
     همین‌جا: پیش‌نویسِ رهاشده را نگهبانِ ۷۲ساعته پس می‌گیرد و پروفایل نباید برای
     کسی که دیگر نقش ندارد در صف بماند */

  void audit({
    actorId: actor.id, actorRole: actor.role, action: 'ROLE_SELECTED',
    entityType: 'role_request', entityId: String((data as { id: string }).id),
    newValue: { role, hasDoc: !!docUrl }, ip: clientIp(req) ?? undefined,
  });

  return NextResponse.json({ ok: true, request: data }, { status: 201 });
}
