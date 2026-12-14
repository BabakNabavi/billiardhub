'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { notify, askText } from '../../../lib/ui/dialogs'
import Select from '../../../components/ui/Select'
import VerificationBadges from '../../../components/VerificationBadges'
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronDown, Check,
  LayoutDashboard, FileText, Grid3X3, Clock, CalendarDays, Trophy,
  Camera, GraduationCap, AlertTriangle, Trash2, Building2, Phone,
  Plus, Pencil, Eye, Upload, CheckCircle, XCircle, ImageIcon, Settings,
  Loader2, Wallet, MapPin, MessageSquare, CalendarClock, RadioTower,
} from 'lucide-react';
import ClubFinance from '../../../components/club/ClubFinance';
import SmsToMembers from '../../../components/club/SmsToMembers';
import ClubSchedule from '../../../components/club/ClubSchedule';
import { rejectLabel } from '../../../lib/moderation/reasons';
import api from '../../../lib/api';
import ProvinceCitySelect from '../../../components/ProvinceCitySelect';
import SiteAddressField, { type SlugStatus } from '../../../components/SiteAddressField';
import DragScroll from '../../../components/ui/DragScroll';
import { provinceOfCity, telPrefix, normalizeLocalPhone } from '../../../lib/iran-geo';
import { useAuthStore } from '../../../store/auth.store';
import { formatCard, isValidCard, bankOfCard, formatIban, isValidIban, bankOfIban, prettyIban } from '../../../lib/bank';
import { apiFetch } from '../../../lib/http';
import { sortTables } from '../../../lib/tables/order';
import { closureState, closureLabel, activeOption, isOptionDisabled } from '../../../lib/booking/closure';
import type { ClosureOption } from '../../../lib/booking/closure';
import { bookingStartsAt, computeRefund } from '../../../lib/finance/cancellation';
import FaTimeSelect from '../../../components/ui/FaTimeSelect';
import ClubLogo from '../../../components/club/ClubLogo';
import { Card, SectionTitle, InputField, SelectField, TimeField, ClosedToggle, SaveBtn } from '../../../components/dashboard/club/fields';
import HoursTab from '../../../components/dashboard/club/HoursTab';
import GalleryTab from '../../../components/dashboard/club/GalleryTab';
import TournamentRegistrations from '../../../components/dashboard/club/TournamentRegistrations';
import { LiveChannelsPanel } from '../../../components/dashboard/club/live/LiveChannelsPanel';
import TournamentPoster from '../../../components/dashboard/club/TournamentPoster';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import JalaliDatePicker from '../../../components/ui/JalaliDatePicker';
import { toJalali, jalaliToGregorian, faDate, faTimeRange } from '../../../lib/jalali';
import FaNumberInput, { toFa as faDigit, groupFa, amountInWords } from '../../../components/ui/FaNumberInput';
import { ClubLocationCard } from '../../../components/club/ClubLocationNotice';
import { ClubCompleteness } from '../../../components/business/ClubCompleteness';
import {
  GAME_TYPE_LABELS, STATUS_LABELS, STATUS_COLORS, formatFee,
  type Tournament, type GameType,
} from '../../../lib/mock-tournaments';
import {
  DISCIPLINE_CHOICES, defaultFormat, formatLabel, formatIsLatin, KIND_LABELS,
  kindsFor, kindOf, optionsForKind, normalizeDiscipline, posterFor, type Discipline,
} from '../../../lib/tournaments/formats';

const GOLD = '#C7A66A';
const DARK = '#1A1A18';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Club {
  id: string; name: string; city: string; isActive: boolean;
  verificationStatus?: string; rejectionReason?: string | null;
  bankCard?: string; bankCardOwner?: string; bankName?: string; iban?: string; licenseNumber?: string;
  logo?: string; slug?: string;
}


/* شکل واقعی رکورد رزرو. `startTime`/`endTime` هیچ‌وقت وجود نداشتند —
   تاریخ در `bookingDate` و ساعت‌ها در `timeSlots` («۱۸,۱۹,۲۰») ذخیره
   می‌شوند و مبلغ در `final_amount`. */
interface Booking {
  id: string; tableType: string; tableNumber: number | null;
  tableTypeKey?: string | null;
  bookingDate: string; timeSlots: string | null;
  status: string; totalPrice: number; final_amount?: number;
  booking_reference?: string | null;
  user: { firstName: string; lastName: string; phone: string; } | null;
}

interface DiscountRule { id: string; startTime: string; endTime: string; percent: number; label: string; }

interface Table {
  id: string; number: number; name: string; type: string;
  brand: string; model: string; pricePerHour: number; isActive: boolean;
  photoDataUrl?: string;
  discountRules?: DiscountRule[];
  /* هزینه‌ی بازیکن اضافه در سطح میز — undefined یعنی از باشگاه ارث می‌برد */
  playerSurchargeEnabled?: boolean;
  playerSurchargePercent?: number;
  playerSurchargeFrom?: number;
  /* رزرو همین میز بسته است — میز می‌ماند، ولی در صفحه‌ی رزرو نیست */
  reservationClosed?: boolean;
}

interface WorkingDay { isOpen: boolean; open: string; close: string; }
type WorkingHours = Record<string, WorkingDay>;


interface CoachEntry {
  id: string; name: string; title: string; exp: string; bio: string;
  /* افزودن مربی حالا دعوت است؛ تا نپذیرد در صفحه‌ی عمومی نیست. */
  status?: 'pending' | 'accepted' | 'rejected';
}
interface ApiCoach {
  id: string; firstName: string; lastName: string;
  city?: string; bio?: string; verificationStatus?: string;
  coachProfile?: { specialty?: string; experience?: string; sessionPrice?: number; };
}

interface ClubStats {
  members: string; tournaments: string; yearsActive: string; dailyCapacity: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const DAYS = [
  { key: 'saturday',  label: 'شنبه'     },
  { key: 'sunday',    label: 'یکشنبه'   },
  { key: 'monday',    label: 'دوشنبه'   },
  { key: 'tuesday',   label: 'سه‌شنبه'  },
  { key: 'wednesday', label: 'چهارشنبه' },
  { key: 'thursday',  label: 'پنجشنبه'  },
  { key: 'friday',    label: 'جمعه'     },
];

const DEFAULT_HOURS: WorkingHours = Object.fromEntries(
  DAYS.map(d => [d.key, { isOpen: true, open: '09:00', close: '24:00' }])
);

const DEFAULT_STATS: ClubStats = {
  members: '', tournaments: '', yearsActive: '', dailyCapacity: '',
};

const BOOKING_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  pending:   { label: 'در انتظار تأیید', color: '#92600A', bg: '#FEF3C7' },
  confirmed: { label: 'تأیید شده',       color: '#1D4ED8', bg: '#DBEAFE' },
  active:    { label: 'در حال استفاده',  color: '#166534', bg: '#DCFCE7' },
  completed: { label: 'تکمیل شده',       color: '#4B5563', bg: '#F3F4F6' },
  cancelled: { label: 'لغو شده',         color: '#991B1B', bg: '#FEE2E2' },
};

const TABLE_TYPE_LABELS: Record<string, string> = {
  snooker:     'اسنوکر',
  pocket:      'پاکت بیلیارد',
  highball:    'هی‌بال',
  vip_snooker: 'VIP اسنوکر',
  vip_pocket:  'VIP پاکت',
  air_hockey:  'ایرهاکی',
  playstation: 'پلی‌استیشن',
};

const TYPE_CHIP_STYLE: Record<string, { bg: string; border: string; color: string }> = {
  snooker:     { bg: 'rgba(199,166,106,0.12)', border: 'rgba(199,166,106,0.45)', color: '#7A5C20' },
  pocket:      { bg: 'rgba(6,182,212,0.10)',   border: 'rgba(6,182,212,0.40)',   color: '#0e7490' },
  highball:    { bg: 'rgba(167,139,250,0.12)', border: 'rgba(167,139,250,0.45)', color: '#6d28d9' },
  vip_snooker: { bg: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.45)',  color: '#92600A' },
  vip_pocket:  { bg: 'rgba(251,146,60,0.12)',  border: 'rgba(251,146,60,0.45)',  color: '#9a3412' },
  air_hockey:  { bg: 'rgba(48,197,90,0.10)',   border: 'rgba(48,197,90,0.40)',   color: '#166534' },
  playstation: { bg: 'rgba(99,102,241,0.10)',  border: 'rgba(99,102,241,0.35)',  color: '#6366f1' },
};

function numberToFarsi(n: number): string {
  if (!n || n <= 0) return '';
  const ones = ['','یک','دو','سه','چهار','پنج','شش','هفت','هشت','نه','ده','یازده','دوازده','سیزده','چهارده','پانزده','شانزده','هفده','هجده','نوزده'];
  const tens_ = ['','','بیست','سی','چهل','پنجاه','شصت','هفتاد','هشتاد','نود'];
  const hunds = ['','صد','دویست','سیصد','چهارصد','پانصد','ششصد','هفتصد','هشتصد','نهصد'];
  const j = (a: string[]) => a.filter(Boolean).join(' و ');
  function lt1k(x: number): string {
    if (x < 20) return ones[x] ?? '';
    if (x < 100) return j([tens_[Math.floor(x/10)] ?? '', x%10 ? ones[x%10]??'' : '']);
    return j([hunds[Math.floor(x/100)] ?? '', x%100 ? lt1k(x%100) : '']);
  }
  if (n < 1000) return lt1k(n);
  if (n < 1_000_000) { const k=Math.floor(n/1000),r=n%1000; return j([k===1?'هزار':`${lt1k(k)} هزار`,r?lt1k(r):'']); }
  const m=Math.floor(n/1_000_000),r=n%1_000_000;
  return j([m===1?'یک میلیون':`${lt1k(m)} میلیون`,r?numberToFarsi(r):'']);
}

const TYPE_TO_CLUB_FIELD: Record<string, string> = {
  snooker:     'snookerTables',
  pocket:      'pocketTables',
  highball:    'highballTables',
  vip_snooker: 'vipSnookerTables',
  vip_pocket:  'vipPocketTables',
  air_hockey:  'airHockeyTables',
  playstation: 'playstations',
};

function toPersianDate(s: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(s));
  } catch { return s; }
}


/* عددهای داخل یک متن آزاد را فارسی می‌کند — و در صورت نیاز
   سه‌رقم‌جدا. فقط رشته‌های رقمی دست می‌خورند، پس بقیه‌ی متن (و حتی
   ایموجی و علائم) دست‌نخورده می‌ماند.

   `group` برای جوایز است: مبلغ بی‌جداکننده خوانده نمی‌شود. برای
   قوانین خاموش است چون «قانون ۳» نباید «۳» بماند ولی «۱٬۲۳۴» هم
   نمی‌خواهیم وقتی شماره‌ی بند است. */
function faDigitsInText(s: string, group = false): string {
  return s.replace(/\d+/g, m => {
    const t = group && m.length > 3 ? Number(m).toLocaleString('en-US').replace(/,/g, '٬') : m
    return t.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)
  })
}

function compressImage(file: File): Promise<string> {
  return new Promise(resolve => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const MAX = 900;
      const scale = Math.min(MAX / img.width, MAX / img.height, 1);
      const canvas = document.createElement('canvas');
      canvas.width  = Math.round(img.width  * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    img.src = url;
  });
}

// ── Shared UI ─────────────────────────────────────────────────────────────────

// ── Main ──────────────────────────────────────────────────────────────────────

type TabKey = 'dashboard' | 'info' | 'tables' | 'hours' | 'bookings' | 'schedule' | 'finance' | 'live' | 'tournaments' | 'gallery' | 'coaches' | 'sms';

/* ردیف مسابقه در دیتابیس (snake_case) — جدول tournaments، مهاجرت ۰۲۶ */
interface DbTournament {
  id: string; club_id: string; title: string; description?: string | null;
  discipline?: string; max_players: number; entry_fee: number;
  prize?: string | null; rules?: string | null; cover_url?: string | null;
  venue?: string | null; city?: string | null;
  starts_at?: string | null; registration_ends_at?: string | null;
  registration_starts_at?: string | null;
  status: string; seatsLeft?: number; match_format?: string | null;
}

/* برچسب فرمت از منبع واحد می‌آید (`lib/tournaments/formats`) — همان
   جایی که فرم و اعتبارسنجی سرور هم از آن می‌خوانند. پیش‌تر همین
   جدول سه‌جا تکرار شده بود و هر بار که فرمت تازه‌ای اضافه می‌شد،
   یکی از آن سه از قلم می‌افتاد. */

/* نگاشت وضعیت‌های سرور به همان چیزی که این صفحه از قبل می‌شناسد */
const T_STATUS: Record<string, Tournament['status']> = {
  draft: 'upcoming', published: 'upcoming',
  registration_open: 'registration_open',
  registration_closed: 'bracket_ready',
  ongoing: 'live',
  completed: 'finished', cancelled: 'finished',
};

/* `starts_at` یک timestamptz است. برای فرم باید دوباره به همان قالبی
   برگردد که `JalaliDatePicker` می‌فهمد («۱۴۰۵/۵/۱۵»)، وگرنه ویرایش یک
   مسابقه‌ی موجود تاریخش را خالی نشان می‌دهد.

   تفکیک اجزا در وقت تهران انجام می‌شود، نه UTC: مسابقه‌ی ساعت ۱ بامداد
   با `toISOString()` روز قبل خوانده می‌شد. */
function isoToTehranParts(iso: string): { jy: number; jm: number; jd: number; hh: string; mm: string } | null {
  try {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran', calendar: 'gregory',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(iso)).reduce<Record<string, string>>((a, x) => (a[x.type] = x.value, a), {});
    const [jy, jm, jd] = toJalali(Number(p.year), Number(p.month), Number(p.day));
    return { jy, jm, jd, hh: (p.hour === '24' ? '00' : p.hour!), mm: p.minute! };
  } catch { return null; }
}

function fromDbTournament(r: DbTournament): Tournament {
  const parts = r.starts_at ? isoToTehranParts(r.starts_at) : null;
  const deadline = r.registration_ends_at ? isoToTehranParts(r.registration_ends_at) : null;
  const opens = r.registration_starts_at ? isoToTehranParts(r.registration_starts_at) : null;
  return {
    id: r.id,
    clubId: r.club_id, clubName: r.venue ?? '',
    banner: r.cover_url || posterFor(normalizeDiscipline(r.discipline)),
    /* نشانی خام پوستر هم نگه داشته می‌شود: `banner` همیشه پر است
       (با پیش‌فرض)، پس از رویش نمی‌شود فهمید باشگاه‌دار پوستری
       گذاشته یا نه — و فرم ویرایش دقیقا همین را لازم دارد. */
    coverUrl: r.cover_url ?? '',
    name: r.title, description: r.description ?? '',
    gameType: normalizeDiscipline(r.discipline),
    date: parts ? `${parts.jy}/${parts.jm}/${parts.jd}` : '',
    startTime: parts ? `${parts.hh}:${parts.mm}` : '',
    registrationDeadline: deadline ? `${deadline.jy}/${deadline.jm}/${deadline.jd}` : '',
    registrationDeadlineTime: deadline ? `${deadline.hh}:${deadline.mm}` : '',
    regOpenDate: opens ? `${opens.jy}/${opens.jm}/${opens.jd}` : '',
    regOpenTime: opens ? `${opens.hh}:${opens.mm}` : '',
    maxPlayers: (r.max_players as Tournament['maxPlayers']),
    entryFee: r.entry_fee,
    prizeInfo: r.prize ?? '', rules: r.rules ?? '', matchFormat: r.match_format ?? '',
    paymentMethod: 'online',
    cardNumber: '', cardHolder: '', bankName: '',
    status: T_STATUS[r.status] ?? 'upcoming',
    /* وضعیت خام دیتابیس هم نگه داشته می‌شود.
       `T_STATUS` چند وضعیت را روی یکی می‌نگارد (مثلا `draft` و
       `published` هر دو «upcoming» می‌شوند)، پس از روی مقدار نگاشته
       نمی‌شود فهمید مسابقه منتشر شده یا نه — و دکمه‌ی انتشار دقیقا
       همین را لازم دارد. */
    rawStatus: r.status,
    /* زمان خام باز شدن ثبت‌نام. `regOpenDate` شمسی نمایشی است و با
       آن نمی‌شود فهمید زمان‌بندی گذشته یا هنوز نیامده — و دکمه‌ی
       انتشار دقیقا همین را لازم دارد. */
    rawRegOpen: r.registration_starts_at ?? '',
    /* ظرفیت پرشده از سرور می‌آید — شمارش محلی قابل اتکا نیست */
    registeredCount: Math.max(0, r.max_players - (r.seatsLeft ?? r.max_players)),
  } as Tournament & { rawStatus: string; rawRegOpen: string };
}

export default function ClubDashboardPage() {
  const router = useRouter();
  const { user, _hydrated, authChecked } = useAuthStore();

  /* نام مدیر باشگاه = نام و نام خانوادگی همان شخصی که موقع ثبت‌نام
     احراز هویت شده. این فیلد ویرایش‌پذیر نیست؛ اگر باشد، باشگاه می‌تواند
     زیر نام کسی معرفی شود که استعلام‌ها به نامش گرفته نشده. سرور هم
     مستقلا همین مقدار را می‌نویسد (app/api/clubs/[id]/route.ts)، پس
     این‌جا فقط بازتاب همان است، نه تنها خط دفاع. */
  const verifiedManagerName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();

  /* بدون این گارد، کاربر لاگین‌نشده برای همیشه در «در حال بارگذاری» می‌ماند.
     ── چرا `authChecked` هم لازم است ──
     `_hydrated` فقط یعنی localStorage خوانده شد. اگر ذخیره‌گاه پاک
     شده باشد ولی کوکی نشست زنده باشد — که در سافاری آی‌اواس عادی
     است — همین گارد کاربر کاملا واردشده را به /login می‌فرستاد،
     و چون بلافاصله برمی‌گشت، نتیجه‌اش یک صفحه‌ی سفید بود.

     حالا تا وقتی سرور جواب نداده، تصمیمی گرفته نمی‌شود. */
  useEffect(() => {
    if (_hydrated && authChecked && !user) router.push('/login');
  }, [_hydrated, authChecked, user, router]);

  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);
  /* خطای خواندن فهرست باشگاه‌ها با «هنوز باشگاهی ثبت نکردی» یکی نیست */
  const [clubsError, setClubsError] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [clubDropdownOpen, setClubDropdownOpen] = useState(false);

  // Bookings
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsError, setBookingsError] = useState('');
  const [bookingFilter, setBookingFilter] = useState('all');
  /* بستن رزرو آنلاین: '' = باز | 'always' = همیشه بسته | عدد = بسته تا آن timestamp */
  const [reserveClosedUntil, setReserveClosedUntil] = useState<string>('');
  const [closureBusy, setClosureBusy] = useState(false);
  /* «رزرو امروز بسته» — برخلاف بالایی روی سرور ذخیره می‌شود */
  const [closeToday, setCloseToday] = useState(false);
  const [closeTodayBusy, setCloseTodayBusy] = useState(false);
  const [closeTodayMsg, setCloseTodayMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* شماره‌ی دریافت پیامک — می‌تواند با شماره‌ی مالک فرق کند */
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Tables
  const [tables, setTables] = useState<Table[]>([]);
  const [showTableForm, setShowTableForm] = useState(false);
  /* surchargeFrom/Percent خالی ⇒ «از باشگاه ارث ببر» */
  const [tableForm, setTableForm] = useState({ number: '', type: 'snooker', brand: '', model: '', pricePerHour: '', surchargeFrom: '', surchargePercent: '', reservationClosed: false });
  const [tableLoading, setTableLoading] = useState(false);
  const [tableFormError, setTableFormError] = useState('');
  const [tablesSaving, setTablesSaving] = useState(false);
  const [tablesError, setTablesError] = useState('');
  /* هزینه‌ی بازیکن اضافه — تنظیم باشگاه */
  const [surcharge, setSurcharge] = useState({ enabled: true, percent: '15', from: '2' });
  const [surchargeSaving, setSurchargeSaving] = useState(false);
  const [surchargeSaved, setSurchargeSaved] = useState(false);
  const [surchargeError, setSurchargeError] = useState('');
  /* استعلام شبا از شماره کارت */
  const [ibanBusy, setIbanBusy] = useState(false);
  const [ibanMsg, setIbanMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* حساب تأییدشده قفل است: دکمه‌های استعلام خاموش و فیلدها فقط‌خواندنی.
     تا امروز دکمه بعد از استعلام موفق هم روشن می‌ماند و کاربر می‌توانست
     بی‌نهایت بار استعلام بگیرد — هر بار یک واحد از اعتبار سرویس. */
  const [ibanVerified, setIbanVerified] = useState(false);
  /* پیش‌تر راه خروجی در همین صفحه بود («تغییر حساب») تا کسی که حسابش
     عوض شده گیر نیفتد. ولی همان راه یعنی استعلام نامحدود و هزینه‌ی
     نامحدود؛ حالا خروج از قفل تیکت پشتیبانی است. این حالت فقط برای
     پنجره‌ی کوتاه پس از استعلام ناموفق نگه داشته شده. */
  const [bankEditing, setBankEditing] = useState(false);
  const bankLocked = ibanVerified && !bankEditing;

  /* استعلام کد پستی */
  const [postalBusy, setPostalBusy] = useState(false);
  const [postalMsg, setPostalMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* کد پستی‌ای که استعلامش موفق بوده. تا وقتی همان است، دکمه خاموش
     می‌ماند: هر فراخوان اعتبار سرویس را می‌سوزاند و نتیجه‌اش هم
     همان است. با تغییر کد پستی خودبه‌خود دوباره روشن می‌شود. */
  const [postalDone, setPostalDone] = useState('');
  /* قفل ماندگار کد پستی — از سرور می‌آید و رفرش بازش نمی‌کند */
  const [postalVerified, setPostalVerified] = useState(false);

  /* موقعیت مکانی — مبنای «نزدیک‌ترین باشگاه» در فهرست باشگاه‌ها.
     تا امروز فقط در فرم ثبت اولیه قابل تعیین بود؛ باشگاهی که آن‌جا
     رد می‌کرد، برای همیشه مختصات ۰٬۰ می‌ماند و در مرتب‌سازی بر اساس
     فاصله اصلا دیده نمی‌شد. */
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMsg, setGeoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /* آپلود مدرک جواز کسب */
  const [licUploading, setLicUploading] = useState(false);
  const [licDocName, setLicDocName] = useState('');
  const [licDocMsg, setLicDocMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [needsIdentity, setNeedsIdentity] = useState(false);
  /* استعلام جواز از این‌جا برداشته شد — کار ادمین است، نه صاحب
     باشگاه. توضیحش کنار بخش بارگذاری جواز آمده. */
  const [tablePhotoDataUrl, setTablePhotoDataUrl] = useState('');
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    number: '', type: 'snooker', brand: '', model: '', pricePerHour: '', photoDataUrl: '',
    /* هزینه‌ی بازیکن اضافه در فرم *افزودن* بود ولی در فرم *ویرایش* نبود،
       یعنی باشگاه‌دار پس از ثبت میز راهی برای اصلاحش نداشت. */
    surchargeFrom: '', surchargePercent: '',
    reservationClosed: false,
  });
  const [editDiscounts, setEditDiscounts] = useState<DiscountRule[]>([]);
  const [editDiscountForm, setEditDiscountForm] = useState({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' });

  // Club info
  const [clubInfo, setClubInfo] = useState({
    name: '', managerName: '', description: '', address: '', province: '', city: '',
    /* «کشور» از فرم برداشته شد — همه ایران‌اند. جایش کد پستی آمد که
       آدرس و مختصات را از استعلام می‌آورد. */
    postalCode: '', addressNote: '', phone: '', website: '', timezone: 'Asia/Tehran',
    snookerTables: '0', pocketTables: '0', highballTables: '0',
    vipSnookerTables: '0', vipPocketTables: '0', airHockeyTables: '0',
    dartBoards: '0', playstations: '0',
    hasCafe: false, hasParking: false, hasWifi: false, hasProfessionalCoach: false,
    specialFeatures: '',
    bankCard: '', bankCardOwner: '', bankName: '', iban: '', licenseNumber: '',
    /* نشانی کوتاه صفحه‌ی باشگاه. موقع ثبت باشگاه گرفته می‌شد ولی بعد
       از آن هیچ‌جا دیده و ویرایش نمی‌شد. */
    slug: '',
  });
  const [infoSaving, setInfoSaving] = useState(false);
  /* نتیجه‌ی ذخیره باید دیده شود؛ تا امروز خطا بی‌صدا بلعیده می‌شد و
     باشگاه‌دار خیال می‌کرد ذخیره شده. */
  const [infoMsg, setInfoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle');

  // Stats
  const [clubStats, setClubStats] = useState<ClubStats>(DEFAULT_STATS);
  const [statsSaving, setStatsSaving] = useState(false);
  const [statsMsg, setStatsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* اعضا و مسابقات شمرده می‌شوند، نه تایپ — از /api/clubs/:id/stats.
     `null` یعنی هنوز نیامده، که با صفر فرق دارد: نباید لحظه‌ای «۰ عضو»
     نشان بدهیم و بعد عدد واقعی بپرد. */
  const [liveStats, setLiveStats] = useState<{ members: number; tournaments: number; bookings: number } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  /* حذف مسابقه — تأیید در پنجره‌ی خود پنل، نه `confirm` مرورگر */
  /* کدام مسابقه‌ی پایان‌یافته باز است — خالی یعنی همه جمع */
  const [openPast, setOpenPast] = useState('');
  const [delTourn, setDelTourn] = useState<{ id: string; name: string } | null>(null);
  const [delTournBusy, setDelTournBusy] = useState(false);
  const [delTournMsg, setDelTournMsg] = useState('');

  // Working hours
  const [hoursForm, setHoursForm] = useState<WorkingHours>(DEFAULT_HOURS);
  const [hoursSaving, setHoursSaving] = useState(false);
  const [hoursError, setHoursError] = useState('');

  // Tournaments
  const [myTournaments, setMyTournaments] = useState<Tournament[]>([]);
  const [tournamentTab, setTournamentTab] = useState<'list' | 'create'>('list');
  const [tForm, setTForm] = useState({
    name: '', description: '', gameType: 'snooker' as GameType,
    date: '', startTime: '', registrationDeadline: '', registrationDeadlineTime: '23:59',
    /* ── باز شدن ثبت‌نام ──
       `now` یعنی با انتشار همان لحظه باز می‌شود. `scheduled` یعنی
       مسابقه در «بزودی» می‌ماند و سر ساعت زیر خودش باز می‌شود
       (مهاجرت ۰۷۵). */
    regOpenMode: 'now' as 'now' | 'scheduled',
    regOpenDate: '', regOpenTime: '10:00',
    maxPlayers: '16', entryFee: '', prizeInfo: '', rules: '', matchFormat: 'bo5',
    /* خالی یعنی «پوستر پیش‌فرض همان بازی» */
    coverUrl: '',
    paymentMethod: 'card_transfer' as 'online' | 'card_transfer',
    cardNumber: '', cardHolder: '', bankName: '',
  });
  const [tLoading, setTLoading] = useState(false);
  /* خطای فرم مسابقه — درون صفحه، نه پنجره‌ی خود مرورگر */
  const [tError, setTError] = useState('');
  /* ── ویرایش مسابقه ──
     شناسه‌ی مسابقه‌ای که در حال ویرایش است؛ خالی یعنی فرم در حالت
     «ساخت» است. تا امروز هیچ راهی برای اصلاح مسابقه‌ی ساخته‌شده
     نبود: یک غلط تایپی در عنوان یا قانونی که جا افتاده بود، فقط با
     لغو و ساخت دوباره درست می‌شد — و مسابقه‌ای که ثبت‌نام داشت
     اصلا قابل لغو نبود. مسیر PATCH از قبل وجود داشت و بی‌استفاده
     مانده بود. */
  const [tEditingId, setTEditingId] = useState('');
  /* شناسه‌ی مسابقه‌ای که وضعیتش در حال تغییر است */
  const [tStatusBusy, setTStatusBusy] = useState('');

  /* state گالری (آلبوم، عکس، استوری، لوگو) در خود GalleryTab است
     — هیچ‌جای دیگر این صفحه به آن‌ها کار ندارد. */

  // Time discounts
  // DiscountRule defined at top level — see below component
  const [discounts, setDiscounts] = useState<DiscountRule[]>([]);
  const [discountForm, setDiscountForm] = useState({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' });


  // Coaches
  const [coaches, setCoaches] = useState<CoachEntry[]>([]);
  const [showCoachPicker, setShowCoachPicker] = useState(false);
  const [availableCoaches, setAvailableCoaches] = useState<ApiCoach[]>([]);
  const [coachSearch, setCoachSearch] = useState('');
  const [loadingCoaches, setLoadingCoaches] = useState(false);

  // ── LocalStorage helpers ───────────────────────────────────────────────────

  const lsKey = useCallback((type: string) =>
    `club-${type}-${selectedClub?.id ?? 'none'}`, [selectedClub]);


  /* ── مربیان باشگاه روی سرور ذخیره می‌شوند ──
     تا امروز فقط در `localStorage` خود باشگاه‌دار می‌نشستند و صفحه‌ی
     عمومی باشگاه هم همان کلید را از `localStorage` **بازدیدکننده**
     می‌خواند — که همیشه خالی است. یعنی این فهرست را هیچ‌کس جز خود
     باشگاه‌دار، روی همان مرورگر، نمی‌دید. */
  const [coachesError, setCoachesError] = useState('');
  /* تا فهرست از سرور نرسیده، «هنوز مربی‌ای اضافه نشده» دروغ است */
  const [coachesReady, setCoachesReady] = useState(false);
  /* ── چرا «یک تغییر» و نه «کل فهرست» ──
     پیش‌تر این‌جا کل آرایه با `PUT /clubs/:id` می‌رفت. آرایه لحظه‌ی
     انتخاب باشگاه خوانده شده بود، پس هر ردیفی که در این فاصله اضافه
     شده بود — مثلا مربی‌ای که خودش پذیرفته، یا افزودنی از دستگاه
     دیگر — با اولین ذخیره بی‌صدا حذف می‌شد. حذف را نمی‌شود از «ندیدن»
     تشخیص داد، پس نیت باید صریح برود.

     پاسخ همان آرایه‌ای است که واقعا ذخیره شد و مستقیم می‌نشیند؛ حالت
     خوش‌بینانه عمدا نداریم چون پاسخ سریع است و حدس اشتباه این‌جا
     یعنی نشان‌دادن وضعیت دعوتی که وجود ندارد. */
  /* شناسه‌ی ردیفی که همین حالا تغییر می‌کند — پرچم سراسری همه‌ی
     دکمه‌ها را با هم خاموش می‌کرد و معلوم نبود کدام ردیف مشغول است. */
  const [coachBusyId, setCoachBusyId] = useState('');
  const coachBusy = coachBusyId !== '';
  /* شناسه‌ی باشگاه انتخابی در یک ref — تا پاسخ دیررس باشگاه قبلی
     روی فهرست باشگاه تازه ننشیند. */
  const selectedClubRef = useRef<string | null>(null);
  useEffect(() => { selectedClubRef.current = selectedClub?.id ?? null; }, [selectedClub]);
  const mutateCoaches = useCallback(async (
    body: { add: CoachEntry } | { removeId: string },
    rowId: string,
  ) => {
    if (!selectedClub) return;
    /* ⚠️ باشگاه ممکن است وسط درخواست عوض شود؛ نشاندن پاسخ روی state
       بدون این مقایسه، فهرست باشگاه قبلی را زیر باشگاه تازه
       می‌گذاشت. */
    const cid = selectedClub.id;
    setCoachBusyId(rowId);
    setCoachesError('');
    try {
      const r = await api.patch(`/clubs/${cid}/coaches`, body);
      const saved = (r.data as { coaches?: unknown } | undefined)?.coaches;
      if (selectedClubRef.current === cid && Array.isArray(saved)) setCoaches(saved as CoachEntry[]);
      try { localStorage.removeItem(lsKey('coaches')); } catch { /* ignore */ }
    } catch (e) {
      const res = (e as { response?: { data?: { message?: string; coaches?: unknown } } })?.response;
      /* سرور در خطاهای «نسخه‌ات کهنه است» فهرست درست را هم می‌دهد —
         وگرنه پنل روی ردیفی گیر می‌کرد که دیگر وجود ندارد. */
      if (selectedClubRef.current === cid && Array.isArray(res?.data?.coaches)) {
        setCoaches(res.data.coaches as CoachEntry[]);
      }
      setCoachesError(res?.data?.message ?? 'ذخیره‌ی مربیان روی سرور انجام نشد؛ دوباره تلاش کنید');
    } finally { setCoachBusyId(''); }
  }, [lsKey, selectedClub]);


  /* میزها روی سرور ذخیره می‌شوند (نه فقط در مرورگر) تا صفحه‌ی رزرو
     دقیقا همین‌ها را ببیند. state خوش‌بینانه به‌روز می‌شود و بعد با
     ردیف‌های واقعی سرور (که شناسه‌ی دائمی دارند) جایگزین می‌گردد. */
  const saveTables = useCallback(async (next: Table[]) => {
    setTables(next);
    if (!selectedClub) return;
    setTablesSaving(true);
    try {
      const r = await api.post(`/clubs/${selectedClub.id}/tables/sync`, { tables: next });
      if (Array.isArray(r.data?.tables)) setTables(r.data.tables as Table[]);
      setTablesError('');
      try { localStorage.removeItem(lsKey('tables')); } catch {}
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setTablesError(msg || 'ذخیره‌ی میزها روی سرور انجام نشد؛ دوباره تلاش کنید');
      try { localStorage.setItem(lsKey('tables'), JSON.stringify(next)); } catch {}
    } finally { setTablesSaving(false); }
  }, [lsKey, selectedClub]);

  // ── Effects ───────────────────────────────────────────────────────────────

  /* ⚠️ ادمین تا آبان ۱۴۰۵ همیشه فهرست همه‌ی باشگاه‌ها را می‌گرفت و اولی انتخاب
     می‌شد: ادمینی که خودش باشگاه داشت روی باشگاه کس دیگری فرود می‌آمد. از وقتی
     سرور برای دست زدن به باشگاه دیگران کلید «clubs» می‌خواهد، این یعنی تب‌های
     ۴۰۳. حالا اول باشگاه‌های خودش؛ فقط اگر نداشت فهرست همه. */
  useEffect(() => {
    if (!user) return;
    const isAdmin = user.primaryRole === 'admin';
    const toList = (data: unknown): Club[] =>
      Array.isArray(data) ? data as Club[] : ((data as { data?: Club[] } | null)?.data ?? []);
    const load = async () => {
      setClubsError(false);
      try {
        let list: Club[] = [];
        try {
          list = toList((await api.get('/clubs/my-clubs')).data);
        } catch (e) {
          /* ادمین هنوز می‌تواند فهرست همه را ببیند؛ برای بقیه همان خطاست */
          if (!isAdmin) throw e;
        }
        if (isAdmin && list.length === 0) list = toList((await api.get('/clubs')).data);
        setClubs(list);
        if (list.length > 0) setSelectedClub(list[0] ?? null);
      } catch {
        setClubsError(true);
      } finally { setLoading(false); }
    };
    void load();
  }, [user]);

  useEffect(() => {
    if (!selectedClub) return;
    /* ⚠️ پیش از هر فچ: داده‌ی باشگاه قبلی باید برود. وگرنه در فاصله‌ی
       سوییچ تا رسیدن پاسخ، یک حذف/افزودن فهرست باشگاه قبلی را روی
       باشگاه تازه PUT می‌کرد. */
    setCoaches([]);
    setCoachesReady(false);

    // Fetch full club data to populate all info fields
    api.get(`/clubs/${selectedClub.id}`).then(r => {
      const c = r.data;
      setClubInfo({
        name: c.name ?? '',
        /* نام احرازشده بر مقدار ذخیره‌شده اولویت دارد تا state با آنچه
           نشان می‌دهیم و آنچه سرور می‌نویسد یکی بماند — وگرنه رکوردهای
           قدیمی که نام دستی داشتند تا اولین ذخیره ناهمخوان می‌مانند. */
        managerName: verifiedManagerName || (c.managerName ?? ''),
        description: c.description ?? '',
        address: c.address ?? '',
        province: c.province ?? provinceOfCity(c.city ?? ''),   // بک‌فیل استان از شهر برای باشگاه‌های قدیمی
        city: c.city ?? '',
        postalCode: c.postalCode ?? '',
        addressNote: c.addressNote ?? '',
        phone: c.phone ?? '',
        website: c.website ?? '',
        timezone: c.timezone ?? 'Asia/Tehran',
        snookerTables: String(c.snookerTables ?? 0),
        pocketTables: String(c.pocketTables ?? 0),
        highballTables: String(c.highballTables ?? 0),
        vipSnookerTables: String(c.vipSnookerTables ?? 0),
        vipPocketTables: String(c.vipPocketTables ?? 0),
        airHockeyTables: String(c.airHockeyTables ?? 0),
        dartBoards: String(c.dartBoards ?? 0),
        playstations: String(c.playstations ?? 0),
        hasCafe: c.hasCafe ?? false,
        hasParking: c.hasParking ?? false,
        hasWifi: c.hasWifi ?? false,
        hasProfessionalCoach: c.hasProfessionalCoach ?? false,
        specialFeatures: c.specialFeatures ?? '',
        bankCard: c.bankCard ?? '',
        bankCardOwner: c.bankCardOwner ?? '',
        bankName: c.bankName ?? '',
        iban: c.iban ?? '',
        licenseNumber: c.licenseNumber ?? '',
        slug: c.slug ?? '',
      });
      setInfoMsg(null);
      setSlugStatus('idle');

      setIbanVerified(!!c.ibanVerified);
      /* مختصات؛ صفر یعنی ثبت‌نشده، نه «جزیره‌ی صفر درجه» */
      setGeo(Number(c.latitude) && Number(c.longitude) ? { lat: Number(c.latitude), lon: Number(c.longitude) } : null);
      setGeoMsg(null);
      setBankEditing(false);
      setLicDocName(c.licenseDocumentUrl ? 'مدرک بارگذاری‌شده' : '');
      setLicDocMsg(null);
      setPostalMsg(null);
      /* قفل استعلام مال همین باشگاه بود؛ با عوض‌شدن باشگاه پاک شود */
      setPostalDone('');
      /* ولی قفل ماندگار از خود باشگاه خوانده می‌شود. بک‌فیل با
         `postalCode`: باشگاهی که کد پستی ثبت‌شده دارد، استعلامش
         قبلا موفق بوده — حتی اگر مهاجرت ۰۳۹ هنوز اجرا نشده باشد. */
      setPostalVerified(c.postalCodeVerified ?? /^\d{10}$/.test(String(c.postalCode ?? '')));
      /* باشگاهِ بی‌ساعت پیش‌فرض می‌گیرد، نه ساعتِ باشگاهِ قبلی‌ای که در فرم مانده بود
         (ذخیره‌ی بعدی آن را روی این باشگاه می‌نوشت) */
      setHoursForm(c.workingHours && typeof c.workingHours === 'object' ? c.workingHours : DEFAULT_HOURS);
      setSurcharge({
        enabled: c.playerSurchargeEnabled === undefined ? true : !!c.playerSurchargeEnabled,
        percent: String(c.playerSurchargePercent ?? 15),
        from: String(c.playerSurchargeFrom ?? 2),
      });

      /* ── مربیان و آمار: سرور منبع حقیقت است ──
         نسخه‌ی مرورگری فقط برای باشگاهی می‌ماند که هنوز چیزی روی سرور
         ندارد (داده‌ی پیش از مهاجرت ۰۶۵). ترتیب صریح است تا مثل باگ
         قدیمی عکس‌ها، مقدار کهنه‌ی مرورگر روی داده‌ی واقعی نیفتد. */
      const srvCoaches = Array.isArray(c.coaches) ? c.coaches as CoachEntry[] : [];
      if (srvCoaches.length) setCoaches(srvCoaches);
      else {
        try {
          const legacy = localStorage.getItem(`club-coaches-${selectedClub.id}`);
          setCoaches(legacy ? JSON.parse(legacy) : []);
        } catch { setCoaches([]); }
      }
      setCoachesError('');
      setCoachesReady(true);

      const srvStats = (c.clubStats ?? null) as Partial<ClubStats> | null;
      if (srvStats && Object.keys(srvStats).length) {
        setClubStats({ ...DEFAULT_STATS, ...srvStats });
      } else {
        try {
          const legacy = localStorage.getItem(`club-stats-${selectedClub.id}`);
          setClubStats(legacy ? { ...DEFAULT_STATS, ...JSON.parse(legacy) } : DEFAULT_STATS);
        } catch { setClubStats(DEFAULT_STATS); }
      }
      setStatsMsg(null);
    }).catch(() => {
      /* ⚠️ بدون این، شکست فچ فهرست مربیان را برای همیشه روی
         «در حال خواندن…» نگه می‌داشت — نه محتوا، نه خطا. */
      setCoachesReady(true);
      setCoachesError('خواندن اطلاعات باشگاه انجام نشد؛ صفحه را تازه کنید');
    });

    /* آمار شمردنی از سرور. شکستش کارت را خالی نمی‌کند — `null` می‌ماند
       و به‌جای عدد، خط تیره نشان داده می‌شود. */
    setLiveStats(null);
    void apiFetch(`/api/clubs/${selectedClub.id}/stats`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j) setLiveStats({ members: Number(j.members) || 0, tournaments: Number(j.tournaments) || 0, bookings: Number(j.bookings) || 0 }); })
      .catch(() => { /* بی‌صدا */ });


    /* مربیان و آمار بالاتر، همراه با خود رکورد باشگاه، خوانده می‌شوند */


    /* میزها از دیتابیس می‌آیند — همان منبعی که صفحه‌ی رزرو می‌خواند.
       میزهای قدیمی داخل مرورگر (id با local-) یک‌بار به سرور منتقل می‌شوند
       تا میزی که کاربر می‌بیند دقیقا همان چیزی باشد که قابل رزرو است. */
    (async () => {
      let legacy: Table[] = [];
      try {
        const t = localStorage.getItem(`club-tables-${selectedClub.id}`);
        if (t) legacy = (JSON.parse(t) as Table[]).filter(r => String(r.id).startsWith('local-'));
      } catch { /* ignore */ }

      try {
        /* `all=1` — داشبورد باید میزهای بسته را هم ببیند تا بتواند
           بازشان کند؛ صفحه‌ی رزرو همان مسیر را بدون این پرچم می‌خواند
           و فقط میزهای قابل رزرو می‌گیرد. */
        const r = await api.get(`/clubs/${selectedClub.id}/tables?all=1`);
        const rows: Table[] = Array.isArray(r.data) ? r.data : [];
        if (rows.length > 0) { setTables(rows); localStorage.removeItem(`club-tables-${selectedClub.id}`); return; }
        if (legacy.length > 0) {
          const s = await api.post(`/clubs/${selectedClub.id}/tables/sync`, { tables: legacy });
          const synced: Table[] = Array.isArray(s.data?.tables) ? s.data.tables : [];
          setTables(synced);
          localStorage.removeItem(`club-tables-${selectedClub.id}`);
          return;
        }
        setTables([]);
      } catch { setTables(legacy); }
    })();

    /* وضعیت بستن رزرو آنلاین — منبع حقیقت سرور است (پایین‌تر، همراه
       بقیه‌ی تنظیمات خوانده می‌شود). این‌جا فقط تا رسیدن پاسخ خالی
       می‌شود تا مقدار باشگاه قبلی روی این یکی نماند. */
    setReserveClosedUntil('');

    // «رزرو امروز بسته» از سرور می‌آید، نه از این مرورگر
    void apiFetch(`/api/clubs/${selectedClub.id}/settings`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (!j) return;
        setCloseToday(!!j.closeTodayReservations);
        setNotifyPhone(String(j.notifyPhone ?? ''));
      })
      .catch(() => { /* بی‌صدا */ });

    /* مسابقات از سرور می‌آیند. کش محلی به‌عنوان نمایش اولیه می‌ماند
       تا صفحه لحظه‌ی اول خالی نباشد، ولی بلافاصله با دادهٔ سرور
       جایگزین می‌شود — پیش‌تر تنها منبع همین localStorage بود، یعنی
       مسابقه‌ای که روی یک دستگاه ساخته می‌شد جای دیگر وجود نداشت. */
    try {
      const t = localStorage.getItem(`club-tournaments-${selectedClub.id}`);
      setMyTournaments(t ? JSON.parse(t) : []);
    } catch { setMyTournaments([]); }
    void loadTournaments(selectedClub.id);

    /* `catch` خالی بود و همین باعث شد یک ۴۰۴ ماه‌ها پنهان بماند: مسیر
       اصلا وجود نداشت، تب همیشه خالی می‌ماند و هیچ نشانه‌ای از خطا
       دیده نمی‌شد. حالا دست‌کم در کنسول ثبت می‌شود. */
    setBookingsError('');
    api.get(`/bookings/club/${selectedClub.id}`)
      .then(r => setBookings(Array.isArray(r.data) ? r.data : []))
      .catch((e: unknown) => {
        console.error('[dashboard/club] دریافت رزروها ناموفق:', e);
        setBookings([]);
        setBookingsError('دریافت رزروها انجام نشد؛ صفحه را تازه کنید');
      });
  }, [selectedClub, verifiedManagerName]);

  // ── Actions ───────────────────────────────────────────────────────────────

  /* «رد کردن» یک لغو است، نه فقط عوض‌کردن برچسب: باید بازپرداخت حساب
     شود و ساعت قفل‌شده آزاد گردد تا کس دیگری بتواند رزروش کند. پس
     مسیر لغو صدا زده می‌شود، نه مسیر وضعیت — مسیر وضعیت هم عمدا
     `cancelled` را نمی‌پذیرد تا این اشتباه دوباره تکرار نشود.

     `catch` خالی قبلی هم برداشته شد: مسیر وضعیت اصلا وجود نداشت و
     ۴۰۴ بی‌صدا بلعیده می‌شد، در حالی که UI خوش‌بینانه وضعیت را
     عوض‌شده نشان می‌داد. */
  /* ── تعداد رزروهای فردا — برای نشان روی تب ──
     ⚠️ این هوک باید این‌جا بماند، بالای همه‌ی `return`های شرطی.
     پیش‌تر پایین‌تر بود — بعد از «اگر در حال بارگذاری است برگرد» و
     «اگر باشگاهی ندارد برگرد». نتیجه‌اش این بود که در رندر اول دو
     هوک کمتر اجرا می‌شد و به‌محض آمدن داده، React با
     «تعداد هوک‌ها عوض شد» کل صفحه را می‌انداخت — همان
     «مشکلی پیش آمد». */
  const [tomorrowCount, setTomorrowCount] = useState(0);
  useEffect(() => {
    if (!selectedClub) { setTomorrowCount(0); return; }
    void apiFetch(`/api/clubs/${selectedClub.id}/schedule`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => setTomorrowCount(Number(j?.tomorrow?.count ?? 0)))
      .catch(() => { });
  }, [selectedClub]);

  /* ── مهلت لغو توسط باشگاه ──
     همان قاعده‌ای که سرور اجرا می‌کند، فقط زودتر گفته می‌شود: بدون
     این، دکمه دیده می‌شود، زده می‌شود، و خطا می‌گیرد. */
  const OWNER_CANCEL_HOURS = 4;
  const hoursToStart = (b: Booking) =>
    (bookingStartsAt(b.bookingDate, b.timeSlots ?? null).getTime() - Date.now()) / 3_600_000;
  const canOwnerCancel = (b: Booking) => hoursToStart(b) >= OWNER_CANCEL_HOURS;

  /* ── لغو رزرو تأییدشده توسط باشگاه ──
     تا امروز دکمه‌ی لغو فقط روی رزرو `pending` بود (با عنوان «رد»).
     یعنی رزروی که تأیید و پرداخت شده بود، از پنل باشگاه هیچ راهی
     برای لغو نداشت — در حالی که سرور از قبل اجازه‌اش را می‌داد.
     باشگاه‌داری که میزش خراب می‌شد باید به پشتیبانی زنگ می‌زد.

     ── چرا مبلغ همیشه کامل برمی‌گردد ──
     قاعده‌ی «باشگاه فقط تا ۴ ساعت قبل» با پله‌ی اول سیاست بازپرداخت
     (بیش از ۴ ساعت ⇒ ۱۰۰٪) یکی می‌شود. پس لغو از سوی باشگاه هیچ‌وقت
     جریمه‌ای به مشتری نمی‌زند — که درست هم همین است، چون تقصیر او
     نیست. عدد این‌جا فقط نمایش داده می‌شود؛ محاسبه‌ی معتبر سمت سرور
     انجام می‌شود. */
  const cancelBookingByOwner = async (b: Booking) => {
    if (!canOwnerCancel(b)) {
      notify('لغو از سوی باشگاه تنها تا ۴ ساعت پیش از شروع رزرو ممکن است');
      return;
    }
    const paid = Number((b as Booking & { final_amount?: number }).final_amount ?? b.totalPrice ?? 0);
    const back = paid > 0
      ? computeRefund(paid, bookingStartsAt(b.bookingDate, b.timeSlots ?? null)).refundAmount
      : 0;

    /* ── دلیل کجا می‌رود ──
       در `refunds.reason` و سابقه‌ی حسابرسی ثبت می‌شود و ادمین در
       «دستور پرداخت» می‌بیندش. **در پیامک نمی‌رود**: الگوهای
       ملی‌پیامک از پیش ثبت‌شده‌اند و پارامتر اضافه نمی‌پذیرند. این
       جمله همان را می‌گوید تا وعده‌ای داده نشود که انجام نمی‌شود. */
    const reason = await askText('لغو رزرو توسط باشگاه', {
      body: back > 0
        ? `مبلغ ${back.toLocaleString('fa-IR')} تومان به‌طور کامل به مشتری بازگردانده می‌شود، و پیامک لغو با همین مبلغ برایش می‌رود`
        : 'این رزرو پرداختی نداشته و مبلغی بازگردانده نمی‌شود، پیامک لغو برای مشتری فرستاده می‌شود',
      placeholder: 'دلیل لغو — در سابقه‌ی رزرو ثبت می‌شود',
      confirmLabel: 'لغو رزرو',
    });
    if (reason === null) return;

    setBookingsError('');
    try {
      const r = await apiFetch(`/api/bookings/${b.id}/cancel`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: `لغو توسط باشگاه${reason.trim() ? ` — ${reason.trim()}` : ''}` }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j as { message?: string })?.message || 'لغو رزرو انجام نشد');
      setBookings(bs => bs.map(x => x.id === b.id ? { ...x, status: 'cancelled' } : x));
      notify(back > 0
        ? `رزرو لغو شد ${back.toLocaleString('fa-IR')} تومان در دستور پرداخت ادمین ثبت شد`
        : 'رزرو لغو شد', 'ok');
    } catch (e: unknown) {
      const msg = (e as { message?: string })?.message;
      setBookingsError(msg || 'لغو رزرو انجام نشد');
      notify(msg || 'لغو رزرو انجام نشد');
    }
  };

  const updateBookingStatus = async (id: string, status: string) => {
    setBookingsError('');
    try {
      if (status === 'cancelled') {
        const r = await apiFetch(`/api/bookings/${id}/cancel`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'رد توسط باشگاه' }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.message || 'لغو رزرو انجام نشد');
      } else {
        await api.put(`/bookings/${id}/status`, { status });
      }
      setBookings(bs => bs.map(b => b.id === id ? { ...b, status } : b));
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } }; message?: string })
        ?.response?.data?.message ?? (e as { message?: string })?.message;
      console.error('[dashboard/club] تغییر وضعیت رزرو ناموفق:', e);
      setBookingsError(msg || 'تغییر وضعیت رزرو انجام نشد');
    }
  };

  const addTable = () => {
    if (!selectedClub) return;
    setTableFormError('');

    if (tableForm.type === 'playstation') {
      setTableFormError('رزرو پلی‌استیشن هنوز فعال نشده است');
      return;
    }

    const fieldKey = TYPE_TO_CLUB_FIELD[tableForm.type];
    const capacity = fieldKey ? parseInt((clubInfo as any)[fieldKey] ?? '0', 10) : 0;
    const existing = tables.filter(t => t.type === tableForm.type).length;
    const typeLabel = TABLE_TYPE_LABELS[tableForm.type] || tableForm.type;

    if (capacity === 0) {
      setTableFormError(`شما هیچ میز ${typeLabel} در اطلاعات باشگاه تعریف نکرده‌اید، ابتدا در تب «اطلاعات» تعداد میزها را وارد کنید`);
      return;
    }
    if (existing >= capacity) {
      setTableFormError(`ظرفیت میزهای ${typeLabel} پر شده است (${existing} از ${capacity} میز)`);
      return;
    }

    const newTable: Table = {
      id: `local-${Date.now()}`,
      number: parseInt(tableForm.number) || existing + 1,
      name: '',
      type: tableForm.type,
      brand: tableForm.brand,
      model: tableForm.model,
      pricePerHour: parseFloat(tableForm.pricePerHour.replace(/,/g, '')) || 0,
      isActive: true,
      photoDataUrl: tablePhotoDataUrl || undefined,
      discountRules: discounts.length > 0 ? discounts : undefined,
      /* خالی ⇒ undefined ⇒ در دیتابیس NULL ⇒ «از باشگاه ارث ببر» */
      playerSurchargeFrom: tableForm.surchargeFrom ? parseInt(tableForm.surchargeFrom, 10) : undefined,
      playerSurchargePercent: tableForm.surchargePercent ? parseInt(tableForm.surchargePercent, 10) : undefined,
      playerSurchargeEnabled: (tableForm.surchargeFrom || tableForm.surchargePercent) ? true : undefined,
      reservationClosed: tableForm.reservationClosed,
    };
    saveTables([...tables, newTable]);
    setShowTableForm(false);
    setTableFormError('');
    setTablePhotoDataUrl('');
    setDiscounts([]);
    setDiscountForm({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' });
    setTableForm({ number: '', type: 'snooker', brand: '', model: '', pricePerHour: '', surchargeFrom: '', surchargePercent: '', reservationClosed: false });
  };

  const deleteTable = (id: string) => {
    saveTables(tables.filter(t => t.id !== id));
  };

  const startEditTable = (t: Table) => {
    setEditingTableId(t.id);
    setEditForm({
      number: String(t.number),
      type: t.type,
      brand: t.brand,
      model: t.model,
      pricePerHour: String(t.pricePerHour),
      photoDataUrl: t.photoDataUrl || '',
      /* undefined یعنی «از تنظیم باشگاه پیروی کن» و باید خالی بماند،
         نه اینکه به صفر تبدیل شود — صفر یعنی «رایگان برای همه». */
      surchargeFrom: t.playerSurchargeFrom == null ? '' : String(t.playerSurchargeFrom),
      surchargePercent: t.playerSurchargePercent == null ? '' : String(t.playerSurchargePercent),
      reservationClosed: !!t.reservationClosed,
    });
    setEditDiscounts(t.discountRules ? [...t.discountRules] : []);
    setEditDiscountForm({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' });
  };

  const addEditDiscount = () => {
    const pct = parseInt(editDiscountForm.percent);
    if (!editDiscountForm.startTime || !editDiscountForm.endTime || !pct) return;
    const rule: DiscountRule = {
      id: `d-${Date.now()}`,
      startTime: editDiscountForm.startTime,
      endTime: editDiscountForm.endTime,
      percent: pct,
      label: editDiscountForm.label || `${editDiscountForm.startTime}–${editDiscountForm.endTime}`,
    };
    setEditDiscounts(prev => [...prev, rule]);
    setEditDiscountForm({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' });
  };

  const removeEditDiscount = (id: string) => setEditDiscounts(prev => prev.filter(d => d.id !== id));

  const saveEditTable = () => {
    if (!editingTableId) return;
    saveTables(tables.map(t => t.id === editingTableId ? {
      ...t,
      number: parseInt(editForm.number) || t.number,
      type: editForm.type,
      brand: editForm.brand,
      model: editForm.model,
      pricePerHour: parseFloat(editForm.pricePerHour.replace(/,/g, '')) || 0,
      photoDataUrl: editForm.photoDataUrl || undefined,
      discountRules: editDiscounts.length > 0 ? editDiscounts : undefined,
      /* خالی ⇒ undefined، تا میز دوباره از تنظیم باشگاه ارث ببرد.
         این‌طور باشگاه‌دار می‌تواند یک استثنا را هم پس بگیرد. */
      playerSurchargeFrom: editForm.surchargeFrom ? parseInt(editForm.surchargeFrom, 10) : undefined,
      playerSurchargePercent: editForm.surchargePercent ? parseInt(editForm.surchargePercent, 10) : undefined,
      playerSurchargeEnabled: (editForm.surchargeFrom || editForm.surchargePercent) ? true : undefined,
      reservationClosed: editForm.reservationClosed,
    } : t));
    setEditingTableId(null);
  };

  const saveInfo = async () => {
    if (!selectedClub) return;

    /* نشانی تکراری را همین‌جا می‌گیریم: سرور فقط خطای یکتایی دیتابیس
       می‌دهد که پیامش برای کاربر معنایی ندارد. */
    if (clubInfo.slug && (slugStatus === 'taken' || slugStatus === 'invalid')) {
      setInfoMsg({ ok: false, text: 'آدرس اختصاصی سایت را اصلاح کنید' });
      return;
    }

    setInfoSaving(true);
    setInfoMsg(null);
    try {
      /* نام بانک مشتق است و در state نمی‌نشیند؛ موقع ذخیره از روی شبا
         حساب و فرستاده می‌شود تا صفحه‌ی عمومی هم آن را داشته باشد.
         آدرس عمدا فرستاده نمی‌شود وقتی از استعلام آمده — سرور خودش
         آن را نوشته و بازفرستادنش فقط راه را برای دست‌کاری باز می‌کند. */
      const res = await api.put(`/clubs/${selectedClub.id}`, {
        ...clubInfo,
        /* خالی ⇒ `null`، نه رشته‌ی تهی: ستون `slug` یکتاست و دو رشته‌ی
           خالی با هم برخورد می‌کنند، ولی چند `null` مشکلی ندارند. */
        slug: clubInfo.slug || null,
        /* همان قراردادِ فرمِ ثبت: فقط شماره‌ی محلی ذخیره می‌شود و کد
           شهر موقعِ نمایش اضافه می‌گردد. بدونِ این، ارقامِ فارسی و کدِ
           دستی‌تایپ‌شده خام می‌نشست و نمایش «۰۲۱-۰۲۱…» می‌شد. */
        phone: normalizeLocalPhone(clubInfo.phone, clubInfo.province),
        bankName: derivedBankName || clubInfo.bankName,
      });
      setInfoMsg({ ok: true, text: 'اطلاعات باشگاه ذخیره شد' });
      /* اگر نشانی عوض شده، فهرست باشگاه‌های بالای صفحه هم باید بداند */
      const savedSlug = (res?.data as { slug?: string | null } | undefined)?.slug;
      if (savedSlug !== undefined) {
        setClubs(prev => prev.map(c => c.id === selectedClub.id ? { ...c, slug: savedSlug ?? undefined } : c));
        /* ⚠️ `selectedClub` هم باید به‌روز شود، نه فقط فهرست: قفلِ
           نشانی از روی همین می‌خواند. بدون این، باشگاه‌دار نشانی را
           ذخیره می‌کرد، فیلد باز می‌ماند، دوباره عوضش می‌کرد و تازه
           سرور ۴۰۹ می‌داد — خطایی که معلوم نبود از کجا آمده.

           ⚠️ فقط وقتی **واقعا** عوض شده. PUT همیشه کلِ ردیف را
           برمی‌گرداند، پس ساختنِ بی‌قیدِ شیءِ تازه یعنی هر ذخیره
           هویتِ `selectedClub` را عوض می‌کند و افکتِ بزرگِ بارگذاریِ
           باشگاه دوباره اجرا می‌شود — که از جمله پیامِ «ذخیره شد» را
           همان لحظه پاک می‌کرد. */
        const nextSlug = savedSlug ?? undefined;
        if (nextSlug !== selectedClub.slug) {
          setSelectedClub(prev => (prev && prev.id === selectedClub.id
            ? { ...prev, slug: nextSlug } : prev));
        }
      }
    } catch (e) {
      /* axios خطای HTTP را پرتاب می‌کند و پیام خود سرور در
         `response.data.message` است، نه در `Error.message`. */
      const r = (e as { response?: { data?: { message?: string } } })?.response;
      const raw = `${r?.data?.message ?? ''} ${e instanceof Error ? e.message : ''}`;
      /* «ستون نیست» و «مقدار تکراری» هر دو کلمه‌ی slug دارند ولی دو چیز
         کاملا متفاوت‌اند: یکی مهاجرت اجرانشده است و دست کاربر نیست،
         آن یکی واقعا باید نشانی را عوض کند. */
      const missingColumn = /does not exist|schema cache|PGRST204|42703/i.test(raw);
      setInfoMsg({
        ok: false,
        text: missingColumn
          ? 'این فیلد هنوز در دیتابیس ساخته نشده است (مهاجرت ۰۶۶ اجرا نشده)'
          : /slug|duplicate|unique|23505/i.test(raw)
            ? 'این آدرس اختصاصی قبلا رزرو شده — نام دیگری بگذارید'
            : (r?.data?.message || 'ذخیره انجام نشد؛ دوباره تلاش کنید'),
      });
    }
    finally { setInfoSaving(false); }
  };

  /* شماره کارت ⇒ شبا. نام دارنده‌ی حساب سمت سرور با هویت احرازشده‌ی
     صاحب باشگاه مقایسه می‌شود؛ فقط در صورت تطابق، شبا «تأییدشده» می‌شود. */
  const fetchIban = async () => {
    if (!selectedClub || !isValidCard(clubInfo.bankCard)) return;
    setIbanBusy(true); setIbanMsg(null);
    try {
      const r = await apiFetch('/api/bank/card-to-iban', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: clubInfo.bankCard, clubId: selectedClub.id }),
      });
      const j = await r.json().catch(() => ({}));
      if (j?.needsIdentity) { setNeedsIdentity(true); setIbanMsg({ ok: false, text: j.message }); return; }
      if (!r.ok || !j?.iban) { setIbanMsg({ ok: false, text: j?.message || 'استعلام انجام نشد' }); return; }
      setClubInfo(p => ({
        ...p, iban: j.iban,
        bankName: j.bankName || p.bankName,
        bankCardOwner: j.ownerName || p.bankCardOwner,
      }));
      setIbanMsg({ ok: true, text: `تأیید شد — حساب به نام «${j.ownerName ?? '—'}» و متعلق به کد ملی شماست` });
      /* از این لحظه فیلدها و دکمه‌ها قفل می‌شوند */
      setIbanVerified(true); setBankEditing(false);
    } catch {
      setIbanMsg({ ok: false, text: 'خطا در ارتباط با سرور' });
    } finally { setIbanBusy(false); }
  };

  /* ثبت مستقیم شبا — برای کسی که شماره کارت نمی‌دهد */
  const verifyIban = async () => {
    if (!selectedClub || !isValidIban(clubInfo.iban)) return;
    setIbanBusy(true); setIbanMsg(null);
    try {
      const r = await apiFetch('/api/bank/verify-iban', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iban: clubInfo.iban, clubId: selectedClub.id }),
      });
      const j = await r.json().catch(() => ({}));
      if (j?.needsIdentity) { setNeedsIdentity(true); setIbanMsg({ ok: false, text: j.message }); return; }
      if (!r.ok) { setIbanMsg({ ok: false, text: j?.message || 'استعلام انجام نشد' }); return; }
      if (j.bankName) setClubInfo(p => ({ ...p, bankName: j.bankName }));
      setIbanMsg({ ok: true, text: 'شبا تأیید شد و متعلق به کد ملی شماست' });
      setIbanVerified(true); setBankEditing(false);
    } catch {
      setIbanMsg({ ok: false, text: 'خطا در ارتباط با سرور' });
    } finally { setIbanBusy(false); }
  };

  /* `unlockBank` حذف شد: بازکردن قفل حساب دیگر کار خود کاربر نیست.
     هر بازکردن سه استعلام پولی تازه می‌طلبید و هیچ سقفی نداشت، پس
     حالا فقط ادمین — پس از تیکت پشتیبانی — می‌تواند بازش کند.
     سرور هم مستقل همین را اعمال می‌کند، نه فقط این صفحه. */

  /* استعلام کد پستی ⇒ آدرس. آدرس و مختصات را خود سرور روی باشگاه
     می‌نویسد؛ این‌جا فقط بازتابش می‌دهیم تا کاربر ببیند چه ثبت شد. */
  const fetchAddress = async () => {
    if (!selectedClub || !/^\d{10}$/.test(clubInfo.postalCode)) return;
    setPostalBusy(true); setPostalMsg(null);
    try {
      const r = await apiFetch('/api/address/postal-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postalCode: clubInfo.postalCode, clubId: selectedClub.id }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setPostalMsg({ ok: false, text: j?.message || 'استعلام انجام نشد' }); return; }
      setClubInfo(p => ({
        ...p,
        address: j.address || p.address,
        /* `geo` نسخه‌ی تطبیق‌داده‌شده با فهرست رسمی است، نه خروجی خام
           سرویس — وگرنه ProvinceCitySelect نام را پیدا نمی‌کرد. */
        province: j.geo?.province || p.province,
        city: j.geo?.city || p.city,
      }));
      /* از این لحظه قفل است — و برخلاف قبل، رفرش بازش نمی‌کند */
      setPostalDone(clubInfo.postalCode);
      if (j.locked) setPostalVerified(true);
      setPostalMsg({
        ok: true,
        text: j.postalCodeStored === false
          ? 'آدرس یافت شد و ثبت شد (کد پستی پس از اجرای مهاجرت ذخیره می‌شود)'
          : 'آدرس از کد پستی خوانده و ثبت شد، کد پستی از این پس قفل است؛ برای تغییر آن به پشتیبانی تیکت بزنید',
      });
    } catch {
      setPostalMsg({ ok: false, text: 'خطا در ارتباط با سرور' });
    } finally { setPostalBusy(false); }
  };

  /* ثبت موقعیت مکانی از دستگاه خود باشگاه‌دار.

     دو راه برای پرکردن مختصات هست و هر دو لازم‌اند: استعلام کد پستی
     (دقیق ولی به مرکز پلاک پستی) و همین دکمه (وقتی باشگاه‌دار داخل
     باشگاه ایستاده). بدون مختصات، باشگاه در مرتب‌سازی «نزدیک‌ترین»
     اصلا دیده نمی‌شود. */
  const saveLocation = async () => {
    if (!selectedClub) return;
    if (!navigator.geolocation) {
      setGeoMsg({ ok: false, text: 'مرورگر شما موقعیت مکانی را پشتیبانی نمی‌کند' });
      return;
    }
    setGeoBusy(true); setGeoMsg(null);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        const lat = pos.coords.latitude, lon = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy ?? 0);

        /* «هرکدام دقیق‌تر بود» — و دقت را خود مرورگر گزارش می‌کند.
           GPS داخل باشگاه چند ده متر خطا دارد و از مرکز بلوک پستی
           بهتر است؛ ولی روی دسکتاپ وای‌فای همان GPS می‌تواند چند
           کیلومتر خطا داشته باشد و آن‌وقت *بدتر* از کد پستی است.
           پس مقدار بی‌دقت اصلا ذخیره نمی‌شود. */
        if (acc > 150) {
          setGeoBusy(false);
          setGeoMsg({
            ok: false,
            text: `دقت موقعیت پایین است (±${faDigit(String(acc))} متر) و ذخیره نشد، از تلفن همراه و داخل باشگاه دوباره تلاش کنید — یا از استعلام کد پستی استفاده کنید`,
          });
          return;
        }

        try {
          await api.put(`/clubs/${selectedClub.id}`, { latitude: lat, longitude: lon });
          setGeo({ lat, lon });
          setGeoMsg({
            ok: true,
            text: `موقعیت باشگاه با دقت ±${faDigit(String(acc))} متر ثبت شد — حالا در «نزدیک‌ترین باشگاه‌ها» دیده می‌شوید`,
          });
        } catch {
          setGeoMsg({ ok: false, text: 'ذخیره‌ی موقعیت انجام نشد' });
        } finally { setGeoBusy(false); }
      },
      err => {
        setGeoBusy(false);
        setGeoMsg({
          ok: false,
          text: err.code === err.PERMISSION_DENIED
            ? 'دسترسی به موقعیت مکانی رد شد — از تنظیمات مرورگر اجازه بدهید'
            : 'دریافت موقعیت ممکن نشد؛ دوباره تلاش کنید',
        });
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  /* آپلود مدرک جواز کسب. مدرک به باکت خصوصی می‌رود و مسیرش — نه یک
     لینک عمومی — روی باشگاه ذخیره می‌شود. */
  const uploadLicenseDoc = async (file: File) => {
    if (!selectedClub) return;
    setLicUploading(true); setLicDocMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('path', `documents/clubs/${selectedClub.id}/license-${Date.now()}`);
      const r = await apiFetch('/api/upload', { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !(j?.path || j?.url)) {
        setLicDocMsg({ ok: false, text: j?.message || 'آپلود انجام نشد' });
        return;
      }
      await api.put(`/clubs/${selectedClub.id}`, { licenseDocumentUrl: j.path || j.url });
      setLicDocName(file.name);
      setLicDocMsg({ ok: true, text: 'مدرک بارگذاری شد و برای بررسی ادمین ثبت گردید' });
    } catch {
      setLicDocMsg({ ok: false, text: 'خطا در ارتباط با سرور' });
    } finally { setLicUploading(false); }
  };

  /* دیدن مدرک بارگذاری‌شده — لینک امضاشده‌ی کوتاه‌عمر از سرور */
  const openLicenseDoc = async () => {
    if (!selectedClub) return;
    try {
      const r = await apiFetch(`/api/clubs/${selectedClub.id}/license-doc`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.url) { setLicDocMsg({ ok: false, text: j?.message || 'مدرک در دسترس نیست' }); return; }
      window.open(j.url, '_blank', 'noopener,noreferrer');
    } catch {
      setLicDocMsg({ ok: false, text: 'خطا در ارتباط با سرور' });
    }
  };

  /* ذخیره‌ی تنظیم هزینه‌ی بازیکن اضافه — همین مقدار ملاک محاسبه‌ی سروری است */
  const saveSurcharge = async () => {
    if (!selectedClub) return;
    setSurchargeSaving(true); setSurchargeSaved(false);
    try {
      await api.put(`/clubs/${selectedClub.id}`, {
        playerSurchargeEnabled: surcharge.enabled,
        playerSurchargePercent: Math.max(0, Math.min(100, parseInt(surcharge.percent, 10) || 0)),
        playerSurchargeFrom:    Math.max(1, Math.min(12,  parseInt(surcharge.from, 10) || 2)),
      });
      setSurchargeSaved(true); setSurchargeError('');
      setTimeout(() => setSurchargeSaved(false), 2500);
    } catch (e: unknown) {
      const raw = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? '';
      setSurchargeError(/column|does not exist|schema cache/i.test(raw)
        ? 'این تنظیم هنوز در دیتابیس ساخته نشده است (مایگریشن ۰۰۳ اجرا نشده)'
        : raw || 'ذخیره‌ی تنظیمات انجام نشد؛ دوباره تلاش کنید');
    }
    finally { setSurchargeSaving(false); }
  };

  /* آمار دستی (سال‌های فعالیت و ظرفیت روزانه) هم مثل مربیان تا امروز
     فقط در مرورگر بود و در صفحه‌ی عمومی خالی می‌ماند. */
  const saveStats = async () => {
    if (!selectedClub) return;
    setStatsSaving(true);
    setStatsMsg(null);
    try {
      await api.put(`/clubs/${selectedClub.id}`, { clubStats });
      try { localStorage.removeItem(`club-stats-${selectedClub.id}`); } catch { /* ignore */ }
      setStatsMsg({ ok: true, text: 'آمار باشگاه ذخیره شد' });
    } catch {
      setStatsMsg({ ok: false, text: 'ذخیره‌ی آمار انجام نشد؛ دوباره تلاش کنید' });
    } finally { setStatsSaving(false); }
  };

  const deleteClub = async () => {
    if (!selectedClub) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/clubs/${selectedClub.id}`);
      ['stats', 'albums', 'coaches'].forEach(t => {
        try { localStorage.removeItem(`club-${t}-${selectedClub.id}`); } catch {}
      });
      const remaining = clubs.filter(c => c.id !== selectedClub.id);
      setClubs(remaining);
      setSelectedClub(remaining.length > 0 ? (remaining[0] as Club) : null);
      setDeleteConfirm(false);
    } catch (err: any) {
      const msg = err?.response?.data?.message ?? 'خطا در حذف باشگاه';
      notify(msg);
    } finally {
      setDeleteLoading(false);
    }
  };

  /* ساعت کاری روی ستون `workingHours` همین باشگاه می‌نشیند.

     پیش‌تر این‌جا `PUT /clubs/:id/hours` صدا زده می‌شد — مسیری که
     هرگز در Next ساخته نشد و ۴۰۴ می‌داد. `catch {}` خالی هم خطا را
     می‌بلعید، پس دکمه سبز می‌شد، اسپینر تمام می‌شد، و باشگاه‌دار باور
     می‌کرد ساعت کاری‌اش ذخیره شده. هیچ‌وقت نشده بود. */
  const saveHours = async () => {
    if (!selectedClub) return;
    setHoursSaving(true);
    try {
      const res = await api.put(`/clubs/${selectedClub.id}`, { workingHours: hoursForm });
      if (res?.data) setHoursError('');
    } catch (err: any) {
      setHoursError(err?.response?.data?.message ?? 'ذخیره‌ی ساعت کاری انجام نشد');
    } finally { setHoursSaving(false); }
  };

  /* بارگذاری مسابقات از سرور — منبع حقیقت دیگر localStorage نیست.
     مسابقه‌های محلی قدیمی (شناسه‌ی `t_…`) تا وقتی هستند نمایش داده
     می‌شوند ولی چیز تازه‌ای آن‌جا نوشته نمی‌شود. */
  const loadTournaments = useCallback(async (clubId: string) => {
    try {
      const r = await apiFetch(`/api/tournaments?mine=1&clubId=${clubId}`, { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json().catch(() => null) as { tournaments?: DbTournament[] } | null;
      const rows = j?.tournaments ?? [];
      setMyTournaments(rows.map(fromDbTournament));
    } catch { /* کش محلی می‌ماند */ }
  }, []);

  const deleteTournament = async (id: string) => {
    /* مسابقه‌ی سرور فقط لغو می‌شود، نه حذف — سابقه‌ی مالی و ثبت‌نام‌ها
       باید بماند. رکورد محلی قدیمی همان‌جا پاک می‌شود. */
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      try {
        await apiFetch(`/api/tournaments/${id}/status`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'cancelled' }),
        });
      } catch { /* بی‌صدا */ }
      if (selectedClub) await loadTournaments(selectedClub.id);
      return;
    }
    setMyTournaments(ts => {
      const next = ts.filter(t => t.id !== id);
      try { localStorage.setItem(lsKey('tournaments'), JSON.stringify(next)); } catch {}
      return next;
    });
  };

  /* ── کارت کامل یک مسابقه ──
     چون هم در فهرست جاری رندر می‌شود و هم داخل ردیف بازشده‌ی
     مسابقات پایان‌یافته. دو نسخه‌ی جدا یعنی هر تغییری باید دو جا
     انجام شود و یکی‌شان دیر یا زود جا می‌ماند. */
  const renderTournamentCard = (t: Tournament) => (
            <Card key={t.id}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: 16, color: DARK }}>{t.name}</div>
                  <div style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>
                    {GAME_TYPE_LABELS[t.gameType]} | {t.date} ساعت {t.startTime}
                  </div>
                  <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
                    {t.registeredCount}/{t.maxPlayers} بازیکن | {formatFee(t.entryFee)}
                    {/* `bh-latin` وگرنه PersianDigits همین‌جا هم
                        «Race to 5» را «Race to ۵» می‌کند. ولی
                        «۹۰ دقیقه» فارسی است و نباید لاتین شود. */}
                    {t.matchFormat && (
                      <span className={formatIsLatin(t.matchFormat) ? 'bh-latin' : undefined}>
                        {' | '}{formatLabel(t.matchFormat)}
                      </span>
                    )}
                  </div>
                  {t.registrationDeadline && (
                    <div style={{ fontSize: 11.5, color: '#9CA3AF', marginTop: 2 }}>
                      مهلت ثبت‌نام تا {t.registrationDeadline}
                    </div>
                  )}
                </div>
                {/* نشان «دیده می‌شود / دیده نمی‌شود» مهم‌تر از نام
                    فنی وضعیت است: باشگاه‌دار می‌خواهد بداند مسابقه‌اش
                    عمومی هست یا نه. */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                  <span style={{
                    fontSize: 11, padding: '4px 10px', borderRadius: 20, fontWeight: 700, whiteSpace: 'nowrap',
                    background: `${STATUS_COLORS[t.status]}22`, color: STATUS_COLORS[t.status],
                  }}>{STATUS_LABELS[t.status]}</span>
                  {(() => {
                    const raw = (t as Tournament & { rawStatus?: string }).rawStatus ?? '';
                    const publicNow = raw !== 'draft' && raw !== 'cancelled';
                    return (
                      <span style={{
                        fontSize: 10.5, padding: '3px 9px', borderRadius: 20, fontWeight: 700, whiteSpace: 'nowrap',
                        background: publicNow ? 'rgba(48,197,90,0.12)' : 'rgba(0,0,0,0.05)',
                        color: publicNow ? '#166534' : '#6B7280',
                      }}>{publicNow ? 'در سایت دیده می‌شود' : 'پیش‌نویس — دیده نمی‌شود'}</span>
                    );
                  })()}
                </div>
              </div>
              {/* ── چیدمان دکمه‌های کارت ──
                  هفت دکمه با `flexWrap` و پهنای متن‌محور: در
                  گوشی یک خط بلند، یک خط کوتاه، و یکی تنها زیر
                  آن‌ها می‌ساخت — ته‌سطرها ناهموار و کارت شلوغ.

                  حالا گرید ستون‌مساوی است: در گوشی دو ستون، در
                  تبلت سه، و در دسکتاپ چهار. هر دکمه دقیقا عرض
                  ستونش را می‌گیرد، پس هر سطر تا انتها پر است. */}
              <div className="tcard-actions">
                {/* ── انتشار و ثبت‌نام ──
                    پیش‌تر مسابقه با `draft` ساخته می‌شد و هیچ راهی
                    برای انتشارش نبود؛ برای همیشه نامرئی می‌ماند. */}
                {(() => {
                  const raw = (t as Tournament & { rawStatus?: string }).rawStatus ?? '';
                  const openAt = (t as Tournament & { rawRegOpen?: string }).rawRegOpen ?? '';
                  /* زمان‌بندی باز شدن ثبت‌نام که هنوز نرسیده */
                  const scheduled = !!openAt && Date.parse(openAt) > Date.now();
                  const busy = tStatusBusy === t.id;
                  const btn = (
                    label: string, next: string, tone: 'go' | 'stop',
                    extra: Record<string, unknown> = {},
                  ) => (
                    <button key={label} type="button" disabled={busy}
                      onClick={() => void setTournamentStatus(t.id, next, extra)}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 700,
                        fontFamily: 'var(--font-base)', cursor: busy ? 'not-allowed' : 'pointer',
                        opacity: busy ? 0.55 : 1,
                        border: `1px solid ${tone === 'go' ? 'rgba(48,197,90,0.34)' : 'rgba(0,0,0,0.14)'}`,
                        background: tone === 'go' ? 'rgba(48,197,90,0.12)' : 'rgba(0,0,0,0.04)',
                        color: tone === 'go' ? '#166534' : '#6B7280',
                      }}>{busy ? 'در حال ذخیره…' : label}</button>
                  );
                  if (raw === 'draft' || raw === 'published') {
                    /* ── وقتی باز شدن ثبت‌نام زمان‌بندی شده ──
                       دکمه نباید وعده‌ی کاری را بدهد که سرور — درست —
                       انجام نمی‌دهد: تا رسیدن آن ساعت، ثبت‌نام باز
                       نمی‌شود. پیش‌تر همین دکمه زده می‌شد، هیچ‌چیز
                       عوض نمی‌شد و باشگاه‌دار فکر می‌کرد خراب است.

                       و راه نظرعوض‌کردن هم لازم است: «همین حالا»
                       زمان‌بندی را برمی‌دارد و واقعا باز می‌کند. */
                    if (scheduled) {
                      return <>
                        {raw === 'draft' && btn('انتشار در «بزودی»', 'registration_open', 'go')}
                        {btn('باز کردن ثبت‌نام همین حالا', 'registration_open', 'go',
                          { registrationStartsAt: null })}
                      </>;
                    }
                    return btn('انتشار و باز کردن ثبت‌نام', 'registration_open', 'go');
                  }
                  if (raw === 'registration_open') {
                    return <>{btn('بستن ثبت‌نام', 'registration_closed', 'stop')}{btn('بازگشت به پیش‌نویس', 'draft', 'stop')}</>;
                  }
                  if (raw === 'registration_closed') {
                    return btn('باز کردن دوباره‌ی ثبت‌نام', 'registration_open', 'go');
                  }
                  return null;
                })()}
                <Link href={`/tournaments/${t.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 600, textDecoration: 'none', background: 'rgba(0,0,0,0.05)', border: '1px solid rgba(0,0,0,0.11)', color: '#374151' }}><Eye size={12} /> مشاهده</Link>
                {/* دکمه‌ی «براکت» برداشته شد: از داخل «مدیریت و
                    قرعه‌کشی» در دسترس است و آن‌جا جای درستش
                    است — کنار خود قرعه‌کشی و ثبت نتیجه. یک
                    ردیف هفت‌دکمه‌ای هم چیزی را آسان نمی‌کند. */}
                {t.status === 'live' && (
                  <Link href={`/tournaments/${t.id}/live`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 600, textDecoration: 'none', background: 'rgba(239,68,68,0.09)', border: '1px solid rgba(239,68,68,0.28)', color: '#dc2626' }}>● لایو</Link>
                )}
                {/* پنل برگزاری — قرعه‌کشی و ثبت نتیجه. بدون این لینک،
                    هیچ راهی برای رسیدن به صفحه‌ی مدیریت مسابقه نبود.
                    جای دکمه‌ی «ویرایش» را گرفت که هیچ‌وقت onClick نداشت. */}
                {/* ویرایش — عنوان، توضیحات، قوانین، تاریخ، فرمت.
                    مسیر PATCH از قبل بود و هیچ دکمه‌ای صدایش
                    نمی‌زد؛ یک غلط تایپی در عنوان راه اصلاح
                    نداشت. */}
                <button type="button" onClick={() => startEditTournament(t)} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 700,
                  border: '1px solid rgba(199,166,106,0.32)', background: 'rgba(199,166,106,0.08)',
                  color: '#A07840', cursor: 'pointer', fontFamily: 'var(--font-base)',
                }}><Pencil size={12} /> ویرایش</button>
                <Link href={`/tournaments/${t.id}/admin`} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 700,
                  textDecoration: 'none',
                  border: '1px solid rgba(199,166,106,0.32)', background: 'rgba(199,166,106,0.08)', color: '#A07840',
                }}><Settings size={12} /> مدیریت و قرعه‌کشی</Link>
                <button onClick={() => setDelTourn({ id: t.id, name: t.name })} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                  border: '1px solid rgba(239,68,68,0.28)', background: 'rgba(239,68,68,0.08)', color: '#dc2626', cursor: 'pointer', fontFamily: 'var(--font-base)',
                }}><Trash2 size={12} /> حذف مسابقه</button>
              </div>
              <style>{`
                .tcard-actions{
                  display:grid; gap:7px; margin-top:2px;
                  grid-template-columns:repeat(2,minmax(0,1fr));
                }
                .tcard-actions > *{
                  width:100%; justify-content:center; text-align:center;
                  white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
                }
                @media (min-width: 560px){
                  .tcard-actions{ grid-template-columns:repeat(3,minmax(0,1fr)) }
                }
                @media (min-width: 900px){
                  .tcard-actions{ grid-template-columns:repeat(4,minmax(0,1fr)) }
                }
              `}</style>

              {/* فهرست ثبت‌نام‌کنندگان + ثبت‌نام حضوری.
                  برای پیش‌نویس معنی ندارد: هنوز منتشر نشده و
                  کسی نمی‌تواند ثبت‌نام کند. */}
              {(t as Tournament & { rawStatus?: string }).rawStatus !== 'draft' && (
                <TournamentRegistrations tournamentId={t.id}
                  onChanged={() => selectedClub ? loadTournaments(selectedClub.id) : undefined} />
              )}
            </Card>
  );
  /* تأیید حذف — و بعدش یک پیام کوتاه. بدون پیام، کارت از فهرست
     غیب می‌شد و باشگاه‌دار مطمئن نبود حذف انجام شد یا صفحه پرید. */
  const confirmDeleteTournament = async () => {
    if (!delTourn) return;
    setDelTournBusy(true);
    try {
      await deleteTournament(delTourn.id);
      setDelTournMsg(`«${delTourn.name}» از فهرست مسابقات حذف شد`);
      setDelTourn(null);
      window.setTimeout(() => setDelTournMsg(''), 6000);
    } finally { setDelTournBusy(false); }
  };

  /* `JalaliDatePicker` مقدارش را «۱۴۰۵/۵/۱۵» می‌دهد، ولی ستون
     `starts_at` در دیتابیس timestamptz است. بدون این تبدیل، همان رشته‌ی
     شمسی مستقیم به Postgres می‌رفت و یا خطا می‌داد یا تاریخ بی‌معنی
     میلادی می‌ساخت. */
  const jalaliToIso = (jalali: string, time: string): string | null => {
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(String(jalali || '').trim());
    if (!m) return null;
    const [gy, gm, gd] = jalaliToGregorian(Number(m[1]), Number(m[2]), Number(m[3]));
    const [hh = '00', mm = '00'] = String(time || '00:00').split(':');
    const p = (n: number | string) => String(n).padStart(2, '0');
    /* +03:30 ثابت است: ایران از ۱۴۰۱ ساعت تابستانی ندارد */
    return `${gy}-${p(gm)}-${p(gd)}T${p(hh)}:${p(mm)}:00+03:30`;
  };

  /* انتشار / بستن ثبت‌نام / بازگشت به پیش‌نویس.
     گذرهای مجاز را سرور تعیین می‌کند؛ این‌جا فقط دکمه‌ی مناسب نشان
     داده می‌شود و پاسخ خطا همان‌جا خوانده می‌شود. */
  const setTournamentStatus = async (
    id: string, status: string, extra: Record<string, unknown> = {},
  ) => {
    setTStatusBusy(id);
    setTError('');
    try {
      const r = await apiFetch(`/api/tournaments/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, ...extra }),
      });
      const j = await r.json().catch(() => ({} as Record<string, unknown>));
      if (!r.ok) { setTError(String(j.message ?? 'تغییر وضعیت انجام نشد')); return; }
      if (selectedClub) await loadTournaments(selectedClub.id);
    } catch {
      setTError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید');
    } finally { setTStatusBusy(''); }
  };

  /* `publish=false` یعنی پیش‌نویس بماند. پیش‌فرض انتشار است چون
     ثبت مسابقه معمولا یعنی می‌خواهی دیده شود — و حالت قبلی (همیشه
     پیش‌نویس، بدون دکمه‌ی انتشار) یک بن‌بست بود. */
  const createTournament = async (publish = true) => {
    if (!selectedClub) return;
    /* `alert` پنجره‌ی خود مرورگر را می‌آورد: انگلیسی چپ‌به‌راست، با
       ظاهر سیستم‌عامل و بی‌ربط به بقیه‌ی سایت — همان چیزی که در
       «تغییر حساب» هم برداشته شد. */
    setTError('');
    if (!tForm.name.trim()) { setTError('نام مسابقه الزامی است'); return; }
    if (!tForm.date) { setTError('تاریخ برگزاری را انتخاب کنید'); return; }
    if (!tForm.startTime) { setTError('ساعت شروع را انتخاب کنید'); return; }
    setTLoading(true);
    try {
      /* روی سرور ساخته می‌شود؛ مالکیت باشگاه آن‌جا از دیتابیس اثبات
         می‌شود، نه از clubId که این‌جا می‌فرستیم.

         شماره‌ی کارت عمدا فرستاده نمی‌شود: حساب تسویه از پروفایل
         تأییدشده‌ی باشگاه می‌آید، نه از فرم هر مسابقه. */
      const r = await apiFetch('/api/tournaments', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clubId: selectedClub.id,
          title: tForm.name,
          description: tForm.description,
          discipline: tForm.gameType,
          maxPlayers: parseInt(tForm.maxPlayers) || 16,
          entryFee: parseFloat(tForm.entryFee) || 0,
          prize: tForm.prizeInfo,
          /* قوانین تا امروز اصلا فرستاده نمی‌شد: فرم یک textarea
             داشت، این‌جا در بدنه نبود، و ستونش هم در دیتابیس وجود
             نداشت (مهاجرت ۰۶۸). یعنی هرچه باشگاه‌دار می‌نوشت با
             اولین رفرش می‌رفت و صفحه‌ی عمومی همیشه خالی بود. */
          rules: tForm.rules,
          coverUrl: tForm.coverUrl,
          venue: selectedClub.name,
          city: (selectedClub as { city?: string }).city ?? '',
          startsAt: jalaliToIso(tForm.date, tForm.startTime || '00:00'),
          /* مهلت ثبت‌نام پیش‌تر اصلا فرستاده نمی‌شد و همیشه NULL می‌ماند.
             حالا ساعتش هم از خود فرم می‌آید، نه ۲۳:۵۹ ثابت. */
          registrationEndsAt: jalaliToIso(tForm.registrationDeadline, tForm.registrationDeadlineTime || '23:59'),
          /* زمان‌بندی باز شدن. سرور خودش وضعیت را به «بزودی»
             برمی‌گرداند وقتی این پر باشد، پس این‌جا لازم نیست
             دو جا یک تصمیم تکرار شود. */
          registrationStartsAt: tForm.regOpenMode === 'scheduled'
            ? jalaliToIso(tForm.regOpenDate, tForm.regOpenTime || '10:00') : null,
          matchFormat: tForm.matchFormat,
          status: publish ? 'registration_open' : 'draft',
        }),
      });
      const j = await r.json().catch(() => ({} as Record<string, unknown>));
      if (!r.ok) { setTError(String(j.message ?? 'ثبت مسابقه انجام نشد')); return; }

      await loadTournaments(selectedClub.id);
      setTournamentTab('list');
      setTForm({
        name: '', description: '', gameType: 'snooker', date: '', startTime: '',
        registrationDeadline: '', registrationDeadlineTime: '23:59',
        regOpenMode: 'now', regOpenDate: '', regOpenTime: '10:00',
        maxPlayers: '16', entryFee: '', prizeInfo: '',
        rules: '', matchFormat: 'bo5', coverUrl: '', paymentMethod: 'card_transfer',
        cardNumber: '', cardHolder: '', bankName: '',
      });
    } catch {
      setTError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید');
    } finally { setTLoading(false); }
  };

  /* ── ویرایش مسابقه ───────────────────────────────────────────
     همان فرم ساخت دوباره استفاده می‌شود، نه یک فرم دوم: دو فرم
     برای یک چیز یعنی هر تغییری باید دو جا انجام شود و یکی‌شان
     دیر یا زود جا می‌ماند. */
  const resetTForm = () => {
    setTEditingId('');
    setTForm({
      name: '', description: '', gameType: 'snooker', date: '', startTime: '',
      registrationDeadline: '', registrationDeadlineTime: '23:59',
      regOpenMode: 'now', regOpenDate: '', regOpenTime: '10:00',
      maxPlayers: '16', entryFee: '', prizeInfo: '',
      rules: '', matchFormat: 'bo5', coverUrl: '', paymentMethod: 'card_transfer',
      cardNumber: '', cardHolder: '', bankName: '',
    });
  };

  const startEditTournament = (t: Tournament) => {
    setTError('');
    setTEditingId(t.id);
    setTForm({
      name: t.name, description: t.description ?? '',
      gameType: t.gameType,
      date: t.date, startTime: t.startTime || '14:00',
      registrationDeadline: t.registrationDeadline,
      registrationDeadlineTime: t.registrationDeadlineTime || '23:59',
      regOpenMode: t.regOpenDate ? 'scheduled' : 'now',
      regOpenDate: t.regOpenDate ?? '', regOpenTime: t.regOpenTime || '10:00',
      maxPlayers: String(t.maxPlayers), entryFee: String(t.entryFee || ''),
      prizeInfo: t.prizeInfo ?? '', rules: t.rules ?? '',
      coverUrl: (t as Tournament & { coverUrl?: string }).coverUrl ?? '',
      matchFormat: t.matchFormat || defaultFormat(t.gameType as Discipline),
      paymentMethod: 'card_transfer',
      cardNumber: '', cardHolder: '', bankName: '',
    });
    setTournamentTab('create');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveTournamentEdit = async () => {
    if (!selectedClub || !tEditingId) return;
    setTError('');
    if (!tForm.name.trim()) { setTError('نام مسابقه الزامی است'); return; }
    if (!tForm.date) { setTError('تاریخ برگزاری را انتخاب کنید'); return; }
    setTLoading(true);
    try {
      /* فقط فیلدهای محتوایی. وضعیت مسیر خودش را دارد و مبلغ را هم
         سرور اگر پرداختی انجام شده باشد رد می‌کند. */
      const r = await apiFetch(`/api/tournaments/${tEditingId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tForm.name,
          description: tForm.description,
          discipline: tForm.gameType,
          matchFormat: tForm.matchFormat,
          prize: tForm.prizeInfo,
          rules: tForm.rules,
          coverUrl: tForm.coverUrl,
          maxPlayers: parseInt(tForm.maxPlayers) || 16,
          entryFee: parseFloat(tForm.entryFee) || 0,
          startsAt: jalaliToIso(tForm.date, tForm.startTime || '00:00'),
          registrationEndsAt: jalaliToIso(tForm.registrationDeadline, tForm.registrationDeadlineTime || '23:59'),
          registrationStartsAt: tForm.regOpenMode === 'scheduled'
            ? jalaliToIso(tForm.regOpenDate, tForm.regOpenTime || '10:00') : null,
        }),
      });
      const j = await r.json().catch(() => ({} as Record<string, unknown>));
      if (!r.ok) { setTError(String(j.message ?? 'ویرایش انجام نشد')); return; }

      await loadTournaments(selectedClub.id);
      setTournamentTab('list');
      resetTForm();
    } catch {
      setTError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید');
    } finally { setTLoading(false); }
  };

  // Gallery actions

  const addDiscount = () => {
    const pct = parseInt(discountForm.percent);
    if (!discountForm.startTime || !discountForm.endTime || !pct) return;
    const rule: DiscountRule = {
      id: `d-${Date.now()}`,
      startTime: discountForm.startTime,
      endTime: discountForm.endTime,
      percent: pct,
      label: discountForm.label || `${discountForm.startTime}–${discountForm.endTime}`,
    };
    setDiscounts(prev => [...prev, rule]);
    setDiscountForm({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' });
  };

  const removeDiscount = (id: string) => setDiscounts(prev => prev.filter(d => d.id !== id));


  // Coach actions
  /* فهرست مربیان از روی پروفایل‌های واقعی تأییدشده خوانده می‌شود.

     تا امروز چهار مربی ساختگی هاردکد بود («استاد احمد رضایی»،
     «حسین نوری»، …). باشگاه‌دار آن‌ها را به باشگاهش اضافه می‌کرد و
     روی صفحه‌ی عمومی باشگاه هم می‌نشستند — یعنی سایت مربیانی را
     نشان می‌داد که وجود ندارند. */
  const openCoachPicker = async () => {
    setShowCoachPicker(true);
    setCoachSearch('');
    setLoadingCoaches(true);
    try {
      /* `all=1` یعنی مربیان در انتظار تأیید هم بیایند. بدون آن، تا
         وقتی ادمین اولین پروفایل را تأیید نکرده بود این فهرست خالی
         بود و شبیه خرابی به‌نظر می‌رسید. تأییدنشده‌ها با نشان
         «در انتظار تأیید» می‌آیند و قابل افزودن نیستند. */
      const r = await apiFetch('/api/profiles/coach?all=1', { cache: 'no-store' });
      const j = await r.json().catch(() => null) as { profiles?: Record<string, unknown>[] } | null;
      const list = (j?.profiles ?? []).map(p => {
        const d = (p as { data?: Record<string, unknown> }).data ?? {};
        const s = (v: unknown) => (typeof v === 'string' ? v : '');
        return {
          id: String((p as { id?: string }).id ?? ''),
          firstName: s(d.firstNameFa) || s(d.name),
          lastName: s(d.lastNameFa),
          verificationStatus: (p as { status?: string }).status === 'approved' ? 'verified' : 'pending',
          city: s(d.city),
          bio: s(d.bio) || s(d.fullBio),
          coachProfile: {
            specialty: Array.isArray(d.disciplines) ? String(d.disciplines[0] ?? '') : s(d.discipline),
            experience: s(d.experience),
          },
        } as ApiCoach;
      }).filter(c => c.id && (c.firstName || c.lastName));
      setAvailableCoaches(list);
    } catch {
      setAvailableCoaches([]);
    } finally { setLoadingCoaches(false); }
  };

  const selectCoach = (c: ApiCoach) => {
    if (coaches.find(e => e.id === c.id)) return;
    const specialtyMap: Record<string, string> = { snooker: 'اسنوکر', pocket: 'پاکت بیلیارد', highball: 'هی‌بال' };
    /* ⚠️ `status` عمدا فرستاده نمی‌شود: افزودن «دعوت» است نه «انتشار»،
       و سرور خودش `pending` می‌گذارد. */
    void mutateCoaches({ add: {
      id: c.id,
      name: `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim() || 'بدون نام',
      title: specialtyMap[c.coachProfile?.specialty ?? ''] ?? 'مربی بیلیارد',
      exp: c.coachProfile?.experience ? `${c.coachProfile.experience} سال` : '',
      bio: c.bio ?? '',
    } }, c.id);
    setShowCoachPicker(false);
  };

  const deleteCoach = (id: string) => { void mutateCoaches({ removeId: id }, id); };

  // ── Early returns ──────────────────────────────────────────────────────────

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '80px 20px', color: '#6B7280', fontFamily: 'var(--font-base)' }}>
      در حال بارگذاری...
    </div>
  );

  if (clubsError && clubs.length === 0) return (
    <div role="alert" style={{ maxWidth: 440, margin: '60px auto', padding: '0 16px', textAlign: 'center', fontFamily: 'var(--font-base)' }}>
      <Card>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: DARK, margin: '0 0 8px' }}>فهرست باشگاه‌ها خوانده نشد</h2>
        <p style={{ color: '#6B7280', fontSize: 14, marginBottom: 20 }}>اتصال را بررسی کنید و دوباره تلاش کنید</p>
        <button type="button" onClick={() => window.location.reload()} style={{
          background: 'rgba(199,166,106,0.14)', color: '#A07840', border: '1px solid rgba(199,166,106,0.42)',
          padding: '10px 28px', borderRadius: 20, fontWeight: 700, fontSize: 14, cursor: 'pointer',
        }}>
          تلاش دوباره
        </button>
      </Card>
    </div>
  );

  if (clubs.length === 0) return (
    <div style={{ maxWidth: 440, margin: '60px auto', padding: '0 16px', textAlign: 'center', fontFamily: 'var(--font-base)' }}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}><Building2 size={52} color="#D1D5DB" strokeWidth={1.1} /></div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: DARK, margin: '0 0 8px' }}>هنوز باشگاهی ثبت نکردی</h2>
        <p style={{ color: '#6B7280', fontSize: 14, marginBottom: 24 }}>برای مدیریت باشگاه، ابتدا یک باشگاه ثبت کن</p>
        <Link href="/clubs/new" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          background: 'rgba(199,166,106,0.14)', color: '#A07840',
          border: '1px solid rgba(199,166,106,0.42)',
          padding: '12px 32px', borderRadius: 20, fontWeight: 700, textDecoration: 'none', fontSize: 15,
        }}>
          <Plus size={15} /> ثبت باشگاه جدید
        </Link>
      </Card>
    </div>
  );

  // ── Derived ───────────────────────────────────────────────────────────────

  const pendingBookings = bookings.filter(b => b.status === 'pending');
  const filteredBookings = bookingFilter === 'all' ? bookings : bookings.filter(b => b.status === bookingFilter);

  /* رزرو آنلاین بسته است؟ (همیشه یا تا زمان آینده) */
  /* اعتبارسنجی محلی کارت و شبا — پیش از هر استعلام بیرونی */
  const cardBad   = clubInfo.bankCard.replace(/\D/g, '').length === 16 && !isValidCard(clubInfo.bankCard);
  const cardBank  = isValidCard(clubInfo.bankCard) ? bankOfCard(clubInfo.bankCard) : null;
  const ibanBad   = clubInfo.iban.length > 2 && clubInfo.iban.length === 26 && !isValidIban(clubInfo.iban);
  const ibanBank  = isValidIban(clubInfo.iban) ? bankOfIban(clubInfo.iban) : null;
  /* نام بانک از خود شبا/کارت درمی‌آید — شبا مقدم است چون مقصد واقعی
     پول همان است. سرویس استعلام گاهی نام بانک را برنمی‌گرداند و
     آن‌وقت این فیلد خالی می‌ماند؛ پیشوند شبا همیشه هست. */
  const derivedBankName = ibanBank || cardBank || '';
  const hasGeo = geo !== null;
  /* قفل کد پستی — یک استعلام موفق و تمام.

     پیش‌تر این فقط حالت ری‌اکت بود: با عوض‌کردن کد پستی یا یک رفرش
     باز می‌شد، و سمت سرور هم اصلا چکی نبود. یعنی هرکس می‌توانست
     بی‌شمار بار استعلام بگیرد و هر بار برای ما هزینه داشت.

     حالا مقدار ماندگار از سرور می‌آید (`postalCodeVerified`) و
     `postalDone` فقط قفل را در همان نشست بی‌درنگ اعمال می‌کند.
     تغییرش تنها با تیکت پشتیبانی ممکن است. */
  const postalLocked = postalVerified || (postalDone !== '' && postalDone === clubInfo.postalCode);

  /* دو سازوکار بستن رزرو وجود دارد و باید یک وضعیت واحد نشان دهند،
     وگرنه کاربر «رزرو امروز بسته» را تیک می‌زند و همان بالا می‌خواند
     «رزرو آنلاین باز است» — که هر دو درست‌اند ولی با هم متناقض به‌نظر
     می‌رسند:

       • closeToday          → همیشه، فقط روز جاری
       • reserveClosedUntil  → موقت، همه‌ی روزها تا یک زمان مشخص

     پس متن هر دو را با هم می‌گوید. */
  /* از منبع مشترک خوانده می‌شود، نه با منطق دستی این‌جا.

     باگی که این رفع می‌کند: از وقتی بستن موقت به سرور منتقل شد،
     مقدار برگشتی یک رشته‌ی ISO است («2026-08-01T21:37:39Z») یا
     'infinity'. ولی کد قبلی هنوز فرمت localStorage را می‌خواند —
     عدد میلی‌ثانیه و 'always'. `Number('2026-08-…')` می‌شود NaN و
     مقایسه‌اش با Date.now() همیشه false. یعنی دکمه‌ها کارشان را
     می‌کردند و سرور هم ذخیره می‌کرد، ولی UI هیچ‌وقت نشان نمی‌داد که
     رزرو بسته شده — و از بیرون «کار نکردن دکمه» دیده می‌شد. */
  const closure = closureState({ closeToday, closedUntil: reserveClosedUntil });
  const tempClosed = closure.always || closure.untilMs !== null;
  const isReserveClosed = tempClosed || closeToday;
  const reserveClosedLabel = closureLabel(closure);

  /* ── سلسله‌مراتب قفل‌ها ──
     قوی‌تر ضعیف‌تر را خاموش می‌کند: همیشه ← امروز ← ۱۲ ← ۶ ← ۳.
     منطقش در `lib/booking/closure` است تا سرور و این صفحه یک قاعده
     داشته باشند، نه دو تفسیر از یک چیز. */
  const activeClosureOpt = activeOption(closure);
  /* تیک «امروز» فقط با «همیشه» خاموش می‌شود */
  const todayLocked = isOptionDisabled('today', closure);
  const disabledReason = (opt: ClosureOption) =>
    closure.always ? 'رزرو «همیشه» بسته است — اول آن را باز کنید'
      : closure.closeToday ? 'رزرو امروز از قبل بسته است'
      : 'قفل بلندتری از این فعال است';
  /* ذخیره‌ی «بستن رزرو امروز» روی سرور */
  const saveCloseToday = async (next: boolean) => {
    if (!selectedClub) return;
    const prev = closeToday;
    setCloseToday(next);          // خوش‌بینانه، تا تیک بلافاصله جواب بدهد
    setCloseTodayBusy(true);
    try {
      const r = await apiFetch(`/api/clubs/${selectedClub.id}/settings`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closeTodayReservations: next }),
      });
      if (!r.ok) throw new Error();
      setCloseTodayMsg({ ok: true, text: next ? 'رزرو امروز بسته شد' : 'رزرو امروز باز شد' });
    } catch {
      setCloseToday(prev);        // برگرداندن به حالت قبل
      setCloseTodayMsg({ ok: false, text: 'ذخیره‌ی تنظیمات انجام نشد' });
    } finally { setCloseTodayBusy(false); }
  };

  /* ذخیره‌ی شماره‌ی دریافت پیامک */
  const saveNotifyPhone = async () => {
    if (!selectedClub) return;
    if (notifyPhone && !/^09\d{9}$/.test(notifyPhone)) {
      setNotifyMsg({ ok: false, text: 'شماره موبایل معتبر نیست' });
      return;
    }
    setNotifyBusy(true);
    try {
      const r = await apiFetch(`/api/clubs/${selectedClub.id}/settings`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifyPhone }),
      });
      if (!r.ok) throw new Error();
      setNotifyMsg({ ok: true, text: notifyPhone ? 'ذخیره شد' : 'برداشته شد — پیامک به شماره‌ی خودتان می‌رود' });
    } catch {
      setNotifyMsg({ ok: false, text: 'ذخیره انجام نشد' });
    } finally { setNotifyBusy(false); }
  };

  /* بستن موقت روی سرور ذخیره می‌شود، نه در localStorage.

     پیش‌تر فقط در مرورگر خود باشگاه‌دار می‌نشست، یعنی سرور هیچ‌وقت
     رزرو را نمی‌بست و هر بازدیدکننده‌ی دیگری می‌توانست رزرو کند —
     در حالی که خود باشگاه‌دار صفحه‌ی رزرو را کاملا بسته می‌دید.
     لحظه‌ی پایان را هم سرور حساب می‌کند تا ساعت اشتباه دستگاه قفل را
     زودتر یا دیرتر باز نکند. */
  const setReservationClosure = async (opt: number | 'always' | 'open') => {
    if (!selectedClub) return;
    setClosureBusy(true);
    const prev = reserveClosedUntil;
    try {
      const r = await apiFetch(`/api/clubs/${selectedClub.id}/settings`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closeForHours: opt === 'open' ? null : opt }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message);
      setReserveClosedUntil(j.reserveClosedUntil ?? '');
      /* کلید قدیمی پاک می‌شود تا نسخه‌ی مرورگری دیگر روی سرور اثر
         نگذارد و دو منبع حقیقت باقی نماند. */
      try { localStorage.removeItem(`club-reserveClosedUntil-${selectedClub.id}`); } catch { /* ignore */ }
    } catch {
      setReserveClosedUntil(prev);
      setCloseTodayMsg({ ok: false, text: 'ذخیره‌ی وضعیت رزرو انجام نشد' });
    } finally { setClosureBusy(false); }
  };

  const TABS: { key: TabKey; label: string; Icon: React.ComponentType<{size?: number; strokeWidth?: number}>; badge?: number }[] = [
    { key: 'dashboard',   label: 'داشبورد',    Icon: LayoutDashboard },
    { key: 'info',        label: 'اطلاعات',    Icon: FileText },
    { key: 'tables',      label: 'میزها',      Icon: Grid3X3 },
    { key: 'hours',       label: 'ساعات کاری', Icon: Clock },
    { key: 'bookings',    label: 'رزروها',     Icon: CalendarDays, badge: pendingBookings.length || undefined },
    /* نشان تعداد رزروهای فردا — تا باشگاه‌دار بدون بازکردن تب هم
       بداند فردا چند رزرو دارد. */
    { key: 'schedule',    label: 'تقویم و گزارش', Icon: CalendarClock, badge: tomorrowCount || undefined },
    { key: 'finance',     label: 'مالی',       Icon: Wallet },
    { key: 'tournaments', label: 'مسابقات',    Icon: Trophy },
    { key: 'live',        label: 'پخش زنده',   Icon: RadioTower },
    { key: 'gallery',     label: 'گالری',      Icon: ImageIcon },
    { key: 'coaches',     label: 'مربیان',     Icon: GraduationCap },
    { key: 'sms',         label: 'پیامک به اعضا', Icon: MessageSquare },
  ];

  const inputStyle: React.CSSProperties = {
    width: '100%', border: '1px solid #E5E7EB', borderRadius: 8, padding: '9px 12px',
    fontSize: 14, fontFamily: 'var(--font-base)', background: '#FAFAFA',
    color: DARK, outline: 'none', resize: 'vertical', boxSizing: 'border-box', marginTop: 4,
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 16px 80px', fontFamily: 'var(--font-base)', direction: 'rtl' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: DARK }}>پنل مدیریت باشگاه</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#6B7280' }}>
            {selectedClub?.name} — {selectedClub?.city}
          </p>
        </div>
        {/* دکمه‌ی «باشگاه جدید» این‌جا نیست.
            کسی که باشگاهی دارد تقریبا هیچ‌وقت دومی نمی‌سازد، ولی این
            دکمه بزرگ‌ترین چیز بالای صفحه بود و هر بار دیده می‌شد.
            کارت «هنوز باشگاهی ثبت نکردی» سر جایش است، پس اگر باشگاه
            حذف شود راه ساختن دوباره پیدا می‌شود. */}
      </div>

      {/* وضعیت تأیید — هویت، مدارک و ایمیل */}
      <div style={{ marginBottom: 16 }}><VerificationBadges /></div>

      {/* Club selector dropdown */}
      {clubs.length > 0 && (
        <div style={{ position: 'relative', marginBottom: 16 }}>
          <button
            onClick={() => setClubDropdownOpen(v => !v)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '12px 16px', borderRadius: 14, cursor: 'pointer',
              border: `1.5px solid ${clubDropdownOpen ? GOLD : '#E5E7EB'}`,
              background: '#fff', fontFamily: 'var(--font-base)',
              boxShadow: clubDropdownOpen ? `0 0 0 3px ${GOLD}22, 0 1px 4px rgba(0,0,0,0.06)` : '0 1px 4px rgba(0,0,0,0.06)',
              transition: 'all 0.18s',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 38, height: 38, borderRadius: 10, background: `${GOLD}18`,
                border: `1.5px solid ${GOLD}44`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}><Building2 size={19} color={GOLD} /></div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: '#9CA3AF', fontWeight: 500, marginBottom: 1 }}>باشگاه انتخابی</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: DARK }}>{selectedClub?.name ?? 'انتخاب باشگاه'}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                fontSize: 11, background: `${GOLD}1A`, color: GOLD,
                borderRadius: 20, padding: '3px 9px', fontWeight: 700,
              }}>
                {clubs.length} باشگاه
              </span>
              <ChevronDown
                size={16} color="#6B7280"
                style={{ transform: clubDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }}
              />
            </div>
          </button>

          {clubDropdownOpen && (
            <>
              <div
                onClick={() => setClubDropdownOpen(false)}
                style={{ position: 'fixed', inset: 0, zIndex: 998 }}
              />
              <div style={{
                position: 'absolute', top: 'calc(100% + 6px)', right: 0, left: 0, zIndex: 999,
                background: '#fff', borderRadius: 14,
                border: '1px solid #F0EDE8',
                boxShadow: '0 8px 32px rgba(0,0,0,0.14), 0 2px 8px rgba(0,0,0,0.06)',
                overflow: 'hidden', maxHeight: 320, overflowY: 'auto',
              }}>
                {clubs.map((c, i) => (
                  <button
                    key={c.id}
                    onClick={() => { setSelectedClub(c); setClubDropdownOpen(false); }}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '13px 16px', border: 'none', cursor: 'pointer',
                      fontFamily: 'var(--font-base)',
                      borderBottom: i < clubs.length - 1 ? '1px solid #F9F7F4' : 'none',
                      background: selectedClub?.id === c.id ? `${GOLD}0F` : '#fff',
                      transition: 'background 0.12s',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{
                        width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: selectedClub?.id === c.id ? GOLD : '#F3F4F6',
                        fontSize: 13, fontWeight: 800,
                        color: selectedClub?.id === c.id ? '#fff' : '#6B7280',
                      }}>
                        {c.name.charAt(0)}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: selectedClub?.id === c.id ? GOLD : DARK }}>
                          {c.name}
                        </div>
                        {c.city && (
                          <div style={{ fontSize: 12, color: '#9CA3AF', marginTop: 1 }}>{c.city}</div>
                        )}
                      </div>
                    </div>
                    {selectedClub?.id === c.id && <Check size={16} color={GOLD} />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── وضعیت بررسی باشگاه ──
          مالک باید بداند باشگاهش منتشر شده یا نه، و اگر رد شده چرا.
          پیش‌تر هیچ‌کدام نمایش داده نمی‌شد: باشگاه ثبت می‌شد، در سایت
          دیده نمی‌شد، و مالک دلیلش را نمی‌دانست. */}
      {/* ⚠️ ادمین دو نوع تأیید دارد: «تأیید و اعطای تیک» که
          `verified` می‌شود، و «تأیید بدون تیک آبی» که `approved`.
          این نوار فقط اولی را می‌شناخت، پس باشگاهی که با دومی تأیید
          شده بود همچنان «در انتظار بررسی» می‌دید — در حالی که در سایت
          منتشر شده بود. */}
      {selectedClub && !['verified', 'approved'].includes(selectedClub.verificationStatus ?? '') && (
        <div style={{
          marginBottom: 16, padding: '13px 16px', borderRadius: 14, lineHeight: 2,
          fontSize: 12.5, fontWeight: 600,
          background: selectedClub.verificationStatus === 'rejected' ? 'rgba(178,59,46,0.06)' : 'rgba(199,166,106,0.09)',
          border: `1px solid ${selectedClub.verificationStatus === 'rejected' ? 'rgba(178,59,46,0.26)' : 'rgba(199,166,106,0.32)'}`,
          color: selectedClub.verificationStatus === 'rejected' ? '#B23B2E' : '#8F6531',
        }}>
          {selectedClub.verificationStatus === 'rejected' ? (
            <>
              <b>ثبت این باشگاه تأیید نشد</b>
              {selectedClub.rejectionReason && (
                <div style={{ marginTop: 4, color: '#1C1B17', fontWeight: 500 }}>
                  {/* ادمین از فهرست بسته انتخاب می‌کند و کد انگلیسی
                      ذخیره می‌شود؛ کاربر باید برچسب فارسی ببیند. */}
                  علت: {rejectLabel(selectedClub.rejectionReason)}
                </div>
              )}
              <div style={{ marginTop: 6, color: 'rgba(0,0,0,0.55)', fontWeight: 500 }}>
                پس از اصلاح، همین‌جا ذخیره کنید — باشگاه خودکار دوباره به صف بررسی می‌رود
              </div>
            </>
          ) : (
            <>
              <b>باشگاه در انتظار بررسی کارشناسان است</b>
              <div style={{ marginTop: 4, color: 'rgba(0,0,0,0.55)', fontWeight: 500 }}>
                تا تأیید، در فهرست عمومی سایت نمایش داده نمی‌شود، اطلاعات و مدارک را کامل کنید تا بررسی سریع‌تر انجام شود
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Tab bar ──
          `DragScroll` به‌جای ظرف اسکرول ساده: دوازده تب روی دسکتاپ
          جا نمی‌شوند و چون اسکرول‌بار پنهان است، تب‌های آخر عملا
          دست‌نیافتنی بودند — نوار «قفل» به نظر می‌رسید. */}
      <DragScroll style={{
        display: 'flex', gap: 4, marginBottom: 20,
        background: '#fff', borderRadius: 14, padding: 6,
        boxShadow: '0 1px 4px rgba(0,0,0,0.06)', border: '1px solid #F0EDE8',
      }}>
        {TABS.map(tab => {
          const active = activeTab === tab.key;
          return (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
              flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600,
              cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.15s',
              border: active ? `1px solid rgba(199,166,106,0.50)` : '1px solid transparent',
              background: active ? 'rgba(199,166,106,0.14)' : 'transparent',
              color: active ? '#A07840' : '#6B7280',
              fontFamily: 'var(--font-base)',
            }}>
              <tab.Icon size={15} strokeWidth={active ? 2.2 : 1.8} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span style={{
                  background: '#EF4444', color: '#fff', fontSize: 10, fontWeight: 800,
                  width: 17, height: 17, borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </DragScroll>

      {/* ════ Tab: Dashboard ════ */}
      {activeTab === 'dashboard' && (
        <div>
          {/* چه مانده تا پروفایلِ کامل — هر مورد به تبِ خودش می‌برد (آذرِ ۱۴۰۵) */}
          {selectedClub && (
            <ClubCompleteness clubId={selectedClub.id}
              onGo={t => { setActiveTab(t as TabKey); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
          )}
          {/* ── چهار عدد، همیشه در یک سطر ──
              `minmax(150px,…)` در موبایل دو تا در سطر می‌گذاشت و کارت‌ها
              نصف صفحه را می‌گرفتند. `repeat(4,1fr)` هر چهار را کنار هم
              نگه می‌دارد و اندازه‌ها نصف شدند.

              هر کارت حالا به همان تب می‌برد — پیش‌تر فقط عدد بود و
              زدنش هیچ کاری نمی‌کرد. */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 20 }}>
            {[
              { label: 'در انتظار', value: pendingBookings.length, color: '#D97706', go: () => { setActiveTab('bookings'); setBookingFilter('pending'); } },
              { label: 'کل رزروها', value: bookings.length,        color: '#059669', go: () => setActiveTab('bookings') },
              { label: 'میزها',     value: tables.length,          color: '#2563EB', go: () => setActiveTab('tables') },
              { label: 'مسابقات',   value: myTournaments.length,   color: GOLD,      go: () => setActiveTab('tournaments') },
            ].map(s => (
              <Card key={s.label} onClick={s.go}
                style={{ textAlign: 'center', padding: '11px 4px', cursor: 'pointer' }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: s.color, lineHeight: 1.3 }}>{s.value}</div>
                <div style={{ fontSize: 10.5, color: '#6B7280', marginTop: 2, whiteSpace: 'nowrap' }}>{s.label}</div>
              </Card>
            ))}
          </div>

          <Card style={{ marginBottom: 16 }}>
            <SectionTitle>دسترسی سریع</SectionTitle>
            {/* شش کارت در دو سطر سه‌تایی. با `minmax(120px,…)` در موبایل
                دو ستون می‌شد و هفت کارت چهار سطر می‌گرفت. «گالری» هم
                برداشته شد — تب خودش بالای همین صفحه هست. */}
            <div className="bh-quick">
              {[
                { label: 'ثبت مسابقه',    Icon: Trophy,       action: () => { setActiveTab('tournaments'); setTournamentTab('create'); } },
                { label: 'افزودن میز',    Icon: Grid3X3,      action: () => { setActiveTab('tables'); setShowTableForm(true); } },
                { label: 'رزروهای جدید',  Icon: CalendarDays, action: () => { setActiveTab('bookings'); setBookingFilter('pending'); } },
                { label: 'ویرایش اطلاعات', Icon: FileText,    action: () => setActiveTab('info') },
                { label: 'مربیان',         Icon: GraduationCap, action: () => setActiveTab('coaches') },
                { label: 'پروفایل باشگاه', Icon: Eye,         action: () => router.push(`/clubs/${selectedClub?.id}`) },
              ].map(({ label, Icon, action }) => (
                <button key={label} onClick={action} style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
                  background: 'rgba(199,166,106,0.06)', border: '1px solid rgba(199,166,106,0.22)',
                  borderRadius: 14, padding: '14px 10px', cursor: 'pointer',
                  fontFamily: 'var(--font-base)', transition: 'all 0.15s',
                }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(199,166,106,0.14)', border: '1px solid rgba(199,166,106,0.28)' }}>
                    <Icon size={18} strokeWidth={1.8} style={{ color: '#A07840' }} />
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: DARK }}>{label}</div>
                </button>
              ))}
            </div>
          </Card>

          {pendingBookings.length > 0 && (
            <Card>
              <SectionTitle>رزروهای در انتظار ({pendingBookings.length})</SectionTitle>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {pendingBookings.slice(0, 3).map(b => (
                  <div key={b.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', background: '#FFFBF0', borderRadius: 10, border: '1px solid #FEF3C7',
                  }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{b.user?.firstName} {b.user?.lastName}</div>
                      <div style={{ fontSize: 12, color: '#6B7280' }}>
                        {TABLE_TYPE_LABELS[b.tableType] || b.tableType} — میز {b.tableNumber}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => updateBookingStatus(b.id, 'confirmed')} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        background: 'rgba(48,197,90,0.10)', color: '#16a34a',
                        border: '1px solid rgba(48,197,90,0.28)', borderRadius: 20,
                        padding: '6px 13px', fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-base)', fontWeight: 700,
                      }}><CheckCircle size={12} /> تأیید</button>
                      <button onClick={() => updateBookingStatus(b.id, 'cancelled')} disabled={!canOwnerCancel(b)} title={canOwnerCancel(b) ? '' : 'لغو تنها تا ۴ ساعت پیش از شروع رزرو ممکن است'} style={{ opacity: canOwnerCancel(b) ? 1 : 0.45, cursor: canOwnerCancel(b) ? 'pointer' : 'not-allowed',
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        background: 'rgba(239,68,68,0.09)', color: '#dc2626',
                        border: '1px solid rgba(239,68,68,0.28)', borderRadius: 20,
                        padding: '6px 13px', fontSize: 12, fontFamily: 'var(--font-base)', fontWeight: 700,
                      }}><XCircle size={12} /> رد</button>
                    </div>
                  </div>
                ))}
                {pendingBookings.length > 3 && (
                  <button onClick={() => setActiveTab('bookings')} style={{
                    background: 'none', border: 'none', color: GOLD, fontSize: 13,
                    cursor: 'pointer', padding: '4px 0', fontFamily: 'var(--font-base)',
                  }}>
                    مشاهده همه ({pendingBookings.length} مورد) ←
                  </button>
                )}
              </div>
            </Card>
          )}

          {/* Danger zone */}
          <Card style={{ border: '1px solid rgba(239,68,68,0.30)', background: 'rgba(239,68,68,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <AlertTriangle size={16} color="#dc2626" />
              <span style={{ fontSize: 14, fontWeight: 700, color: '#991B1B' }}>منطقه خطرناک</span>
            </div>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#6B7280', lineHeight: 1.7 }}>
              حذف باشگاه <strong style={{ color: DARK }}>{selectedClub?.name}</strong> غیرقابل بازگشت است
              تمام اطلاعات، میزها و رزروها پاک می‌شوند
            </p>
            {!deleteConfirm ? (
              <button onClick={() => setDeleteConfirm(true)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                background: 'rgba(239,68,68,0.08)', color: '#dc2626',
                border: '1px solid rgba(239,68,68,0.30)', borderRadius: 20,
                padding: '10px 20px', fontSize: 13, fontWeight: 700,
                cursor: 'pointer', fontFamily: 'var(--font-base)',
              }}>
                <Trash2 size={14} /> حذف این باشگاه
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ padding: '12px 16px', background: 'rgba(239,68,68,0.06)', borderRadius: 12, border: '1px solid rgba(239,68,68,0.25)', fontSize: 13, color: '#991B1B', fontWeight: 600 }}>
                  آیا مطمئن هستید؟ این عمل قابل بازگشت نیست
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={deleteClub} disabled={deleteLoading} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    background: 'rgba(239,68,68,0.12)', color: '#dc2626',
                    border: '1px solid rgba(239,68,68,0.35)', borderRadius: 20,
                    padding: '10px 20px', fontSize: 13, fontWeight: 700,
                    cursor: deleteLoading ? 'not-allowed' : 'pointer',
                    opacity: deleteLoading ? 0.65 : 1, fontFamily: 'var(--font-base)',
                  }}>
                    {deleteLoading ? <Loader2 size={13} /> : <Trash2 size={13} />}
                    {deleteLoading ? 'در حال حذف...' : 'بله، حذف کن'}
                  </button>
                  <button onClick={() => setDeleteConfirm(false)} style={{
                    background: 'rgba(0,0,0,0.04)', color: '#6B7280',
                    border: '1px solid rgba(0,0,0,0.12)', borderRadius: 20,
                    padding: '10px 20px', fontSize: 13, fontWeight: 600,
                    cursor: 'pointer', fontFamily: 'var(--font-base)',
                  }}>انصراف</button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ════ Tab: Info ════ */}
      {activeTab === 'info' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card>
            <SectionTitle>اطلاعات پایه</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 14, marginBottom: 20 }}>
              <InputField label="نام باشگاه"   value={clubInfo.name}        onChange={v => setClubInfo(p => ({...p, name: v}))} />
              <InputField label="نام مدیر" readOnly
                hint="از اطلاعات احراز هویت شما — قابل تغییر نیست"
                value={verifiedManagerName || clubInfo.managerName}
                onChange={() => { /* قفل */ }} />
              <div style={{ gridColumn: '1 / -1' }}>
                <ProvinceCitySelect
                  value={{ province: clubInfo.province, city: clubInfo.city }}
                  onChange={v => setClubInfo(p => ({ ...p, province: v.province, city: v.city }))}
                />
              </div>
              {/* ── آدرس اختصاصی سایت ──
                  موقع ثبت باشگاه گرفته می‌شد ولی از آن به بعد هیچ‌جای
                  پنل دیده نمی‌شد، پس باشگاه‌دار نه می‌دانست نشانی‌اش چیست
                  نه می‌توانست عوضش کند.

                  ⚠️ `locked` از **باشگاهِ ذخیره‌شده** خوانده می‌شود، نه از
                  `clubInfo.slug`ِ فرم — وگرنه همان لحظه که کاربر حرفِ
                  اول را تایپ می‌کرد فیلد قفل می‌شد. سرور هم همین قاعده
                  را جدا اعمال می‌کند؛ این‌جا فقط جلوی تایپِ بیهوده و
                  خطای غافلگیرکننده را می‌گیرد. */}
              <div style={{ gridColumn: '1 / -1' }}>
                <SiteAddressField
                  locked={!!selectedClub?.slug}
                  value={clubInfo.slug}
                  onChange={v => setClubInfo(p => ({ ...p, slug: v }))}
                  basePath="clubs"
                  suggestFrom={clubInfo.name}
                  onStatusChange={setSlugStatus}
                  checkUrl={s => `/api/clubs/slug-check?slug=${encodeURIComponent(s)}${selectedClub ? `&excludeId=${selectedClub.id}` : ''}`}
                />
              </div>
              {/* ── کارتِ «محل باشگاه» (آذرِ ۱۴۰۵، خواستِ مالک) ──
                  کد پستی و موقعیتِ مکانی پیش‌تر جدا بودند (آدرس و توضیحاتش میانشان) و خیلی از
                  باشگاه‌دارها نادیده‌شان می‌گرفتند. حالا یک‌جا، با پیامی که اهمیتشان را می‌گوید:
                  «نزدیک‌ترین باشگاه» فقط از همین مختصات ساخته می‌شود. */}
              <ClubLocationCard headingId="club-loc-h" className="col-span-full">
              {/* «کشور» برداشته شد — همه‌ی باشگاه‌ها ایران‌اند و آن فیلد
                  فقط داده‌ی ناهمگون می‌ساخت. جایش کد پستی، که آدرس را
                  خودش می‌آورد. */}
              <div>
                <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>کد پستی</label>
                {/* در موبایل هر دو تمام‌عرض و هم‌ارتفاع می‌شوند؛ پیش‌تر با
                    flex-wrap دکمه به اندازه‌ی متنش کوچک می‌ماند و زیر
                    فیلد تمام‌عرض ناهم‌تراز می‌نشست. */}
                <div className="bh-postal-row">
                  {/* پس از استعلام موفق، خود فیلد هم قفل می‌شود نه فقط
                      دکمه: تا دیروز کافی بود یک رقم عوض شود تا دکمه
                      روشن شود و استعلام تازه‌ای هزینه بتراشد. */}
                  <FaNumberInput
                    value={clubInfo.postalCode} ariaLabel="کد پستی" placeholder="۱۰ رقم"
                    readOnly={postalLocked}
                    onChange={v => {
                      if (postalLocked) return;
                      setClubInfo(p => ({ ...p, postalCode: v.slice(0, 10) })); setPostalMsg(null);
                    }}
                    style={{
                      ...inputStyle, width: '100%', height: 40, boxSizing: 'border-box',
                      textAlign: 'center', letterSpacing: '0.08em',
                      ...(postalLocked ? { background: 'rgba(0,0,0,0.04)', color: 'rgba(0,0,0,0.55)', cursor: 'default' } : {}),
                    }}
                  />
                  <button type="button" onClick={fetchAddress}
                    disabled={postalLocked || postalBusy || !/^\d{10}$/.test(clubInfo.postalCode) || !selectedClub}
                    style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                      height: 40, padding: '0 16px', borderRadius: 10, boxSizing: 'border-box',
                      fontFamily: 'var(--font-base)', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap',
                      cursor: (postalLocked || postalBusy || !/^\d{10}$/.test(clubInfo.postalCode)) ? 'not-allowed' : 'pointer',
                      background: 'rgba(199,166,106,0.14)', border: '1px solid rgba(199,166,106,0.42)', color: '#A07840',
                      opacity: (postalLocked || postalBusy || !/^\d{10}$/.test(clubInfo.postalCode)) ? 0.5 : 1,
                    }}>
                    {postalBusy ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      : postalLocked ? <CheckCircle size={14} /> : <MapPin size={14} />}
                    {postalBusy ? 'در حال استعلام…' : postalLocked ? 'استعلام انجام شد' : 'استعلام آدرس'}
                  </button>
                </div>
                {postalMsg && (
                  <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 6, lineHeight: 1.9, color: postalMsg.ok ? '#0E7A38' : '#B23B2E' }}>
                    {postalMsg.text}
                  </div>
                )}
                {/* وقتی قفل است، کاربر باید بداند چرا و چه کند — وگرنه
                    فیلد خاکستری فقط شبیه باگ به‌نظر می‌رسد. */}
                {postalLocked ? (
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 5, lineHeight: 1.9 }}>
                    کد پستی استعلام و ثبت شده و قابل تغییر نیست، برای تغییر آن{' '}
                    <a href={`/contact?subject=${encodeURIComponent('درخواست تغییر کد پستی')}${selectedClub ? `&clubId=${selectedClub.id}` : ''}`}
                      style={{ color: '#A07840', fontWeight: 800, textDecoration: 'underline' }}>
                      به پشتیبانی تیکت بزنید
                    </a>.
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 5, lineHeight: 1.9 }}>
                    با استعلام کد پستی، آدرس و موقعیت باشگاه خودکار پر می‌شود
                    استعلام فقط یک بار ممکن است، پس کد پستی را با دقت وارد کنید
                  </div>
                )}
              </div>
              {/* ── موقعیت مکانی ── همان مختصاتی که «نزدیک‌ترین باشگاه» از آن ساخته می‌شود.
                  استعلامِ کد پستیِ بالا هم پرش می‌کند؛ این دکمه از داخلِ باشگاه دقیق‌تر است. */}
              <div>
                <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>موقعیت مکانی</label>
                <div style={{
                  marginTop: 5, padding: '12px 14px', borderRadius: 12,
                  background: hasGeo ? 'rgba(48,197,90,0.06)' : 'rgba(245,158,11,0.07)',
                  border: `1px solid ${hasGeo ? 'rgba(48,197,90,0.24)' : 'rgba(245,158,11,0.28)'}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 9 }}>
                    <MapPin size={14} style={{ color: hasGeo ? '#166534' : '#B45309', flexShrink: 0 }} />
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: hasGeo ? '#166534' : '#92600A' }}>
                      {hasGeo ? 'موقعیت ثبت شده است' : 'موقعیت هنوز ثبت نشده'}
                    </span>
                    {hasGeo && (
                      <span style={{ fontSize: 11, color: '#6B7280', direction: 'ltr', fontFamily: 'monospace' }}>
                        {geo!.lat.toFixed(5)}, {geo!.lon.toFixed(5)}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                    <button type="button" onClick={saveLocation} disabled={geoBusy || !selectedClub}
                      style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                        height: 38, padding: '0 15px', borderRadius: 10, boxSizing: 'border-box',
                        fontFamily: 'var(--font-base)', fontSize: 12.5, fontWeight: 700,
                        cursor: geoBusy ? 'not-allowed' : 'pointer', opacity: geoBusy ? 0.5 : 1,
                        background: 'rgba(199,166,106,0.14)', border: '1px solid rgba(199,166,106,0.42)', color: '#A07840',
                      }}>
                      {geoBusy ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <MapPin size={14} />}
                      {geoBusy ? 'در حال دریافت…' : hasGeo ? 'به‌روزرسانی موقعیت' : 'ثبت موقعیت فعلی'}
                    </button>
                    {hasGeo && (
                      <a href={`https://maps.google.com/?q=${geo!.lat},${geo!.lon}`} target="_blank" rel="noopener noreferrer"
                        style={{ fontSize: 12, fontWeight: 700, color: '#8F6531', textDecoration: 'none' }}>
                        دیدن روی نقشه ↗
                      </a>
                    )}
                  </div>
                  {geoMsg && (
                    <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 8, lineHeight: 1.9, color: geoMsg.ok ? '#0E7A38' : '#B23B2E' }}>
                      {geoMsg.text}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 7, lineHeight: 1.95 }}>
                    استعلام کد پستی هم موقعیت را ثبت می‌کند، ولی اگر داخل باشگاه هستید این دکمه دقیق‌تر است
                  </div>
                </div>
              </div>
              </ClubLocationCard>

              {/* ── آدرس ──
                  خروجی استعلام کد پستی است، پس ورودی کاربر نیست. با
                  `<input>` تک‌خطی هم در موبایل فقط اولش دیده می‌شد و
                  بقیه‌اش بیرون کادر می‌ماند؛ حالا چندخطی است و کاملا
                  خوانده می‌شود. */}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>آدرس</label>
                {/* بلوک خودرشد به‌جای textarea: هر ارتفاع ثابتی در عرض
                    باریک آدرس را می‌برید، و `rows` هم چون به عرض بستگی
                    ندارد جواب نمی‌داد. این‌جا ارتفاع از خود متن می‌آید،
                    پس در هیچ عرضی چیزی پنهان نمی‌ماند. */}
                <div data-field="address" style={{
                  ...inputStyle, marginTop: 4, lineHeight: 1.95, minHeight: 42,
                  height: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                  background: '#F3F4F6', color: clubInfo.address ? '#4B5563' : '#9CA3AF', cursor: 'default',
                }}>
                  {clubInfo.address || 'با استعلام کد پستی پر می‌شود'}
                </div>
                <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 4, lineHeight: 1.9 }}>
                  از استعلام کد پستی — قابل تغییر نیست، توضیح‌های تکمیلی را در فیلد زیر بنویسید
                </div>
              </div>

              {/* جای «طبقه‌ی سوم»، «ورودی از کوچه‌ی پشتی» و مانند این —
                  تا آدرس رسمی دست‌نخورده بماند. */}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>توضیحات آدرس</label>
                <textarea value={clubInfo.addressNote} rows={2}
                  onChange={e => setClubInfo(p => ({ ...p, addressNote: e.target.value.slice(0, 300) }))}
                  placeholder="مثلا: طبقه‌ی دوم، واحد ۵ — ورودی از کوچه‌ی روبه‌رو"
                  style={{ ...inputStyle, marginTop: 4, resize: 'vertical', lineHeight: 1.95, minHeight: 58 }} />
              </div>

              {/* ── کد شهر ──
                  placeholderِ قبلی «021-...» بود و باشگاه‌دار را به
                  واردکردنِ کد تشویق می‌کرد، ولی جای دیگری از سایت آن
                  را جدا نمی‌کرد. کد از استانِ همین فرم مشتق و در
                  راهنما نشان داده می‌شود؛ ذخیره‌شده فقط شماره‌ی محلی
                  می‌ماند و نمایش همه‌جا با `telPrefix` کامل می‌شود. */}
              <InputField label="تلفن"         value={clubInfo.phone}       onChange={v => setClubInfo(p => ({...p, phone: v}))}
                placeholder="۲۲۸۵۹۵۵۱"
                hint={telPrefix(clubInfo.province)
                  ? `کد شهر ${telPrefix(clubInfo.province)} خودکار اضافه می‌شود — فقط شماره‌ی محلی را وارد کنید`
                  : 'استان را انتخاب کنید تا کد شهر تعیین شود'} />
              <InputField label="وبسایت"       value={clubInfo.website}     onChange={v => setClubInfo(p => ({...p, website: v}))} placeholder="https://..." />
              <div style={{ gridColumn: '1 / -1' }}>
                {/* ── جواز کسب ──
                    ورودی «کد پیگیری» و دکمه‌ی استعلام از این‌جا برداشته
                    شد. استعلام حالا کار ادمین است: او تصویر جواز را
                    می‌بیند، شماره را از رویش می‌خواند و خودش استعلام
                    می‌گیرد.

                    دلیلش این است که پیش‌تر نتیجه‌ی استعلامی که خود
                    باشگاه‌دار آغاز می‌کرد، مستقیما تیک تأیید می‌داد —
                    یعنی تأیید یک کسب‌وکار به ورودی خودش وابسته بود.

                    آنچه مانده همان چیزی است که واقعا از او لازم است:
                    خود مدرک. */}
                <div style={{ marginTop: 4 }}>
                  <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 500, marginBottom: 8 }}>
                    تصویر یا فایل جواز کسب
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <label style={{
                      display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10,
                      fontSize: 12.5, fontWeight: 700, cursor: licUploading ? 'not-allowed' : 'pointer',
                      background: '#fff', border: '1px dashed rgba(0,0,0,0.18)', color: '#6B7280',
                      opacity: licUploading ? 0.5 : 1,
                    }}>
                      <input type="file" accept="image/*,application/pdf" style={{ display: 'none' }}
                        disabled={licUploading || !selectedClub}
                        onChange={e => { const f = e.target.files?.[0]; if (f) void uploadLicenseDoc(f); e.target.value = ''; }} />
                      {licUploading
                        ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                        : <Upload size={14} />}
                      {licUploading ? 'در حال بارگذاری…' : licDocName ? 'جایگزینی مدرک' : 'بارگذاری جواز کسب'}
                    </label>
                    {licDocName && (
                      <button type="button" onClick={openLicenseDoc} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10,
                        fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-base)',
                        background: 'rgba(48,197,90,0.08)', border: '1px solid rgba(48,197,90,0.28)', color: '#166534',
                      }}>
                        <FileText size={13} /> مشاهده‌ی مدرک
                      </button>
                    )}
                  </div>
                  {licDocMsg && (
                    <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 7, lineHeight: 1.9, color: licDocMsg.ok ? '#0E7A38' : '#B23B2E' }}>
                      {licDocMsg.text}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 6, lineHeight: 1.9 }}>
                    عکس یا PDF، تا ۸ مگابایت، این مدرک خصوصی است و فقط شما و بررسی‌کننده‌ی سایت می‌بینیدش
                  </div>
                </div>
              </div>
              {/* «منطقه زمانی» برداشته شد: تنها گزینه‌اش تهران بود و یک
                  کشوی تک‌گزینه‌ای فقط جا می‌گرفت. مقدارش در state روی
                  'Asia/Tehran' می‌ماند و همان ذخیره می‌شود. */}
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>توضیحات باشگاه</label>
              <textarea value={clubInfo.description} rows={4}
                onChange={e => setClubInfo(p => ({...p, description: e.target.value}))}
                style={inputStyle} />
            </div>

            <SectionTitle>تعداد میزها</SectionTitle>
            {/* دو ردیف چهارتایی. با `minmax(155px,…)` در موبایل فقط دو
                ستون جا می‌شد و هشت گزینه چهار ردیف می‌گرفتند — فضای
                زیادی برای هشت عدد تک‌رقمی. ترتیب هم گروه‌بندی‌شده است:
                ردیف اول رشته‌های اصلی و VIPشان، ردیف دوم بقیه. */}
            <div className="bh-table-counts" style={{ marginBottom: 20 }}>
              {[
                { key: 'snookerTables',    label: 'اسنوکر'       },
                { key: 'pocketTables',     label: 'پاکت بیلیارد' },
                { key: 'vipSnookerTables', label: 'VIP اسنوکر'   },
                { key: 'vipPocketTables',  label: 'VIP پاکت'     },
                { key: 'highballTables',   label: 'هی‌بال'        },
                { key: 'airHockeyTables',  label: 'ایرهاکی'     },
                { key: 'dartBoards',       label: 'دارت'          },
                { key: 'playstations',     label: 'پلی‌استیشن'   },
              ].map(f => (
                <InputField key={f.key} type="number" label={f.label}
                  value={(clubInfo as unknown as Record<string, string>)[f.key] ?? '0'}
                  onChange={v => setClubInfo(p => ({...p, [f.key]: v}))} />
              ))}
            </div>

            <SectionTitle>امکانات</SectionTitle>
            {/* `minmax(175px,…)` در موبایل به دو ستون نمی‌رسید (عرض
                داخلی کارت حدود ۳۱۶ پیکسل است) و هر چهار گزینه در چهار
                سطر می‌افتادند. برچسب‌ها کوتاه‌اند و دو ستون راحت جا
                می‌شود. */}
            <div className="bh-amenities" style={{ marginBottom: 20 }}>
              {[
                { key: 'hasCafe',              label: 'کافه'          },
                { key: 'hasParking',           label: 'پارکینگ'       },
                { key: 'hasWifi',              label: 'WiFi'           },
                { key: 'hasProfessionalCoach', label: 'مربی' },
              ].map(f => {
                const checked = (clubInfo as unknown as Record<string, boolean>)[f.key];
                return (
                  <label key={f.key} style={{
                    display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                    background: checked ? '#FFFBF0' : '#FAFAFA',
                    border: `1px solid ${checked ? GOLD : '#E5E7EB'}`,
                    borderRadius: 10, padding: '10px 14px',
                  }}>
                    <input type="checkbox" checked={checked}
                      onChange={e => setClubInfo(p => ({...p, [f.key]: e.target.checked}))}
                      style={{ width: 16, height: 16, accentColor: GOLD }} />
                    <span style={{ fontSize: 14, fontWeight: 600, color: DARK }}>{f.label}</span>
                  </label>
                );
              })}
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>ویژگی‌های خاص</label>
              <textarea value={clubInfo.specialFeatures} rows={3}
                placeholder="هر ویژگی خاص باشگاه را بنویسید..."
                onChange={e => setClubInfo(p => ({...p, specialFeatures: e.target.value}))}
                style={inputStyle} />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <SaveBtn onClick={saveInfo} loading={infoSaving} />
              {/* «مشاهده» باید همان نشانی‌ای را باز کند که کاربر بالاتر
                  ساخته، نه شناسه‌ی بلند — وگرنه معلوم نمی‌شود slug کار
                  می‌کند یا نه. */}
              <button onClick={() => router.push(`/clubs/${clubInfo.slug || selectedClub?.id}`)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '10px 20px', borderRadius: 20, border: '1px solid rgba(0,0,0,0.12)',
                background: 'rgba(0,0,0,0.04)', fontSize: 14, cursor: 'pointer',
                fontFamily: 'var(--font-base)', color: '#6B7280',
              }}><Eye size={14} /> مشاهده پروفایل</button>
            </div>
            {infoMsg && (
              <div style={{
                marginTop: 12, fontSize: 12.5, fontWeight: 700, lineHeight: 1.9,
                color: infoMsg.ok ? '#0E7A38' : '#B23B2E',
              }}>{infoMsg.text}</div>
            )}
          </Card>

          {/* Bank card card */}
          <Card style={{ border: '1px solid rgba(59,130,246,0.25)', background: 'rgba(59,130,246,0.02)' }}>
            <SectionTitle>💳 اطلاعات بانکی — دریافت وجه رزرو</SectionTitle>
            <p style={{ fontSize: 12, color: '#6B7280', margin: '0 0 16px', lineHeight: 1.7 }}>
              کاربران از طریق <strong>درگاه بانکی امن</strong> پرداخت می‌کنند، درآمد رزروها پس از کسر کارمزد سیستم، در دوره‌های تسویه به حساب بانکی شما واریز می‌شود
            </p>

            {needsIdentity && (
              <div style={{ marginBottom: 16, padding: '13px 15px', borderRadius: 13, background: 'rgba(199,166,106,0.10)', border: '1px solid rgba(199,166,106,0.34)' }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#A07840', marginBottom: 6 }}>ابتدا هویت خود را تأیید کنید</div>
                <p style={{ fontSize: 12, color: '#6B7280', margin: '0 0 11px', lineHeight: 1.95 }}>
                  حساب بانکی باید به نام خود صاحب باشگاه باشد، برای این بررسی، کد ملی و تاریخ تولد تأییدشده لازم است
                </p>
                <Link href="/profile/verify"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 10, textDecoration: 'none', fontSize: 12.5, fontWeight: 800, background: 'rgba(199,166,106,0.16)', border: '1px solid rgba(199,166,106,0.45)', color: '#A07840' }}>
                  تأیید کد ملی
                </Link>
              </div>
            )}
            {/* ── نوار «تأیید شده» ──
                حساب تأییدشده دیگر با یک دکمه در همین صفحه باز نمی‌شود.
                دلیلش هزینه است: هر بازکردن یعنی سه استعلام پولی تازه
                (CardMatch + CardToIban + IbanMatch)، و پیش‌تر هیچ سقفی
                جز حوصله‌ی کاربر نداشت. حالا تغییر فقط با تیکت پشتیبانی
                و بازکردن آگاهانه‌ی ادمین ممکن است. */}
            {ibanVerified && (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
                marginBottom: 16, padding: '11px 15px', borderRadius: 12,
                background: 'rgba(48,197,90,0.07)', border: '1px solid rgba(48,197,90,0.24)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 800, color: '#166534' }}>
                  <CheckCircle size={15} />
                  حساب تأیید شده
                </div>
                <a
                  href={`/contact?subject=${encodeURIComponent('درخواست ویرایش اطلاعات بانکی')}${selectedClub ? `&clubId=${selectedClub.id}` : ''}`}
                  style={{
                    padding: '7px 14px', borderRadius: 9, fontSize: 12, fontWeight: 700,
                    fontFamily: 'var(--font-base)', background: '#fff', textDecoration: 'none',
                    border: '1px solid rgba(0,0,0,0.14)', color: '#6B7280',
                  }}>درخواست تغییر حساب</a>
              </div>
            )}
            {/* ── چهار فیلد ──
                فقط فیلد اول ورودی است. سه‌تای بعدی خروجی استعلام‌اند و
                هیچ‌وقت نباید تایپ شوند: یک فیلد آزاد اجازه می‌داد حساب
                تأییدشده زیر نام یا بانک دلخواه بنشیند.

                پیش‌تر شماره کارت و شبا هرکدام یک سطر کامل می‌گرفتند و
                دو دکمه‌ی استعلام جدا داشتند. حالا یک شبکه‌ی دوستونی و
                یک دکمه‌ی واحد. */}
            <div className="bh-bank-grid">
              <div className="bh-bank-card">
                <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>شماره کارت</label>
                <input
                  type="text"
                  value={clubInfo.bankCard}
                  maxLength={19}
                  dir="ltr"
                  inputMode="numeric"
                  readOnly={bankLocked}
                  onChange={e => { if (!bankLocked) setClubInfo(p => ({ ...p, bankCard: formatCard(e.target.value) })); }}
                  placeholder="6037 9911 1234 5678"
                  style={{ ...inputStyle, marginTop: 4, fontFamily: 'monospace', letterSpacing: '0.06em', fontSize: 14.5, width: '100%', boxSizing: 'border-box', borderRadius: 8, padding: '9px 10px', outline: 'none', textAlign: 'center',
                    background: bankLocked ? '#F3F4F6' : inputStyle.background,
                    color: bankLocked ? '#6B7280' : inputStyle.color,
                    border: cardBad ? '1px solid rgba(178,59,46,0.5)' : inputStyle.border }}
                />
                {cardBad && <div style={{ fontSize: 11.5, color: '#B23B2E', fontWeight: 700, marginTop: 5 }}>شماره کارت معتبر نیست — ۱۶ رقم را دوباره بررسی کنید</div>}
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>شماره شبا</label>
                <input type="text" readOnly dir="ltr"
                  value={clubInfo.iban ? prettyIban(clubInfo.iban) : ''}
                  placeholder="—"
                  style={{ ...inputStyle, marginTop: 4, fontFamily: 'monospace', fontSize: 13, width: '100%', boxSizing: 'border-box', borderRadius: 8, padding: '9px 8px', outline: 'none', textAlign: 'center',
                    background: '#F3F4F6', color: '#6B7280', cursor: 'default' }}
                />
              </div>

              <InputField label="نام صاحب حساب" readOnly value={clubInfo.bankCardOwner}
                onChange={() => { /* از استعلام */ }} placeholder="—" />
              <InputField label="نام بانک" readOnly
                value={derivedBankName || clubInfo.bankName}
                onChange={() => { /* مشتق از شبا */ }} placeholder="—" />
            </div>

            {/* یک دکمه به‌جای دو تا. «تأیید شبا بدون شماره کارت» برداشته
                شد: راه دومی برای همان نتیجه بود و کاربر نمی‌دانست کدام
                را بزند. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
              <button type="button" onClick={fetchIban}
                disabled={bankLocked || ibanBusy || !isValidCard(clubInfo.bankCard) || !selectedClub}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                  width: '100%', padding: '11px 16px', borderRadius: 11,
                  fontFamily: 'var(--font-base)', fontSize: 13.5, fontWeight: 800,
                  cursor: (bankLocked || ibanBusy || !isValidCard(clubInfo.bankCard)) ? 'not-allowed' : 'pointer',
                  background: 'rgba(199,166,106,0.14)', border: '1px solid rgba(199,166,106,0.42)', color: '#A07840',
                  opacity: (bankLocked || ibanBusy || !isValidCard(clubInfo.bankCard)) ? 0.5 : 1,
                }}>
                {ibanBusy ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Wallet size={15} />}
                {ibanBusy ? 'در حال استعلام…' : 'ثبت کارت'}
              </button>
              {ibanMsg && (
                <span style={{ fontSize: 11.5, fontWeight: 700, lineHeight: 1.9, color: ibanMsg.ok ? '#0E7A38' : '#B23B2E' }}>
                  {ibanMsg.text}
                </span>
              )}
            </div>
          </Card>

          {/* Stats card */}
          <Card>
            <SectionTitle>آمار باشگاه</SectionTitle>
            <p style={{ fontSize: 12, color: '#9CA3AF', margin: '0 0 16px' }}>
              این اعداد روی صفحه عمومی باشگاه نمایش داده می‌شوند، سه مورد اول
              خودکار شمرده می‌شوند و قابل تغییر نیستند
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 14, marginBottom: 20 }}>
              {/* اعضا و مسابقات شمرده می‌شوند: هر کاربری که این باشگاه را
                  به‌عنوان باشگاه خودش انتخاب کند یکی به اولی اضافه می‌شود،
                  و هر مسابقه‌ای که ثبت شود یکی به دومی. از صفر شروع می‌کنند. */}
              <InputField label="اعضای فعال" readOnly
                hint="کاربرانی که این باشگاه را انتخاب کرده‌اند"
                value={liveStats ? liveStats.members.toLocaleString('fa-IR') : '—'}
                onChange={() => { /* شمرده می‌شود */ }} />
              <InputField label="مسابقات" readOnly
                hint="مسابقاتی که برای این باشگاه ثبت شده"
                value={liveStats ? liveStats.tournaments.toLocaleString('fa-IR') : '—'}
                onChange={() => { /* شمرده می‌شود */ }} />
              {/* رزروِ پرداخت‌شده (CONFIRMED) یا بازی‌شده (COMPLETED) — از جدولِ bookings، /api/clubs/[id]/stats */}
              <InputField label="رزرو موفق" readOnly
                hint="رزروهای پرداخت‌شده‌ی این باشگاه، بدون لغوشده‌ها"
                value={liveStats ? liveStats.bookings.toLocaleString('fa-IR') : '—'}
                onChange={() => { /* شمرده می‌شود */ }} />
              <InputField label="سال‌ها سابقه"  value={clubStats.yearsActive}   onChange={v => setClubStats(p => ({...p, yearsActive: v}))}   placeholder="مثال: ۱۵" />
              <InputField label="ظرفیت روزانه"  value={clubStats.dailyCapacity} onChange={v => setClubStats(p => ({...p, dailyCapacity: v}))} placeholder="مثال: ۸۰ نفر" />
            </div>
            <SaveBtn onClick={saveStats} loading={statsSaving} label="ذخیره آمار" />
            {statsMsg && (
              <div style={{
                marginTop: 12, fontSize: 12.5, fontWeight: 700, lineHeight: 1.9,
                color: statsMsg.ok ? '#0E7A38' : '#B23B2E',
              }}>{statsMsg.text}</div>
            )}
          </Card>
        </div>
      )}

      {/* ════ Tab: Tables ════ */}
      {activeTab === 'tables' && (
        <>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: DARK }}>میزهای باشگاه</h2>
            <button onClick={() => setShowTableForm(v => !v)} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'rgba(199,166,106,0.14)', color: '#A07840',
              border: '1px solid rgba(199,166,106,0.42)', borderRadius: 20,
              padding: '9px 18px', fontSize: 13, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'var(--font-base)',
            }}><Plus size={14} /> میز جدید</button>
          </div>

          {(tablesSaving || tablesError) && (
            <div style={{
              marginBottom: 14, padding: '11px 14px', borderRadius: 12, fontSize: 12.5, lineHeight: 1.9,
              background: tablesError ? 'rgba(178,59,46,0.07)' : 'rgba(199,166,106,0.10)',
              border: `1px solid ${tablesError ? 'rgba(178,59,46,0.24)' : 'rgba(199,166,106,0.30)'}`,
              color: tablesError ? '#B23B2E' : '#A07840', fontWeight: 700,
            }}>
              {tablesError || 'در حال ذخیره‌ی میزها روی سرور…'}
            </div>
          )}

          <div style={{ marginBottom: 14, padding: '11px 14px', borderRadius: 12, background: 'rgba(0,0,0,0.03)', fontSize: 12.5, lineHeight: 2, color: '#6B7280' }}>
            فقط میزهایی که در این بخش ثبت می‌کنید در صفحه‌ی رزرو نمایش داده می‌شوند و قابل رزرو هستند
          </div>

          {showTableForm && (
            <Card style={{ marginBottom: 16, border: `1px solid ${GOLD}44` }}>
              <SectionTitle>افزودن میز جدید</SectionTitle>

              {/* ── Type selector (chips) ── */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 500, marginBottom: 8 }}>نوع میز</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {Object.entries(TABLE_TYPE_LABELS).map(([k, l]) => {
                    const isSel = tableForm.type === k;
                    const cs = TYPE_CHIP_STYLE[k] ?? { bg: 'rgba(0,0,0,0.05)', border: 'rgba(0,0,0,0.15)', color: '#374151' };
                    const isPS = k === 'playstation';
                    return (
                      <button key={k} disabled={isPS}
                        onClick={() => { setTableForm(p => ({...p, type: k})); setTableFormError(''); }}
                        style={{
                          padding: '7px 16px', borderRadius: 20, fontSize: 13, fontWeight: isSel ? 700 : 500,
                          fontFamily: 'var(--font-base)', cursor: isPS ? 'not-allowed' : 'pointer',
                          border: `1.5px solid ${isSel ? cs.border : 'rgba(0,0,0,0.09)'}`,
                          background: isSel ? cs.bg : 'rgba(0,0,0,0.02)',
                          color: isSel ? cs.color : isPS ? '#C4C4C4' : '#374151',
                          backdropFilter: isSel ? 'blur(8px)' : 'none',
                          boxShadow: isSel ? `inset 0 1px 0 ${cs.bg}, 0 2px 8px ${cs.bg}` : 'none',
                          opacity: isPS ? 0.5 : 1,
                          transition: 'all 0.18s',
                        }}>
                        {l}{isPS ? ' (به زودی)' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* capacity badge */}
              {(()=>{
                const fieldKey = TYPE_TO_CLUB_FIELD[tableForm.type];
                const capacity = fieldKey ? parseInt((clubInfo as any)[fieldKey] ?? '0', 10) : 0;
                const existing = tables.filter(t => t.type === tableForm.type).length;
                const typeLabel = TABLE_TYPE_LABELS[tableForm.type] || tableForm.type;
                if (tableForm.type === 'playstation') return null;
                return (
                  <div style={{
                    marginBottom: 16, padding: '9px 14px', borderRadius: 10,
                    background: capacity === 0 ? 'rgba(239,68,68,0.06)' : existing >= capacity ? 'rgba(245,158,11,0.07)' : 'rgba(48,197,90,0.06)',
                    border: `1px solid ${capacity === 0 ? 'rgba(239,68,68,0.2)' : existing >= capacity ? 'rgba(245,158,11,0.22)' : 'rgba(48,197,90,0.18)'}`,
                    fontSize: 13, color: capacity === 0 ? '#991B1B' : existing >= capacity ? '#92600A' : '#166534',
                  }}>
                    {capacity === 0
                      ? `شما هیچ میز ${typeLabel} در اطلاعات باشگاه تعریف نکرده‌اید`
                      : `${existing} از ${capacity} میز ${typeLabel} ثبت شده`}
                  </div>
                );
              })()}

              {/* ── مشخصات میز ──
                  چیدمان قبلی یک شبکه‌ی `auto-fit minmax(145px)` بود که
                  هر چهار فیلد را هم‌عرض می‌کرد: شماره‌ی دو رقمی همان‌قدر
                  جا می‌گرفت که قیمت شش رقمی، و در موبایل ستون‌ها توی هم
                  می‌رفتند. حالا هر فیلد به اندازه‌ی محتوایش عرض دارد و
                  عکس هم کنارشان می‌نشیند نه زیرشان. */}
              <div className="bh-table-form" style={{ marginBottom: 16 }}>
                <div className="bh-tf-fields">
                  <div className="bh-tf-num">
                    <InputField label="شماره میز" type="number" value={tableForm.number}
                      onChange={v => setTableForm(p => ({...p, number: v}))} placeholder="1" />
                  </div>

                  <div className="bh-tf-price" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>قیمت هر ساعت (تومان)</label>
                    {/* `toLocaleString('en-US')` جداکننده می‌گذاشت ولی ارقام
                        لاتین می‌ماندند — همان چیزی که در فرم دیده می‌شد. */}
                    <FaNumberInput
                      value={tableForm.pricePerHour}
                      onChange={v => setTableForm(p => ({ ...p, pricePerHour: v }))}
                      placeholder="۵۰٬۰۰۰" grouped ariaLabel="قیمت هر ساعت"
                      style={{ border: '1px solid #E5E7EB', borderRadius: 8, padding: '9px 10px', fontSize: 14, background: '#FAFAFA', color: DARK, outline: 'none', fontFamily: 'var(--font-base)', width: '100%', boxSizing: 'border-box', textAlign: 'center' }}
                    />
                    {tableForm.pricePerHour && parseInt(tableForm.pricePerHour) > 0 && (
                      <div style={{ fontSize: 11, color: GOLD, lineHeight: 1.7 }}>
                        {numberToFarsi(parseInt(tableForm.pricePerHour))} تومان
                      </div>
                    )}
                  </div>

                  <div className="bh-tf-txt">
                    <InputField label="برند" value={tableForm.brand} ltr
                      onChange={v => setTableForm(p => ({...p, brand: v}))} placeholder="Viraka" />
                  </div>
                  <div className="bh-tf-txt">
                    <InputField label="مدل" value={tableForm.model} ltr
                      onChange={v => setTableForm(p => ({...p, model: v}))} placeholder="M1 Gold" />
                  </div>
                </div>

                {/* عکس میز — کنار فیلدها، هم‌ارتفاع آن‌ها */}
                <label className="bh-tf-photo" title="عکس میز (اختیاری)" data-photo="add">
                  <input type="file" accept="image/*" style={{ display: 'none' }}
                    onChange={async e => {
                      const f = e.target.files?.[0]; if (!f) return;
                      const d = await compressImage(f); setTablePhotoDataUrl(d);
                    }} />
                  {tablePhotoDataUrl ? (
                    <>
                      <img loading="lazy" decoding="async" src={tablePhotoDataUrl} alt="" />
                      <button type="button" onClick={e => { e.preventDefault(); e.stopPropagation(); setTablePhotoDataUrl(''); }}
                        aria-label="حذف عکس" className="bh-tf-photo-x">✕</button>
                    </>
                  ) : (
                    <span className="bh-tf-photo-empty">
                      <Camera size={19} color="#9CA3AF" />
                      <span>عکس میز</span>
                    </span>
                  )}
                </label>
              </div>

              <ClosedToggle
                checked={tableForm.reservationClosed}
                onChange={v => setTableForm(p => ({ ...p, reservationClosed: v }))} />

              {tableFormError && (
                <div style={{ marginBottom: 14, padding: '10px 14px', background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.22)', borderRadius: 10, fontSize: 13, color: '#991B1B' }}>
                  {tableFormError}
                </div>
              )}

              {/* ── Discount Rules ── */}
              <div style={{ borderTop: '1px solid #F0EDE8', marginTop: 4, paddingTop: 18 }}>
                <SectionTitle>تخفیف‌های زمانی میزها</SectionTitle>
                <p style={{ fontSize: 12, color: '#9CA3AF', marginBottom: 14, lineHeight: 1.7 }}>
                  تخفیف زمانی فقط روی قیمت همین میز اعمال می‌شود (مثلا صبح‌ها تا ساعت ۱۲، ۲۰٪ تخفیف)
                </p>
                {/* چیدمان قبلی flex-wrap با `flex: 1 1 110px` بود؛ کشوهای
                    ساعت پهن‌ترند و در موبایل روی هم می‌افتادند. حالا شبکه‌ای
                    است که در هر عرض ستون‌هایش مشخص است. */}
                <div className="bh-disc-row" style={{ marginBottom: 14 }}>
                  <div className="bh-disc-time">
                    <div className="bh-disc-lb">از ساعت</div>
                    <FaTimeSelect value={discountForm.startTime} onChange={v => setDiscountForm(p => ({ ...p, startTime: v }))} ariaLabel="شروع تخفیف" compact />
                  </div>
                  <div className="bh-disc-time">
                    <div className="bh-disc-lb">تا ساعت</div>
                    <FaTimeSelect value={discountForm.endTime} onChange={v => setDiscountForm(p => ({ ...p, endTime: v }))} ariaLabel="پایان تخفیف" compact allowEndOfDay />
                  </div>
                  {/* `type="number"` بومی هیچ‌وقت ارقام فارسی نشان نمی‌داد؛
                      FaNumberInput فارسی نمایش می‌دهد و لاتین بیرون می‌دهد.
                      عرضش هم اندازه‌ی یک عدد دو رقمی است، نه بیشتر. */}
                  <div className="bh-disc-pct">
                    <div className="bh-disc-lb" style={{ textAlign: 'center' }}>٪</div>
                    <FaNumberInput value={discountForm.percent} ariaLabel="درصد تخفیف"
                      onChange={v => setDiscountForm(p => ({ ...p, percent: v.slice(0, 2) }))}
                      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 4px', fontSize: 14, fontFamily: 'var(--font-base)', color: DARK, textAlign: 'center' }} />
                  </div>
                  <div className="bh-disc-label">
                    <div className="bh-disc-lb">برچسب (اختیاری)</div>
                    <input type="text" value={discountForm.label} placeholder="تخفیف صبحگاهی"
                      onChange={e => setDiscountForm(p => ({ ...p, label: e.target.value }))}
                      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 10px', fontSize: 14, fontFamily: 'var(--font-base)', color: DARK }} />
                  </div>
                  <button onClick={addDiscount} className="bh-disc-add" style={{
                    padding: '9px 16px', borderRadius: 12, fontSize: 13, fontWeight: 700,
                    border: '1px solid rgba(48,197,90,0.35)', background: 'rgba(48,197,90,0.08)',
                    color: '#166534', cursor: 'pointer', fontFamily: 'var(--font-base)', whiteSpace: 'nowrap',
                    boxShadow: 'inset 0 1px 0 rgba(48,197,90,0.12)',
                  }}>+ افزودن</button>
                </div>
                {discounts.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '12px 0', color: '#9CA3AF', fontSize: 13 }}>هیچ تخفیف زمانی تعریف نشده</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 4 }}>
                    {discounts.map(d => (
                      <div key={d.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(48,197,90,0.06)', border: '1px solid rgba(48,197,90,0.18)', borderRadius: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <span style={{ fontSize: 20, fontWeight: 900, color: '#16a34a' }}>٪{d.percent}</span>
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 700, color: DARK }}>{d.label}</div>
                            <div style={{ fontSize: 12, color: '#6B7280' }}>ساعت {d.startTime} تا {d.endTime}</div>
                          </div>
                        </div>
                        <button onClick={() => removeDiscount(d.id)} style={{
                          padding: '4px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                          border: '1px solid rgba(239,68,68,0.25)', background: 'rgba(239,68,68,0.07)',
                          color: '#991B1B', cursor: 'pointer', fontFamily: 'var(--font-base)',
                        }}>حذف</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ── هزینه‌ی بازیکن اضافه — برای همین میز ──
                  پیش‌تر یک تنظیم واحد برای کل باشگاه بود، ولی میز VIP
                  اسنوکر و ایرهاکی یک قاعده ندارند. خالی‌گذاشتن یعنی
                  «از تنظیم باشگاه پیروی کن». */}
              <div style={{ borderTop: '1px solid #F0EDE8', marginTop: 4, paddingTop: 18 }}>
                <SectionTitle>هزینه‌ی بازیکن اضافه — برای این میز</SectionTitle>
                <p style={{ fontSize: 12, color: '#9CA3AF', marginBottom: 14, lineHeight: 1.7 }}>
                  اگر خالی بماند، تنظیم عمومی باشگاه روی این میز اعمال می‌شود
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
                  <div style={{ flex: '1 1 120px', minWidth: 110 }}>
                    <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 4 }}>از این تعداد</div>
                    <input value={tableForm.surchargeFrom} inputMode="numeric" placeholder="پیش‌فرض باشگاه"
                      onChange={e => setTableForm(p => ({ ...p, surchargeFrom: e.target.value.replace(/[^0-9۰-۹]/g, '').replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))).slice(0, 2) }))}
                      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 10px', fontSize: 14, fontFamily: 'var(--font-base)', color: DARK, textAlign: 'center' }} />
                  </div>
                  <div style={{ flex: '1 1 120px', minWidth: 110 }}>
                    <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 4 }}>درصد به ازای هر نفر</div>
                    <input value={tableForm.surchargePercent} inputMode="numeric" placeholder="پیش‌فرض باشگاه"
                      onChange={e => setTableForm(p => ({ ...p, surchargePercent: e.target.value.replace(/[^0-9۰-۹]/g, '').replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))).slice(0, 3) }))}
                      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 10px', fontSize: 14, fontFamily: 'var(--font-base)', color: DARK, textAlign: 'center' }} />
                  </div>
                </div>
                {/* «از X نفر به بالا» با منطق واقعی نمی‌خواند: خود عدد
                    واردشده رایگان است و افزایش از نفر بعدی شروع می‌شود
                    (lib/finance/pricing.ts → extraPlayers). */}
                {(tableForm.surchargeFrom || tableForm.surchargePercent) && (
                  <p style={{ fontSize: 12.5, color: '#6B7280', lineHeight: 2, marginTop: 10, marginBottom: 0 }}>
                    تا <b style={{ color: DARK }}>{faDigit(tableForm.surchargeFrom || '2')}</b> نفر بدون افزایش؛
                    از نفر بعد، هر نفر <b style={{ color: DARK }}>{faDigit(tableForm.surchargePercent || '0')}٪</b> به مبلغ رزرو همین میز اضافه می‌شود
                  </p>
                )}
              </div>

              {/* Action buttons — after discounts, LQ style */}
              <div style={{ display: 'flex', gap: 10, marginTop: 20, paddingTop: 18, borderTop: '1px solid #F0EDE8' }}>
                <button onClick={addTable} style={{
                  flex: 1, padding: '13px 0', borderRadius: 16, fontSize: 15, fontWeight: 800,
                  border: '1px solid rgba(199,166,106,0.45)',
                  background: 'linear-gradient(135deg,rgba(199,166,106,0.18),rgba(199,166,106,0.08))',
                  backdropFilter: 'blur(40px) saturate(220%)', WebkitBackdropFilter: 'blur(40px) saturate(220%)',
                  color: GOLD, cursor: 'pointer', fontFamily: 'var(--font-base)',
                  boxShadow: 'inset 0 1px 0 rgba(199,166,106,0.22), 0 4px 16px rgba(199,166,106,0.10)',
                  transition: 'all 0.2s',
                }}>+ افزودن میز</button>
                <button onClick={() => { setShowTableForm(false); setTableFormError(''); setTablePhotoDataUrl(''); setDiscounts([]); setDiscountForm({ startTime: '08:00', endTime: '12:00', percent: '20', label: '' }); }} style={{
                  padding: '13px 22px', borderRadius: 16, fontSize: 14, fontWeight: 600,
                  border: '1px solid rgba(0,0,0,0.10)', background: 'rgba(0,0,0,0.03)',
                  backdropFilter: 'blur(20px)', color: '#6B7280',
                  cursor: 'pointer', fontFamily: 'var(--font-base)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.8)',
                }}>انصراف</button>
              </div>
            </Card>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {tables.length === 0 ? (
              <Card style={{ textAlign: 'center', padding: 40 }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}><Grid3X3 size={40} color="#D1D5DB" strokeWidth={1.2} /></div>
                <p style={{ color: '#6B7280', fontSize: 14 }}>هنوز میزی ثبت نشده</p>
              </Card>
            ) : sortTables(tables).map(t => {
              const cs = TYPE_CHIP_STYLE[t.type] ?? { bg: 'rgba(0,0,0,0.04)', border: 'rgba(0,0,0,0.10)', color: '#374151' };
              return (
                <Card key={t.id} style={{ padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    {t.photoDataUrl ? (
                      <img loading="lazy" decoding="async" src={t.photoDataUrl} alt="" style={{ width: 72, height: 52, objectFit: 'cover', borderRadius: 10, flexShrink: 0, border: `1.5px solid ${cs.border}` }} />
                    ) : (
                      <div style={{ width: 52, height: 52, borderRadius: 12, background: cs.bg, border: `1.5px solid ${cs.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Grid3X3 size={22} color={cs.color} strokeWidth={1.5} /></div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {/* «میز ۳ — اسنوکر» و نه برعکس: شماره‌ی میز چیزی است
                          که باشگاه‌دار با آن میز را می‌شناسد، پس اول بیاید. */}
                      <div style={{ fontWeight: 700, fontSize: 15, color: DARK, marginBottom: 2, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span>
                          {t.number ? `میز ${t.number} | ` : ''}
                          {TABLE_TYPE_LABELS[t.type] || t.type}
                        </span>
                        {/* بدون این نشان، باشگاه‌دار از فهرست نمی‌فهمید کدام
                            میز بسته است و باید تک‌تک ویرایش را باز می‌کرد. */}
                        {t.reservationClosed && (
                          <span style={{
                            fontSize: 10.5, fontWeight: 800, color: '#B91C1C',
                            background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.26)',
                            borderRadius: 20, padding: '2px 9px',
                          }}>رزرو بسته</span>
                        )}
                      </div>
                      {(t.brand || t.model) && (
                        <div style={{ fontSize: 12, color: '#9CA3AF' }}>{t.brand} {t.model}</div>
                      )}
                      <div style={{ fontSize: 13, fontWeight: 700, color: GOLD, marginTop: 4 }}>
                        {t.pricePerHour > 0 ? `${t.pricePerHour.toLocaleString('fa-IR')} تومان/ساعت` : 'رایگان'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button onClick={() => editingTableId === t.id ? setEditingTableId(null) : startEditTable(t)} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                        border: `1px solid rgba(199,166,106,${editingTableId === t.id ? '0.55' : '0.32'})`,
                        background: editingTableId === t.id ? 'rgba(199,166,106,0.22)' : 'rgba(199,166,106,0.08)',
                        color: '#A07840', cursor: 'pointer', fontFamily: 'var(--font-base)',
                      }}><Pencil size={12} /> ویرایش</button>
                      <button onClick={() => deleteTable(t.id)} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        padding: '6px 13px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                        border: '1px solid rgba(239,68,68,0.28)', background: 'rgba(239,68,68,0.07)',
                        color: '#dc2626', cursor: 'pointer', fontFamily: 'var(--font-base)',
                      }}><Trash2 size={12} /> حذف</button>
                    </div>
                  </div>

                  {editingTableId === t.id && (
                    <div style={{ marginTop: 16, borderTop: '1px solid #F0EDE8', paddingTop: 16 }}>
                      {/* همان چیدمان فرم افزودن — یک تجربه در هر دو */}
                      <div className="bh-table-form" style={{ marginBottom: 14 }}>
                        <div className="bh-tf-fields">
                          <div className="bh-tf-num">
                            <InputField label="شماره میز" type="number" value={editForm.number}
                              onChange={v => setEditForm(p => ({...p, number: v}))} placeholder="1" />
                          </div>
                          <div className="bh-tf-price" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                            <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>قیمت هر ساعت (تومان)</label>
                            <FaNumberInput
                              value={editForm.pricePerHour}
                              onChange={v => setEditForm(p => ({ ...p, pricePerHour: v }))}
                              placeholder="۵۰٬۰۰۰" grouped ariaLabel="قیمت هر ساعت"
                              style={{ border: '1px solid #E5E7EB', borderRadius: 8, padding: '9px 10px', fontSize: 14, background: '#FAFAFA', color: DARK, outline: 'none', fontFamily: 'var(--font-base)', width: '100%', boxSizing: 'border-box', textAlign: 'center' }}
                            />
                            {editForm.pricePerHour && parseInt(editForm.pricePerHour) > 0 && (
                              <div style={{ fontSize: 11, color: GOLD, lineHeight: 1.7 }}>
                                {numberToFarsi(parseInt(editForm.pricePerHour))} تومان
                              </div>
                            )}
                          </div>
                          <div className="bh-tf-txt">
                            <InputField label="برند" value={editForm.brand} ltr
                              onChange={v => setEditForm(p => ({...p, brand: v}))} placeholder="Viraka" />
                          </div>
                          <div className="bh-tf-txt">
                            <InputField label="مدل" value={editForm.model} ltr
                              onChange={v => setEditForm(p => ({...p, model: v}))} placeholder="M1 Gold" />
                          </div>
                        </div>
                        <label className="bh-tf-photo" title="عکس میز">
                          <input type="file" accept="image/*" style={{ display: 'none' }}
                            onChange={async e => {
                              const f = e.target.files?.[0]; if (!f) return;
                              const d = await compressImage(f);
                              setEditForm(p => ({...p, photoDataUrl: d}));
                            }} />
                          {editForm.photoDataUrl ? (
                            <>
                              <img loading="lazy" decoding="async" src={editForm.photoDataUrl} alt="" />
                              <button type="button" onClick={e => { e.preventDefault(); e.stopPropagation(); setEditForm(p => ({...p, photoDataUrl: ''})); }}
                                aria-label="حذف عکس" className="bh-tf-photo-x">✕</button>
                            </>
                          ) : (
                            <span className="bh-tf-photo-empty">
                              <Camera size={19} color="#9CA3AF" />
                              <span>عکس میز</span>
                            </span>
                          )}
                        </label>
                      </div>

                      <ClosedToggle compact
                        checked={editForm.reservationClosed}
                        onChange={v => setEditForm(p => ({ ...p, reservationClosed: v }))} />

                      {/* Discount rules in edit form */}
                      <div style={{ borderTop: '1px solid #F0EDE8', marginTop: 4, paddingTop: 14, marginBottom: 14 }}>
                        <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 700, marginBottom: 10 }}>تخفیف‌های زمانی</div>
                        <div className="bh-disc-row" style={{ marginBottom: 10 }}>
                          <div className="bh-disc-time">
                            <div className="bh-disc-lb">از ساعت</div>
                            <FaTimeSelect value={editDiscountForm.startTime} onChange={v => setEditDiscountForm(p => ({ ...p, startTime: v }))} ariaLabel="شروع تخفیف" compact />
                          </div>
                          <div className="bh-disc-time">
                            <div className="bh-disc-lb">تا ساعت</div>
                            <FaTimeSelect value={editDiscountForm.endTime} onChange={v => setEditDiscountForm(p => ({ ...p, endTime: v }))} ariaLabel="پایان تخفیف" compact allowEndOfDay />
                          </div>
                          <div className="bh-disc-pct">
                            <div className="bh-disc-lb" style={{ textAlign: 'center' }}>٪</div>
                            <FaNumberInput value={editDiscountForm.percent} ariaLabel="درصد تخفیف"
                              onChange={v => setEditDiscountForm(p => ({ ...p, percent: v.slice(0, 2) }))}
                              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 4px', fontSize: 13, fontFamily: 'var(--font-base)', color: DARK, textAlign: 'center' }} />
                          </div>
                          <div className="bh-disc-label">
                            <div className="bh-disc-lb">برچسب</div>
                            <input type="text" value={editDiscountForm.label} placeholder="تخفیف صبحگاهی"
                              onChange={e => setEditDiscountForm(p => ({ ...p, label: e.target.value }))}
                              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 10px', fontSize: 13, fontFamily: 'var(--font-base)', color: DARK }} />
                          </div>
                          <button onClick={addEditDiscount} className="bh-disc-add" style={{
                            padding: '8px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700,
                            border: '1px solid rgba(48,197,90,0.35)', background: 'rgba(48,197,90,0.08)',
                            color: '#166534', cursor: 'pointer', fontFamily: 'var(--font-base)', whiteSpace: 'nowrap',
                          }}>+ افزودن</button>
                        </div>
                        {editDiscounts.length === 0 ? (
                          <div style={{ fontSize: 12, color: '#9CA3AF', padding: '6px 0' }}>بدون تخفیف زمانی</div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {editDiscounts.map(d => (
                              <div key={d.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'rgba(48,197,90,0.06)', border: '1px solid rgba(48,197,90,0.18)', borderRadius: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <span style={{ fontSize: 16, fontWeight: 900, color: '#16a34a' }}>٪{d.percent}</span>
                                  <div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: DARK }}>{d.label}</div>
                                    <div style={{ fontSize: 11, color: '#6B7280' }}>{d.startTime} تا {d.endTime}</div>
                                  </div>
                                </div>
                                <button onClick={() => removeEditDiscount(d.id)} style={{
                                  padding: '3px 10px', borderRadius: 8, fontSize: 11, fontWeight: 600,
                                  border: '1px solid rgba(239,68,68,0.25)', background: 'rgba(239,68,68,0.07)',
                                  color: '#991B1B', cursor: 'pointer', fontFamily: 'var(--font-base)',
                                }}>حذف</button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* ── هزینه‌ی بازیکن اضافه ──
                          همان بلوک فرم افزودن. نبودنش یعنی این تنظیم فقط
                          یک‌بار موقع ثبت میز قابل تعیین بود و بعد قفل. */}
                      <div style={{ borderTop: '1px solid #F0EDE8', marginTop: 4, paddingTop: 14, marginBottom: 14 }}>
                        <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 700, marginBottom: 4 }}>هزینه‌ی بازیکن اضافه</div>
                        <p style={{ fontSize: 11, color: '#9CA3AF', margin: '0 0 10px', lineHeight: 1.7 }}>
                          خالی بماند یعنی تنظیم عمومی باشگاه روی این میز اعمال می‌شود
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                          <div style={{ flex: '1 1 120px', minWidth: 110 }}>
                            <div style={{ fontSize: 11, color: '#9CA3AF', marginBottom: 3 }}>از این تعداد</div>
                            <FaNumberInput value={editForm.surchargeFrom} ariaLabel="از این تعداد"
                              placeholder="پیش‌فرض باشگاه"
                              onChange={v => setEditForm(p => ({ ...p, surchargeFrom: v.slice(0, 2) }))}
                              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '7px 8px', fontSize: 13, fontFamily: 'var(--font-base)', color: DARK, textAlign: 'center' }} />
                          </div>
                          <div style={{ flex: '1 1 120px', minWidth: 110 }}>
                            <div style={{ fontSize: 11, color: '#9CA3AF', marginBottom: 3 }}>درصد به ازای هر نفر</div>
                            <FaNumberInput value={editForm.surchargePercent} ariaLabel="درصد به ازای هر نفر"
                              placeholder="پیش‌فرض باشگاه"
                              onChange={v => setEditForm(p => ({ ...p, surchargePercent: v.slice(0, 3) }))}
                              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: 8, padding: '7px 8px', fontSize: 13, fontFamily: 'var(--font-base)', color: DARK, textAlign: 'center' }} />
                          </div>
                        </div>
                        {(editForm.surchargeFrom || editForm.surchargePercent) && (
                          <p style={{ fontSize: 12, color: '#6B7280', lineHeight: 1.9, marginTop: 8, marginBottom: 0 }}>
                            تا <b style={{ color: DARK }}>{faDigit(editForm.surchargeFrom || '2')}</b> نفر بدون افزایش؛
                            از نفر بعد، هر نفر <b style={{ color: DARK }}>{faDigit(editForm.surchargePercent || '0')}٪</b> به مبلغ رزرو همین میز اضافه می‌شود
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={saveEditTable} style={{
                          flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                          padding: '10px 0', borderRadius: 20, fontSize: 14, fontWeight: 700,
                          border: 'rgba(199,166,106,0.42)', background: 'rgba(199,166,106,0.14)',
                          color: '#A07840', cursor: 'pointer', fontFamily: 'var(--font-base)',
                        }}><Check size={14} /> ذخیره تغییرات</button>
                        <button onClick={() => setEditingTableId(null)} style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          padding: '10px 18px', borderRadius: 20, fontSize: 13, fontWeight: 600,
                          border: '1px solid rgba(0,0,0,0.11)', background: 'rgba(0,0,0,0.04)',
                          color: '#6B7280', cursor: 'pointer', fontFamily: 'var(--font-base)',
                        }}>انصراف</button>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>

        </>
      )}

      {/* ════ Tab: Hours ════ */}
      {activeTab === 'hours' && (
        <HoursTab hoursForm={hoursForm} setHoursForm={setHoursForm}
          saveHours={saveHours} hoursSaving={hoursSaving} hoursError={hoursError} />
      )}

      {/* ════ Tab: Bookings ════ */}
      {activeTab === 'bookings' && (
        <div>
          {/* ── بستن رزرو روز جاری ──
              این با «بستن موقت» پایین فرق دارد: آن یک بازه‌ی ساعتی است،
              این یک قاعده‌ی ماندگار که هر روز خودش را تکرار می‌کند و
              سر نیمه‌شب تهران روز بعد آزاد می‌شود. در دیتابیس ذخیره
              می‌شود و خود API جلوی رزرو را می‌گیرد — نسخه‌ی قبلی فقط
              در localStorage بود، یعنی روی مرورگر مشتری اثری نداشت. */}
          <Card style={{ marginBottom: 16, padding: 16 }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10,
              cursor: todayLocked ? 'not-allowed' : 'pointer', opacity: todayLocked ? 0.5 : 1 }}
              title={todayLocked ? 'رزرو «همیشه» بسته است — اول آن را باز کنید' : undefined}>
              <input type="checkbox" checked={closeToday} disabled={closeTodayBusy || todayLocked}
                onChange={e => void saveCloseToday(e.target.checked)}
                style={{ width: 17, height: 17, accentColor: '#C7A66A', flexShrink: 0, marginTop: 2,
                  cursor: todayLocked ? 'not-allowed' : 'pointer' }} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: '#1C1C1A' }}>
                  بستن رزرو امروز
                </span>
                <span style={{ display: 'block', fontSize: 12, color: '#6B7280', lineHeight: 1.95, marginTop: 4 }}>
                  با فعال کردن این گزینه، به‌صورت دایمی امکان رزرو میز برای روز جاری غیرفعال
                  می‌شود ولی رزرو برای روزهای آینده همچنان فعال خواهد بود
                </span>
              </span>
            </label>
            {closeTodayMsg && (
              <p style={{ margin: '10px 0 0', fontSize: 12, fontWeight: 700, color: closeTodayMsg.ok ? '#0E7A38' : '#B23B2E' }}>
                {closeTodayMsg.text}
              </p>
            )}
          </Card>

          {/* ── بستن/بازکردن موقت رزرو آنلاین ── */}
          <Card style={{ marginBottom: 16, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: isReserveClosed ? '#DC2626' : '#16A34A', flexShrink: 0 }} />
              <span style={{ fontSize: 13.5, fontWeight: 800, color: '#1C1C1A' }}>{reserveClosedLabel}</span>
              <span style={{ fontSize: 12, color: '#6B7280' }}>— وقتی بسته باشد، کسی نمی‌تواند از سایت رزرو کند</span>
            </div>
            {/* «یک روز» حذف شد چون همان کاری را می‌کرد که تیک «بستن رزرو
                امروز» — دو راه برای یک نتیجه، با دو ذخیره‌گاه متفاوت.
                ساعتی‌ها وقتی امروز بسته است خاموش می‌شوند: بستن چند
                ساعت از روزی که تمامش بسته است بی‌معنی است. «همیشه»
                همیشه فعال می‌ماند — تنها گزینه‌ای که ورای امروز می‌رود. */}
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {([
                ['۳ ساعت', 3], ['۶ ساعت', 6], ['۱۲ ساعت', 12], ['همیشه', 'always'],
              ] as [string, ClosureOption][]).map(([lbl, opt]) => {
                const on = activeClosureOpt === opt;
                const off = isOptionDisabled(opt, closure) || closureBusy;
                return (
                  <button key={lbl} disabled={off}
                    title={off ? disabledReason(opt) : undefined}
                    onClick={() => setReservationClosure(opt)} style={{
                    padding: '8px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 700,
                    cursor: off ? 'not-allowed' : 'pointer',
                    fontFamily: 'var(--font-base)',
                    border: `1px solid ${on ? 'rgba(220,38,38,0.55)' : 'rgba(199,166,106,0.34)'}`,
                    background: on ? 'rgba(220,38,38,0.14)' : 'rgba(199,166,106,0.12)',
                    color: on ? '#B91C1C' : '#8F6531',
                    opacity: off ? 0.42 : 1,
                  }}>{on ? '● ' : ''}بستن برای {lbl}</button>
                );
              })}
              {isReserveClosed && (
                <button onClick={() => setReservationClosure('open')} style={{
                  padding: '8px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                  fontFamily: 'var(--font-base)',
                  border: '1px solid rgba(22,163,74,0.34)', background: 'rgba(22,163,74,0.12)', color: '#0E7A38',
                }}>باز کردن رزرو</button>
              )}
            </div>
          </Card>


          {/* ── شماره‌ی اطلاع‌رسانی ──
              بسیاری از باشگاه‌ها به نام یک نفرند ولی کس دیگری
              اداره‌شان می‌کند؛ پیامک رزرو باید به دست همان کسی برسد که
              واقعا میز را آماده می‌کند. کارت جدا شد چون میان تیک
              «امروز» و دکمه‌های ساعتی نشسته بود و ترتیب آن دو را
              می‌شکست. */}
          <Card style={{ marginBottom: 16, padding: 16 }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1C1C1A', marginBottom: 4 }}>
                شماره‌ی دریافت پیامک‌ها
              </div>
              <p style={{ fontSize: 12, color: '#6B7280', lineHeight: 1.95, margin: '0 0 10px' }}>
                پیامک رزروها و اطلاع‌رسانی‌ها به این شماره فرستاده می‌شود
                اگر خالی بماند، به شماره‌ی خود شما می‌رود
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={notifyPhone}
                  onChange={e => setNotifyPhone(
                    e.target.value.replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))).replace(/[^0-9]/g, '').slice(0, 11),
                  )}
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹" inputMode="numeric" dir="ltr"
                  style={{ ...inputStyle, width: 200, marginTop: 0, textAlign: 'right' }}
                />
                <button type="button" onClick={() => void saveNotifyPhone()} disabled={notifyBusy}
                  style={{
                    padding: '9px 18px', borderRadius: 10, fontSize: 13, fontWeight: 800,
                    cursor: 'pointer', fontFamily: 'var(--font-base)',
                    border: '1px solid rgba(199,166,106,0.34)', background: 'rgba(199,166,106,0.12)',
                    color: '#8F6531', opacity: notifyBusy ? 0.6 : 1,
                  }}>ذخیره</button>
                {notifyMsg && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: notifyMsg.ok ? '#0E7A38' : '#B23B2E' }}>
                    {notifyMsg.text}
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* ── فیلترها ──
              `flexWrap` روی موبایل «لغو شده» را به خط دوم می‌انداخت
              و ردیف نصفه می‌ماند. همان نوار کشیدنی تب‌های بالای
              همین پنل: یک ردیف می‌ماند و اگر جا نشد کشیده می‌شود. */}
          <DragScroll style={{
            display: 'flex', gap: 5, marginBottom: 16,
            background: '#fff', borderRadius: 14, padding: 5,
            border: '1px solid #F0EDE8',
          }}>
            {[
              { key: 'all',       label: 'همه'       },
              { key: 'pending',   label: 'در انتظار' },
              { key: 'confirmed', label: 'تأیید شده' },
              { key: 'active',    label: 'فعال'      },
              { key: 'completed', label: 'تکمیل شده' },
              { key: 'cancelled', label: 'لغو شده'   },
            ].map(f => {
              const on = bookingFilter === f.key;
              return (
                <button key={f.key} onClick={() => setBookingFilter(f.key)} style={{
                  flex: '0 0 auto', whiteSpace: 'nowrap',
                  padding: '8px 14px', borderRadius: 20, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  border: `1px solid ${on ? 'rgba(199,166,106,0.50)' : 'transparent'}`,
                  background: on ? 'rgba(199,166,106,0.14)' : 'transparent',
                  color: on ? '#A07840' : '#6B7280',
                  fontFamily: 'var(--font-base)',
                }}>{f.label}</button>
              );
            })}
          </DragScroll>
          {bookingsError && (
            <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 700,
              background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.22)', color: '#991B1B' }}>
              {bookingsError}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredBookings.length === 0 ? (
              <Card style={{ textAlign: 'center', padding: 40 }}>
                <p style={{ color: '#6B7280', fontSize: 14 }}>رزروی در این دسته وجود ندارد</p>
              </Card>
            ) : filteredBookings.map(b => {
              const st = BOOKING_STATUS[b.status] || { label: b.status, color: '#4B5563', bg: '#F3F4F6' };
              return (
                <Card key={b.id}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: b.status === 'pending' ? 12 : 0 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15, color: DARK }}>{b.user?.firstName} {b.user?.lastName}</div>
                      {/* همان قالب بقیه‌ی سایت: «میز ۱ | اسنوکر» */}
                      <div style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>
                        {b.tableNumber ? `میز ${faDigit(String(b.tableNumber))} | ` : ''}
                        {TABLE_TYPE_LABELS[String(b.tableTypeKey ?? b.tableType)] || b.tableType}
                      </div>
                      {/* `startTime`/`endTime` روی رکورد رزرو وجود ندارند —
                          تاریخ در `bookingDate` و ساعت‌ها در `timeSlots`
                          ذخیره می‌شوند. به همین دلیل این‌جا فقط «تا» چاپ
                          می‌شد، بدون هیچ زمانی. */}
                      <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
                        {faDate(b.bookingDate)}
                        {b.timeSlots ? ` — ${faTimeRange(b.timeSlots)}` : ''}
                      </div>
                      {b.user?.phone && <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}><Phone size={11} /> {b.user.phone}</div>}
                      {/* `final_amount` مبلغ واقعی فاز مالی است؛
                          `totalPrice` ستون قدیمی و گاهی خالی است. */}
                      {Number(b.final_amount ?? b.totalPrice) > 0 && (
                        <div style={{ fontSize: 13, color: '#059669', fontWeight: 700, marginTop: 4 }}>
                          {Number(b.final_amount ?? b.totalPrice).toLocaleString('fa-IR')} تومان
                        </div>
                      )}
                    </div>
                    <span style={{
                      fontSize: 11, padding: '4px 10px', borderRadius: 20, fontWeight: 700, whiteSpace: 'nowrap',
                      background: st.bg, color: st.color,
                    }}>{st.label}</span>
                  </div>
                  {b.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => updateBookingStatus(b.id, 'confirmed')} style={{
                        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        background: 'rgba(48,197,90,0.10)', color: '#16a34a',
                        border: '1px solid rgba(48,197,90,0.28)', borderRadius: 20,
                        padding: '9px 0', fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-base)', fontWeight: 700,
                      }}><CheckCircle size={14} /> تأیید</button>
                      <button onClick={() => updateBookingStatus(b.id, 'cancelled')} disabled={!canOwnerCancel(b)} title={canOwnerCancel(b) ? '' : 'لغو تنها تا ۴ ساعت پیش از شروع رزرو ممکن است'} style={{ opacity: canOwnerCancel(b) ? 1 : 0.45, cursor: canOwnerCancel(b) ? 'pointer' : 'not-allowed',
                        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        background: 'rgba(239,68,68,0.09)', color: '#dc2626',
                        border: '1px solid rgba(239,68,68,0.28)', borderRadius: 20,
                        padding: '9px 0', fontSize: 13, fontFamily: 'var(--font-base)', fontWeight: 700,
                      }}><XCircle size={14} /> رد</button>
                    </div>
                  )}
                  {/* ── رزرو تأییدشده ──
                      دکمه‌اش جدا از «رد» است چون کار دیگری می‌کند:
                      این‌جا پولی برگشت می‌خورد و مشتری باید خبردار
                      شود. تا ۴ ساعت پیش از شروع؛ بعد از آن غیرفعال
                      می‌ماند با همان دلیل روی تولتیپ. */}
                  {b.status === 'confirmed' && (
                    <button onClick={() => void cancelBookingByOwner(b)}
                      disabled={!canOwnerCancel(b)}
                      title={canOwnerCancel(b)
                        ? 'مبلغ به‌طور کامل به مشتری بازگردانده می‌شود'
                        : 'لغو تنها تا ۴ ساعت پیش از شروع رزرو ممکن است'}
                      style={{
                        opacity: canOwnerCancel(b) ? 1 : 0.45,
                        cursor: canOwnerCancel(b) ? 'pointer' : 'not-allowed',
                        width: '100%', display: 'inline-flex', alignItems: 'center',
                        justifyContent: 'center', gap: 6,
                        background: 'rgba(239,68,68,0.09)', color: '#dc2626',
                        border: '1px solid rgba(239,68,68,0.28)', borderRadius: 20,
                        padding: '9px 0', fontSize: 13, fontFamily: 'var(--font-base)', fontWeight: 700,
                      }}><XCircle size={14} /> لغو رزرو</button>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* ════ Tab: Live (سرویسِ پخش) ════ */}
      {activeTab === 'live' && selectedClub && <LiveChannelsPanel clubId={selectedClub.id} />}

      {/* ════ Tab: Tournaments ════ */}
      {activeTab === 'tournaments' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            {([['list', 'مسابقات من', false], ['create', 'ثبت مسابقه جدید', true]] as const).map(([k, l, isCreate]) => (
              <button key={k} onClick={() => setTournamentTab(k)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '9px 18px', borderRadius: 20, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                border: `1px solid ${tournamentTab === k ? 'rgba(199,166,106,0.50)' : 'rgba(0,0,0,0.12)'}`,
                background: tournamentTab === k ? 'rgba(199,166,106,0.14)' : 'rgba(0,0,0,0.04)',
                color: tournamentTab === k ? '#A07840' : '#6B7280',
                fontFamily: 'var(--font-base)',
              }}>
                {isCreate && <Plus size={13} />}{l}
              </button>
            ))}
          </div>

          {tournamentTab === 'list' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* خطای تغییر وضعیت باید همین‌جا دیده شود؛ باکس خطای
                  فرم ساخت در تب دیگری است و کاربر نمی‌بیندش. */}
              {tError && (
                <div style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                  padding: '11px 14px', borderRadius: 12,
                  background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.24)',
                }}>
                  <AlertTriangle size={15} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#991B1B', lineHeight: 1.9 }}>{tError}</span>
                </div>
              )}
              {myTournaments.length === 0 ? (
                <Card style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}><Trophy size={40} color="#D1D5DB" strokeWidth={1.2} /></div>
                  <p style={{ color: '#6B7280', fontSize: 14 }}>هنوز مسابقه‌ای ثبت نشده</p>
                  <button onClick={() => setTournamentTab('create')} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    background: 'rgba(199,166,106,0.14)', color: '#A07840',
                    border: '1px solid rgba(199,166,106,0.42)', borderRadius: 20,
                    padding: '10px 24px', fontSize: 14, cursor: 'pointer',
                    fontFamily: 'var(--font-base)', fontWeight: 700, marginTop: 12,
                  }}><Plus size={14} /> ثبت اولین مسابقه</button>
                </Card>
              ) : (() => {
                /* ── مسابقه‌ی تمام‌شده جمع می‌شود ──
                   کارت کامل هفت دکمه و فهرست ثبت‌نام‌کنندگان دارد؛
                   برای مسابقه‌ای که برگزار شده هیچ‌کدام کاری نمی‌کند
                   و فقط باعث می‌شود مسابقات جاری زیر انبوهی از
                   کارت مرده گم شوند. جمع‌شده فقط عنوان و تاریخ را
                   نشان می‌دهد و با یک کلیک کامل باز می‌شود. */
                const live = myTournaments.filter(x => x.status !== 'finished');
                const past = myTournaments.filter(x => x.status === 'finished');
                return (
                  <>
                    {live.map(t => renderTournamentCard(t))}

                    {past.length > 0 && (
                      <div style={{ marginTop: live.length ? 6 : 0 }}>
                        <div style={{
                          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9,
                        }}>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#6B7280' }}>
                            مسابقات پایان‌یافته
                          </span>
                          <span style={{
                            fontSize: 11, fontWeight: 800, color: '#6B7280',
                            background: 'rgba(0,0,0,0.05)', borderRadius: 999, padding: '2px 9px',
                          }}>{past.length}</span>
                        </div>

                        {/* بیش از چهار تا، خود باکس اسکرول می‌گیرد —
                            همان الگویی که «رزروهای شما» دارد. */}
                        <div style={{
                          display: 'flex', flexDirection: 'column', gap: 8,
                          maxHeight: past.length > 4 ? 'min(58vh, 300px)' : undefined,
                          overflowY: past.length > 4 ? 'auto' : undefined,
                          paddingInlineEnd: past.length > 4 ? 4 : 0,
                          scrollbarWidth: 'thin',
                        }}>
                          {past.map(t => {
                            const open = openPast === t.id;
                            return (
                              <div key={t.id}>
                                <button type="button"
                                  onClick={() => setOpenPast(open ? '' : t.id)}
                                  style={{
                                    width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                                    padding: '11px 14px', borderRadius: 14, cursor: 'pointer',
                                    textAlign: 'right', fontFamily: 'var(--font-base)',
                                    background: open ? 'rgba(199,166,106,0.07)' : '#fff',
                                    border: `1px solid ${open ? 'rgba(199,166,106,0.34)' : 'rgba(0,0,0,0.07)'}`,
                                  }}>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{
                                      fontSize: 14, fontWeight: 800, color: DARK,
                                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                    }}>{t.name}</div>
                                    <div style={{ fontSize: 11.5, color: '#9CA3AF', marginTop: 3 }}>
                                      {GAME_TYPE_LABELS[t.gameType]} | {t.date}
                                      {t.startTime ? ` ساعت ${t.startTime}` : ''}
                                    </div>
                                  </div>
                                  {t.champion && (
                                    <span style={{
                                      fontSize: 11, fontWeight: 800, color: '#A07840',
                                      background: 'rgba(199,166,106,0.12)',
                                      border: '1px solid rgba(199,166,106,0.3)',
                                      borderRadius: 8, padding: '3px 9px', whiteSpace: 'nowrap',
                                      overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 150,
                                    }}>🏆 {t.champion}</span>
                                  )}
                                  <ChevronDown size={15} color="#9CA3AF" style={{
                                    flexShrink: 0,
                                    transform: open ? 'rotate(180deg)' : 'none',
                                    transition: 'transform .2s',
                                  }} />
                                </button>
                                {open && (
                                  <div style={{ marginTop: 8 }}>{renderTournamentCard(t)}</div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {tournamentTab === 'create' && (
            <Card>
              <SectionTitle>{tEditingId ? `ویرایش مسابقه «${tForm.name}»` : 'ثبت مسابقه جدید'}</SectionTitle>
              {tEditingId && (
                <div style={{
                  fontSize: 12, color: '#92400E', background: 'rgba(245,158,11,0.08)',
                  border: '1px solid rgba(245,158,11,0.22)', borderRadius: 10,
                  padding: '9px 12px', marginBottom: 14, lineHeight: 1.9,
                }}>
                  اگر کسی ثبت‌نام کرده باشد، مبلغ ورودی و ظرفیت محدود می‌شوند:
                  مبلغ فقط تا پیش از اولین پرداخت قابل تغییر است و ظرفیت را نمی‌شود
                  کمتر از تعداد ثبت‌نام‌های فعلی گذاشت
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <InputField label="نام مسابقه" value={tForm.name} onChange={v => setTForm(p => ({...p, name: v}))} placeholder="جام اسنوکر تابستان ۱۴۰۵" />
                </div>
                {selectedClub && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <TournamentPoster
                      clubId={selectedClub.id}
                      discipline={tForm.gameType as Discipline}
                      value={tForm.coverUrl}
                      onChange={v => setTForm(p => ({ ...p, coverUrl: v }))} />
                  </div>
                )}
                {/* گزینه‌ی «سایر» برداشته شد و «هی‌بال» جایش آمد.
                    «سایر» نه فرمت مشخصی داشت نه قاعده‌ای، و در
                    عمل فقط یک سطل بی‌شکل بود؛ هی‌بال بازی واقعی و
                    پرتکراری است که اصلا گزینه نداشت.

                    عوض‌کردن نوع بازی، فرمت را هم به پیش‌فرض همان
                    بازی می‌برد — وگرنه «Best of 5» روی ناین‌بال جا
                    می‌ماند و سرور ردش می‌کند. */}
                <SelectField label="نوع بازی" value={tForm.gameType}
                  onChange={v => setTForm(p => ({
                    ...p,
                    gameType: v as GameType,
                    matchFormat: defaultFormat(v as Discipline),
                  }))}
                  options={DISCIPLINE_CHOICES.map(d => ({ value: d.key, label: d.label }))} />
                <SelectField label="ظرفیت (نفر)" value={tForm.maxPlayers} onChange={v => setTForm(p => ({...p, maxPlayers: v}))}
                  /* ۲۴ عدد توان دو نیست و جدول با «بای» پر می‌شود؛ خود
                     جدول از قبل بای را می‌شناسد (`p1_bye/p2_bye`). */
                  options={['8','16','24','32','64','128'].map(v => ({ value: v, label: v + ' نفر' }))} />
                {/* تاریخ‌ها با تقویم شمسی انتخاب می‌شوند نه تایپ آزاد —
                    تایپ آزاد یعنی هر کسی هر قالبی بنویسد و بعد قابل
                    مرتب‌سازی و مقایسه نباشد.

                    `direction="future"`: مسابقه در گذشته برگزار نمی‌شود.
                    پیش‌تر تقویم همان تنظیم تاریخ تولد را داشت و روزهای
                    گذشته باز بودند؛ سال هم تا ۱۴۱۰ باز بود که هیچ باشگاهی
                    لازم ندارد. حالا فقط امسال و سال بعد. */}
                <JalaliDatePicker label="تاریخ برگزاری" value={tForm.date}
                  onChange={v => setTForm(p => ({ ...p, date: v }))}
                  direction="future" />

                <TimeField label="ساعت شروع" value={tForm.startTime || '14:00'}
                  onChange={v => setTForm(p => ({ ...p, startTime: v }))} ariaLabel="شروع مسابقه" />

                {/* مهلت ثبت‌نام هم ساعت دارد: پیش‌تر همیشه ۲۳:۵۹ فرض
                    می‌شد، پس باشگاهی که می‌خواست ثبت‌نام ظهر بسته شود
                    راهی نداشت. */}
                <JalaliDatePicker label="مهلت ثبت‌نام" value={tForm.registrationDeadline}
                  onChange={v => setTForm(p => ({ ...p, registrationDeadline: v }))}
                  direction="future" />

                <TimeField label="ساعت پایان ثبت‌نام" value={tForm.registrationDeadlineTime || '23:59'}
                  onChange={v => setTForm(p => ({ ...p, registrationDeadlineTime: v }))}
                  ariaLabel="پایان ثبت‌نام" />

                {/* ── چه وقت ثبت‌نام باز شود ──
                    تا امروز فقط یک حالت بود: با زدن «انتشار» همان
                    لحظه باز می‌شد. باشگاهی که می‌خواست مسابقه از
                    قبل اعلام شود ولی ثبت‌نامش جمعه ساعت ۱۰ باز شود،
                    باید یادش می‌ماند سر همان ساعت برگردد و دکمه را
                    بزند. */}
                <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>باز شدن ثبت‌نام</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {([['now', 'با انتشار، همین حالا'], ['scheduled', 'در زمان مشخص']] as const).map(([k, l]) => {
                      const on = tForm.regOpenMode === k;
                      return (
                        <button key={k} type="button"
                          onClick={() => setTForm(p => ({ ...p, regOpenMode: k }))}
                          style={{
                            flex: '1 1 160px', padding: '9px 14px', borderRadius: 10,
                            fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                            fontFamily: 'var(--font-base)',
                            border: `1px solid ${on ? 'rgba(199,166,106,0.55)' : 'rgba(0,0,0,0.12)'}`,
                            background: on ? 'rgba(199,166,106,0.12)' : '#fff',
                            color: on ? '#8F6531' : '#6B7280',
                          }}>{l}</button>
                      );
                    })}
                  </div>

                  {tForm.regOpenMode === 'scheduled' && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12 }}>
                        <JalaliDatePicker label="تاریخ باز شدن" value={tForm.regOpenDate}
                          onChange={v => setTForm(p => ({ ...p, regOpenDate: v }))}
                          direction="future" />
                        <TimeField label="ساعت باز شدن" value={tForm.regOpenTime || '10:00'}
                          onChange={v => setTForm(p => ({ ...p, regOpenTime: v }))}
                          ariaLabel="باز شدن ثبت‌نام" />
                      </div>
                      <div style={{ fontSize: 11.5, color: '#9CA3AF', lineHeight: 1.9 }}>
                        مسابقه تا آن لحظه در تب «بزودی» دیده می‌شود و سر همان ساعت
                        خودکار به «در حال ثبت‌نام» می‌رود
                      </div>
                    </>
                  )}
                </div>

                {/* مبلغ: سه‌رقم‌جدا، فارسی، و به حروف زیرش */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>حق ثبت‌نام (تومان)</label>
                  <FaNumberInput value={tForm.entryFee} grouped ariaLabel="حق ثبت‌نام"
                    onChange={v => setTForm(p => ({ ...p, entryFee: v }))}
                    placeholder="۵۰۰٬۰۰۰"
                    style={{ ...inputStyle, marginTop: 0, textAlign: 'center' }} />
                  {tForm.entryFee && parseInt(tForm.entryFee) > 0 && (
                    <div style={{ fontSize: 11, color: GOLD, paddingRight: 2 }}>
                      {numberToFarsi(parseInt(tForm.entryFee))} تومان
                    </div>
                  )}
                </div>

                {/* ── فرمت، وابسته به نوع بازی ──
                    هر بازی اصطلاح خودش را دارد و نمایش همه‌ی آن‌ها
                    به همه فقط اشتباه می‌سازد:

                      اسنوکر            Best of N
                      ایت‌بال / ناین‌بال  Race to N
                      هی‌بال             هر دو — هم مسابقه‌ای
                                        (Race to N) هم زمان‌دار
                                        (۹۰ دقیقه)

                    عدد لاتین می‌ماند: «Best Of ۱۱» نه فارسی است نه
                    انگلیسی. ولی «۹۰ دقیقه» فارسی است، پس `latin`
                    فقط وقتی روشن می‌شود که خانواده‌ی فرمت لاتین
                    باشد. */}
                {kindsFor(tForm.gameType as Discipline).length === 1 ? (
                  (() => {
                    const kind = kindsFor(tForm.gameType as Discipline)[0]!;
                    return (
                      <SelectField label="فرمت مسابقه" value={tForm.matchFormat} latin
                        onChange={v => setTForm(p => ({ ...p, matchFormat: v }))}
                        options={optionsForKind(kind).map(o => ({ value: o.value, label: o.label }))} />
                    );
                  })()
                ) : (
                  /* هی‌بال: اول خانواده، بعد مقدار. یک دراپ‌داون
                     مخلوط از «Race to 7» و «۹۰ دقیقه» هم بد خوانده
                     می‌شود هم دو فونت متفاوت را کنار هم می‌گذارد. */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                    <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>فرمت مسابقه</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {([
                        { k: 'race' as const, label: KIND_LABELS.race },
                        { k: 'time' as const, label: KIND_LABELS.time },
                      ]).map(o => {
                        const on = (kindOf(tForm.matchFormat) ?? 'race') === o.k;
                        return (
                          <button key={o.k} type="button"
                            onClick={() => setTForm(p => ({
                              ...p,
                              matchFormat: o.k === 'time' ? 'time90' : 'race7',
                            }))}
                            style={{
                              flex: 1, padding: '9px 10px', borderRadius: 10, cursor: 'pointer',
                              fontFamily: 'var(--font-base)', fontSize: 13, fontWeight: 700,
                              border: `1px solid ${on ? GOLD : '#E5E7EB'}`,
                              background: on ? '#FFFBF0' : '#FAFAFA',
                              color: on ? '#A07840' : '#6B7280',
                            }}>{o.label}</button>
                        );
                      })}
                    </div>
                    <Select
                      value={tForm.matchFormat} ariaLabel="فرمت مسابقه"
                      latin={(kindOf(tForm.matchFormat) ?? 'race') === 'race'}
                      options={optionsForKind(kindOf(tForm.matchFormat) ?? 'race')
                        .map(o => ({ value: o.value, label: o.label }))}
                      onChange={v => setTForm(p => ({ ...p, matchFormat: v }))} />
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 20 }}>
                {/* اعداد همان‌جا که تایپ می‌شوند فارسی می‌شوند.
                    در «جوایز» مبلغ هم سه‌رقم‌جدا می‌شود: «۱۰۰۰۰۰۰۰» را
                    هیچ‌کس نمی‌خواند، «۱۰٬۰۰۰٬۰۰۰» را بله. */}
                {[
                  { label: 'توضیحات', key: 'description', rows: 3, ph: '', fa: false, group: false },
                  { label: 'جوایز', key: 'prizeInfo', rows: 2, ph: '🏆 اول: ۱۰٬۰۰۰٬۰۰۰ تومان', fa: true, group: true },
                  { label: 'قوانین', key: 'rules', rows: 4, ph: '• قانون اول\n• قانون دوم', fa: true, group: false },
                ].map(f => (
                  <div key={f.key}>
                    <label style={{ fontSize: 12, color: '#6B7280', fontWeight: 500 }}>{f.label}</label>
                    <textarea value={(tForm as Record<string,string>)[f.key]} rows={f.rows} placeholder={f.ph}
                      onChange={e => setTForm(p => ({
                        ...p,
                        [f.key]: f.fa ? faDigitsInText(e.target.value, f.group) : e.target.value,
                      }))}
                      style={inputStyle} />
                  </div>
                ))}
              </div>
              {/* ── چرا «روش پرداخت» برداشته شد ──
                  دو گزینه داشت: «واریز مستقیم» و «درگاه بانکی». حالا
                  که درگاه فعال است، واریز مستقیم فقط راه کنارگذاشتن
                  سیستم بود — پولی که بیرون سایت جابه‌جا می‌شود نه در
                  دفتر مالی می‌نشیند، نه تسویه‌ی خودکار دارد، و نه اگر
                  مسابقه لغو شود قابل بازپرداخت است.

                  آن سه فیلد شماره‌ی کارت هم با آن رفتند: حساب تسویه
                  از پروفایل تأییدشده‌ی باشگاه می‌آید، نه از فرم هر
                  مسابقه. (این را `createTournament` از قبل هم
                  نمی‌فرستاد.)

                  برای مسابقه‌ی رایگان کافی است ورودی را صفر بگذارید؛
                  ثبت‌نام همان‌جا قطعی می‌شود و به درگاه نمی‌رود. */}
              {/* خطا کنار خود دکمه دیده می‌شود، نه در پنجره‌ای که
                  کاربر باید ببندد تا دوباره فرم را ببیند. */}
              {tError && (
                <div style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                  marginBottom: 12, padding: '11px 14px', borderRadius: 12,
                  background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.24)',
                }}>
                  <AlertTriangle size={15} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#991B1B', lineHeight: 1.9 }}>{tError}</span>
                </div>
              )}
              {/* ── چیدمان دکمه‌های فرم ──
                  `flexWrap` بود، یعنی دکمه‌ها هر کدام به اندازه‌ی
                  متنشان کش می‌آمدند و در گوشی یک خط بلند و یک خط
                  کوتاه می‌ساختند با ته‌سطرهای ناهموار. حالا در گوشی
                  گرید تک‌ستونه‌اند (هر دکمه تمام عرض) و از ۵۲۰
                  پیکسل به بالا کنار هم با عرض برابر. */}
              <div className="tform-actions">
                {tEditingId ? (
                  /* در حالت ویرایش «پیش‌نویس» معنی ندارد: مسابقه از
                     قبل وضعیتی دارد و تغییرش کار همان دکمه‌های
                     وضعیت در فهرست است، نه این فرم. */
                  <SaveBtn onClick={() => void saveTournamentEdit()} loading={tLoading} label="ذخیره‌ی تغییرات" />
                ) : (
                  <>
                    <SaveBtn onClick={() => void createTournament(true)} loading={tLoading} label="ثبت و انتشار" />
                    {/* پیش‌نویس برای وقتی است که جزئیات هنوز قطعی نیست.
                        برخلاف قبل، از فهرست می‌شود منتشرش کرد. */}
                    <button type="button" disabled={tLoading} onClick={() => void createTournament(false)} style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '10px 20px', borderRadius: 20, fontSize: 13, fontWeight: 700,
                      fontFamily: 'var(--font-base)', cursor: tLoading ? 'not-allowed' : 'pointer',
                      border: '1px solid rgba(0,0,0,0.14)', background: 'rgba(0,0,0,0.04)', color: '#6B7280',
                      opacity: tLoading ? 0.6 : 1,
                    }}>ذخیره‌ی پیش‌نویس</button>
                  </>
                )}
                <button onClick={() => { setTournamentTab('list'); resetTForm(); }} style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '11px 20px', borderRadius: 14, border: '1px solid rgba(0,0,0,0.12)',
                  background: 'rgba(0,0,0,0.04)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer',
                  fontFamily: 'var(--font-base)', color: '#6B7280',
                }}>انصراف</button>
              </div>
              <style>{`
                .tform-actions{ display:grid; gap:10px; grid-template-columns:1fr }
                .tform-actions > *{ width:100%; justify-content:center }
                @media (min-width: 520px){
                  .tform-actions{ grid-auto-flow:column; grid-auto-columns:1fr }
                }
              `}</style>
            </Card>
          )}
        </div>
      )}

      {/* ════ Tab: Finance ════ */}
      {activeTab === 'finance' && selectedClub && (
        <ClubFinance clubId={selectedClub.id} onEditBank={() => setActiveTab('info')} />
      )}

      {/* ⚠️ تبِ «پخش زنده» از داشبورد به صفحه‌ی خودِ باشگاه منتقل شد.
          جایش آن‌جاست: باشگاه‌دار همان صفحه‌ای را می‌بیند که مخاطبش
          می‌بیند، کنارِ اطلاعات و گالری و مسابقات. */}

      {/* ════ Tab: Gallery ════ */}
      {activeTab === 'gallery' && (
        <GalleryTab club={selectedClub}
          onLogoChange={url => setSelectedClub(prev => prev ? { ...prev, logo: url } : prev)} />
      )}

      {/* ════ Tab: تقویم و گزارش ════ */}
      {activeTab === 'schedule' && selectedClub && (
        <div style={{ background: '#fff', borderRadius: 16, padding: 20, border: '1px solid #F0EDE8' }}>
          <ClubSchedule clubId={selectedClub.id} />
        </div>
      )}

      {/* ════ Tab: پیامک به اعضا ════ */}
      {activeTab === 'sms' && selectedClub && (
        <div style={{ background: '#fff', borderRadius: 16, padding: 20, border: '1px solid #F0EDE8' }}>
          <SmsToMembers clubId={selectedClub.id} />
        </div>
      )}

      {/* ════ Tab: Coaches ════ */}
      {activeTab === 'coaches' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: DARK }}>مربیان باشگاه</h2>
            <button onClick={openCoachPicker} disabled={coachBusy} style={{
              background: GOLD, color: '#fff', border: 'none', borderRadius: 10,
              padding: '9px 18px', fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-base)',
              cursor: coachBusy ? 'default' : 'pointer', opacity: coachBusy ? 0.6 : 1,
            }}>+ مربی جدید</button>
          </div>

          {coachesError && (
            <div style={{
              marginBottom: 16, padding: '10px 12px', borderRadius: 10, lineHeight: 1.9,
              background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.28)',
              fontSize: 12.5, fontWeight: 700, color: '#B91C1C',
            }}>{coachesError}</div>
          )}

          {/* Coach Picker — inline dropdown */}
          {showCoachPicker && (
            <div style={{ position: 'relative', marginBottom: 16 }}>
              <input
                autoFocus
                type="text" value={coachSearch}
                onChange={e => setCoachSearch(e.target.value)}
                placeholder="نام مربی را تایپ کنید..."
                style={{
                  ...inputStyle, width: '100%', boxSizing: 'border-box',
                  border: `1.5px solid ${GOLD}66`, borderRadius: 10,
                  paddingLeft: 36,
                }}
              />
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF', fontSize: 16 }}>🔍</span>
              {/* Dropdown list */}
              <div style={{
                position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 50,
                background: '#fff', border: `1px solid ${GOLD}44`,
                borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                overflow: 'hidden',
              }}>
                {loadingCoaches ? (
                  <div style={{ padding: '14px 16px', color: '#6B7280', fontSize: 13, textAlign: 'center' }}>در حال بارگذاری...</div>
                ) : (() => {
                  const filtered = availableCoaches
                    .filter(c => {
                      const fullName = `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim();
                      return !coachSearch || fullName.toLowerCase().includes(coachSearch.toLowerCase());
                    })
                    .slice(0, 5);
                  if (filtered.length === 0) return (
                    <div style={{ padding: '14px 16px', color: '#6B7280', fontSize: 13, textAlign: 'center' }}>مربی‌ای یافت نشد</div>
                  );
                  return filtered.map(c => {
                    const fullName = `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim() || 'بدون نام';
                    const existing = coaches.find(e => e.id === c.id);
                    const alreadyAdded = !!existing;
                    /* مربی‌ای که دعوت را رد کرده در فهرست می‌ماند تا
                       باشگاه‌دار بداند چرا در صفحه‌ی عمومی نیست. کلیک
                       دوباره کاری نمی‌کند — سرور وضعیت رد را نگه
                       می‌دارد — پس به‌جای «افزوده شده» راه درست را
                       می‌گوییم: اول حذف، بعد دعوت دوباره. */
                    const rejected = existing?.status === 'rejected';
                    /* مربی تأییدنشده دیده می‌شود ولی افزوده نمی‌شود:
                       صفحه‌ی عمومی باشگاه نباید مربی‌ای را نشان دهد که
                       هنوز مدارکش بررسی نشده. */
                    const pending = c.verificationStatus !== 'verified';
                    const locked = alreadyAdded || pending;
                    return (
                      <div
                        key={c.id}
                        onClick={() => !locked && selectCoach(c)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px',
                          cursor: locked ? 'default' : 'pointer',
                          opacity: locked ? 0.55 : 1,
                          borderBottom: `1px solid #F3F4F6`,
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={e => { if (!locked) (e.currentTarget as HTMLDivElement).style.background = `${GOLD}0A`; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = ''; }}
                      >
                        <div style={{ width: 36, height: 36, borderRadius: 10, background: `linear-gradient(135deg,${GOLD},#A07840)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900, fontSize: 15, flexShrink: 0 }}>
                          {(c.firstName?.[0] ?? '?')}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 14, color: DARK }}>{fullName}</div>
                          <div style={{ fontSize: 11, color: '#9CA3AF' }}>
                            {c.coachProfile?.specialty === 'snooker' ? 'اسنوکر' : c.coachProfile?.specialty === 'pocket' ? 'پاکت بیلیارد' : 'مربی بیلیارد'}
                            {c.city ? ` · ${c.city}` : ''}
                          </div>
                        </div>
                        {c.verificationStatus === 'verified' ? (
                          <span style={{ fontSize: 10, color: '#1d9bf0', background: 'rgba(29,155,240,0.08)', border: '1px solid rgba(29,155,240,0.20)', borderRadius: 20, padding: '2px 7px', flexShrink: 0 }}>✓ تأیید</span>
                        ) : (
                          <span style={{ fontSize: 10, color: '#B45309', background: 'rgba(217,119,6,0.09)', border: '1px solid rgba(217,119,6,0.24)', borderRadius: 20, padding: '2px 7px', flexShrink: 0, whiteSpace: 'nowrap' }}>در انتظار تأیید</span>
                        )}
                        {rejected
                          ? <span style={{ fontSize: 11, color: '#B91C1C', flexShrink: 0, whiteSpace: 'nowrap' }}>رد کرده — اول حذفش کن</span>
                          : alreadyAdded && <span style={{ fontSize: 11, color: '#9CA3AF', flexShrink: 0 }}>افزوده شده</span>}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {!coachesReady ? (
            <Card style={{ textAlign: 'center', padding: 48 }}>
              <p style={{ color: '#9CA3AF', fontSize: 14 }}>در حال خواندن فهرست مربیان…</p>
            </Card>
          ) : coaches.length === 0 ? (
            <Card style={{ textAlign: 'center', padding: 48 }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}><GraduationCap size={44} color="#D1D5DB" strokeWidth={1.2} /></div>
              <p style={{ color: '#6B7280', fontSize: 14 }}>هنوز مربی‌ای اضافه نشده</p>
            </Card>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {coaches.map(c => (
                <Card key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{
                    width: 48, height: 48, borderRadius: 14, flexShrink: 0,
                    background: `linear-gradient(135deg,${GOLD},#A07840)`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 20, fontWeight: 900, color: '#fff',
                  }}>
                    {c.name[0]}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, color: DARK }}>{c.name}</div>
                    <div style={{ fontSize: 13, color: '#6B7280', marginTop: 2 }}>
                      {c.title}{c.exp ? ` · ${c.exp}` : ''}
                    </div>
                    {c.bio && <div style={{ fontSize: 12, color: '#9CA3AF', marginTop: 3 }}>{c.bio}</div>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    {/* پیش‌تر این‌جا ★ عدد دستی بود. حالا چیزی که واقعا
                        باید دیده شود این است: تا مربی نپذیرد، در صفحه‌ی
                        عمومی باشگاه نیست. */}
                    {c.status === 'pending' && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 999, padding: '3px 10px' }}>
                        در انتظار پذیرش
                      </span>
                    )}
                    {c.status === 'rejected' && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#991B1B', background: '#FEE2E2', border: '1px solid #FECACA', borderRadius: 999, padding: '3px 10px' }}>
                        رد شده
                      </span>
                    )}
                    <button onClick={() => deleteCoach(c.id)} disabled={coachBusy}
                      aria-busy={coachBusyId === c.id} style={{
                        background: '#FEE2E2', color: '#991B1B', border: 'none', borderRadius: 8,
                        padding: '6px 12px', fontSize: 12, fontFamily: 'var(--font-base)', fontWeight: 600,
                        cursor: coachBusy ? 'default' : 'pointer',
                        opacity: coachBusyId === c.id ? 0.5 : coachBusy ? 0.75 : 1,
                      }}>حذف</button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={!!delTourn}
        title="حذف مسابقه"
        body={<>مسابقه‌ی <b style={{ color: '#1A1A18' }}>{delTourn?.name}</b> از فهرست برداشته
          می‌شود، ثبت‌نام‌ها و سابقه‌ی مالی‌اش برای حسابرسی می‌ماند، ولی دیگر در سایت
          دیده نمی‌شود</>}
        confirmLabel="بله، حذف کن"
        busy={delTournBusy}
        onConfirm={() => void confirmDeleteTournament()}
        onCancel={() => setDelTourn(null)}
      />

      {delTournMsg && (
        <div style={{
          position: 'fixed', insetInline: 0, bottom: `calc(22px + env(safe-area-inset-bottom))`, margin: '0 auto', zIndex: 90,
          width: 'fit-content', maxWidth: 'calc(100% - 32px)',
          background: '#1A1A18', color: '#fff', borderRadius: 12,
          padding: '11px 18px', fontSize: 13, fontWeight: 700,
          fontFamily: 'var(--font-base)', boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
        }}>{delTournMsg}</div>
      )}

    </div>
  );
}
