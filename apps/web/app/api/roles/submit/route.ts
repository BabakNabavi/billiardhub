export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { sb, actorFromRequest, audit, clientIp } from '@/lib/finance/db';
import { requeueAfterRegrant } from '@/lib/roles/revoke';
import { publishesWithoutReview } from '@/lib/profiles/server';
import { acceptDocRef } from '@/lib/roles/doc-ref';
import { SUPABASE_URL } from '@/lib/supabase-config';

/* ═══════════════════════════════════════════════════════════════
   «ثبت نهایی» — پروفایل تکمیل شد، حالا برود روی میز ادمین.
   ───────────────────────────────────────────────────────────────
   تا امروز درخواست نقش همان لحظه‌ی *انتخاب* روی میز ادمین می‌نشست:
   خالی، بی‌مدرک، بی‌پروفایل. ادمین چیزی برای تأیید یا رد کردن نداشت.

   حالا انتخاب فقط ردیف `draft` می‌سازد و نقش را می‌دهد؛ این مسیر
   وقتی صدا زده می‌شود که کاربر پروفایلش را کامل کرده و «ثبت نهایی»
   را زده. آن‌وقت ردیف `pending` می‌شود و ادمین می‌بیندش.

   ⚠️ آذرِ ۱۴۰۵ (خواستِ مالک): این «میزِ ادمین» فقط برای بازیکن مانده. نقش‌هایی که
   پروفایلشان بی‌بررسی منتشر می‌شود (publishesWithoutReview) همین‌جا خودکار «تأییدشده»
   ثبت می‌شوند؛ تنها انتظار برای آن‌ها تیک آبی است (/admin/verified).

   ── مدرک ──
   اجباری نیست. نبودنش یعنی «تأیید بدون تیک آبی»، نه «رد». معیار
   تیک برای هر نقش فرق دارد و در پنل ادمین دیده می‌شود.
   ═══════════════════════════════════════════════════════════════ */

export async function POST(req: NextRequest) {
  const actor = actorFromRequest(req);
  if (!actor) return NextResponse.json({ message: 'ابتدا وارد شوید' }, { status: 401 });

  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const role = String(b.role ?? '').trim();
  if (!role) return NextResponse.json({ message: 'نقش مشخص نیست' }, { status: 400 });

  /* مدرک باید از مسیر آپلود خودمان آمده باشد. پذیرفتن هر URLای یعنی
     می‌شد نشانی دلخواه — حتی یک سایت بیرونی — را به‌عنوان مدرک ثبت
     کرد و ادمین رویش کلیک می‌کرد. */
  /* ⚠️ پنلِ مربی مدرک را data:URL می‌فرستد و این مسیر تا آذرِ ۱۴۰۵ برایش
     ۴۰۰ می‌داد — بی‌صدا، چون فراخوانی fire-and-forget است — پس درخواستِ
     نقش در draft می‌ماند. ارجاعِ ناپذیرفته حالا فقط کنار می‌رود؛ مدرکِ
     واقعی در خودِ پروفایل (license_url) است. (lib/roles/doc-ref) */
  const docUrl = acceptDocRef(b.docUrl, actor.id, SUPABASE_URL);

  const { data: row } = await sb().from('role_requests')
    .select('id,status,doc_url').eq('user_id', actor.id).eq('role', role)
    .in('status', ['draft', 'pending']).maybeSingle();

  if (!row) {
    return NextResponse.json(
      { message: 'ابتدا این نقش را انتخاب کنید' }, { status: 404 },
    );
  }
  const r = row as { id: string; status: string; doc_url: string | null };

  if (r.status === 'pending') {
    /* از قبل روی میز ادمین است. اگر مدرک تازه‌ای آمده جایگزین می‌شود
       — کاربری که یادش رفته بود مدرک بگذارد نباید مجبور شود از نو
       شروع کند. */
    if (docUrl && docUrl !== r.doc_url) {
      await sb().from('role_requests').update({ doc_url: docUrl }).eq('id', r.id);
    }
    /* درخواستی که پیش از این قاعده در صف مانده، با ذخیره‌ی بعدیِ صاحبش از صف بیرون می‌آید */
    if (publishesWithoutReview(role)) {
      const { error: aErr } = await sb().from('role_requests')
        .update({ status: 'approved', reviewed_at: new Date().toISOString() })
        .eq('id', r.id).eq('status', 'pending');
      if (aErr) console.error('[roles/submit] auto-approve', aErr.message);
      else void audit({
        actorId: actor.id, actorRole: actor.role, action: 'ROLE_AUTO_APPROVED',
        entityType: 'role_request', entityId: r.id, newValue: { role, from: 'pending' }, ip: clientIp(req) ?? undefined,
      });
    }
    return NextResponse.json({ ok: true, already: true });
  }

  /* ── بی‌صف (آذرِ ۱۴۰۵، خواستِ مالک) ──
     «هیچ پروفایلی منتظرِ تأییدِ ادمین نماند؛ فقط تیک آبی». نقشی که پروفایلش همان لحظه منتشر
     می‌شود (همه جز بازیکن) روی میزِ «درخواست‌های نقش» نمی‌نشیند — با مدرک یا بی‌مدرک —
     و درخواستش خودکار «تأییدشده» ثبت می‌شود. صفِ واقعیِ تیک آبی /admin/verified است که
     مدرک را از خودِ پروفایل (license_url) می‌خواند، نه از این ردیف. بازیکن همچنان `pending`. */
  const autoApprove = publishesWithoutReview(role);
  const now = new Date().toISOString();
  const { data, error } = await sb().from('role_requests').update({
    status: autoApprove ? 'approved' : 'pending',
    submitted_at: now,
    ...(autoApprove ? { reviewed_at: now } : {}),
    ...(docUrl ? { doc_url: docUrl } : {}),
  }).eq('id', r.id).select().single();

  if (error) {
    console.error('[roles/submit]', error.message);
    return NextResponse.json({ message: 'ثبت نهایی انجام نشد' }, { status: 500 });
  }

  /* کسی که نقش را خودش حذف کرده بود و حالا با «ثبت نهایی» برگشته: پروفایلی که همان
     حذف پنهانش کرد دوباره به صفِ بررسی می‌رود (پروفایلِ ردشده برای محتوا نه) */
  await requeueAfterRegrant(actor.id, role);

  void audit({
    actorId: actor.id, actorRole: actor.role, action: autoApprove ? 'ROLE_AUTO_APPROVED' : 'ROLE_SUBMITTED',
    entityType: 'role_request', entityId: r.id,
    newValue: { role, hasDoc: !!(docUrl ?? r.doc_url), autoApproved: autoApprove }, ip: clientIp(req) ?? undefined,
  });

  return NextResponse.json({ ok: true, request: data });
}
