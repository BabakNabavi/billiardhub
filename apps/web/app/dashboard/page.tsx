'use client';

import { useEffect, useState, useRef } from 'react';
import PageLoader from '@/components/ui/PageLoader';
import { buttonClasses } from '@/components/ui/button-classes';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '../../store/auth.store';
import api from '../../lib/api';
import { apiFetch } from '../../lib/http';
import { fetchNotifs, markNotifsRead, type Notif as SocialNotif } from '../../lib/social';
import { findRefereeByOwner } from '../../lib/referee-store';
import {
  Calendar, Trophy, Bell,
  Award, Clock, MapPin,
  CheckCircle, Circle, ArrowLeft, Users,
  ShoppingBag, Plus, Shield, ShieldCheck,
  ClipboardList,
} from 'lucide-react';
import ScrollReveal from '../../components/ScrollReveal/ScrollReveal';
import AuthGuard from '../../components/AuthGuard';
import MyBookings from '../../components/booking/MyBookings';
import { MyCoachRequestsCard } from '../../components/coach/MyCoachRequestsCard';



/* سیستم تبلیغات هنوز رونمایی نشده — جزئیات کنار خود کارت پایین‌تر */
const ADS_LAUNCHED = false;

/* ══ types ══ */
interface MyReg {
  id: string; tournamentId: string; tournamentName: string;
  status: 'pending' | 'approved' | 'rejected'; registeredAt: string;
  /* قاعده‌ی لغو در دیتابیس است؛ این فقط جوابش است (مهاجرت ۰۷۴) */
  cancel?: { can: boolean; reason?: string; hoursLeft?: number };
}

/* اعلان‌های نمونه حذف شدند: چهار اعلان ساختگی («رزرو شما در باشگاه
   سنچوری تأیید شد»، «مدال ۵۰ مسابقه را دریافت کردید») به هر کاربری
   نشان داده می‌شد، حتی کاربر تازه‌ای که هیچ رزروی نداشت. */

/* «۲ دقیقه پیش» از زمان واقعی */
function timeAgo(at: number): string {
  const s = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (s < 60) return 'همین حالا';
  const m = Math.floor(s / 60);
  if (m < 60) return `${toFa(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'دیروز' : `${toFa(d)} روز پیش`;
}


function toFa(v: string | number) {
  return String(v).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(d)));
}

/* ── radial progress ── */
function Ring({ value, size = 64, stroke = 5, color = '#C7A66A', label }: { value: number; size?: number; stroke?: number; color?: string; label?: boolean; }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c - (value / 100) * c}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 5px ${color}80)`, transition: 'stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)' }} />
      </svg>
      {label && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', textAlign: 'center' }}>
          <div style={{ fontSize: '14px', fontWeight: 900, color, lineHeight: 1 }}>{toFa(value)}٪</div>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { user, _hydrated, authChecked } = useAuthStore();
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [greeting, setGreeting] = useState('');
  const [myRegs, setMyRegs] = useState<MyReg[]>([]);
  /* ثبت‌نامی که کاربر می‌خواهد لغو کند — تا تأیید در دیالوگ */
  const [cancelReg, setCancelReg] = useState<MyReg | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelMsg, setCancelMsg] = useState('');
  const [myClub, setMyClub] = useState<{ id: string; name: string; city: string } | null>(null);
  const [clubLoading, setClubLoading] = useState(false);
  const [hasCoachProfile, setHasCoachProfile] = useState(false);
  const [hasRefereeProfile, setHasRefereeProfile] = useState(false);
  const rafRef = useRef<number>(0);

  /* اعلان‌های واقعی کاربر */
  const [notifications, setNotifications] = useState<SocialNotif[]>([]);
  const unread = notifications.filter(n => !n.read).length;

  useEffect(() => {
    const key = user?.id ?? user?.phone;
    if (!key) return;
    void (async () => setNotifications(await fetchNotifs(key)))();
  }, [user?.id, user?.phone]);

  /* بازکردن پنل یعنی خوانده شدند */
  useEffect(() => {
    const key = user?.id ?? user?.phone;
    if (!notifOpen || !key || unread === 0) return;
    void markNotifsRead(key);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }, [notifOpen]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ── کارت «مسابقه‌ی پیش‌رو» حذف شد ──
     مسابقه‌ی واقعی نشان می‌داد، ولی *هر* مسابقه‌ای — نه مسابقه‌ای که
     این کاربر در آن ثبت‌نام کرده. روی داشبورد شخصی، یک تبلیغ عمومی
     بود که جای کارت‌های خود کاربر را می‌گرفت. مسابقات خودش همین
     بالاتر در «ثبت‌نام‌های من» می‌آیند و فهرست کامل در `/tournaments`
     است. */

  /* ── درصد واقعی تکمیل پروفایل ──
     هر مورد فیلدی است که واقعا در حساب وجود دارد و کاربر می‌تواند
     پرش کند؛ نه ادعایی که راهی برای انجامش نباشد. */
  const profileSteps = [
    { label: 'نام و نام خانوادگی', done: !!(user?.firstName && user?.lastName) },
    { label: 'شماره‌ی موبایل تأییدشده', done: !!user?.verified },
    { label: 'تصویر پروفایل', done: !!user?.avatar },
    { label: 'شهر', done: !!user?.city },
    { label: 'درباره‌ی من', done: !!user?.bio },
  ];
  const profilePct = Math.round((profileSteps.filter(s => s.done).length / profileSteps.length) * 100);

  const doCancel = async () => {
    if (!cancelReg) return;
    setCancelBusy(true);
    try {
      const r = await apiFetch(
        `/api/tournaments/${cancelReg.tournamentId}/register?registrationId=${cancelReg.id}`,
        { method: 'DELETE' });
      const j = await r.json().catch(() => ({})) as { message?: string };
      if (!r.ok) { setCancelMsg(j.message ?? 'لغو انجام نشد'); return; }
      setCancelReg(null);
      setCancelMsg(j.message ?? 'ثبت‌نام لغو شد');
      setMyRegs(prev => prev.filter(x => x.id !== cancelReg.id));
      window.setTimeout(() => setCancelMsg(''), 6000);
    } catch { setCancelMsg('ارتباط با سرور برقرار نشد'); }
    finally { setCancelBusy(false); }
  };

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? 'صبح بخیر' : h < 18 ? 'عصر بخیر' : 'شب بخیر');
  }, []);

  /* ثبت‌نام‌های من از سرور خوانده می‌شود، نه از localStorage.

     نسخه‌ی قبلی همه‌ی کلیدهای `tournament-regs-*` مرورگر را می‌خواند و
     با شماره‌ی تلفن فیلتر می‌کرد. یعنی روی دستگاه دیگر هیچ ثبت‌نامی
     دیده نمی‌شد، و وضعیت پرداخت هم هرچه آخرین‌بار محلی ذخیره شده بود
     می‌ماند — نه آنچه واقعا روی سرور است. */
  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const r = await apiFetch('/api/tournaments/my', { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json() as { registrations?: Array<{
          id: string; tournamentId: string; tournamentTitle: string;
          status: string; createdAt: string;
          cancel?: { can: boolean; reason?: string; hoursLeft?: number };
        }> };
        setMyRegs((j.registrations ?? []).map(x => ({
          id: x.id,
          tournamentId: x.tournamentId,
          tournamentName: x.tournamentTitle,
          /* واژگان سرور به همانی که این صفحه می‌شناسد */
          status: x.status === 'CONFIRMED' ? 'approved'
            : x.status === 'PENDING_PAYMENT' ? 'pending'
            : 'rejected',
          registeredAt: x.createdAt,
          cancel: x.cancel,
        })));
      } catch { /* آفلاین ⇒ فهرست خالی می‌ماند، نه داده‌ی کهنه */ }
    })();
  }, [user]);

  useEffect(() => {
    if (user?.primaryRole === 'admin') { router.replace('/admin'); }
  }, [user, router]);

  useEffect(() => {
    if (!user) return;
    const roles = [user.primaryRole, ...(user.secondaryRoles ?? [])];
    if (!roles.includes('club_owner')) return;
    setClubLoading(true);
    api.get('/clubs/my-clubs')
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.data ?? []);
        setMyClub(list.length > 0 ? list[0] : null);
      })
      .catch(() => setMyClub(null))
      .finally(() => setClubLoading(false));
  }, [user]);

  /* از سرور، نه localStorage (آذرِ ۱۴۰۵): نمونه‌ی اولیه‌ی coach-store فقط روی همان
     مرورگری که پروفایل ساخته بود درست می‌گفت؛ روی گوشیِ تازه مربیِ پروفایل‌دار
     «ساخت پروفایل» می‌دید. فقط برای حسابِ مربی — بقیه این درخواست را نمی‌زنند. */
  const coachRole = !!user && [user.primaryRole, ...(user.secondaryRoles ?? [])].includes('coach');
  useEffect(() => {
    if (!coachRole) { setHasCoachProfile(false); return; }
    let alive = true;
    void (async () => {
      try {
        const r = await apiFetch('/api/coach/me', { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json() as { hasProfile?: boolean };
        if (alive) setHasCoachProfile(j.hasProfile === true);
      } catch (e) {
        /* برچسب «ساخت پروفایل» می‌ماند؛ لینک همان پنل است و چیزی خراب نمی‌شود */
        console.error('[dashboard] coach profile check', e);
      }
    })();
    return () => { alive = false; };
  }, [coachRole, user?.id]);

  useEffect(() => {
    if (!user) { setHasRefereeProfile(false); return; }
    setHasRefereeProfile(!!findRefereeByOwner(user));
  }, [user?.id, user?.phone]);

  useEffect(() => {
    const fn = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => setScrollY(window.scrollY));
    };
    window.addEventListener('scroll', fn, { passive: true });
    return () => { window.removeEventListener('scroll', fn); cancelAnimationFrame(rafRef.current); };
  }, []);

  /* ── چرا این‌جا هم صفحه‌ی سفید می‌شد ──
     `if (!user) return null` یعنی صفحه هیچ‌چیز رندر نمی‌کند. تا وقتی
     استور از localStorage پر بود مشکلی نداشت؛ ولی وقتی ذخیره‌گاه پاک
     شده و کوکی زنده است — یا صرفا تا رسیدن جواب سرور — کاربر یک
     صفحه‌ی کاملا خالی می‌دید.

     صفحه‌ی خالی برای کاربر یعنی «خراب است»، نه «صبر کن». */
  if (!_hydrated || !authChecked) return <PageLoader />;
  /* ⚠️ هر دو پیش‌تر `return null` بودند — یعنی صفحه‌ی کاملاً سفید: برای ادمینِ
     پلتفرم تا رسیدنِ /admin، و برای نشستِ ناهماهنگ تا ابد (گزارشِ مالک از دکمه‌ی
     «پروفایل»ِ بیلیارد مدیا). حالا لودر، تا انتقال به /admin یا /login انجام شود. */
  /* ⚠️ انتقالِ خودکار به /login نه: authChecked روی خطای شبکه یا ۵۰۳ِ تمدید هم
     true می‌شود و آن «بیرون» نیست. پس پیامِ روشن با «تلاش دوباره» و «ورود». */
  if (!user) return (
    <div dir="rtl" style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' }}>
      <p style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>اطلاعات حساب بارگذاری نشد</p>
      <p style={{ fontSize: 13, color: 'rgba(28,27,23,0.62)', margin: 0 }}>اتصال را بررسی کنید و دوباره تلاش کنید، یا دوباره وارد شوید</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button type="button" onClick={() => window.location.reload()} className={buttonClasses({ variant: 'secondary' })}>تلاش دوباره</button>
        <a href="/login?next=%2Fdashboard" className={buttonClasses()}>ورود</a>
      </div>
    </div>
  );
  if (user.primaryRole === 'admin') return <PageLoader />;
  const isBasicUser = user.primaryRole === 'user' && (user.secondaryRoles ?? []).length === 0;
  const userRoles = [user.primaryRole, ...(user.secondaryRoles ?? [])];
  const isClubOwner = userRoles.includes('club_owner');
  const isPlayer    = userRoles.includes('player');
  const isCoach     = userRoles.includes('coach');
  const isReferee   = userRoles.includes('referee');
  const isSeller    = userRoles.includes('seller');
  const isTechnician = userRoles.includes('technician');
  const isManufacturer = userRoles.includes('manufacturer');

  /* ── تعریف کارت‌های نقش ──
     یک ردیف برای هر نقش. کارت‌ها از همین ساخته می‌شوند، پس هیچ‌کدام
     نمی‌تواند اندازه یا ساختار متفاوتی پیدا کند. نقش تازه یعنی یک
     ردیف تازه این‌جا — نه یک کارت دست‌نویس دیگر. */
  interface RoleCardDef {
    href: string; icon: string; title: string; action: string;
    rgb: string; cta: string; dashed?: boolean;
    badge?: { text: string; style: React.CSSProperties };
  }
  const BADGE_OK: React.CSSProperties = { background: 'rgba(48,197,90,0.12)', color: '#166534', border: '1px solid rgba(48,197,90,0.25)' };
  const BADGE_TODO: React.CSSProperties = { background: 'rgba(245,158,11,0.10)', color: '#92600A', border: '1px solid rgba(245,158,11,0.25)' };

  const roleCards: RoleCardDef[] = [];
  if (isClubOwner && !clubLoading) {
    roleCards.push(myClub
      ? { href: '/dashboard/club', icon: '🏢', title: 'مدیریت باشگاه', action: 'ورود به پنل', rgb: '199,166,106', cta: '#A07840', badge: { text: 'فعال', style: BADGE_OK } }
      : { href: '/clubs/new', icon: '🏢', title: 'ایجاد باشگاه', action: 'ثبت باشگاه', rgb: '199,166,106', cta: '#A07840', dashed: true, badge: { text: 'ثبت نشده', style: BADGE_TODO } });
  }
  if (isPlayer)       roleCards.push({ href: '/dashboard/player', icon: '🎱', title: 'پروفایل بازیکن', action: 'تکمیل پروفایل', rgb: '6,182,212', cta: '#0891b2' });
  if (isCoach)        roleCards.push({ href: '/dashboard/coach', icon: '👨‍🏫', title: 'پروفایل مربی', action: hasCoachProfile ? 'ویرایش پروفایل' : 'ساخت پروفایل', rgb: '167,139,250', cta: '#7c3aed' });
  if (isReferee)      roleCards.push({ href: '/referees/dashboard', icon: '🧑‍⚖️', title: 'پروفایل داور', action: hasRefereeProfile ? 'ویرایش پروفایل' : 'ساخت پروفایل', rgb: '8,145,178', cta: '#0891b2' });
  if (isSeller)       roleCards.push({ href: '/dashboard/seller', icon: '🏪', title: 'پنل فروشگاه', action: 'تنظیمات فروشگاه', rgb: '249,115,22', cta: '#ea580c' });
  if (isTechnician)   roleCards.push({ href: '/dashboard/technician', icon: '🔧', title: 'پنل خدمات فنی', action: 'تکمیل پروفایل', rgb: '6,182,212', cta: '#0891b2' });
  if (isManufacturer) roleCards.push({ href: '/dashboard/manufacturer', icon: '🏭', title: 'پنل تولیدکننده', action: 'تکمیل پروفایل', rgb: '160,120,64', cta: '#A07840' });
  /* «افزودن نقش» هم دقیقا همان کارت است، نه یک استثنا */
  /* «حذف» هم در عنوان: مالک دکمه‌ی حذفِ نقش را پیدا نمی‌کرد (آذرِ ۱۴۰۵) */
  roleCards.push({ href: '/profile/role', icon: '➕', title: 'افزودن یا حذف نقش', action: 'مدیریت نقش‌ها', rgb: '28,28,26', cta: '#111111', dashed: true });

  return (
    <AuthGuard>
    
    <>
      <style>{`
        @keyframes fadeUp   { from{opacity:0;transform:translateY(16px);}to{opacity:1;transform:translateY(0);} }
        @keyframes pulse    { 0%,100%{opacity:1;}50%{opacity:0.4;} }
        .role-card:hover { transform: translateY(-2px); box-shadow: 0 8px 22px rgba(28,27,23,0.09); }
        @keyframes slideIn  { from{opacity:0;transform:translateX(12px);}to{opacity:1;transform:translateX(0);} }
        @keyframes glow     { 0%,100%{box-shadow:0 0 8px rgba(199,166,106,0.25);}50%{box-shadow:0 0 20px rgba(199,166,106,0.45);} }

        .dash-card {
          background: #FFFFFF;
          border: 1px solid rgba(0,0,0,0.07);
          border-radius: 20px;
          padding: 22px;
          position: relative;
          overflow: hidden;
          transition: all 0.35s cubic-bezier(0.22,1,0.36,1);
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        .dash-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 12px 36px rgba(0,0,0,0.10);
          border-color: rgba(0,0,0,0.10);
        }
        .card-label {
          font-size: 12px; font-weight: 800;
          /* letter-spacing روی فارسی حروف را از هم جدا می‌کند — صفر شد */
          letter-spacing: 0;
          color: rgba(0,0,0,0.45); margin-bottom: 14px;
          display: flex; align-items: center; gap: 8px;
        }
        .quick-action {
          display: flex; flex-direction: column; align-items: center; gap: 10px;
          padding: 18px 12px;
          background: #FFFFFF;
          border: 1px solid rgba(0,0,0,0.07);
          border-radius: 16px;
          cursor: pointer;
          transition: all 0.28s cubic-bezier(0.22,1,0.36,1);
          text-decoration: none;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
        }
        .quick-action:hover {
          transform: translateY(-4px);
          box-shadow: 0 12px 36px rgba(0,0,0,0.10);
          border-color: rgba(199,166,106,0.30);
        }

        /* .booking-row به globals.css رفت: همین کامپوننت در /booking هم
           رندر می‌شود و آن‌جا این استایل وجود نداشت. */

        .match-pill {
          display: flex; align-items: center; gap: 12px;
          padding: 12px 14px;
          background: #F7F7F5;
          border: 1px solid rgba(0,0,0,0.06);
          border-radius: 12px;
          transition: all 0.2s;
        }
        .match-pill:hover { background: #F3F2EF; }

        .notif-panel {
          position: fixed; top: 70px; left: clamp(12px,4vw,40px);
          width: min(360px, calc(100vw - 24px));
          background: #FFFFFF;
          border: 1px solid rgba(0,0,0,0.10);
          border-radius: 20px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.16), 0 4px 16px rgba(0,0,0,0.08);
          backdrop-filter: blur(20px);
          z-index: 500;
          animation: slideIn 0.25s cubic-bezier(0.22,1,0.36,1) both;
          overflow: hidden;
        }

        .stat-card {
          padding: 20px;
          background: #FFFFFF;
          border: 1px solid rgba(0,0,0,0.07);
          border-radius: 18px;
          transition: all 0.35s cubic-bezier(0.22,1,0.36,1);
          position: relative; overflow: hidden;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        .stat-card:hover {
          transform: translateY(-5px);
          box-shadow: 0 16px 48px rgba(0,0,0,0.10);
          border-color: rgba(0,0,0,0.10);
        }

        @media(max-width:900px) {
          .dash-grid    { grid-template-columns: 1fr !important; }
          /* ستون 1fr کوچک‌تر از min-content بچه‌ها نمی‌شود و همین باعث
             می‌شد کارت‌ها در صفحه‌های باریک از کادر بزنند بیرون */
          .dash-grid > * { min-width: 0 !important; }
          .stats-row    { grid-template-columns: repeat(2,1fr) !important; }
          .actions-row  { grid-template-columns: repeat(3,1fr) !important; }
        }
        /* موبایل — حس اپ: دسترسی سریع مثل تب‌بار، ۴تایی و فشرده */
        @media(max-width:640px) {
          .actions-row { grid-template-columns: repeat(4,1fr) !important; gap: 7px !important; }
          .quick-action { padding: 10px 2px !important; gap: 6px !important; border-radius: 13px !important; }
          .quick-action > div { width: 36px !important; height: 36px !important; border-radius: 11px !important; }
          .quick-action > div svg { width: 17px !important; height: 17px !important; }
          .quick-action span { font-size: 10.5px !important; }
        }
        @media(max-width:480px) {
          .stats-row    { grid-template-columns: repeat(2,1fr) !important; }
        }
      `}</style>

      <div style={{ minHeight: '100vh', background: '#F7F7F5', paddingBottom: '80px' }}>

        {/* ══════════ DASHBOARD HEADER ══════════ */}
        <div style={{ background: 'rgba(247,247,245,0.97)', borderBottom: '1px solid rgba(0,0,0,0.07)', padding: '0 clamp(16px,4vw,40px)', position: 'sticky', top: 'var(--nav-offset)', zIndex: 90, backdropFilter: 'blur(24px)' }}>
          <div style={{ maxWidth: '1280px', margin: '0 auto', height: '56px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>

            {/* Left — greeting */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg,#C7A66A,#A07840)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '17px', fontWeight: 900, color: '#fff', flexShrink: 0, boxShadow: '0 4px 12px rgba(199,166,106,0.30)' }}>
                {user.firstName?.[0] ?? 'U'}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', color: 'rgba(0,0,0,0.40)', marginBottom: '1px' }}>{greeting}،</div>
                <div style={{ fontSize: '17px', fontWeight: 800, color: '#111111', letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.firstName} {user.lastName}</div>
              </div>
            </div>

            {/* Right — actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              {/* Notifications */}
              <div style={{ position: 'relative' }}>
                <button onClick={() => setNotifOpen(p => !p)} style={{ position: 'relative', width: '38px', height: '38px', borderRadius: '10px', background: notifOpen ? 'rgba(199,166,106,0.10)' : 'rgba(0,0,0,0.04)', border: `1px solid ${notifOpen ? 'rgba(199,166,106,0.30)' : 'rgba(0,0,0,0.08)'}`, cursor: 'pointer', color: notifOpen ? '#C7A66A' : 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                  <Bell size={16} />
                  {unread > 0 && <span style={{ position: 'absolute', top: '6px', right: '6px', width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', border: '1.5px solid #F7F7F5', boxShadow: '0 0 6px #ef4444', animation: 'pulse 2s infinite' }} />}
                </button>

                {/* Notification panel */}
                {notifOpen && (
                  <div className="notif-panel">
                    <div style={{ padding: '16px 18px 12px', borderBottom: '1px solid rgba(0,0,0,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#111111' }}>اعلان‌ها</div>
                      {unread > 0 && <span style={{ fontSize: '12px', color: '#ef4444', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '20px', padding: '2px 9px', fontWeight: 700 }}>{toFa(unread)} جدید</span>}
                    </div>
                    <div style={{ maxHeight: '320px', overflowY: 'auto', padding: '8px' }}>
                      {notifications.length === 0 ? (
                        <div style={{ padding: '34px 16px', textAlign: 'center', fontSize: '14px', color: 'rgba(0,0,0,0.35)' }}>
                          اعلانی ندارید
                        </div>
                      ) : notifications.map(n => (
                        <div key={n.id} style={{ display: 'flex', gap: '12px', padding: '12px', borderRadius: '12px', background: n.read ? 'transparent' : 'rgba(199,166,106,0.06)', marginBottom: '4px', transition: 'background 0.2s' }}>
                          <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: 'rgba(199,166,106,0.10)', border: '1px solid rgba(199,166,106,0.20)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Bell size={14} style={{ color: '#C7A66A' }} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '14px', color: n.read ? 'rgba(0,0,0,0.45)' : '#111111', fontWeight: n.read ? 400 : 600, lineHeight: 1.5, marginBottom: '3px' }}>
                              <b>{n.fromName}</b> {n.text}
                            </div>
                            <div style={{ fontSize: '12px', color: 'rgba(0,0,0,0.30)' }}>{timeAgo(n.at)}</div>
                          </div>
                          {!n.read && <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#C7A66A', flexShrink: 0, marginTop: '6px', boxShadow: '0 0 6px rgba(199,166,106,0.60)' }} />}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* دکمه‌ی چرخ‌دنده حذف شد — با «ویرایش پروفایل» منوی پروفایل تکراری بود و مقصدش هم ۴۰۴ می‌داد */}
            </div>
          </div>
        </div>

        {/* ══════════ MAIN CONTENT ══════════ */}
        <div style={{ maxWidth: '1280px', margin: '0 auto', padding: 'clamp(24px,4vw,40px) clamp(16px,3vw,32px)' }}>

          {/* ── افزودن نقش — اختیاری ──
              هشدارِ زرد بود و می‌گفت «برای دسترسی کامل» نقش تعیین کنید، در حالی که
              حسابِ عادی از لحظه‌ی ثبت‌نام کامل و فعال است و تأییدی نمی‌خواهد. */}
          {isBasicUser && (
            <div style={{ marginBottom: '28px', padding: '28px 24px', background: 'rgba(199,166,106,0.06)', border: '1px solid rgba(199,166,106,0.22)', borderRadius: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px', textAlign: 'center', animation: 'fadeUp 0.5s ease both' }}>
              <ShieldCheck size={32} color="var(--gold-text)" />
              <div>
                <div style={{ fontSize: '17px', fontWeight: 700, color: '#111111', marginBottom: '8px' }}>
                  نقش تخصصی دارید؟
                </div>
                <div style={{ fontSize: '15px', color: 'rgba(0,0,0,0.42)', lineHeight: 1.7 }}>
                  اگر باشگاه‌دار، بازیکن یا مربی هستید، می‌توانید نقش خود را اضافه کنید
                </div>
              </div>
              <Link href="/profile/role" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '11px 28px', background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.34)', borderRadius: '10px', color: 'var(--gold-text)', fontSize: '16px', fontWeight: 700, textDecoration: 'none' }}>
                افزودن نقش ←
              </Link>
            </div>
          )}

          {/* ── Role Action Cards ── */}
          {!isBasicUser && (
            <div style={{ marginBottom: '28px', animation: 'fadeUp 0.5s ease both 0.1s', animationFillMode: 'both' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: 'rgba(0,0,0,0.45)', marginBottom: '12px' }}>
                نقش‌های شما
              </div>
              {/* ── کارت‌های نقش ──
                  تا امروز نه کارت دست‌نویس تقریبا یکسان بودند: هر
                  کدام رنگ و ساختار و طول متن خودش را داشت، پس در یک
                  ردیف هم‌اندازه نمی‌شدند. حالا همه از یک تعریف ساخته
                  می‌شوند، پس هم‌اندازه بودنشان تضمینی است نه اتفاقی.

                  توضیح داخل کارت‌ها هم برداشته شد: کارت فقط باید
                  بگوید کجا می‌رود؛ توضیح نقش جای خودش را دارد. */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                {roleCards.map(c => (
                  <Link key={c.href + c.title} href={c.href} style={{ textDecoration: 'none' }}>
                    <div className="role-card" style={{
                      height: '100%', display: 'flex', flexDirection: 'column',
                      padding: '12px 13px', borderRadius: '14px', cursor: 'pointer',
                      background: c.dashed
                        ? `rgba(${c.rgb},0.05)`
                        : `linear-gradient(135deg, rgba(${c.rgb},0.10), rgba(${c.rgb},0.03))`,
                      border: `1.5px ${c.dashed ? 'dashed' : 'solid'} rgba(${c.rgb},${c.dashed ? 0.34 : 0.26})`,
                      transition: 'all 0.28s cubic-bezier(0.22,1,0.36,1)',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, marginBottom: '9px' }}>
                        <span style={{ width: '32px', height: '32px', borderRadius: '10px', background: `rgba(${c.rgb},0.11)`, border: `1px ${c.dashed ? 'dashed' : 'solid'} rgba(${c.rgb},0.26)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', flexShrink: 0 }}>{c.icon}</span>
                        {c.badge && (
                          <span style={{ fontSize: '9.5px', fontWeight: 700, borderRadius: '20px', padding: '3px 8px', whiteSpace: 'nowrap', ...c.badge.style }}>{c.badge.text}</span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 800, color: '#1A1A18', lineHeight: 1.5 }}>{c.title}</div>
                      <div style={{ marginTop: 'auto', paddingTop: 8, display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12.5px', color: c.cta, fontWeight: 700 }}>
                        {c.action} <span style={{ fontSize: '15px' }}>←</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* ── Main Grid ── */}
          <div className="dash-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '24px', alignItems: 'start' }}>

            {/* ── LEFT COLUMN ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

              {/* Quick Actions */}
              <ScrollReveal>
                <div className="dash-card">
                  <div className="card-label">                    دسترسی سریع
                  </div>
                  <div className="actions-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '10px' }}>
                    {[
                      { href: '/clubs', icon: <MapPin size={20} />, label: 'باشگاه‌ها', color: '#C7A66A' },
                      { href: '/shop', icon: <ShoppingBag size={20} />, label: 'بیلیارد بازار', color: '#a78bfa' },
                      { href: '/sellers', icon: <Users size={20} />, label: 'فروشگاه‌ها', color: '#06b6d4' },
                      { href: '/coaches', icon: <Trophy size={20} />, label: 'مربیان', color: '#f59e0b' },
                    ].map((a, i) => (
                      <Link key={i} href={a.href} className="quick-action">
                        <div style={{ width: '34px', height: '34px', borderRadius: '11px', background: `${a.color}12`, border: `1px solid ${a.color}22`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: a.color }}>
                          {a.icon}
                        </div>
                        <span style={{ fontSize: '13px', color: 'rgba(0,0,0,0.50)', fontWeight: 600, textAlign: 'center', lineHeight: 1.3 }}>{a.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </ScrollReveal>

              {/* درخواست‌های کلاسِ شاگرد از مربی‌ها — فقط اگر دست‌کم یکی فرستاده */}
              <MyCoachRequestsCard userId={user.id} />

              {/* Registration Status */}
              {myRegs.length > 0 && (
                <ScrollReveal>
                  <div className="dash-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                      <div className="card-label" style={{ margin: 0 }}>
                        وضعیت ثبت‌نام مسابقات
                      </div>
                      <ClipboardList size={14} style={{ color: '#f59e0b', opacity: 0.7 }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {myRegs.map(reg => {
                        const statusCfg = {
                          /* تنها منبعش PENDING_PAYMENT است: کسی منتظرِ ادمین نیست، پرداخت مانده */
                          pending:  { label: 'در انتظار پرداخت', color: '#f59e0b', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.22)' },
                          approved: { label: 'تأیید شده',      color: '#30C55A', bg: 'rgba(48,197,90,0.08)',  border: 'rgba(48,197,90,0.22)'  },
                          rejected: { label: 'رد شده',         color: '#ef4444', bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.22)'  },
                        }[reg.status];
                        return (
                          <div key={reg.id} className="booking-row">
                            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: statusCfg.bg, border: `1px solid ${statusCfg.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '17px', flexShrink: 0 }}>🏆</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: '15px', fontWeight: 700, color: '#111111', marginBottom: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{reg.tournamentName}</div>
                              <div style={{ fontSize: '12px', color: 'rgba(0,0,0,0.38)' }}>{reg.registeredAt}</div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                              <span style={{ fontSize: '12px', color: statusCfg.color, background: statusCfg.bg, border: `1px solid ${statusCfg.border}`, borderRadius: '20px', padding: '4px 12px', fontWeight: 700 }}>
                                {statusCfg.label}
                              </span>
                              {/* ── انصراف ──
                                  تا امروز راهی نبود و بازیکن باید به باشگاه
                                  زنگ می‌زد. مهلت و قاعده‌اش را سرور تعیین
                                  می‌کند؛ اگر گذشته باشد دکمه اصلا نمی‌آید
                                  تا کسی روی چیزی که کار نمی‌کند نزند. */}
                              {reg.cancel?.can && (
                                <button type="button" onClick={() => setCancelReg(reg)}
                                  style={{
                                    fontSize: 11.5, fontWeight: 700, borderRadius: 20,
                                    padding: '4px 11px', cursor: 'pointer', fontFamily: 'inherit',
                                    border: '1px solid rgba(239,68,68,0.26)',
                                    background: 'rgba(239,68,68,0.06)', color: '#dc2626',
                                  }}>انصراف</button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </ScrollReveal>
              )}

              {/* Upcoming Bookings */}
              <ScrollReveal>
                <div className="dash-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                    <div className="card-label" style={{ margin: 0 }}>
                      رزروهای شما
                    </div>
                    <Link href="/booking" style={{ fontSize: '14px', color: '#C7A66A', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px', opacity: 0.7, transition: 'opacity 0.2s' }}>
                      همه <ArrowLeft size={12} />
                    </Link>
                  </div>

                  <MyBookings />


                  {/* Add booking CTA */}
                  <Link href="/clubs" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '14px', padding: '12px', background: 'rgba(199,166,106,0.06)', border: '1px dashed rgba(199,166,106,0.20)', borderRadius: '12px', color: '#A07840', fontSize: '15px', fontWeight: 600, textDecoration: 'none', transition: 'all 0.2s' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(199,166,106,0.12)'; (e.currentTarget as HTMLElement).style.color = '#A07840'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(199,166,106,0.06)'; (e.currentTarget as HTMLElement).style.color = '#A07840'; }}>
                    <Plus size={14} /> رزرو جدید
                  </Link>
                </div>
              </ScrollReveal>

            </div>

            {/* ── RIGHT COLUMN ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', position: 'sticky', top: '130px' }}>

              {/* «بسته‌ی آگهی من» و «بسته‌ی استوری من» برداشته شدند.
                  آن‌ها رابط سیستم قدیمی سهمیه‌ای بودند که در فازهای ۲ تا ۶
                  جایش را به معماری Placement/Campaign داد؛ سهمیه هم اکنون
                  خاموش است (ads_quota_enabled=false). نگه‌داشتنشان یعنی نشان
                  دادن بسته‌ای که کاربر نه خریده و نه می‌تواند بخرد. */}
              {/* ── «تبلیغات» تا زمان رونمایی سیستم تبلیغات پنهان است ──
                  جایگاه‌ها ساخته شده‌اند ولی هنوز فروش نمی‌روند؛ کارتی
                  که به پنل خالی می‌رساند فقط سؤال می‌سازد. برای
                  برگرداندنش کافی است این ثابت `true` شود. */}
              {ADS_LAUNCHED && (
              <ScrollReveal>
                <div className="dash-card">
                  <div className="card-label">                    تبلیغات
                  </div>
                  <p style={{ fontSize: '14px', color: 'rgba(0,0,0,0.45)', lineHeight: 2, margin: '0 0 14px' }}>
                    جایگاه‌های تبلیغاتی سایت، کمپین‌های فعال و گزارش نمایش و کلیک
                  </p>
                  <Link href="/advertise/dashboard" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', background: 'rgba(199,166,106,0.10)', border: '1px solid rgba(199,166,106,0.28)', borderRadius: '12px', color: '#A07840', fontSize: '15px', fontWeight: 700, textDecoration: 'none' }}>
                    پنل تبلیغات من
                  </Link>
                </div>
              </ScrollReveal>
              )}

              {/* کارت «آگهی‌های من» برداشته شد — همان لینک در منوی
                  پروفایل نوار بالا برای همه‌ی نقش‌ها هست
                  (`components/Navbar.tsx`)، پس این کارت فقط تکرارش بود. */}

              {/* ── تکمیل پروفایل ──
                  تا امروز این کارت تماما ساختگی بود: عدد ۷۲٪ هاردکد
                  شده بود و فهرستش پنج مورد ثابت داشت که سه‌تایشان
                  همیشه «انجام‌شده» بودند. دو مورد آخر — «ویدیوی
                  هایلایت» و «تأیید فدراسیون» — اصلا در سایت وجود
                  ندارند: نه فیلدی برایشان هست، نه صفحه‌ای، نه
                  فرآیندی. یعنی به هر کاربری گفته می‌شد کاری ناتمام
                  دارد که هیچ راهی برای تمام‌کردنش نبود.

                  حالا هر پنج مورد فیلد واقعی همین حساب‌اند و درصد
                  از روی خودشان شمرده می‌شود. */}
              <ScrollReveal>
                <div className="dash-card">
                  <div className="card-label">                    تکمیل پروفایل
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '9px' }}>
                    <Ring value={profilePct} size={52} stroke={5} color="#C7A66A" label />
                    <div>
                      <div style={{ fontSize: '17px', fontWeight: 800, color: '#111111', marginBottom: '4px' }}>{profilePct.toLocaleString('fa-IR')}٪ تکمیل شده</div>
                      <div style={{ fontSize: '14px', color: 'rgba(0,0,0,0.42)', lineHeight: 1.5 }}>
                        {profilePct === 100 ? 'پروفایل شما کامل است' : 'پروفایل کامل‌تر، اعتماد بیشتر'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {profileSteps.map((r, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: r.done ? '#111111' : 'rgba(0,0,0,0.40)' }}>
                        {r.done
                          ? <CheckCircle size={14} style={{ color: '#C7A66A', flexShrink: 0 }} />
                          : <Circle size={14} style={{ color: 'rgba(0,0,0,0.25)', flexShrink: 0 }} />
                        }
                        {r.label}
                      </div>
                    ))}
                  </div>
                  <Link href="/profile" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginTop: '14px', padding: '10px', background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.2)', borderRadius: '12px', color: '#06b6d4', fontSize: '14px', fontWeight: 600, textDecoration: 'none' }}>
                    تکمیل پروفایل ←
                  </Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!cancelReg}
        title="انصراف از مسابقه"
        body={<>ثبت‌نام شما در <b style={{ color: '#1A1A18' }}>{cancelReg?.tournamentName}</b> لغو
          می‌شود و مبلغ پرداختی طی روزهای آینده بازگردانده می‌شود، جای شما به نفر بعدی
          صف انتظار داده می‌شود</>}
        confirmLabel="بله، انصراف می‌دهم"
        busy={cancelBusy}
        onConfirm={() => void doCancel()}
        onCancel={() => setCancelReg(null)}
      />

      {cancelMsg && (
        <div role="status" style={{
          position: 'fixed', insetInlineStart: '50%', bottom: `calc(22px + env(safe-area-inset-bottom))`, zIndex: 10000,
          transform: 'translateX(50%)', maxWidth: 'min(92vw,430px)',
          padding: '12px 16px', borderRadius: 14,
          background: '#14311F', color: '#EAF6EE',
          fontSize: 13, fontWeight: 700, lineHeight: 1.9,
          boxShadow: '0 14px 40px rgba(0,0,0,0.30)',
        }}>{cancelMsg}</div>
      )}
    </>

    </AuthGuard>
  );
}