'use client';

/* ─────────────────────────────────────────────────────────────
   ProfileAdmin — قالب مشترک صفحات مدیریت پروفایل‌ها در پنل
   سوپرادمین (بازیکنان/تولیدکنندگان/متخصصان فنی). گارد hydration-safe،
   لیست ریسپانسیو، تأیید/تعلیق، مشاهده و حذف.
   ───────────────────────────────────────────────────────────── */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminHeader } from '../../components/admin/AdminHeader';
import Link from 'next/link';
import { useAuthStore } from '../../store/auth.store';
import { Eye, Trash2, ShieldCheck, ShieldOff, Inbox, FileSearch } from 'lucide-react';
import ReviewDetails from '../../components/admin/ReviewDetails';
import VerifiedBadge from '../../components/VerifiedBadge';

const GOLD_D = '#8F6531';
const TEXT   = '#1C1B17';
const SEC    = '#5B564B';
const MUT    = '#6F6A5C';
const LINE   = '#E7E2D6';

export interface AdminRow {
  slug: string;
  title: string;
  subtitle: string;
  status: 'approved' | 'pending' | 'rejected';
  href: string;
  /* شناسه‌ی ردیف `profiles` — برای نشان‌دادن جزئیات پیش از تصمیم.
     اختیاری است تا صفحه‌هایی که هنوز آن را نمی‌دهند نشکنند؛ بدونش
     فقط دکمه‌ی «جزئیات» دیده نمی‌شود. */
  profileId?: string;
  /* تیک آبی. جدا از `status` است: «منتشر شده» یعنی در سایت دیده
     می‌شود، «تیک‌دار» یعنی مدرکش تأیید شده. */
  verified?: boolean;
}

/* هر سه کنش می‌توانند هیچ برنگردانند (رفتار قدیمی) یا نتیجه بدهند */
type ActionResult = void | { ok: boolean; message?: string };

export default function ProfileAdmin({
  title, desc, panelHint, load, toggle, remove, setVerified,
}: {
  title: string;
  en: string;
  desc: string;
  panelHint: string;         // توضیح حالت خالی — پروفایل‌ها از کدام پنل ساخته می‌شوند
  /* از فاز ۹ این سه می‌توانند Promise برگردانند: منبع داده از
     localStorage به دیتابیس منتقل شد و خواندن/نوشتن شبکه‌ای است. */
  load: () => AdminRow[] | Promise<AdminRow[]>;
  /* نتیجه اختیاری است تا صفحه‌های قدیمی نشکنند؛ اگر برگردد و
     ok:false باشد، پیام سرور به‌جای «انجام شد» نشان داده می‌شود. */
  toggle: (slug: string) => ActionResult | Promise<ActionResult>;
  remove: (slug: string) => ActionResult | Promise<ActionResult>;
  /* نبودنش یعنی این صفحه کار تیک را انجام نمی‌دهد و دکمه‌اش هم
     نباید دیده شود. */
  setVerified?: (slug: string, next: boolean) => ActionResult | Promise<ActionResult>;
}) {
  /* ── چرا دکمه‌ها متن دارند ──
     ⚠️ هر چهار دکمه فقط آیکون بودند: سپر، سپر خط‌خورده، چشم، سطل
     زباله. حتی ادمین همین سایت نمی‌دانست کدام «انتشار» است و کدام
     «تیک آبی» — و اشتباهش برگشت‌پذیر نبود. متن کنار آیکون می‌آید. */
  const actBtn = (extra: React.CSSProperties = {}): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 6,
    minHeight: 44, padding: '0 12px', borderRadius: 10,
    border: `1px solid ${LINE}`, background: '#FAFAF7', cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap',
    textDecoration: 'none', ...extra,
  });
  const router = useRouter();
  const { user, _hydrated, authChecked } = useAuthStore();
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [loadErr, setLoadErr] = useState('');
  const [tab, setTab] = useState<'all' | AdminRow['status']>('all');
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState('');
  const [toastBad, setToastBad] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const refresh = async () => {
    /* خطا ≠ خالی: ردیف‌های قبلی می‌مانند و پیام + «تلاش دوباره» دیده می‌شود */
    try { setRows(await load()); setLoadErr(''); }
    catch (e) { setLoadErr(e instanceof Error && e.message ? e.message : 'خواندن فهرست انجام نشد'); }
  };

  useEffect(() => { void refresh().finally(() => setReady(true)); }, []);

  useEffect(() => {
    if (_hydrated && authChecked && (!user || user.primaryRole !== 'admin')) router.push('/');
  }, [_hydrated, authChecked, user, router]);

  if (!_hydrated || !ready) return null;
  if (!user || user.primaryRole !== 'admin') return null;

  const flash = (m: string, bad = false) => { setToast(m); setToastBad(bad); setTimeout(() => setToast(''), bad ? 4500 : 2200); };

  /* ── چرا نتیجه سنجیده می‌شود ──
     ⚠️ پیش‌تر هر کنش بی‌قیدوشرط «انجام شد» می‌گفت. اگر سرور ۴۰۳
     می‌داد (مثلا ادمین کلید «تیک آبی» را نداشت) پیام موفقیت
     می‌آمد و هیچ‌چیز عوض نشده بود. «می‌زنم ولی کار نمی‌کند» همین بود. */
  const run = async (action: () => ActionResult | Promise<ActionResult>, okMsg: string) => {
    const res = await action();
    await refresh();
    if (res && res.ok === false) flash(res.message ?? 'انجام نشد', true); else flash(okMsg);
  };

  return (
    <main className="adm-page">
      <AdminHeader title={title} description={desc} />
        {toast && (
          <div role="status" style={{ marginBottom: 12, background: toastBad ? 'rgba(178,59,46,0.08)' : 'rgba(14,122,56,0.08)', border: `1px solid ${toastBad ? 'rgba(178,59,46,0.25)' : 'rgba(14,122,56,0.25)'}`, color: toastBad ? '#B23B2E' : '#0E7A38', borderRadius: 12, padding: '10px 14px', fontSize: 12.5, fontWeight: 700 }}>
            {toast}
          </div>
        )}

        {loadErr && (
          <div role="alert" style={{ marginBottom: 12, background: 'rgba(178,59,46,0.08)', border: '1px solid rgba(178,59,46,0.25)', color: '#B23B2E', borderRadius: 12, padding: '10px 14px', fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span>فهرست خوانده نشد: {loadErr}</span>
            <button type="button" onClick={() => void refresh()} style={actBtn({ color: '#B23B2E' })}>تلاش دوباره</button>
          </div>
        )}

        {/* تب‌ها: در انتظار اول و با شمارش، تا پروفایلِ تازه گم نشود */}
        {rows.length > 0 && (
          <div role="group" aria-label="فیلتر وضعیت" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {([['all', 'همه'], ['pending', 'در انتظار بررسی'], ['approved', 'منتشرشده'], ['rejected', 'ردشده یا معلق']] as const).map(([k, label]) => {
              const n = k === 'all' ? rows.length : rows.filter(r => r.status === k).length;
              const on = tab === k;
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => setTab(k)}
                  style={actBtn({ border: `1px solid ${on ? 'rgba(199,166,106,0.5)' : LINE}`, background: on ? 'rgba(199,166,106,0.14)' : '#FAFAF7', color: on ? GOLD_D : SEC })}>
                  {label} ({n.toLocaleString('fa-IR')})
                </button>
              );
            })}
          </div>
        )}

        {rows.length > 0 && tab !== 'all' && !rows.some(r => r.status === tab) && (
          <p style={{ textAlign: 'center', fontSize: 12.5, color: MUT, padding: '24px 0' }}>موردی در این وضعیت نیست</p>
        )}

        {/* لیست */}
        {rows.length === 0 && loadErr ? null : rows.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '56px 20px', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 18 }}>
            <Inbox size={34} style={{ color: MUT, opacity: 0.5, marginBottom: 10 }} />
            <p style={{ fontSize: 14.5, fontWeight: 800, margin: '0 0 6px' }}>هنوز پروفایلی ثبت نشده</p>
            <p style={{ fontSize: 12.5, color: MUT, margin: 0, lineHeight: 1.9 }}>{panelHint}</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[...rows]
              .filter(r => tab === 'all' || r.status === tab)
              .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))
              .map(r => (
              <div key={r.slug} style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 16px' }}>
                <span style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 900, color: '#fff', background: 'linear-gradient(135deg,#C7A66A,#8A6020)' }}>
                  {r.title.slice(0, 1)}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.title}{r.verified && <VerifiedBadge title="تیک آبی دارد" />}
                  </div>
                  <div style={{ fontSize: 11.5, color: MUT, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.subtitle}</div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '4px 12px', flexShrink: 0,
                  color: r.status === 'approved' ? '#0E7A38' : r.status === 'pending' ? '#8F6531' : '#B23B2E',
                  background: r.status === 'approved' ? 'rgba(14,122,56,0.08)' : r.status === 'pending' ? 'rgba(199,166,106,0.16)' : 'rgba(178,59,46,0.08)',
                  border: `1px solid ${r.status === 'approved' ? 'rgba(14,122,56,0.25)' : r.status === 'pending' ? 'rgba(199,166,106,0.45)' : 'rgba(178,59,46,0.25)'}` }}>
                  {r.status === 'approved' ? 'منتشر شده' : r.status === 'pending' ? 'در انتظار بررسی' : 'معلق'}
                </span>
                {/* دکمه‌ها می‌شکنند: پیش‌تر flexShrink:0 بی wrap بود و روی ۳۶۰ پیکسل «تعلیق» و
                    «مشاهده صفحه» تا ۲۰۰ پیکسل بیرون از صفحه می‌رفتند (ممیزیِ ui-audit) */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flex: '0 1 auto', minWidth: 0, marginInlineStart: 'auto' }}>
                  {/* ── جزئیات ──
                      تا امروز این فهرست فقط یک نام و سه دکمه بود.
                      تصمیم‌گرفتن درباره‌ی چیزی که دیده نمی‌شود تأیید
                      نیست. */}
                  {r.profileId ? (
                    <button onClick={() => setOpen(open === r.slug ? null : r.slug)}
                      title="جزئیات کامل"
                      style={{
                        height: 34, padding: '0 12px', borderRadius: 10,
                        border: `1px solid ${open === r.slug ? 'rgba(199,166,106,0.4)' : LINE}`,
                        background: open === r.slug ? 'rgba(199,166,106,0.12)' : '#FAFAF7',
                        color: open === r.slug ? GOLD_D : SEC, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 5,
                        fontSize: 12, fontWeight: 800, fontFamily: 'inherit',
                      }}>
                      <FileSearch size={14} />{open === r.slug ? 'بستن' : 'جزئیات'}
                    </button>
                  ) : null}
                  {/* ── تیک آبی ──
                      تا امروز این سه صفحه (بازیکن، متخصص، تولیدکننده)
                      هیچ راهی برای دادن تیک نداشتند؛ API از قبل
                      `verified` را می‌پذیرفت ولی هیچ دکمه‌ای صدایش
                      نمی‌زد. صف کامل هر هفت نقش در /admin/verified است. */}
                  {setVerified && (
                    <button onClick={() => {
                      const next = !r.verified;
                      void run(() => setVerified(r.slug, next), next ? 'تیک آبی داده شد' : 'تیک آبی برداشته شد');
                    }}
                      title={r.verified ? 'برداشتن تیک آبی' : 'اعطای تیک آبی'}
                      aria-label={`${r.verified ? 'برداشتن تیک آبی از' : 'اعطای تیک آبی به'} ${r.title}`}
                      style={actBtn({
                        border: `1px solid ${r.verified ? 'rgba(178,59,46,0.24)' : 'rgba(0,149,246,0.30)'}`,
                        background: r.verified ? 'rgba(178,59,46,0.06)' : 'rgba(0,149,246,0.10)',
                        color: r.verified ? '#B23B2E' : '#0095F6',
                      })}>
                      {r.verified
                        ? <ShieldOff size={14} />
                        : <VerifiedBadge title="" style={{ marginInlineStart: 0 }} />}
                      {r.verified ? 'برداشتن تیک آبی' : 'اعطای تیک آبی'}
                    </button>
                  )}
                  <button onClick={() => void run(() => toggle(r.slug), r.status === 'approved' ? 'پروفایل معلق شد' : 'پروفایل منتشر شد')}
                    style={actBtn({ color: r.status === 'approved' ? '#B23B2E' : '#0E7A38' })}>
                    {r.status === 'approved' ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
                    {r.status === 'approved' ? 'تعلیق انتشار' : 'تأیید و انتشار'}
                  </button>
                  <Link href={r.href} style={actBtn({ color: SEC })}>
                    <Eye size={14} />مشاهده صفحه
                  </Link>
                  {r.status !== 'rejected' && (
                    <button onClick={() => void run(() => remove(r.slug), r.status === 'pending' ? 'پروفایل رد شد' : 'پروفایل معلق شد')}
                      style={actBtn({ color: '#B23B2E' })}>
                      <Trash2 size={14} />{r.status === 'pending' ? 'رد' : 'تعلیق'}
                    </button>
                  )}
                </div>
              </div>

              {open === r.slug && r.profileId ? (
                <div style={{ borderTop: `1px solid ${LINE}`, padding: '14px 16px', background: '#FAFAF7' }}>
                  <ReviewDetails type="profile" id={r.profileId} />
                </div>
              ) : null}
              </div>
            ))}
          </div>
        )}
      </main>
  );
}
