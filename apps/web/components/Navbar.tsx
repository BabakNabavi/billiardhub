'use client';

import { WORDMARK_GREEN, WORDMARK_GREEN_ON_DARK } from '@/lib/brand'
import Link from 'next/link';
import { Fragment, useState, useRef, useEffect } from 'react';
import { useAuthStore } from '../store/auth.store';
import {
  Search, Bell, ChevronDown, User, X, Trophy,
  Users, BookOpen, ShoppingBag, Building2, Radio, Star, Wrench,
  Newspaper, Calendar, Menu, ArrowLeft, LogOut, Settings,
  Zap, Crown, LayoutDashboard, Factory, GraduationCap, Home, Store, Clapperboard, Send, LifeBuoy, BadgeCheck, Heart,
} from 'lucide-react';
import { useRouter, usePathname } from 'next/navigation';
import { fetchConversations, fetchNotifs, markNotifsRead, type Notif } from '../lib/social';
import { useSocialInteractions } from './features/FeatureFlags';
import LiveNavBadge from './live/LiveNavBadge';
import { subscribeDM } from '../lib/realtime';
import Stories from './Stories';
import Avatar from './ui/Avatar';
import { SearchSuggest } from './search/SearchSuggest';
import { isClosedSection, CLOSED_STYLE, closedLinkProps, blockClick } from '../lib/nav-gates';
import { profileEditLinks, ROLE_LABEL } from '../lib/profile-edit-links';
import { EditProfileMenu, MENU_ROW } from './nav/EditProfileMenu';
import { useMenuFlags } from '../hooks/use-menu-flags';

/* ⚠️ طلاییِ نشانِ متنی از lib/brand می‌آید و با فوتر یکی است.
   دلیلِ عددش همان‌جا نوشته شده — مخصوصا اینکه همین کلمه در نوار
   روی *دو* زمینه‌ی متضاد می‌نشیند. */
/* ⚠️ اینها دیگر طلایی نیستند. نام عمدا نگه داشته شد چون در ۲۰ جای
   همین فایل صدا می‌شوند و تغییرِ نام فقط ریسکِ جاافتادن دارد.
   رنگِ برند فقط روی خودِ نشانِ متنی می‌ماند (lib/brand.ts). */
const GOLD = 'var(--brand)';
/* سه‌تاییِ کانالِ برند — هرجا رنگ با شفافیت ترکیب می‌شود */
const BRAND_CH = '143 101 49';   // طلاییِ تیره (--c-gold-deep) — تنها رنگِ تأکید
const GOLD_LIGHT = 'var(--brand-tint)';
const GOLD_BORDER = 'var(--brand-line)';

const exploreMenu = [
  {
    title: 'بازیکنان و افراد',
    color: BRAND_CH,
    items: [
      { href: '/coaches',      label: 'مربیان',         icon: <Star size={14} />,     desc: 'مربیان مجاز' },
      { href: '/referees',     label: 'داوران',          icon: <Trophy size={14} />,   desc: 'داوران رسمی' },
      { href: '/players',      label: 'بازیکنان',        icon: <Users size={14} />,    desc: 'بازیکنان ثبت‌شده' },
      { href: '/ranking',      label: 'رنکینگ',          icon: <Trophy size={14} />,   desc: 'جدول رنکینگ' },
    ],
  },
  {
    title: 'تجهیزات و خدمات',
    color: BRAND_CH,
    items: [

      { href: '/manufacturers', label: 'تولیدکنندگان', icon: <Factory size={14} />,    desc: 'سازندگان تجهیزات' },
      { href: '/services',      label: 'خدمات فنی',   icon: <Wrench size={14} />,     desc: 'متخصصان فنی بیلیارد' },
      { href: '/live',          label: 'پخش زنده',    icon: <Radio size={14} />,      desc: 'پخش زنده مسابقات' },
    ],
  },
  {
    title: 'محتوا',
    color: BRAND_CH,
    items: [
      { href: '/news',      label: 'اخبار',    icon: <Newspaper size={14} />,     desc: 'آخرین اخبار' },
      { href: '/media', label: 'بیلیارد مدیا', icon: <Clapperboard size={14} />, desc: 'پلتفرم ویدیویی' },
      { href: '/about',     label: 'درباره ما', icon: <Users size={14} />,         desc: 'داستان بیلیارد هاب' },
      { href: '/contact',   label: 'تماس با ما',icon: <Bell size={14} />,          desc: 'پیام، تلفن و ایمیل' },
    ],
  },
];

const mobileLinks = [
  { href: '/',              label: 'صفحه اصلی',              icon: <Home size={17} />,          color: BRAND_CH,      desc: 'خانه بیلیارد هاب', isHome: true },
  { href: '/clubs',         label: 'باشگاه‌ها',               icon: <Building2 size={17} />,     color: BRAND_CH,      desc: 'کلوب‌های بیلیارد' },
  { href: '/shop',          label: 'بیلیارد بازار',           icon: <ShoppingBag size={17} />,   color: BRAND_CH,      desc: 'خرید تجهیزات' },
  { href: '/sellers',       label: 'فروشگاه‌ها',                icon: <Store size={17} />,         color: BRAND_CH,      desc: 'فروشگاه‌های تجهیزات' },
  { href: '/manufacturers', label: 'تولیدکنندگان',            icon: <Factory size={17} />,       color: BRAND_CH,      desc: 'سازندگان تجهیزات' },
  { href: '/coaches',       label: 'مربیان',                  icon: <Star size={17} />,          color: BRAND_CH,      desc: 'مربیان مجاز' },
  { href: '/referees',      label: 'داوران',                  icon: <Trophy size={17} />,        color: BRAND_CH,      desc: 'داوران رسمی' },
  { href: '/players',       label: 'بازیکنان',                icon: <Users size={17} />,         color: BRAND_CH,      desc: 'بازیکنان حرفه‌ای' },
  { href: '/tournaments',   label: 'مسابقات',                 icon: <Calendar size={17} />,      color: BRAND_CH,      desc: 'تورنمنت‌ها' },
  { href: '/services',      label: 'خدمات فنی',               icon: <Wrench size={17} />,        color: BRAND_CH,      desc: 'متخصصان فنی بیلیارد' },
  { href: '/ranking',       label: 'رنکینگ',                  icon: <Trophy size={17} />,        color: BRAND_CH,      desc: 'جدول رنکینگ' },
  { href: '/media',         label: 'بیلیارد مدیا',            icon: <Clapperboard size={17} />,  color: BRAND_CH,      desc: 'پلتفرم ویدیویی' },
  { href: '/live',          label: 'پخش زنده',                icon: <Radio size={17} />,         color: BRAND_CH,      desc: 'پخش زنده مسابقات' },
  { href: '/news',          label: 'اخبار',                   icon: <Newspaper size={17} />,     color: BRAND_CH,      desc: 'آخرین اخبار' },
  { href: '/about',         label: 'درباره ما',               icon: <Users size={17} />,         color: BRAND_CH,      desc: 'داستان ما' },
  { href: '/contact',       label: 'تماس با ما',              icon: <Bell size={17} />,          color: BRAND_CH,      desc: 'پیام، تلفن و ایمیل' },
];

export default function Navbar() {
  const { user, logout } = useAuthStore();

  /* خروج واقعی: نشست روی سرور هم باطل می‌شود و کوکی‌ها پاک می‌شوند.
     پیش‌تر فقط localStorage خالی می‌شد و توکن تا ۷ روز معتبر می‌ماند. */
  const doLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch { /* حتی اگر شبکه قطع بود، سمت کلاینت خارج می‌شویم */ }
    try { localStorage.removeItem('bh_session_migrated'); } catch { /* ignore */ }
    logout();
    router.push('/');
  };
  /* نوتیف و دایرکت سمت‌سرور — فقط برای نقش‌های واجد استوری */
  const interactionsOn = useSocialInteractions();
  const [dmUnread, setDmUnread] = useState(0);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  /* دایرکت/اعلان برای همه‌ی کاربران لاگین — کاربر عادی هم با ریپلای استوری گفتگو دارد
     (قبلا به نقش‌های استوری‌دار محدود بود و آیکون پیام برای بقیه اصلا دیده نمی‌شد) */
  const notifUnread = notifs.filter(n => !n.read).length;
  useEffect(() => {
    if (!user) { setDmUnread(0); setNotifs([]); return; }
    /* پرچم خاموش ⇒ نه پول ۱۵ ثانیه‌ای، نه اتصال Realtime، نه دو
       درخواست اولیه. مخفی‌کردن آیکون به‌تنهایی این ترافیک را حذف
       نمی‌کرد و برای هر کاربر لاگین تا ابد ادامه داشت. */
    if (!interactionsOn) { setDmUnread(0); setNotifs([]); return; }
    const key = user.phone || user.id || (user.firstName ?? 'user');
    const tick = async () => {
      const [convs, ns] = await Promise.all([fetchConversations(key), fetchNotifs(key)]);
      setDmUnread(convs.reduce((n, c) => n + (c.unread || 0), 0));
      setNotifs(ns);
    };
    tick();
    /* Realtime: با هر پیام ورودی، نشان‌ها فوری تازه شوند؛ برقراری/بازیابی اتصال و
       برگشت به اپ هم فوری sync می‌کنند (برادکست حین اتصال گم می‌شد ⇒ بج دیرهنگام) */
    const stop = subscribeDM(key, {
      onMsg: () => tick(),
      onStatus: (s) => { if (s === 'SUBSCRIBED') tick(); },
    });
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const iv = setInterval(tick, 15000);
    return () => {
      clearInterval(iv); stop();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [user, interactionsOn]);
  useEffect(() => {
    const fn = (e: MouseEvent) => { if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);
  const openNotifs = () => {
    setNotifOpen(o => !o);
    if (!notifOpen && user && notifUnread > 0) {
      const key = user.phone || user.id || (user.firstName ?? 'user');
      markNotifsRead(key).then(() => setNotifs(ns => ns.map(n => ({ ...n, read: true }))));
    }
  };
  const notifText = (n: Notif) =>
    n.type === 'like' ? 'استوری شما را لایک کرد'
    : n.type === 'reaction' ? `با استیکر ${n.text} واکنش داد`
    : `به استوری شما پاسخ داد: ${n.text}`;
  const router = useRouter();
  const pathname = usePathname();
  const [profileOpen, setProfileOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  /* «درخواست‌های کلاس» و «علاقه‌مندی‌ها» فقط وقتی چیزی هست (hooks/use-menu-flags) */
  const menuFlags = useMenuFlags(user?.id, profileOpen || mobileOpen);
  const [search, setSearch] = useState('');
  /* ⚠️ تا مهرِ ۱۴۰۵ این کادر تایپ می‌گرفت و هیچ کاری نمی‌کرد. حالا Enter به
     صفحه‌ی نتیجه می‌رود. فرم خودش هم `action="/search"` دارد، پس پیش از
     هیدراته‌شدن هم کار می‌کند؛ این فقط ناوبریِ نرم است. */
  const submitSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    /* کیبوردِ گوشی بسته شود و حلقه‌ی فوکوس روی نتیجه نماند */
    e.currentTarget.querySelector('input')?.blur();
    setSearchOpen(false);
    /* خالی ⟵ پیشنهادِ زنده هم بسته؛ کادرِ صفحه‌ی نتیجه خودش عبارت را دارد */
    setSearch('');
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };
  const [searchOpen, setSearchOpen] = useState(false);
  const searchOpenRef = useRef(false);
  useEffect(() => { searchOpenRef.current = searchOpen; }, [searchOpen]);
  const [scrolled, setScrolled] = useState(false);
  /* ── چرا `scrollY` دیگر state نیست ──
     این مقدار فقط محوشدن نوار استوری را می‌راند، ولی چون state بود،
     هر فریم اسکرول کل نوار بالا — و زیرمجموعه‌اش `Stories` — را
     دوباره رندر می‌کرد: شصت رندر کامل سنگین‌ترین کامپوننت روی صفحه
     در هر ثانیه. همان لنگی اسکرول در صفحه‌ی اصلی.

     حالا مستقیم روی خود گره نوشته می‌شود و React اصلا خبردار
     نمی‌شود. */
  const barRef = useRef<HTMLDivElement>(null);
  const profileRef   = useRef<HTMLDivElement>(null);
  const exploreRef   = useRef<HTMLDivElement>(null);
  const searchRef    = useRef<HTMLDivElement>(null);
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  /* ── چرا `prefetch={false}` روی لینک‌های این نوار ──
     Next هر لینکی را که وارد ویوپورت شود پیش‌واکشی می‌کند. نوار و
     فوتر در هر صفحه‌اند، پس همان اول بارگذاری ده‌ها درخواست `_rsc`
     می‌رفت. اندازه‌گیری روی صفحه‌ی اصلی با Fast 3G: **۶۲ درخواست**
     که آخری در ۲۰٫۵ ثانیه تمام می‌شد — درست در همان پنجره‌ای که
     مرورگر باید متن و تصویر و ویدیو را می‌کشید.

     `false` پیش‌واکشی ویوپورت را می‌بندد ولی پیش‌واکشی روی هاور سر
     جایش می‌ماند؛ یعنی وقتی کاربر قصد رفتن نشان می‌دهد باز هم آماده
     است، بدون اینکه در ثانیه‌ی اول بارگذاری هزینه بدهد. */
  const isHomePage   = pathname === '/';
  const isShopPage   = pathname.startsWith('/shop');

  /* جست‌وجوی باز نوارِ استوری را پایین می‌برد؛ هیروی خانه (Server Component،
     بی‌دسترسی به این state) با همین کلاس تیترش را همان‌قدر پایین می‌برد */
  useEffect(() => {
    const on = isHomePage && searchOpen;
    document.documentElement.classList.toggle('bh-search-open', on);
    return () => document.documentElement.classList.remove('bh-search-open');
  }, [isHomePage, searchOpen]);

  useEffect(() => {
    let ticking = false;
    const fn = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const y = window.scrollY;
          /* فقط وقتی مرز ۵۰ رد شود، نه در هر فریم */
          setScrolled(prev => (prev === y > 50 ? prev : y > 50));
          /* بستنِ پیلِ موبایل با عبارتش: وگرنه نمونه‌ی دسکتاپیِ پیشنهاد (پنهان در
             موبایل) سوار می‌شد و بی‌دلیل درخواست می‌زد. فقط وقتی پیل باز است —
             کادرِ دسکتاپ با اسکرول پاک نشود. */
          if (y > 30 && searchOpenRef.current) { setSearchOpen(false); setSearch(''); }
          const bar = barRef.current;
          if (bar) {
            /* هیرو جمع‌وجور شد (~۶۸۰px، نه تمام‌صفحه): با ۷۰۰ِ قبلی نوارِ
               استوری نیمه‌شفاف روی سکشنِ روشنِ بعدی می‌ماند */
            bar.style.opacity = String(Math.max(0, 1 - y / 420));
            bar.style.pointerEvents = y > 320 ? 'none' : 'auto';
          }
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
      if (exploreRef.current && !exploreRef.current.contains(e.target as Node)) setExploreOpen(false);
    };
    /* Esc هم می‌بندد — منوی «بیشتر» با کیبورد راهِ بیرون نداشت */
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      /* اگر فوکوس داخلِ منو بود، با بسته‌شدنش روی `<body>` می‌افتاد */
      for (const r of [exploreRef, profileRef]) {
        if (r.current?.contains(document.activeElement)) r.current.querySelector<HTMLElement>('button')?.focus();
      }
      setProfileOpen(false);
      setExploreOpen(false);
    };
    document.addEventListener('mousedown', fn);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', fn); document.removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const fn = (e: MouseEvent) => {
      if (
        searchRef.current && !searchRef.current.contains(e.target as Node) &&
        searchBtnRef.current && !searchBtnRef.current.contains(e.target as Node)
      ) { setSearchOpen(false); setSearch(''); }
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [searchOpen]);

  useEffect(() => {
    setMobileOpen(false);
    setExploreOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  // Adaptive theme: over dark hero = transparent/white-text, else = warm glass/dark-text
  const isLight = scrolled || !isHomePage;

  /* ⚠️ پُر، نه نیمه‌شفاف (آبانِ ۱۴۰۵). سافاریِ iOS 26 بالای صفحه را زیرِ نوارِ
     مرورگر می‌برد و رویش محوشدگیِ نرم با رنگِ روشنِ صفحه می‌کشد — مالک آن را
     «سایه‌ی سفید روی لوگو و ورود/عضویت در همه‌ی صفحه‌ها» دید. اگر عنصرِ ثابتِ
     چسبیده به بالا رنگِ پُر داشته باشد، سافاری همان رنگ را بالا ادامه می‌دهد
     (WebKit bug 301756). ۰٫۹۴ در برابرِ ۱ با چشم فرقی ندارد. روی هیروی صفحه‌ی
     اول در موبایل همان #04020Aِ پس‌زمینه‌ی هیرو (کلاسِ nav-over-hero). */
  const navBg = isHomePage
    ? scrolled ? 'rgb(247,247,245)' : 'transparent'
    : 'rgb(247,247,245)';

  /* ⚠️ اپِ نصب‌شده با سافاری فرق دارد: زیرِ نوارِ وضعیت چیزی نقاشی نمی‌شود و
     iOS رنگِ آن نوار را از *رنگِ صفحه* می‌گیرد (پاسخِ WebKit در bug 317153)،
     نه از نوبارِ پُر. پس روی هیروی تیره ساعت مشکی می‌شد و نوارِ روشن در نوبارِ
     تیره محو — مالک آن را «هاله‌ی سفید» دید. رنگِ صفحه را کلاسِ nav-over-hero
     در CSS عوض می‌کند؛ این‌جا فقط theme-color، چون گزارش‌ها درباره‌ی اثرش در
     حالتِ نصب‌شده یکی نیستند. */
  const overHero = isHomePage && !scrolled && !mobileOpen; // کشوی باز کرم است، نه تیره
  useEffect(() => {
    if (!overHero) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const base = meta.content;
    meta.content = '#04020A';
    return () => { meta.content = base; };
  }, [overHero]);

  /* ⚠️ تأکید باید با زمینه عوض شود: طلاییِ تیره روی هیروی تیره دیده
     نمی‌شود؛ روی آن پله‌ی روشنِ طلایی می‌نشیند. */
  const ACC       = isLight ? 'var(--brand)' : 'var(--brand-on-dark)';
  /* ⚠️ نشانِ متنی هم روی دو زمینه‌ی متضاد می‌نشیند — جزئیات در lib/brand.ts */
  const WM        = isLight ? WORDMARK_GREEN : WORDMARK_GREEN_ON_DARK;
  /* کانالِ تینت و خطِ زیرِ لینکِ فعال. تا مهرِ ۱۴۰۵ سبز بود و تنها
     سبزِ نوار (جز نشانِ متنی) را می‌ساخت — همان دوگانگیِ دو تأکید. */
  const ACC_CH    = isLight ? '199 166 106' : '226 201 140';
  const TEXT      = isLight ? '#1C1C1A' : 'rgba(255,255,255,0.88)';
  const TEXT_MUT  = isLight ? 'rgba(28,28,26,0.48)' : 'rgba(255,255,255,0.48)';
  const BORDER_C  = isLight ? 'rgba(28,28,26,0.08)' : 'rgba(255,255,255,0.18)';
  const SURF      = isLight ? 'rgba(28,28,26,0.05)' : 'rgba(255,255,255,0.10)';
  /* «ورود | عضویت» هم‌خانواده‌ی ذره‌بین، کادرِ جست‌وجو و منو (خواستِ مالک —
     تینتِ طلایی‌اش زیادی به چشم می‌آمد). متن کمی پررنگ‌تر از آیکون‌ها تا
     خوانا بماند (۰٫۴۸ برای متن کم است). */
  const LOGIN_TXT = isLight ? 'rgba(28,28,26,0.74)' : 'rgba(255,255,255,0.86)';
  const SURF_HOV  = isLight ? 'rgba(28,28,26,0.09)' : 'rgba(255,255,255,0.16)';

  if (isShopPage) return null;
  /* دایرکت تجربه‌ی تمام‌صفحه‌ی خودش را دارد (هدر + دکمه‌ی بازگشت) */
  if (pathname === '/direct') return null;
  /* صفحه‌ی نمایش بزرگ (مانیتور سالن): فوتر از قبل پنهان می‌شد ولی
     نوار بالا نه، پس روی پروژکتور یک منوی سایت بالای جدول می‌ماند.
     این صفحه چیزی برای کلیک‌کردن ندارد. */
  if (/^\/tournaments\/[^/]+\/(stage|control)$/.test(pathname)) return null;

  /* منوی کاربر — یک فهرست برای منوی دسکتاپ و منوی موبایل (آذرِ ۱۴۰۵).
     ⚠️ موبایل تا امروز هیچ پیوندی جز «خروج» نداشت. */
  /* null ⟵ ادمین (منوی مینیمالِ خودش)؛ وگرنه پیوندهای ویرایشِ نقش‌ها */
  const menuEdits = user && user.primaryRole !== 'admin'
    ? profileEditLinks([user.primaryRole, ...(user.secondaryRoles ?? [])])
    : null;
  const userMenu = (): { href: string; label: string; icon: React.ReactNode }[] => {
    if (!user) return [];
      if (user.primaryRole === 'admin') {
        /* «داشبورد» برای ادمین حذف شد — /dashboard خودش ادمین را به /admin
           می‌فرستاد و دو گزینه عملا یک کار می‌کردند */
        return [
          { href: '/admin', label: 'پنل ادمین', icon: <Crown size={13} /> },
          /* ادمین هم می‌تواند آگهی ثبت کند — و تا امروز هیچ
             راهی به آگهی‌های خودش نداشت، چون منوی ادمین
             عمدا مینیمال است و فقط دو گزینه داشت. */
          { href: '/dashboard/shop', label: 'آگهی‌های من', icon: <ShoppingBag size={13} /> },
          /* ── چرا این‌جا ──
           صفحه‌ی نقش‌ها تنها جایی است که «نقش اصلی»
           انتخاب می‌شود — همان نشانی که روی آگهی و
           استوری کاربر می‌نشیند. ولی فقط از چند کارت
           داشبورد به آن لینک بود، پس کاربر چندنقشی
           دنبالش می‌گشت و پیدا نمی‌کرد. */
        { href: '/profile/role', label: 'نقش‌های من', icon: <BadgeCheck size={13} /> },
        { href: '/profile/me', label: 'حساب کاربری (نام و شماره)', icon: <Settings size={13} /> },
        ];
      }
      const roles = [user.primaryRole, ...(user.secondaryRoles ?? [])];
      return [
        { href: '/dashboard', label: 'داشبورد', icon: <LayoutDashboard size={13} /> },
        /* ویرایشِ پروفایلِ نقش‌ها و حسابِ کاربری این‌جا نیست: یک گزینه‌ی «ویرایش پروفایل»
           (EditProfileMenu) پس از «داشبورد» همه را در خودش دارد — هر نقش یک ردیفِ
           جدا بود و منوی کاربرِ چندنقشی روی گوشی از صفحه بیرون می‌زد (آذرِ ۱۴۰۵). */
        /* ── چرا این گزینه نقش‌محور نیست ──
           ثبت آگهی در بیلیارد بازار برای هر کاربر
           واردشده باز است — فروشنده بودن شرط نیست. ولی
           این لینک فقط به `seller` نشان داده می‌شد،
           یعنی کاربر عادی و باشگاه‌داری که آگهی ثبت
           کرده بود **هیچ راهی** به آگهی‌های خودش
           نداشت: نه دیدن، نه ویرایش، نه حذف، نه ارتقا.
           صفحه وجود داشت و هیچ‌چیز به آن نمی‌رسید.

           برچسب نقش‌محور می‌ماند: «فروشگاه من» برای
           فروشنده معنا دارد، برای بقیه نه. */
        { href: '/dashboard/shop', icon: <ShoppingBag size={13} />,
          label: roles.includes('seller') ? 'فروشگاه من' : 'آگهی‌های من' },
        /* شاگرد بعد از ارسالِ درخواست به مربی و زدنِ قلب جایی برای
           دیدنِ آن‌ها نداشت (آذرِ ۱۴۰۵). فقط وقتی چیزی هست — گزینه‌ی خالی منو را شلوغ می‌کرد */
        ...(menuFlags.coachRequests ? [{ href: '/dashboard/coach-requests', label: 'درخواست‌های کلاس', icon: <GraduationCap size={13} /> }] : []),
        ...(menuFlags.favorites ? [{ href: '/dashboard/favorites', label: 'علاقه‌مندی‌ها', icon: <Heart size={13} /> }] : []),
        /* بدون این، پاسخ پشتیبانی جایی برای دیده‌شدن ندارد
           و تیکت همان صندوق یک‌طرفه می‌ماند. */
        { href: '/support', label: 'تیکت‌های من', icon: <LifeBuoy size={13} /> },
      ];
  };


  return (
    <>
      <style>{`
        @keyframes glowPulse { 0%,100%{box-shadow:0 0 4px #ef4444;}50%{box-shadow:0 0 14px #ef4444;} }
        @keyframes fadeDown { from{opacity:0;transform:translateY(-8px);}to{opacity:1;transform:translateY(0);} }
        @keyframes slideUp { from{opacity:0;transform:translateY(100%);}to{opacity:1;transform:translateY(0);} }
        @keyframes fadeIn { from{opacity:0;}to{opacity:1;} }

        /* ورودی‌ها «outline: none» درون‌خطی دارند؛ حلقه روی خود قرص جست‌وجو می‌نشیند (بک‌تیک این‌جا ممنوع: رشته‌ی قالبی است) */
        .nav-srch:focus-within { outline: 2px solid var(--gold-deep); outline-offset: 2px; }
        .nav-a {
          position:relative; color:${TEXT_MUT}; font-size:14px; font-weight:500;
          padding:6px 2px; white-space:nowrap; text-decoration:none; transition:color 0.25s;
          letter-spacing:0.01em;
        }
        .nav-a::after {
          content:''; position:absolute; bottom:-2px; left:0; right:0; height:1.5px;
          background:linear-gradient(90deg,rgb(${ACC_CH}),rgb(${ACC_CH} / .5)); transform:scaleX(0); transition:transform 0.3s;
          border-radius:2px;
        }
        .nav-a:hover { color:${TEXT}; }
        .nav-a:hover::after { transform:scaleX(1); }
        .nav-a.active { color:${ACC}; }
        .nav-a.active::after { transform:scaleX(1); }

        .exp-btn {
          display:flex; align-items:center; gap:5px; color:${TEXT_MUT};
          font-size:14px; font-weight:500; background:none; border:none; cursor:pointer;
          font-family:inherit; padding:6px 2px; transition:color 0.25s; white-space:nowrap;
        }
        .exp-btn:hover { color:${TEXT}; }

        .d-item {
          display:flex; align-items:flex-start; gap:10px; padding:10px 12px;
          border-radius:12px; text-decoration:none; transition:all 0.2s; cursor:pointer;
        }
        .d-item:hover { background:var(--brand-tint); }
        .d-item:hover .d-label { color:#1C1C1A; }

        .d-icon { color:rgba(28,28,26,0.25); transition:color 0.2s; flex-shrink:0; margin-top:1px; }
        .d-item:hover .d-icon { color:${ACC}; }
        .d-label { color:rgba(28,28,26,0.65); font-size:13px; font-weight:600; }
        .d-desc { color:rgba(28,28,26,0.3); font-size:11px; margin-top:1px; }

        .desk { display:flex !important; }
        .mob  { display:none  !important; }
        @media(max-width:900px) { .desk{display:none!important;} .mob{display:flex!important;} }

        /* ── نشان پخش زنده ──
           استایلش این‌جاست نه در خود کامپوننت: آن کامپوننت دو بار
           mount می‌شود (دسکتاپ و موبایل) و بلوک استایل داخلی‌اش دو
           بار تزریق می‌شد

           ⚠️ متن قرمز #ef4444 روی پس‌زمینه‌ی روشن ۳٫۷۶:۱ است و از حد
           ۴٫۵:۱ رد نمی‌شود، متن #dc2626 می‌گیرد (۴٫۸۳:۱) و #ef4444
           فقط برای نقطه و حاشیه می‌ماند. */
        .lnb {
          display:inline-flex; align-items:center; gap:6px;
          text-decoration:none; white-space:nowrap; flex-shrink:0;
          color:#dc2626; font-weight:800; font-size:14px;
          border:1px solid rgba(239,68,68,0.32);
          background:rgba(239,68,68,0.08);
          border-radius:999px; padding:6px 12px;
          transition:background .2s ease, border-color .2s ease;
        }
        .lnb:hover { background:rgba(239,68,68,0.15); border-color:rgba(239,68,68,0.5) }
        .lnb:focus-visible { outline:2px solid #dc2626; outline-offset:2px }
        .lnb-dot {
          width:8px; height:8px; border-radius:50%;
          background:#ef4444; flex-shrink:0;
          animation:lnbPulse 1.4s infinite;
        }
        @keyframes lnbPulse { 0%,100%{opacity:1} 50%{opacity:.25} }

        /* ⚠️ روی موبایل نوار تنگ است، با متن، ردیف در ۳۷۵ پیکسل سرریز
           می‌کرد (همه‌ی آیتم‌ها flex-shrink:0 هستند)، پس از ۴۳۰ به
           پایین فقط نقطه می‌ماند، هم‌اندازه‌ی بقیه‌ی دکمه‌های آیکونی
           نام کامل در aria-label حفظ شده. */
        .lnb--mob { font-size:12.5px; padding:6px 10px; gap:5px; min-height:40px }
        @media(max-width:430px) {
          .lnb--mob .lnb-txt { display:none }
          .lnb--mob {
            width:40px; height:40px; min-height:40px;
            padding:0; justify-content:center;
          }
        }
        @media (prefers-reduced-motion: reduce) { .lnb-dot { animation:none } }
        /* تبلت (iPad Pro / Surface): منوی «بیشتر» از چپ بیرون می‌زد ⇒ وسط ویوپورت فیکس می‌شود */
        @media(min-width:901px) and (max-width:1240px){
          /* بدون transform — انیمیشن fadeDown خودش transform را پر می‌کند و وسط‌چینی را می‌شکست */
          .nav-explore-panel { position:fixed !important; right:auto !important;
            left:calc((100% - min(700px, 94vw)) / 2) !important;
            top:calc(84px + env(safe-area-inset-top)) !important;
            width:min(700px, 94vw) !important; }
        }
        @media(max-width:480px) { .srch-wrap{display:none!important;} }
        /* عرض‌های باریک (iPhone SE 375 / 12 Pro 390): نوبار نباید از کادر بزند بیرون
           ردیف کاربر لاگین‌شده (جستجو + پیام + پروفایل + منو) از لوگو پهن‌تر است،
           پس هرچه صفحه باریک‌تر می‌شود، همین ردیف پله‌پله جمع‌تر می‌شود. */
        @media(max-width:430px) {
          .nav-inner { padding:0 10px !important; gap:6px !important; }
          .nav-brand { font-size:17px !important; }
          .nav-login-btn { padding:8px 10px !important; font-size:12.5px !important; gap:4px !important; }
          .nav-actions { gap:5px !important; }
          .nav-ico { width:40px !important; height:40px !important; }
          .nav-profile { padding:6px 9px !important; height:40px !important; gap:5px !important; }
          /* فلش رو به پایین در موبایل هم می‌ماند: بدون آن معلوم نبود
             این دکمه منو باز می‌کند و کاربر فکر می‌کرد فقط یک نشان است. */
          .nav-chev { display:block !important; }
        }
        @media(max-width:365px) {
          .nav-brand { font-size:15px !important; }
          .nav-actions { gap:4px !important; }
          .nav-ico { width:36px !important; height:36px !important; }
          .nav-profile { padding:5px 7px !important; height:36px !important; }
          .nav-login-btn { padding:7px 9px !important; font-size:12px !important; }
        }
        /* باریک‌ترین حالت (گلکسی فولد و…): فقط نشان لوگو می‌ماند */
        @media(max-width:330px) { .nav-brand { display:none !important; } }
        /* موبایل، روی هیروی تیره: رنگ پر همان هیرو تا سافاری iOS 26 آن را بالا ادامه دهد (توضیح کنار navBg) */
        @media(max-width:900px) {
          .nav-over-hero { background: #04020A !important; }
          /* رنگِ نوارِ وضعیتِ اپِ نصب‌شده از همین می‌آید (توضیح کنارِ افکتِ theme-color).
             body هم لازم است: WebKit آن را روی html می‌نشاند، و important چون
             رنگِ body در layout اینلاین است. لایه‌ی ثابتِ #04020A در app/page.tsx
             از قبل پشتِ همه‌ی سکشن‌هاست، پس این‌ها رنگِ تازه‌ای نشان نمی‌دهند. */
          html:has(.nav-over-hero), html:has(.nav-over-hero) body { background-color: #04020A !important; }
        }

        .mob-link-item { transition: background 0.15s, color 0.15s; }
        .mob-link-item:hover { background: var(--brand-tint) !important; }
      `}</style>

      {/* ── NAV ── */}
      <nav className={overHero ? 'nav-over-hero' : undefined} style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 200,
        /* PWA اپل (Add to Home Screen): نوبار نباید زیر ساعت/آنتن برود */
        paddingTop: 'env(safe-area-inset-top)',
        background: navBg,
        borderBottom: isLight ? `1px solid rgba(28,28,26,0.06)` : '1px solid transparent',
        backdropFilter: isLight ? 'blur(32px) saturate(1.8)' : 'none',
        transition: 'all 0.4s ease',
        boxShadow: isLight ? '0 1px 0 rgba(28,28,26,0.04), 0 4px 24px rgba(28,28,26,0.04)' : 'none',
      }}>
        <div className="nav-inner" style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 clamp(16px,3vw,32px)', height: '72px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>

          {/* Logo */}
          <Link prefetch={false} href="/" onClick={e => { if (pathname === '/') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }} style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none', flexShrink: 0 }}>
            {/* لوگوی v13 (آبانِ ۱۴۰۵): نشانِ تازه افقی است (۲٫۴:۱)، پس در این قابِ مربعی
                همیشه کاشیِ سبز با نشانِ سفید می‌نشیند — همان آیکونِ اپ — روی هر دو زمینه.
                بِوِل و سایه مالِ همین کاشیِ پُرند. */}
            <div style={{ position: 'relative', width: '40px', height: '40px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0,
              boxShadow: '0 1px 2px rgba(28,27,23,0.12), 0 4px 9px rgb(var(--c-ink) / 0.05)' }}>
                <img loading="eager" decoding="async"
                  src="/images/Logo/bh-tile-256-v13.webp"
                  alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', boxSizing: 'border-box' }} />
                <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: '12px', pointerEvents: 'none',
                  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.26), inset 0 -1px 2px rgba(0,0,0,0.18)' }} />
              </div>
            <span className="nav-brand" style={{ fontWeight: 700, fontSize: '20px', letterSpacing: '-0.03em', whiteSpace: 'nowrap', transition: 'color 0.4s' }}>
              <span style={{ color: isLight ? '#000000' : '#ffffff' }}>بیلیارد</span>{' '}
              <span style={{ color: WM }}>هاب</span>
            </span>
          </Link>

          {/* Desktop links */}
          <div className="desk" style={{ alignItems: 'center', gap: '24px', marginRight: '12px', flexShrink: 0 }}>
            <Link prefetch={false} href="/clubs"   className={`nav-a ${pathname === '/clubs'   ? 'active' : ''}`}>باشگاه‌ها</Link>
            <Link prefetch={false} href="/shop"    className={`nav-a ${pathname === '/shop'    ? 'active' : ''}`}>بیلیارد بازار</Link>
            <Link prefetch={false} href="/sellers"     className={`nav-a ${pathname === '/sellers'     ? 'active' : ''}`}>فروشگاه‌ها</Link>
            <Link prefetch={false} href="/tournaments" className={`nav-a ${pathname.startsWith('/tournaments') ? 'active' : ''}`}>مسابقات</Link>

            <div ref={exploreRef} style={{ position: 'relative' }}>
              <button className="exp-btn" aria-expanded={exploreOpen} onClick={() => setExploreOpen(p => !p)}>
                بیشتر
                <ChevronDown size={12} style={{ transition: 'transform 0.3s', transform: exploreOpen ? 'rotate(180deg)' : 'rotate(0)' }} />
              </button>

              {exploreOpen && (
                <div className="nav-explore-panel" style={{
                  position: 'absolute', top: 'calc(100% + 16px)', right: '-20px',
                  width: '700px', maxWidth: '95vw',
                  background: 'rgba(252,251,249,0.88)',
                  border: '1px solid rgba(28,28,26,0.07)',
                  borderRadius: '24px',
                  boxShadow: '0 32px 80px rgba(28,28,26,0.14), 0 4px 16px rgba(28,28,26,0.06), inset 0 1px 0 rgba(255,255,255,0.9)',
                  backdropFilter: 'blur(48px) saturate(2)',
                  WebkitBackdropFilter: 'blur(48px) saturate(2)',
                  zIndex: 300,
                  animation: 'fadeDown 0.22s cubic-bezier(0.22,1,0.36,1) both',
                  overflow: 'hidden',
                }}>
                  {/* Header row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px 12px', borderBottom: '1px solid rgba(28,28,26,0.06)' }}>
                    {/* برچسبِ انگلیسیِ فاصله‌دار («EXPLORE BILLIARD HUB») بود — تزئینِ قالبی،
                        روی منوی فارسی. */}
                    <span style={{ fontSize: '12px', color: 'rgba(28,28,26,0.62)', fontWeight: 700 }}>همه‌ی بخش‌ها</span>
                    <button aria-label="بستن منو" onClick={() => setExploreOpen(false)} style={{ background: 'rgba(28,28,26,0.05)', border: '1px solid rgba(28,28,26,0.08)', borderRadius: '8px', cursor: 'pointer', color: 'rgba(28,28,26,0.38)', padding: '5px', display: 'flex', transition: 'all 0.2s' }}>
                      <X size={12} />
                    </button>
                  </div>

                  {/* 3 columns */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: '4px 0' }}>
                    {exploreMenu.map((section, si) => {
                      /* ⚠️ سه‌تاییِ کانال، نه رشته‌ی رنگ: پایین‌تر با شفافیت ترکیب
                         می‌شوند و `var()` آن‌جا CSSِ نامعتبر می‌سازد.
                         تا مهرِ ۱۴۰۵ هر ستون رنگِ خودش را داشت (سبز، آبی، سبز) —
                         یک مقصد در دو منو دو رنگ می‌گرفت. حالا یک تأکید. */
                      const colCh = section.color;
                      const colColor = `rgb(${colCh})`;
                      return (
                        <div key={si} style={{ borderInlineEnd: si < 2 ? '1px solid rgba(28,28,26,0.06)' : 'none', padding: '16px 20px 20px' }}>
                          {/* Column header */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px', paddingBottom: '8px', borderBottom: `1px solid rgb(${colCh} / .09)` }}>
                            {/* فاصله‌ی حروف و uppercase روی فارسی کاری نمی‌کرد جز گسستنِ اتصال */}
                            <span style={{ fontSize: '12px', color: 'rgba(28,28,26,0.62)', fontWeight: 700 }}>{section.title}</span>
                          </div>
                          {section.items.map((item, ii) => (
                            <Link prefetch={false} key={ii} href={item.href}
                              onClick={isClosedSection(item.href) ? blockClick : () => setExploreOpen(false)}
                              {...(isClosedSection(item.href) ? closedLinkProps : {})}
                              style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '12px', textDecoration: 'none', marginBottom: '2px', border: '1px solid transparent', transition: 'background 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease', ...(isClosedSection(item.href) ? CLOSED_STYLE : {}) }}
                              onMouseEnter={e => {
                                const el = e.currentTarget as HTMLElement;
                                el.style.background = `rgb(${colCh} / .05)`;
                                el.style.borderColor = `rgb(${colCh} / .11)`;
                                el.style.boxShadow = `inset 0 1.5px 0 rgba(255,255,255,0.27), inset 0 0 0 1px rgb(${colCh} / .07), 0 6px 28px rgb(${colCh} / .05), 0 0 44px rgb(${colCh} / .04)`;
                              }}
                              onMouseLeave={e => {
                                const el = e.currentTarget as HTMLElement;
                                el.style.background = 'transparent';
                                el.style.borderColor = 'transparent';
                                el.style.boxShadow = 'none';
                              }}>
                              <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: `rgb(${colCh} / .13)`, border: `1px solid rgb(${colCh} / .16)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colColor, flexShrink: 0, transition: 'all 0.2s' }}>
                                {item.icon}
                              </div>
                              <div>
                                <div style={{ color: 'rgba(28,28,26,0.78)', fontSize: '13px', fontWeight: 600, lineHeight: 1.2 }}>{item.label}</div>
                                <div style={{ color: 'rgba(28,28,26,0.32)', fontSize: '11px', marginTop: '1px' }}>{item.desc}</div>
                              </div>
                            </Link>
                          ))}
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom strip */}
                  <div style={{ margin: '4px 20px 18px', padding: '12px 18px', background: 'var(--brand-tint)', border: '1px solid var(--brand-tint-2)', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backdropFilter: 'blur(8px)' }}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'rgba(28,28,26,0.7)' }}>اولین پلتفرم تخصصی بیلیارد ایران</div>
                      <div style={{ fontSize: '11px', color: 'rgba(28,28,26,0.36)', marginTop: '2px' }}>اتصال بی واسطه و خانه‌ی دیجیتال جامعه‌ی بیلیارد کشور</div>
                    </div>
                    <Link prefetch={false} href="/register" onClick={() => setExploreOpen(false)} style={{ fontSize: '13px', color: 'var(--brand)', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '5px', background: 'var(--brand-tint)', border: '1px solid var(--border)', borderRadius: '10px', padding: '7px 16px', whiteSpace: 'nowrap', transition: 'transform .25s cubic-bezier(.22,1,.36,1), background .2s' }}
                      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.background = 'var(--brand-tint-2)'; }}
                      onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.background = 'var(--brand-tint)'; }}>
                      ثبت‌نام رایگان <ArrowLeft size={10} />
                    </Link>
                  </div>
                </div>
              )}
            </div>
            {/* نشانِ پخش زنده — فقط وقتی واقعا پخشی در جریان است */}
            <LiveNavBadge variant="desktop" />
          </div>

          {/* Search bar */}
          <div data-suggest-box className="srch-wrap desk" style={{ position: 'relative', flex: 1, maxWidth: '240px', marginInlineStart: 'auto' }}>
            <form role="search" method="get" action="/search" onSubmit={submitSearch} className="nav-srch" style={{ display: 'flex', alignItems: 'center', gap: '8px', background: SURF, border: `1px solid ${BORDER_C}`, borderRadius: '10px', padding: '8px 12px', transition: 'all 0.3s' }}>
              <Search size={13} color={TEXT_MUT} />
              <input type="text" name="q" enterKeyHint="search" aria-label="جست‌وجو در سایت" aria-controls="nav-suggest-d" aria-autocomplete="list" value={search} onChange={e => setSearch(e.target.value)} placeholder="جستجو..."
                style={{ background: 'none', border: 'none', outline: 'none', color: TEXT, fontSize: '16px', width: '100%', fontFamily: 'inherit' }} />
              {search && <button type="button" className="kbd-ring" aria-label="پاک‌کردن جست‌وجو" onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: TEXT_MUT, padding: 0, display: 'flex' }}><X size={11} /></button>}
            </form>
            {/* فقط وقتی پیلِ موبایل بسته است — وگرنه دو نمونه هم‌زمان درخواست می‌زدند */}
            {!searchOpen && <SearchSuggest q={search} onPick={() => setSearch('')} id="nav-suggest-d" className="end-0 w-96" />}
          </div>

          {/* Right actions — all icon buttons 44×44px, icon size 22 */}
          <div className="nav-actions" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, minWidth: 0 }}>

            {/* نشانِ پخش زنده — موبایل. کنارِ ذره‌بین، چون جای دیگری نیست.
                بدونِ wrapper: آن span حتی وقتی نشان null بود یک gap از
                ردیفِ تنگِ موبایل می‌گرفت. */}
            <LiveNavBadge variant="mobile" />

            {/* Search — mobile only */}
            <button ref={searchBtnRef} aria-label="جستجو" className="mob nav-ico" onClick={() => setSearchOpen(p => !p)}
              style={{ width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: searchOpen ? `rgb(${ACC_CH} / .10)` : SURF, border: `1px solid ${searchOpen ? `rgb(${ACC_CH} / .30)` : BORDER_C}`, borderRadius: '12px', cursor: 'pointer', color: searchOpen ? ACC : TEXT_MUT, flexShrink: 0, transition: 'all 0.3s' }}>
              <Search size={20} />
            </button>

            {/* Bell — notifications (همه‌ی کاربران لاگین، سمت‌سرور)
                این اعلان‌ها فقط لایک/ری‌اکشن/پاسخ‌اند (نوع Notif همین سه‌تاست)،
                پس با خاموش‌بودن تعاملات هیچ محتوایی ندارند. */}
            {user && interactionsOn && (
              <div ref={notifRef} className="desk" style={{ position: 'relative', flexShrink: 0 }}>
                <button onClick={openNotifs} aria-label="اعلان‌ها"
                  style={{ position: 'relative', width: '44px', height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: notifOpen ? `rgb(${ACC_CH} / .10)` : 'none', border: 'none', cursor: 'pointer', borderRadius: '12px', color: notifOpen ? ACC : TEXT_MUT, transition: 'color 0.2s' }}>
                  <Bell size={22} />
                  {notifUnread > 0 && (
                    <span style={{ position: 'absolute', top: '6px', right: '6px', minWidth: '16px', height: '16px', padding: '0 4px', background: '#ef4444', color: '#fff', fontSize: '9.5px', fontWeight: 600, borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid #fff', boxShadow: '0 0 8px rgba(239,68,68,0.6)' }}>
                      {notifUnread > 9 ? '۹+' : notifUnread.toLocaleString('fa-IR')}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div style={{ position: 'absolute', top: 'calc(100% + 10px)', left: 0, width: '320px', maxWidth: '92vw', background: 'rgba(252,251,249,0.98)', border: '1px solid rgba(28,28,26,0.08)', borderRadius: '18px', boxShadow: '0 24px 60px rgba(28,28,26,0.16)', backdropFilter: 'blur(30px)', zIndex: 320, overflow: 'hidden', animation: 'fadeDown 0.2s ease both' }}>
                    <div style={{ padding: '14px 18px 10px', borderBottom: '1px solid rgba(28,28,26,0.06)', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>اعلان‌ها</span>
                      <Link prefetch={false} href="/direct" onClick={() => setNotifOpen(false)} style={{ marginInlineStart: 'auto', fontSize: 11.5, fontWeight: 700, color: 'var(--brand)', textDecoration: 'none' }}>دایرکت</Link>
                    </div>
                    <div style={{ maxHeight: '340px', overflowY: 'auto' }}>
                      {notifs.length === 0 ? (
                        <div style={{ padding: '30px 18px', textAlign: 'center', fontSize: 12.5, color: 'rgba(28,28,26,0.4)' }}>اعلانی نیست</div>
                      ) : notifs.slice(0, 20).map(n => (
                        <Link prefetch={false} key={n.id} href="/direct" onClick={() => setNotifOpen(false)}
                          style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 16px', textDecoration: 'none', color: 'inherit', borderBottom: '1px solid rgba(28,28,26,0.04)', background: n.read ? 'transparent' : 'var(--brand-tint)' }}>
                          <span style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--brand)' }}>{n.fromName.charAt(0)}</span>
                          <span style={{ minWidth: 0, flex: 1 }}>
                            <span style={{ fontSize: 12.5, color: '#1C1B17', lineHeight: 1.7 }}><b style={{ fontWeight: 600 }}>{n.fromName}</b> {notifText(n)}</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* دایرکت استوری — همه‌ی کاربران لاگین، با بج نخوانده */}
            {user && interactionsOn && (
              <Link prefetch={false} href="/direct" aria-label="دایرکت" className="nav-ico"
                style={{ position: 'relative', width: '44px', height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', borderRadius: '12px', color: TEXT_MUT, flexShrink: 0, transition: 'color 0.2s' }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = ACC }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = TEXT_MUT }}>
                <Send size={20} />
                {dmUnread > 0 && (
                  <span style={{ position: 'absolute', top: '5px', right: '5px', minWidth: '16px', height: '16px', padding: '0 4px', background: '#ef4444', color: '#fff', fontSize: '9.5px', fontWeight: 600, borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 8px rgba(239,68,68,0.6)', border: '1.5px solid #fff' }}>
                    {dmUnread > 9 ? '۹+' : dmUnread.toLocaleString('fa-IR')}
                  </span>
                )}
              </Link>
            )}

            {!user ? (
              <Link prefetch={false} href="/login">
                <button className="nav-login-btn" style={{ display: 'flex', alignItems: 'center', gap: '6px', background: SURF, border: `1px solid ${BORDER_C}`, borderRadius: '12px', padding: '9px 16px', color: LOGIN_TXT, fontSize: '14px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit', transition: 'all 0.3s', backdropFilter: 'blur(12px)', height: '40px' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = SURF_HOV }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = SURF }}>
                  <User size={16} /> ورود | عضویت
                </button>
              </Link>
            ) : (
              <div ref={profileRef} style={{ position: 'relative' }}>
                <button className="nav-profile" aria-expanded={profileOpen} onClick={() => setProfileOpen(p => !p)} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: SURF, border: `1px solid ${BORDER_C}`, borderRadius: '12px', padding: '6px 12px', color: TEXT_MUT, fontSize: '16px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.3s', backdropFilter: 'blur(12px)', height: '44px' }}>
                  {/* عکس پروفایل، وگرنه آدمک — نه حرف اول نام */}
                  <Avatar src={user.avatar} size={30} alt=""
                    background="var(--brand)" iconColor="rgba(255,255,255,0.95)" />
                  <span className="desk" style={{ alignItems: 'center', color: TEXT }}>{user.firstName}</span>
                  <ChevronDown className="nav-chev" size={13} style={{ transition: 'transform 0.3s', transform: profileOpen ? 'rotate(180deg)' : 'rotate(0)', color: TEXT_MUT, flexShrink: 0 }} />
                </button>

                {profileOpen && (
                  <div style={{ position: 'absolute', top: 'calc(100% + 10px)', left: 0, width: '232px', maxWidth: 'calc(100vw - 24px)', maxHeight: 'calc(100dvh - 96px - env(safe-area-inset-top))', overflowY: 'auto', overscrollBehavior: 'contain', background: 'rgba(247,247,245,0.97)', border: '1px solid rgba(28,28,26,0.08)', borderRadius: '18px', boxShadow: '0 24px 60px rgba(28,28,26,0.14)', backdropFilter: 'blur(40px)', padding: '8px', zIndex: 300, animation: 'fadeDown 0.2s ease both' }}>
                    <div style={{ padding: '10px 12px', borderBottom: '1px solid rgba(28,28,26,0.06)', marginBottom: '6px' }}>
                      <div style={{ fontSize: '15px', fontWeight: 700, color: '#1C1C1A' }}>{user.firstName} {user.lastName}</div>
                      <div style={{ fontSize: '12px', color: 'rgba(28,28,26,0.35)', marginTop: '2px' }}>
                        {({'admin':'ادمین سیستم','user':'کاربر','player':'بازیکن رنکینگی','coach':'مربی','referee':'داور','club_owner':'باشگاه‌دار','seller':'فروشنده','manufacturer':'تولیدکننده','installer':'متخصص نصب'} as Record<string,string>)[user.primaryRole] ?? user.primaryRole}
                      </div>
                    </div>
                    {/* ادمین ⇒ منوی مینیمال؛ بقیه ⇒ نقش‌محور (فقط پنل‌های مربوط به خودشان) */}
                    {userMenu().map((item, i) => (
                      <Fragment key={item.href}>
                        <Link prefetch={false} href={item.href} onClick={() => setProfileOpen(false)} className={MENU_ROW}>
                          <span aria-hidden className="flex shrink-0" style={{ color: GOLD }}>{item.icon}</span>
                          {item.label}
                        </Link>
                        {i === 0 && menuEdits && <EditProfileMenu variant="list" edits={menuEdits} onNavigate={() => setProfileOpen(false)} />}
                      </Fragment>
                    ))}
                    <div style={{ height: '1px', background: 'rgba(28,28,26,0.06)', margin: '6px 0' }} />
                    <button onClick={() => { void doLogout(); setProfileOpen(false); }}
                      style={{ display: 'flex', alignItems: 'center', gap: '9px', width: '100%', textAlign: 'right', padding: '9px 12px', borderRadius: '10px', fontSize: '15px', color: 'rgba(239,68,68,0.7)', fontWeight: 500, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.2s' }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.06)'; (e.currentTarget as HTMLElement).style.color = '#ef4444' }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.color = 'rgba(239,68,68,0.7)' }}>
                      <LogOut size={13} /> خروج
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Hamburger */}
            <button aria-label="منو" className="mob nav-ico" onClick={() => setMobileOpen(p => !p)}
              style={{ width: '44px', height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '12px', background: mobileOpen ? GOLD_LIGHT : SURF, border: `1px solid ${mobileOpen ? GOLD_BORDER : BORDER_C}`, color: mobileOpen ? GOLD : TEXT_MUT, cursor: 'pointer', flexShrink: 0, transition: 'all 0.3s' }}>
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

      </nav>


      {/* Search pill — floats below navbar, no dark backdrop */}
      {searchOpen && (
        <div ref={searchRef} data-suggest-box style={{
          position: 'fixed', top: 'calc(72px + env(safe-area-inset-top))', left: 0, right: 0, zIndex: 180,
          padding: '8px clamp(16px,3vw,32px) 0',
          animation: 'fadeDown 0.32s cubic-bezier(0.22,1,0.36,1) both',
        }}>
          {/* کارت روشن شیشه‌ای — متن سفید قبلی روی صفحات روشن دیده نمی‌شد */}
          <form role="search" method="get" action="/search" onSubmit={submitSearch} className="nav-srch" style={{
            maxWidth: '560px', margin: '0 auto',
            display: 'flex', alignItems: 'center', gap: '10px',
            background: 'rgba(255,255,255,0.92)',
            border: '1px solid rgba(28,28,26,0.10)',
            borderRadius: '20px', padding: '11px 16px',
            boxShadow: '0 6px 28px rgba(0,0,0,0.18)',
            backdropFilter: 'blur(48px) saturate(200%)',
            WebkitBackdropFilter: 'blur(48px) saturate(200%)',
          }}>
            <Search size={18} color="rgba(28,28,26,0.38)" style={{ flexShrink: 0 }} />
            <input autoFocus type="text" name="q" enterKeyHint="search" aria-label="جست‌وجو در سایت" aria-controls="nav-suggest-m" aria-autocomplete="list" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="جستجو باشگاه، بازیکن، مربی..."
              style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: '#1C1B17', fontSize: '16px', fontFamily: 'inherit' }} />
            {search && (
              <button type="button" className="kbd-ring" aria-label="پاک‌کردن جست‌وجو" onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(28,28,26,0.36)', padding: 0, display: 'flex', flexShrink: 0 }}>
                <X size={13} />
              </button>
            )}
            <button type="button" className="kbd-ring" aria-label="بستن جست‌وجو" onClick={() => { setSearchOpen(false); setSearch(''); }}
              style={{ background: 'rgba(28,28,26,0.05)', border: '1px solid rgba(28,28,26,0.10)', borderRadius: '8px', cursor: 'pointer', color: 'rgba(28,28,26,0.45)', padding: '4px', display: 'flex', flexShrink: 0 }}>
              <X size={13} />
            </button>
          </form>
          <div style={{ position: 'relative', maxWidth: '560px', margin: '0 auto' }}>
            <SearchSuggest q={search} onPick={() => { setSearch(''); setSearchOpen(false); }} id="nav-suggest-m" className="inset-x-0 mt-2" />
          </div>
        </div>
      )}

      {/* ── MOBILE MENU ── */}
      {mobileOpen && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: '#F7F5F0',
          overflowY: 'auto',
          display: 'flex', flexDirection: 'column',
          /* بدون این، منو از خط صفر باز می‌شد و دکمه‌ی بستن زیر نوار
             وضعیت (ساعت و نشان شارژ) می‌رفت و قابل زدن نبود. */
          paddingTop: 'env(safe-area-inset-top)',
          animation: 'slideUp 0.32s cubic-bezier(0.22,1,0.36,1) both',
        }}>
          {/* Header row — وردمارک متنی و دکمه‌ی بستن، در یک ردیف. */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '14px 20px' }}>
            {/* ── چرا متن، نه تصویر لوگو ──
                لوگوی تصویری این‌جا برداشته شد و جایش وردمارک متنی
                نشست. متن سفید است و کشوی منو هم سفید، پس هر دو واژه
                سایه‌ی خودشان را دارند تا خوانده شوند: «BILLIARD» یک
                سایه‌ی مشکی خیلی کم، و «HUB» سایه‌ی طلایی.

                ⚠️ Copperplate Gothic Light فونت سیستمی مک و ویندوز
                است و روی اندروید — یعنی بیشتر کاربران ما — وجود
                ندارد. فایلی هم برایش اضافه نشده (قاعده‌ی پروژه:
                فونت تازه بدون پرسیدن نه). پس زنجیره‌ی فالبک
                عمدی است: روی دستگاهی که این فونت را ندارد یک سریف
                هندسی با همان حس حروف بزرگ می‌نشیند. */}
            <span aria-label="بیلیارد هاب" className="bh-wordmark" style={{
              fontSize: '21px', fontWeight: 400, letterSpacing: '0.14em',
              color: 'rgb(var(--c-ink))', direction: 'ltr', whiteSpace: 'nowrap', userSelect: 'none',
            }}>
              <span>BILLIARD</span>
              {' '}
              <span style={{ color: WORDMARK_GREEN }}>HUB</span>
            </span>
            <button onClick={() => setMobileOpen(false)} aria-label="بستن منو"
              style={{ position: 'absolute', insetInlineStart: '20px', top: '50%', transform: 'translateY(-50%)', background: 'rgba(28,28,26,0.05)', border: '1px solid rgba(28,28,26,0.1)', borderRadius: '12px', cursor: 'pointer', color: 'rgba(28,28,26,0.5)', padding: '8px', display: 'flex' }}>
              <X size={20} />
            </button>
          </div>

          {/* Gold separator */}
          <div style={{ height: '1px', background: `linear-gradient(90deg,transparent,${GOLD},transparent)` }} />

          {/* User section */}
          <div style={{ padding: '16px 20px' }}>
            {!user ? (
              <Link prefetch={false} href="/login" onClick={() => setMobileOpen(false)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '15px', borderRadius: '16px', background: 'linear-gradient(135deg,var(--brand-tint-2),var(--brand-tint))', border: `1px solid var(--brand-line)`, color: 'var(--brand)', fontSize: '17px', fontWeight: 600, textDecoration: 'none' }}>
                <User size={17} /> ورود | ثبت‌نام رایگان
              </Link>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 16px', background: 'rgba(255,255,255,0.7)', borderRadius: '16px', border: '1px solid rgba(28,28,26,0.08)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 2px 12px rgba(28,28,26,0.05)' }}>
                <Avatar src={user.avatar} size={40} alt=""
                  background="var(--brand)" iconColor="rgba(255,255,255,0.95)" />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: '#1C1B17', fontWeight: 700, fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.firstName} {user.lastName}</div>
                  <div style={{ color: 'rgba(28,28,26,0.42)', fontSize: '13px', marginTop: '2px' }}>{ROLE_LABEL[user.primaryRole] ?? user.primaryRole}</div>
                </div>
                <button onClick={() => { void doLogout(); setMobileOpen(false); }}
                  style={{ padding: '7px 12px', borderRadius: '10px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.22)', color: '#ef4444', fontSize: '14px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <LogOut size={12} /> خروج
                </button>
              </div>
            )}
            {/* پیوندهای حساب در موبایل (آذرِ ۱۴۰۵) — داشبورد، ویرایشِ پروفایلِ هر نقش، آگهی‌ها،
                علاقه‌مندی‌ها و حساب کاربری؛ همان فهرستِ منوی دسکتاپ (userMenu) */}
            {user && (
              <ul className="m-0 mt-3 grid list-none grid-cols-2 gap-2 p-0">
                {userMenu().map((item, i) => (
                  <Fragment key={item.href}>
                  <li>
                    <Link prefetch={false} href={item.href} onClick={() => setMobileOpen(false)}
                      className="flex min-h-11 items-center gap-2 rounded-xl border border-line/[.08] bg-white/70 px-3 text-sm font-semibold text-ink no-underline transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                      <span aria-hidden className="shrink-0" style={{ color: GOLD }}>{item.icon}</span>
                      <span className="min-w-0 leading-tight">{item.label}</span>
                    </Link>
                  </li>
                  {i === 0 && menuEdits && <EditProfileMenu variant="tile" edits={menuEdits} onNavigate={() => setMobileOpen(false)} />}
                  </Fragment>
                ))}
              </ul>
            )}
          </div>

          {/* Navigation section — light explore-menu style cards, 4 per row */}
          <div style={{ padding: '0 16px 8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '8px' }}>
              {mobileLinks.map((item, i) => (
                <Link prefetch={false} key={i} href={item.href}
                  onClick={isClosedSection(item.href) ? blockClick : () => setMobileOpen(false)}
                  {...(isClosedSection(item.href) ? closedLinkProps : {})}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px',
                    padding: '12px 5px', borderRadius: '14px',
                    background: 'rgba(255,255,255,0.72)',
                    border: '1px solid rgba(28,28,26,0.07)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 2px 10px rgba(28,28,26,0.04)',
                    textDecoration: 'none', position: 'relative', overflow: 'hidden',
                    transition: 'background 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease',
                    ...(isClosedSection(item.href) ? CLOSED_STYLE : {}),
                  }}
                  onMouseEnter={e => {
                    const el = e.currentTarget as HTMLElement;
                    el.style.background = `rgb(${item.color} / .06)`;
                    el.style.borderColor = `rgb(${item.color} / .20)`;
                    el.style.boxShadow = `inset 0 1px 0 rgba(255,255,255,0.9), 0 6px 20px rgb(${item.color} / .13)`;
                  }}
                  onMouseLeave={e => {
                    const el = e.currentTarget as HTMLElement;
                    el.style.background = 'rgba(255,255,255,0.72)';
                    el.style.borderColor = 'rgba(28,28,26,0.07)';
                    el.style.boxShadow = 'inset 0 1px 0 rgba(255,255,255,0.9), 0 2px 10px rgba(28,28,26,0.04)';
                  }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: `rgb(${item.color} / .13)`, border: `1px solid rgb(${item.color} / .18)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: `rgb(${item.color})`, flexShrink: 0 }}>
                    {item.icon}
                  </div>
                  <span style={{ fontSize: '11.6px', fontWeight: 700, color: 'rgba(28,28,26,0.72)', textAlign: 'center', lineHeight: 1.25 }}>{item.label}</span>
                  {/* ⚠️ نشانِ «LIVE» این‌جا بود و همیشه روشن می‌ماند (live: true ثابت)، چه
                      پخشی در جریان بود چه نه. ادعای بی‌پشتوانه برداشته شد. */}
                </Link>
              ))}
            </div>
          </div>

          {/* Bottom promo — pinned to bottom */}
          <div style={{ margin: '20px 20px calc(14px + env(safe-area-inset-bottom))', marginTop: 'auto', padding: '18px 20px', background: 'var(--brand-tint-2)', border: '1px solid var(--brand-line)', borderRadius: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'rgba(28,28,26,0.78)' }}>اولین پلتفرم تخصصی بیلیارد ایران</div>
              <div style={{ fontSize: '11px', color: 'rgba(28,28,26,0.42)', marginTop: '2px' }}>خانه‌ی دیجیتال جامعه‌ی بیلیارد کشور</div>
            </div>
            <Link prefetch={false} href="/register" onClick={() => setMobileOpen(false)} style={{ fontSize: '13px', color: '#fff', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px', background: GOLD, borderRadius: '20px', padding: '8px 16px', whiteSpace: 'nowrap' }}>
              ثبت‌نام <ArrowLeft size={10} />
            </Link>
          </div>
        </div>
      )}

      {/* Stories — home only, slides down when search opens */}
      {isHomePage && (
        <div ref={barRef} className="hero-stories-bar" style={{
          position: 'fixed',
          top: searchOpen ? 'calc(130px + env(safe-area-inset-top))' : 'calc(72px + env(safe-area-inset-top))',
          left: 0, right: 0, zIndex: 49,
          padding: '6px clamp(16px,3vw,32px) 4px',
          background: 'linear-gradient(to bottom,rgba(4,2,10,0.48) 0%,rgba(4,2,10,0) 100%)',
          opacity: 1, pointerEvents: 'auto',
          transition: 'top 0.38s cubic-bezier(0.22,1,0.36,1)',
        }}>
          <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
            <Stories />
          </div>
        </div>
      )}

      {!isHomePage && <div style={{ height: 'calc(72px + env(safe-area-inset-top))' }} />}
    </>
  );
}
