'use client';

/* ─────────────────────────────────────────────────────────────
   پنل سوپرادمین — هاب مدیریت کل پلتفرم (بازسازی ۱۴۰۵).
   گروه‌بندی بر اساس دامنه‌های واقعی سایت، بدون آیتم‌های
   تکراری (پنل باشگاه‌دار حذف شد — آن پنل مالک است نه ادمین)
   و با جای‌گذاری بخش‌های آینده به‌صورت «به‌زودی».
   ───────────────────────────────────────────────────────────── */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '../../store/auth.store';
import { apiFetch } from '../../lib/http';
import {
  Users, ShoppingBag, Trophy, Newspaper, Crown, UserCheck,
  CheckCircle, TrendingUp, Building2, Star, Megaphone, Scale, Store,
  Clapperboard, Factory, Wrench, ShieldCheck, Wallet,
  CalendarDays, Flag, Package, LifeBuoy, UserPlus, Tag, MessageSquare, Percent,
  BadgeCheck, AlertTriangle, ScrollText, Gavel, Briefcase
} from 'lucide-react';

const GOLD   = '#C7A66A';
const GOLD_D = '#8F6531';
const TEXT   = '#1C1B17';
const SEC    = '#5B564B';
const MUT    = '#6F6A5C';
const LINE   = '#E7E2D6';

interface AdminItem {
  title: string;
  desc: string;
  icon: React.ReactNode;
  link?: string;          // بدون لینک ⇒ به‌زودی
}

/* ── نشان صف روی هر کارت ──
   کاربر گزارش می‌داد و ادمین فقط وقتی خبردار می‌شد که خودش سر
   صفحه‌ی گزارش‌ها می‌رفت. با ده مورد قابل تحمل بود؛ با صد مورد
   یعنی درخواست‌ها بی‌پاسخ می‌مانند.

   هر کارتی که پشتش صفی هست، کلید آن صف را دارد و اگر عددش صفر
   نباشد یک نشان قرمز می‌گیرد. کلیدها همان‌هایی‌اند که
   /api/admin/stats برمی‌گرداند. */
const QUEUE_OF: Record<string, string> = {
  '/admin/reports':       'openReports',
  '/admin/support':       'openTickets',
  '/admin/clubs':         'pendingClubs',
  '/admin/products':      'pendingProducts',
  /* ── چرا 'روی /admin/roles' و نه /admin/verifications ──
     شمارنده‌ی 'pendingRoles' ردیف‌های 'role_requests' با وضعیت
     pending را می‌شمرد، ولی '/admin/verifications' اصلا آن جدول را
     نمی‌خواند — از '/api/admin/users' احراز هویت کاربران را نشان
     می‌دهد. یعنی ادمین نشان «۱ مورد در انتظار» می‌دید، کلیک می‌کرد و
     به صفی می‌رسید که تب «در انتظار»اش خالی بود.

     صف واقعی درخواست نقش '/admin/roles' است. */
  '/admin/roles':         'pendingRoles',
  /* صف تیک آبی — مدرکی آپلود شده و تیکی داده نشده. هم‌پوشانی با
     صف نقش‌ها عمدی است: یک مدرک هم روی میز آن نقش است و هم روی
     میز تیک، و هرکدام تصمیم جداگانه‌ای می‌خواهند. */
  '/admin/verified':      'awaitingBadge',
};

/* پروفایل‌های در انتظار به تفکیک نوع — از pendingByKind */
const KIND_OF: Record<string, string> = {
  '/admin/coaches':       'coach',
  '/admin/referees':      'referee',
  '/admin/sellers':       'seller',
  '/admin/manufacturers': 'manufacturer',
  '/admin/technicians':   'technician',
  '/admin/players':       'player',
};

interface AdminSection {
  title: string;
  en: string;
  dot: string;
  items: AdminItem[];
}

const SECTIONS: AdminSection[] = [
  {
    title: 'کاربران و دسترسی', en: 'USERS & ACCESS', dot: '#1D4ED8',
    items: [
      /* فقط مالکِ پلتفرم می‌بیند (allowed پایین)؛ امنیتِ واقعی در خودِ /api/owner است */
      { title: 'اعمال وضعیت حساب', desc: 'تعلیق، مسدودسازی، محدودسازی، حذف و بازگرداندن حساب‌ها — با تاریخچه‌ی کامل', icon: <Gavel size={20} />, link: '/admin/enforcement' },
      { title: 'مدیریت کاربران', desc: 'مشاهده، ویرایش و مسدودسازی کاربران', icon: <Users size={20} />, link: '/admin/users' },
      /* کارت «مدیریت نقش‌ها» برداشته شد. آن صف تصمیمی بود که هیچ
         اثری نداشت: نقش هنگام انتخاب داده می‌شود و «رد کردن» هیچ‌وقت
         پسش نمی‌گرفت — فقط یک پیامک «رد شد» می‌فرستاد. تصمیم واقعی
         همان تأیید پروفایل و باشگاه است. شرحش در `docs/roles.md`.

         خود صفحه‌ی /admin/roles فعلا می‌ماند (برای دیدن سابقه)، ولی
         از پنل لینک نمی‌شود. */
      { title: 'احراز هویت', desc: 'بررسی درخواست‌های تأیید هویت کاربران', icon: <ShieldCheck size={20} />, link: '/admin/verifications' },
      { title: 'تیک آبی', desc: 'اعطا و پس‌گرفتن تیک تأیید — باشگاه، مربی، داور، بازیکن، متخصص فنی، فروشگاه و تولیدکننده', icon: <BadgeCheck size={20} />, link: '/admin/verified' },
      { title: 'تیکت‌های پشتیبانی', desc: 'پیام‌های تماس با ما و درخواست تغییر کد پستی و اطلاعات بانکی', icon: <LifeBuoy size={20} />, link: '/admin/support' },
      { title: 'دسترسی ادمین', desc: 'دادن یا برداشتن دسترسی ادمین به کاربران', icon: <Crown size={20} />, link: '/admin/access' },
      /* ژورنال خطا — تا امروز خطای کاربر فقط سرِ خودش می‌افتاد و به ما نمی‌رسید */
      { title: 'ژورنال خطا', desc: 'خطاهای سرور و مرورگر، تجمیع‌شده بر اساس نوع', icon: <AlertTriangle size={20} />, link: '/admin/errors' },
      /* ژورنال رویدادها — audit_logs از ۰۰۱ نوشته می‌شد و هیچ‌کس نمی‌خواندش */
      { title: 'ژورنال رویدادها', desc: 'چه کسی چه کرد، ورودهای ناموفق و نشست‌ها', icon: <ScrollText size={20} />, link: '/admin/logs' },
    ],
  },
  {
    title: 'جامعه‌ی حرفه‌ای', en: 'COMMUNITY', dot: '#14532D',
    items: [
      { title: 'تأیید مربیان', desc: 'بررسی پروفایل مربیان و صدور تیک تأیید', icon: <Star size={20} />, link: '/admin/coaches' },
      { title: 'تأیید داوران', desc: 'بررسی پروفایل و مدرک داوران', icon: <Scale size={20} />, link: '/admin/referees' },
      { title: 'رنکینگ بازیکنان', desc: 'ورود و ویرایش رنکینگ رسمی', icon: <TrendingUp size={20} />, link: '/admin/rankings' },
      { title: 'بازیکنان شاخص', desc: 'مدیریت پروفایل بازیکنان بخش «ستارگان»', icon: <UserCheck size={20} />, link: '/admin/players' },
    ],
  },
  {
    title: 'رزرو و مالی', en: 'BOOKINGS & FINANCE', dot: '#0E7A38',
    items: [
      { title: 'مدیریت رزروها', desc: 'مشاهده، جستجو و لغو رزرو با بازپرداخت خودکار', icon: <CalendarDays size={20} />, link: '/admin/bookings' },
      { title: 'داشبورد مالی', desc: 'درآمد، کمیسیون، پرداخت‌ها و بازپرداخت‌ها', icon: <Wallet size={20} />, link: '/admin/finance' },
      { title: 'تسویه باشگاه‌ها', desc: 'موجودی باشگاه‌ها و ثبت واریز', icon: <TrendingUp size={20} />, link: '/admin/finance' },
    ],
  },
  {
    title: 'کسب‌وکارها', en: 'BUSINESSES', dot: '#A07840',
    items: [
      /* آذرِ ۱۴۰۵: گزارشِ یکجای ثبت‌نام و تکمیلِ پروفایل، ساختِ صفحه و درخواستِ مالکیت */
      { title: 'گزارش کسب‌وکارها', desc: 'درصد تکمیل پروفایل، آمار واقعی، ساخت صفحه و درخواست مالکیت', icon: <Briefcase size={20} />, link: '/admin/businesses' },
      { title: 'تأیید باشگاه‌ها', desc: 'بررسی جواز کسب و صدور تأیید رسمی', icon: <Building2 size={20} />, link: '/admin/clubs' },
      { title: 'تأیید فروشگاه‌ها', desc: 'بررسی و انتشار فروشگاه‌های ثبت‌شده', icon: <Store size={20} />, link: '/admin/sellers' },
      { title: 'آگهی‌های بیلیارد بازار', desc: 'بررسی، انتشار، رد و توقف آگهی‌ها', icon: <ShoppingBag size={20} />, link: '/admin/products' },
      { title: 'برندهای بازار', desc: 'برندهای مجاز و پیشنهادهای تازه‌ی فروشنده‌ها', icon: <Tag size={20} />, link: '/admin/brands' },
      { title: 'تولیدکنندگان', desc: 'مدیریت پروفایل تولیدکنندگان', icon: <Factory size={20} />, link: '/admin/manufacturers' },
      { title: 'متخصصان فنی', desc: 'تأیید متخصصان خدمات فنی', icon: <Wrench size={20} />, link: '/admin/technicians' },
      /* این صفحه از قبل ساخته شده بود ولی هیچ‌جا لینک نداشت، پس عملا
         پیدا نمی‌شد. جای درستش همین‌جاست: تنها راه افزودن مستقیم
         مربی/داور/فروشگاه/تولیدکننده/خدمات فنی/بازیکن توسط ادمین. */
      { title: 'افزودن محتوای نمایشی', desc: 'ساخت مستقیم مربی، داور، فروشگاه، تولیدکننده، خدمات فنی و بازیکن — با نشان «نمایشی»', icon: <UserPlus size={20} />, link: '/admin/demo-content' },
    ],
  },
  {
    title: 'محتوا و رویدادها', en: 'CONTENT & EVENTS', dot: '#B23B2E',
    items: [
      { title: 'اخبار', desc: 'نوشتن و مدیریت اخبار بیلیارد', icon: <Newspaper size={20} />, link: '/admin/news' },
      { title: 'مسابقات باشگاه‌ها', desc: 'مسابقاتی که باشگاه‌ها ساخته‌اند — ثبت‌نام، درآمد و وضعیت', icon: <Trophy size={20} />, link: '/admin/tournaments' },
      /* «فعلا نمایش داده نمی‌شود» در توضیح آمده چون /events عمومی به
         /tournaments هدایت می‌شود و این جدول مصرف‌کننده‌ی عمومی ندارد. */
      { title: 'رویدادهای رسمی', desc: 'فعلا در سایت نمایش داده نمی‌شود — برای مسابقه‌ی عمومی از «مسابقات باشگاه‌ها» استفاده کنید', icon: <CalendarDays size={20} />, link: '/admin/events' },
      { title: 'سیستم تبلیغات', desc: 'شش جایگاه مستقل، کمپین‌ها، پلن‌های قیمت و درخواست‌ها', icon: <Megaphone size={20} />, link: '/admin/advertising' },
      { title: 'بسته‌های آگهی', desc: 'ساخت و قیمت‌گذاری بسته‌های فروش آگهی', icon: <Package size={20} />, link: '/admin/ad-plans' },
      { title: 'بسته‌های استوری', desc: 'سهمیهٔ استوری هر نقش و بسته‌های فروش', icon: <Clapperboard size={20} />, link: '/admin/story-plans' },
      { title: 'بیلیارد مدیا', desc: 'مدیریت ویدیوها و کانال‌ها', icon: <Clapperboard size={20} />, link: '/admin/media' },
      { title: 'پخش زنده', desc: 'کانال‌های باشگاه‌ها، سطح عادی/حرفه‌ای، ساعت پخش و بیننده، و مسدودسازی', icon: <Clapperboard size={20} />, link: '/admin/live' },
      { title: 'گزارش‌های تخلف', desc: 'بررسی گزارش کاربران درباره آگهی‌ها و محتوا', icon: <Flag size={20} />, link: '/admin/reports' },
      { title: 'قابلیت‌های پلتفرم', desc: 'روشن/خاموش کردن تعاملات اجتماعی — لایک، ری‌اکشن، پاسخ استوری و پیام خصوصی', icon: <ShieldCheck size={20} />, link: '/admin/features' },
      /* تا پیش از این، کد متن هر الگو فقط با نوشتن مستقیم در
         دیتابیس وارد می‌شد — یعنی عملا هیچ راهی نبود. */
      { title: 'پیامک‌های سایت', desc: 'کد متن هر الگوی پیامک و ارسال آزمایشی برای اطمینان از درستی', icon: <MessageSquare size={20} />, link: '/admin/sms' },
      /* API از قبل بود ولی هیچ صفحه‌ای به آن وصل نبود، پس تنها راه
         دیدن یا عوض‌کردن نرخ، نوشتن مستقیم در دیتابیس بود. */
      { title: 'نرخ کمیسیون', desc: 'سهم پلتفرم از رزرو باشگاه و ثبت‌نام مسابقه — سراسری یا برای یک باشگاه', icon: <Percent size={20} />, link: '/admin/commission' },
    ],
  },
];

/* اعداد از `/api/admin/stats` می‌آیند. پیش‌تر این‌جا شش عدد ثابت بود
   (۱۲۴، ۸۷، ۴۳، …) که هیچ‌وقت با دیتابیس نمی‌خواند. */
const STAT_CARDS: { key: string; label: string; link: string }[] = [
  { key: 'users',        label: 'کاربران',        link: '/admin/users' },
  { key: 'products',     label: 'محصولات',        link: '/admin/products' },
  { key: 'clubs',        label: 'باشگاه‌ها',       link: '/admin/clubs' },
  { key: 'bookings',     label: 'رزروها',         link: '/admin/bookings' },
  /* «اخبار» و «باشگاه در انتظار» برداشته شدند: اولی عدد محتوایی است
     نه صف کار، و دومی همان کارت «باشگاه‌ها» را تکرار می‌کرد که
     خودش فیلتر «در انتظار» دارد.

     «درخواست نقش» هم برداشته شد — دلیلش عمیق‌تر است و در
     `docs/roles.md` نوشته شده: آن صف تصمیمی بود که هیچ اثری نداشت. */
  /* گزارش تخلف از `/api/admin/stats` می‌آمد ولی هیچ کارتی نداشت —
     یعنی گزارش ثبت می‌شد و ادمین تا وقتی خودش سراغ صفحه‌ی گزارش‌ها
     نمی‌رفت خبردار نمی‌شد. */
  { key: 'openReports',     label: 'گزارش تخلف باز',   link: '/admin/reports' },
  /* تیکت پشتیبانی هم صف کار است: کاربر می‌نویسد و منتظر جواب
     می‌ماند. بدون این کارت، تنها راه خبردارشدن سرزدن دستی به
     صفحه‌ی پشتیبانی بود. */
  { key: 'openTickets',     label: 'تیکت باز',         link: '/admin/support' },
];

/* ── چرا کارت واحد «پروفایل در انتظار» شکسته شد ──
   آن کارت مجموع **شش نوع** پروفایل را نشان می‌داد ولی همیشه به
   `/admin/coaches` می‌رفت. یعنی یک پروفایل داور یا فروشگاه در انتظار،
   عدد را بالا می‌برد و ادمین به صفحه‌ی مربیان می‌رسید که خالی بود و
   نمی‌فهمید آن عدد از کجا آمده.

   حالا هر نوع کارت خودش را دارد و فقط وقتی دیده می‌شود که واقعا
   کاری در آن صف باشد — داشبورد شلوغ نمی‌شود و هر عدد دقیقا به همان
   صفی می‌رود که عددش را ساخته. */
const PROFILE_QUEUES: { kind: string; label: string; link: string }[] = [
  { kind: 'coach',        label: 'مربی در انتظار',        link: '/admin/coaches' },
  { kind: 'referee',      label: 'داور در انتظار',        link: '/admin/referees' },
  { kind: 'seller',       label: 'فروشگاه در انتظار',     link: '/admin/sellers' },
  { kind: 'manufacturer', label: 'تولیدکننده در انتظار',  link: '/admin/manufacturers' },
  { kind: 'technician',   label: 'خدمات فنی در انتظار',   link: '/admin/technicians' },
  { kind: 'player',       label: 'بازیکن در انتظار',      link: '/admin/players' },
];

export default function AdminPage() {
  const router = useRouter();
  /* `_hydrated` جای تایمر ۵۰۰ میلی‌ثانیه‌ای را گرفت.
     استور از localStorage خوانده می‌شود و تا آن لحظه `user` تهی است.
     تایمر یعنی «امیدواریم تا نیم‌ثانیه خوانده شده باشد» — روی دستگاه
     کند یا شبکه‌ی سنگین نمی‌شد و ادمین به صفحه‌ی ورود پرت می‌شد.
     خود استور دقیقا می‌گوید کی خوانده شد؛ حدس لازم نیست. */
  const { user, _hydrated, authChecked } = useAuthStore();
  /* `pendingByKind` تنها کلیدی است که عدد نیست، بلکه خودش یک نگاشت
     است — پس نوع مقدار باید هر دو را بپذیرد. */
  const [stats, setStats] = useState<Record<string, number | Record<string, number>> | null>(null);

  /* شمار صف یک نوع پروفایل؛ نبودنش (مهاجرت/نسخه‌ی قدیمی API) ⇒ صفر */
  const pendingOf = (kind: string): number => {
    const byKind = stats?.pendingByKind;
    if (!byKind || typeof byKind !== 'object') return 0;
    return Number((byKind as Record<string, number>)[kind] ?? 0);
  };

  /* ── دسترسی‌های تفکیک‌شده ──
     `null` یعنی هنوز نمی‌دانیم؛ تا آن لحظه هیچ کارتی نشان داده
     نمی‌شود تا ادمین محدود یک‌لحظه کارت‌هایی را نبیند که بعد
     ناپدید می‌شوند. `['*']` یعنی سوپرادمین. */
  const [perms, setPerms] = useState<string[] | null>(null);
  useEffect(() => {
    void apiFetch('/api/admin/permissions', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => setPerms(j?.permissions ?? []))
      /* اگر مسیر در دسترس نبود، رفتار قبلی: همه‌چیز دیده شود */
      .catch(() => setPerms(['*']));
  }, []);
  /* لینک هر کارت `/admin/<کلید>` است، پس کلید مستقیم از آن درمی‌آید.
     استثناها این‌جا نوشته می‌شوند تا کارتی بی‌صدا نامرئی نماند —
     همان چیزی که برای کمیسیون افتاده بود: APIاش `finance` می‌خواهد
     ولی کارتش دنبال کلید ناموجود `commission` می‌گشت. */
  const LINK_KEY: Record<string, string> = {
    commission: 'finance',
    ads: 'advertising', 'ad-slots': 'advertising',
  };
  /* کارتِ مالک — از سرور، نه از نقشِ داخلِ توکن */
  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => {
    void (async () => {
      try {
        const r = await apiFetch('/api/account/status', { cache: 'no-store' });
        const j = r.ok ? await r.json() as { isOwner?: boolean } : null;
        setIsOwner(j?.isOwner === true);
      } catch { setIsOwner(false); }
    })();
  }, []);
  const allowed = (link: string) => {
    if (link === '/admin/enforcement') return isOwner;
    if (!perms) return false;
    if (perms.includes('*')) return true;
    const seg = link.replace('/admin/', '');
    return perms.includes(LINK_KEY[seg] ?? seg);
  };

  /* شمارش واقعی ردیف‌ها؛ تا رسیدنش «—» نشان داده می‌شود */
  useEffect(() => {
    void apiFetch('/api/admin/stats', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (j) setStats(j as Record<string, number>); })
      .catch(() => { /* بی‌صدا */ });
  }, []);

  useEffect(() => {
    if (!_hydrated || !authChecked) return;
    if (!user) { router.push('/login'); return; }
    if (user.primaryRole !== 'admin') { router.push('/'); return; }
  }, [_hydrated, authChecked, user, router]);

  if (!_hydrated) return <div style={{ textAlign: 'center', padding: '80px 0', color: MUT, fontFamily: 'Vazirmatn,Tahoma,sans-serif' }}>در حال بارگذاری…</div>;
  if (!user || user.primaryRole !== 'admin') return null;

  return (
    <div dir="rtl" style={{ minHeight: '100vh', background: '#F7F5F0', color: TEXT, fontFamily: 'Vazirmatn,Tahoma,sans-serif', paddingBottom: 72 }}>
      <style>{`
        @keyframes adUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .ad-wrap { max-width: 1120px; margin: 0 auto; padding: 0; /* حاشیه‌ی کناری را .admin-scope می‌دهد */ }
        .ad-stats { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
        .ad-stat { display: block; text-decoration: none; background: #fff; border: 1px solid ${LINE};
          border-radius: 14px; padding: 14px 10px; text-align: center;
          transition: transform .25s cubic-bezier(.22,1,.36,1), border-color .25s, box-shadow .25s; }
        .ad-stat:hover { transform: translateY(-2px); border-color: rgba(199,166,106,0.45); box-shadow: 0 10px 24px rgba(28,27,23,0.08); }
        .ad-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        .ad-card { position: relative; display: flex; gap: 12px; align-items: flex-start; text-decoration: none;
          background: #fff; border: 1px solid ${LINE}; border-radius: 16px; padding: 15px 16px;
          transition: transform .25s cubic-bezier(.22,1,.36,1), border-color .25s, box-shadow .25s;
          animation: adUp .45s ease both; }
        .ad-card:not(.soon):hover { transform: translateY(-3px); border-color: rgba(199,166,106,0.45); box-shadow: 0 14px 30px rgba(28,27,23,0.09); }
        .ad-card.soon { opacity: .62; cursor: default; }
        .ad-ic { width: 42px; height: 42px; border-radius: 13px; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center;
          background: rgba(199,166,106,0.12); border: 1px solid rgba(199,166,106,0.3); color: ${GOLD_D}; }
        @media (max-width: 900px) { .ad-stats { grid-template-columns: repeat(3, 1fr); } .ad-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 560px) { .ad-grid { grid-template-columns: 1fr; } }
      `}</style>

      <div className="ad-wrap" style={{ paddingTop: 24 }}>

        {/* سربرگ */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 9.5, fontWeight: 800, letterSpacing: '0.24em', color: GOLD_D, border: '1px solid rgba(199,166,106,0.35)', borderRadius: 999, padding: '4px 12px', marginBottom: 10 }}>
              <Crown size={11} /> SUPER ADMIN
            </span>
            <h1 style={{ fontSize: 'clamp(19px,2.6vw,24px)', fontWeight: 900, margin: 0 }}>پنل مدیریت بیلیارد هاب</h1>
            <p style={{ fontSize: 12.5, color: MUT, margin: '6px 0 0' }}>مدیریت کاربران، کسب‌وکارها، محتوا و رویدادهای کل پلتفرم</p>
          </div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 800, color: '#B23B2E', background: 'rgba(178,59,46,0.08)', border: '1px solid rgba(178,59,46,0.25)', borderRadius: 12, padding: '8px 14px' }}>
            <ShieldCheck size={15} /> {user.firstName} {user.lastName}
          </span>
        </div>

        {/* ── نوار کارهای روی میز ──
            نشان روی کارت‌ها وقتی کار می‌کند که ادمین کارت را ببیند.
            این نوار بالای همه‌چیز است و مجموع همه‌ی صف‌ها را می‌گوید،
            پس هیچ درخواستی بی‌آنکه دیده شود روی زمین نمی‌ماند. */}
        {(() => {
          const all: { label: string; n: number; link: string }[] = [
            { label: 'گزارش تخلف', n: Number(stats?.openReports ?? 0), link: '/admin/reports' },
            { label: 'تیکت پشتیبانی', n: Number(stats?.openTickets ?? 0), link: '/admin/support' },
            { label: 'باشگاه در انتظار', n: Number(stats?.pendingClubs ?? 0), link: '/admin/clubs' },
            { label: 'آگهی در انتظار', n: Number(stats?.pendingProducts ?? 0), link: '/admin/products' },
            { label: 'درخواست نقش', n: Number(stats?.pendingRoles ?? 0), link: '/admin/roles' },
            /* ⚠️ هر نوع به صفِ خودش — یک ردیفِ واحد همیشه به /admin/coaches می‌برد و پروفایلِ داور/بازیکن/
               خدمات فنیِ در انتظار را «بی‌پاسخِ بی‌نشانی» می‌کرد (عددِ pendingProfiles مجموعِ شش نوع است) */
            ...PROFILE_QUEUES.map(q => ({
              label: q.label,
              n: pendingOf(q.kind),
              link: q.link,
            })),
            { label: 'درخواست تبلیغ', n: Number(stats?.pendingAdRequests ?? 0), link: '/admin/advertising' },
            { label: 'درخواست تسویه', n: Number(stats?.pendingSettlements ?? 0), link: '/admin/finance' },
            { label: 'درخواست بازپرداخت', n: Number(stats?.pendingRefunds ?? 0), link: '/admin/finance' },
          ];
          /* ⚠️ تنها بلوک صفحه که فیلتر دسترسی نداشت: شمارش و لینک
             صف‌هایی را نشان می‌داد که ادمین رویشان ۴۰۳ می‌گیرد. عدد
             هم از مجموع سرور می‌آمد، پس با ردیف‌های دیده‌شده نمی‌خواند. */
          const rows = all.filter(r => r.n > 0 && allowed(r.link));
          const total = rows.reduce((a, r) => a + r.n, 0);
          if (!total) return null;
          return (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
              background: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.24)',
              borderRadius: 14, padding: '12px 16px', marginBottom: 18,
            }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: '#991B1B' }}>
                {total.toLocaleString('fa-IR')} کار بی‌پاسخ
              </span>
              {rows.map(r => (
                <Link key={r.label} href={r.link} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none',
                  fontSize: 11.5, fontWeight: 800, color: '#991B1B',
                  background: '#fff', border: '1px solid rgba(220,38,38,0.22)',
                  borderRadius: 999, padding: '4px 11px', whiteSpace: 'nowrap',
                }}>
                  {r.label}
                  <span style={{ fontSize: 10.5, fontWeight: 900, color: '#fff', background: '#dc2626', borderRadius: 999, padding: '1px 6px' }}>
                    {r.n.toLocaleString('fa-IR')}
                  </span>
                </Link>
              ))}
            </div>
          );
        })()}

        {/* آمار سریع — هر کارت به صفحه‌ای می‌رود، پس همان دسترسی را
            می‌خواهد. نشان‌دادن عددی که با کلیک ۴۰۳ می‌دهد بی‌فایده است. */}
        <div className="ad-stats" style={{ marginBottom: 28 }}>
          {STAT_CARDS.filter(s => allowed(s.link)).map((s, i) => (
            <Link key={s.key} href={s.link} className="ad-stat" style={{ animation: `adUp .4s ${i * 40}ms ease both` }}>
              <div style={{ fontSize: 20, fontWeight: 900, color: GOLD_D, fontVariantNumeric: 'tabular-nums' }}>
                {stats ? (stats[s.key] ?? 0).toLocaleString('fa-IR') : '—'}
              </div>
              <div style={{ fontSize: 11, color: SEC, marginTop: 3, fontWeight: 700 }}>{s.label}</div>
            </Link>
          ))}

          {/* صف‌های پروفایل — فقط آن‌هایی که واقعا کاری در آن‌ها هست */}
          {PROFILE_QUEUES
            .filter(q => allowed(q.link) && pendingOf(q.kind) > 0)
            .map((q, i) => (
              <Link key={q.kind} href={q.link} className="ad-stat"
                style={{ animation: `adUp .4s ${(STAT_CARDS.length + i) * 40}ms ease both` }}>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#B45309', fontVariantNumeric: 'tabular-nums' }}>
                  {pendingOf(q.kind).toLocaleString('fa-IR')}
                </div>
                <div style={{ fontSize: 11, color: SEC, marginTop: 3, fontWeight: 700 }}>{q.label}</div>
              </Link>
            ))}
        </div>

        {/* بخش‌ها — فقط آن‌هایی که این ادمین دسترسی دارد.
            بخشی که هیچ کارت مجازی ندارد اصلا عنوانش هم نمی‌آید،
            وگرنه ادمین محدود ردیف عنوان خالی می‌دید. */}
        {SECTIONS.map(sec => ({ ...sec, items: sec.items.filter(i => !i.link || allowed(i.link)) }))
          .filter(sec => sec.items.length > 0)
          .map((sec, si) => (
          <section key={sec.en} style={{ marginBottom: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <h2 style={{ fontSize: 15, fontWeight: 900, margin: 0 }}>{sec.title}</h2>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: sec.dot }} />
              <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.22em', color: MUT }}>{sec.en}</span>
            </div>
            <div className="ad-grid">
              {sec.items.map((item, i) => {
                /* عدد صف این کارت — از کلید مستقیم یا از تفکیک نوع */
                const qKey = item.link ? QUEUE_OF[item.link] : undefined;
                const kKey = item.link ? KIND_OF[item.link] : undefined;
                const byKind = (stats?.pendingByKind ?? {}) as Record<string, number>;
                const pending = qKey ? Number(stats?.[qKey] ?? 0)
                  : kKey ? Number(byKind[kKey] ?? 0) : 0;
                const inner = (
                  <>
                    <span className="ad-ic">{item.icon}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 900, color: TEXT }}>
                        {item.title}
                        {/* نشان صف — قرمز، چون کار روی‌میز است نه آمار */}
                        {pending > 0 && (
                          <span title={`${pending} مورد در انتظار`} style={{
                            fontSize: 10, fontWeight: 900, color: '#fff', background: '#dc2626',
                            borderRadius: 999, padding: '2px 8px', minWidth: 20, textAlign: 'center',
                            boxShadow: '0 0 0 3px rgba(220,38,38,0.14)',
                          }}>{pending.toLocaleString('fa-IR')}</span>
                        )}
                        {!item.link && (
                          <span style={{ fontSize: 9.5, fontWeight: 800, color: GOLD_D, background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.3)', borderRadius: 999, padding: '2px 8px' }}>به‌زودی</span>
                        )}
                      </span>
                      <span style={{ display: 'block', fontSize: 11.5, color: MUT, lineHeight: 1.8, marginTop: 3 }}>{item.desc}</span>
                    </span>
                  </>
                );
                const delay = { animationDelay: `${si * 60 + i * 40}ms` } as React.CSSProperties;
                return item.link ? (
                  <Link key={item.title} href={item.link} className="ad-card" style={delay}>{inner}</Link>
                ) : (
                  <div key={item.title} className="ad-card soon" style={delay} title="در نسخه‌های بعدی">{inner}</div>
                );
              })}
            </div>
          </section>
        ))}

        {/* یادداشت */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 14, padding: '12px 16px' }}>
          <CheckCircle size={15} style={{ color: '#0E7A38', flexShrink: 0 }} />
          <span style={{ fontSize: 12, color: SEC }}>
            مدیریت روزانه‌ی هر باشگاه (میزها، رزروها) در پنل خود باشگاه‌دار انجام می‌شود؛ این پنل مخصوص نظارت و تأییدهای سراسری است
          </span>
        </div>
      </div>
    </div>
  );
}
