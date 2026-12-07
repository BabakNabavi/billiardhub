'use client';

import { useEffect, useState , useRef } from 'react';
import { thumbUrl } from '@/lib/media/thumb';
import { pressable } from '@/lib/ui/pressable';
import { prefersReducedMotion } from '@/lib/ui/reduced-motion';
import { faDec } from '@/lib/jalali';
import { distanceKm, faDistance, hasCoords } from '@/lib/clubs/distance';
import { useClubOpenStatus } from '@/hooks/use-club-open-status';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import api from '../../../lib/api';
import { useAuthStore } from '../../../store/auth.store';
import {
  MapPin, Phone, Globe, Clock, Star, Navigation, Copy,
  ChevronLeft, ChevronRight, Calendar, Check,
  Camera, Trophy, Users, Medal, Link as LinkIcon,
} from 'lucide-react';
import {
  STATUS_LABELS, STATUS_COLORS, GAME_TYPE_LABELS, type Tournament,
} from '../../../lib/mock-tournaments';
import { fetchTournaments } from '../../../lib/tournaments/client';
import ClubStoryModal from '../../../components/ClubStoryModal';
import { useProfileImageViewer } from '@/components/ProfileImageViewer'
import ProfileGallery from '@/components/profile/ProfileGallery'
import { useProfileVideoViewer } from '@/components/profile/ProfileVideoViewer'
import { uploadFile } from '@/lib/supabase'
import { videoMeta, formatDuration } from '@/lib/video-thumb'
import { notify } from '@/lib/ui/dialogs'
import { useChannelPublish, type PublishVideo } from '@/components/media/useChannelPublish'
import { useVideoEdit } from '@/components/media/useVideoEdit'
import { detailTitle, type VideoDetail } from '@/lib/media/video-details'
import '@/components/profile/profile-page.css'
import { useTabKeys } from '@/hooks/use-tab-keys'
import ClubReviews from '../../../components/club/ClubReviews';
import ClubLogo from '../../../components/club/ClubLogo'
import { DeferredMapFrame } from '../../../components/club/DeferredMapFrame'
import { apiFetch } from '../../../lib/http'
import { ask } from '../../../lib/ui/dialogs'
import { DISCIPLINES } from '../../../lib/coach-store'
import VerifiedBadge from '../../../components/VerifiedBadge'
import FavoriteButton from '../../../components/FavoriteButton';
import ReportButton from '../../../components/ReportButton';
import { iranTel } from '../../../lib/iran-geo'
import { fetchLiveSessions, fetchLiveSession, type LiveSession } from '../../../lib/live/client'
import GoLive from '../../../components/club/GoLive'
import { LiveChannelsGrid } from '../../../components/live/LiveChannelsGrid';
import { LiveStudioLauncher } from '../../../components/live/studio/StudioLauncher';
/* ⚠️ تنبل، نه ایستا. `LivePlayer` ماژولِ webrtc و با آن
   `@supabase/supabase-js` را می‌کشد — ۲۰۴ کیلوبایتِ خام. ولی
   پخش‌کننده فقط داخلِ شرطِ `liveSession || watchedLive` رندر
   می‌شود، یعنی تقریبا هیچ‌وقت. با ایمپورتِ ایستا، هر بازدیدکننده‌ی
   هر صفحه‌ی باشگاه آن را دانلود می‌کرد.

   `ssr: false` چون خودِ پخش‌کننده کاملا مرورگری است (WebRTC). */
const LivePlayer = dynamic(() => import('../../../components/live/LivePlayer'), { ssr: false })

export interface Club {
  id: string; name: string; managerName: string; description: string;
  address: string; city: string; province?: string; country: string;
  latitude: number; longitude: number; phone: string; website: string; slug?: string;
  /* مالک باشگاه — برای نشان‌دادن دکمه‌های ویرایش روی صفحه‌ی عمومی */
  ownerId?: string;
  snookerTables: number; pocketTables: number; highballTables: number;
  vipSnookerTables: number; vipPocketTables: number; airHockeyTables: number;
  dartBoards: number; playstations: number;
  hasCafe: boolean; hasParking: boolean; hasWifi: boolean; hasProfessionalCoach: boolean;
  specialFeatures: string; workingHours: any; images: string[]; videos: string[];
  logo?: string; hasActiveStory?: boolean; storyMediaUrl?: string; storyType?: string; storyText?: string;
  verificationStatus?: string;
  /* محتوای نمایشی که باشگاه‌دار در پنلش وارد می‌کند — از مهاجرت ۰۶۵ به
     بعد روی خود رکورد است، نه در مرورگر او. */
  coaches?: unknown; albums?: unknown; clubStats?: unknown;
}

/* قالب خالی — فقط برای اینکه state پیش از رسیدن پاسخ تایپ درست
   داشته باشد. هیچ مقدار هویتی ندارد.

   پیش‌تر این یک باشگاه کامل ساختگی بود («باشگاه سنچوری تهران» با
   تلفن، نشانی و وب‌سایت جعلی) و هر بار که درخواست شکست می‌خورد یا
   شناسه اشتباه بود، همان به‌عنوان باشگاه واقعی نمایش داده می‌شد. */
const sampleClub: Club = {
  id: '', name: '', managerName: '', description: '',
  address: '', city: '', country: 'ایران',
  latitude: 35.6892, longitude: 51.3890, phone: '', website: '',
  snookerTables: 0, pocketTables: 0, highballTables: 0, vipSnookerTables: 0,
  vipPocketTables: 0, airHockeyTables: 0, dartBoards: 0, playstations: 0,
  hasCafe: false, hasParking: false, hasWifi: false, hasProfessionalCoach: false,
  specialFeatures: '',
  workingHours: {},
  images: [],
  videos: [],
  logo: undefined,
  hasActiveStory: false,
};

/* `slug` نشانی عمومی مربی است. ⚠️ تا امروز فقط `id` (شناسه‌ی ردیف
   پروفایل) ذخیره می‌شد و صفحه‌ی باشگاه با همان به /coaches/<id>
   می‌رفت — که هیچ‌وقت وجود نداشت و «این مربی پیدا نشد» می‌داد.
   برای ردیف‌های قدیمی که `slug` ندارند، از فهرست عمومی نگاشت
   id→slug ساخته می‌شود. */
/* همان تعریف صفحه‌ی مربیان و داوران — سال جاری شمسی */
const CUR_JYEAR = (() => { try { return parseInt(new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric' }).format(new Date()), 10) || 1404 } catch { return 1404 } })();

/* `status` تازه است: افزودن مربی حالا یک دعوت است تا خودش بپذیرد.
   نبودش یعنی ردیف پیش از این تغییر ⇒ پذیرفته. */
/* ⚠️ `rating` عمدا نیست: امتیاز از `profile_reviews` می‌آید و در
   `coachInfo` نگه داشته می‌شود، نه در داده‌ی خود باشگاه. */
interface CoachEntry { id: string; slug?: string; name: string; title: string; exp: string; bio: string; status?: 'pending' | 'accepted' | 'rejected'; }
interface ClubAlbumItem { id: string; dataUrl: string; name: string; caption: string; }
interface ClubAlbum { id: string; name: string; createdAt: string; items: ClubAlbumItem[]; }
/* آلبومِ «تصاویر باشگاه» در گالری — از همان عکس‌های پنلِ باشگاه (club.images)، پایین */
const CLUB_PHOTOS_ALBUM = 'تصاویر باشگاه';
const CLUB_PHOTOS_KEY = 'club-images';
/* همان شکل ویدیوی بقیه‌ی نقش‌ها */
interface ClubVideo { id: string; url?: string; thumbnail: string; title: string; duration: string; album?: string }
interface ClubStats { members: string; tournaments: string; yearsActive: string; dailyCapacity: string; }

/* #10: model field = what admin enters when registering tables. #11: isVip → gold color */
const tableTypes = [
  { key: 'snookerTables',    label: 'اسنوکر',       model: 'Viraka M1 Classic',  isVip: false, color: '#30C55A', rgb: '48,197,90',    price: '۱۸۰,۰۰۰' },
  { key: 'pocketTables',     label: 'پاکت بیلیارد', model: 'Star 110 Pro',        isVip: false, color: '#3b82f6', rgb: '59,130,246',   price: '۱۵۰,۰۰۰' },
  { key: 'highballTables',   label: 'هی‌بال',        model: 'Diamond Pro-Am 9ft',  isVip: false, color: '#8b5cf6', rgb: '139,92,246',   price: '۱۲۰,۰۰۰' },
  { key: 'vipSnookerTables', label: 'اسنوکر VIP',    model: 'Viraka M1 Gold',      isVip: true,  color: '#C7A66A', rgb: '199,166,106',  price: '۳۵۰,۰۰۰' },
  { key: 'vipPocketTables',  label: 'پاکت VIP',      model: 'Star 150 Premium',    isVip: true,  color: '#C7A66A', rgb: '199,166,106',  price: '۳۰۰,۰۰۰' },
  { key: 'airHockeyTables',  label: 'ایرهاکی',       model: 'Carrom Air Striker',  isVip: false, color: '#ef4444', rgb: '239,68,68',    price: '۱۰۰,۰۰۰' },
];

// مسابقات از /api/tournaments?clubId=... خوانده می‌شوند

const DEFAULT_STATS: ClubStats = { members: '', tournaments: '', yearsActive: '', dailyCapacity: '' };

const dayNames: Record<string, string> = {
  saturday: 'شنبه', sunday: 'یکشنبه', monday: 'دوشنبه',
  tuesday: 'سه‌شنبه', wednesday: 'چهارشنبه', thursday: 'پنجشنبه', friday: 'جمعه',
};

function toFa(v: string | number) {
  return String(v).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(d)));
}
/* فرمول و شکلِ نوشتنِ فاصله در lib/clubs/distance — همان که فهرستِ باشگاه‌ها می‌خواند */

/* `initialClub` از page.tsx (رندرِ سرور) می‌آید تا HTMLِ اول خودِ باشگاه
   باشد، نه چرخنده‌ی «در حال بارگذاری». نبودش (باشگاهِ پیدانشده/خطا) یعنی
   همان رفتارِ قبلی: مرورگر خودش می‌خواند. */
export function ClubProfileClient({ initialClub }: { initialClub?: Club | null }) {
  const params   = useParams();
  const id       = params.id as string;
  const router   = useRouter();
  /* ⚠️ کاربرِ ذخیره‌شده در مرورگر تا پس از سوارشدن «ناشناس» حساب می‌شود.
     store آن را همان رندرِ اولِ مرورگر از localStorage می‌خواند، ولی سرور
     کاربری ندارد ⟵ دکمه‌های مالک/ادمین فقط در یک طرف بودند و hydration
     به هم می‌خورد. یک لحظه بعد از سوارشدن همان دکمه‌ها می‌آیند. */
  const { user: storedUser } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const user = mounted ? storedUser : null;

  const [club, setClub]               = useState<Club>(initialClub ?? sampleClub);
  const [notFound, setNotFound]       = useState(false);
  const [loading, setLoading]         = useState(!initialClub);
  /* از /api/clubs/[id]/booking-status — همان منبعی که صفحه‌ی رزرو
     می‌خواند، تا هر دو یک چیز بگویند */
  const [bookingStatus, setBookingStatus] = useState<{ always?: boolean; label?: string } | null>(null);
  const [slide, setSlide]             = useState(0);
  /* ⚠️ تا مهرِ ۱۴۰۵ مقدارِ اولیه «۲.۳ کیلومتر» بود و فاصله تا مختصاتِ ثابتِ
     مرکزِ تهران (sampleClub) حساب می‌شد، نه تا خودِ باشگاه — یعنی برای هر
     باشگاه و هر بازدیدکننده عددی ساختگی. حالا خالی تا وقتی فاصله‌ی واقعی
     معلوم شود. */
  const [distance, setDistance]       = useState<string | null>(null);
  const [tab, setTab]                 = useState<'info' | 'tournaments' | 'gallery' | 'schedule' | 'live'>('info');
  /* جلسه‌ی پخشِ زنده‌ی همین باشگاه. خالی یعنی پخشی در جریان نیست. */
  const [liveSession, setLiveSession] = useState<LiveSession | null>(null);

  /* ── فهرست بیرون از JSX ──
     هم نوار تب و هم هندلر کلیدهای جهت به همین ترتیب نیاز دارند؛ دو
     نسخه یعنی یک روز یکی‌شان عوض می‌شود و ناوبری کیبورد از جای
     اشتباه رد می‌شود. */
  const BASE_TABS = [
    { key: 'info',        label: 'اطلاعات' },
    { key: 'gallery',     label: 'گالری' },
    { key: 'tournaments', label: 'مسابقات' },
    { key: 'schedule',    label: 'ساعت کاری' },
  ] as const;


  const [activeCoach, setActiveCoach] = useState<number | null>(null);
  const [coaches, setCoaches]         = useState<CoachEntry[]>([]);
  /* نگاشت شناسه‌ی پروفایل ⟵ نامک، برای ردیف‌های قدیمی مربی که
     فقط `id` دارند. بدون آن، دکمه‌ی «مشاهده صفحه مربی» به نشانی
     ناموجود می‌رفت. */
  const [coachSlugs, setCoachSlugs]   = useState<Record<string, string>>({});
  /* ── چرا عنوان مربی از پروفایلش خوانده می‌شود ──
     ⚠️ عنوانی که این‌جا نشان داده می‌شد، متنی بود که باشگاه‌دار موقع
     افزودن مربی تایپ کرده — و همان لحظه هم منجمد می‌شد. نتیجه‌اش
     همان ناهماهنگی صفحه‌ی داوران بود: کارت «اسنوکر» می‌گفت و صفحه‌ی
     خود مربی «اسنوکر · پاکت بیلیارد · هی‌بال». مربی که رشته‌ای اضافه
     کند، این‌جا هیچ‌وقت به‌روز نمی‌شد.

     پس وقتی مربی پروفایل دارد، رشته‌هایش از همان‌جا می‌آید و متن
     دستی باشگاه فقط جای خالی را پر می‌کند. */
  const [coachInfo, setCoachInfo] = useState<Record<string, { disciplines: string[]; sinceYear: number; ratingAvg: number; ratingCount: number; photo: string }>>({});
  const [slugCopied, setSlugCopied]   = useState(false);
  const [clubAlbums, setClubAlbums]   = useState<ClubAlbum[]>([]);
  /* ── ویرایش درجا برای مالک باشگاه ──
     باشگاه در جدول `clubs` است نه `profiles`، پس `useOwnerEdit`
     این‌جا جواب نمی‌دهد و همان کار با API خود باشگاه انجام می‌شود.
     ستون `albums` از قبل در allowlist PUT هست. */
  const [albumBusy, setAlbumBusy]     = useState(false);
  const [albumErr, setAlbumErr]       = useState('');
  const clubFileRef                   = useRef<HTMLInputElement>(null);
  /* آلبوم انتخاب‌شده در تب گالری — `null` یعنی «همه تصاویر» */
  const [pickedAlbum, setPickedAlbum] = useState<string | null>(null);
  const [clubStats, setClubStats]     = useState<ClubStats>(DEFAULT_STATS);
  /* شمرده‌شده‌ها جدا از آمار دستی نگه داشته می‌شوند تا با مقدار
     localStorage قاطی نشوند. `null` یعنی هنوز از سرور نیامده. */
  const [liveStats, setLiveStats]     = useState<{ members: number; tournaments: number; bookings: number } | null>(null);
  const [storyViewer, setStoryViewer] = useState(false);
  const { open: openImage, viewer: imageViewer } = useProfileImageViewer()
  const { open: openVideo, viewer: videoViewer } = useProfileVideoViewer()


  /* ── Tournament Gallery Albums ── */
  type AlbumItem = { id: string; type: 'image' | 'video'; dataUrl: string; name: string; caption: string; uploadedAt: string };
  type TournAlbum = {
    tournamentId: string; tournamentName: string; gameType: string; date: string;
    createdAt: string; items: AlbumItem[];
    bracketResult: { matches: any[]; winner: string; savedAt: string } | null;
  };

  const [tournAlbums, setTournAlbums] = useState<TournAlbum[]>([]);
  const [openAlbumId, setOpenAlbumId] = useState<string | null>(null);

  /* مسابقات این باشگاه — `null` یعنی هنوز نیامده، `[]` یعنی واقعا هیچ */
  const [clubTournaments, setClubTournaments] = useState<Tournament[] | null>(null);
  useEffect(() => {
    if (!id) return;
    /* تازه‌ترین اول (خواستِ مالک): مسابقه‌ی در جریان و پیشِ‌رو بالا، تمام‌شده‌های
       قدیمی پایین — پیش‌تر به ترتیبِ سرور بود و مسابقه‌ی جاری ته فهرست می‌رفت */
    void (async () => {
      const list = await fetchTournaments(id);
      setClubTournaments([...list].sort((a, b) => (b.startsAtMs ?? 0) - (a.startsAtMs ?? 0)));
    })();
  }, [id]);

  /* آلبوم عکس مسابقات — بر پایه‌ی همان مسابقات واقعی، نه اسکن کور
     کلیدهای `tournament-album-t1..t20` که فقط با شناسه‌های نمونه جور بود. */
  useEffect(() => {
    if (!clubTournaments) return;
    const albums: TournAlbum[] = [];
    for (const t of clubTournaments) {
      try {
        const raw = localStorage.getItem(`tournament-album-${t.id}`);
        if (!raw) continue;
        albums.push(JSON.parse(raw) as TournAlbum);
      } catch {}
    }
    setTournAlbums(albums);
  }, [clubTournaments]);

  /* ── مربیان، آمار دستی و آلبوم‌ها از خود رکورد باشگاه می‌آیند ──
     تا امروز این سه از `localStorage` **بازدیدکننده** خوانده می‌شدند —
     با کلیدهایی که فقط در مرورگر خود باشگاه‌دار وجود داشتند. یعنی
     باشگاه‌دار همه‌چیز را می‌دید و مطمئن بود منتشر شده، ولی هیچ
     بازدیدکننده‌ای هرگز نه مربی‌ای می‌دید نه آلبومی. */
  useEffect(() => {
    if (Array.isArray(club.coaches)) {
      const list = club.coaches as CoachEntry[];
      /* ⚠️ فقط مربیانی که دعوت را پذیرفته‌اند دیده می‌شوند. بدون این،
         هر باشگاهی می‌توانست نام هر مربی‌ای را کنار خودش بگذارد — و
         از آن‌جا که امتیاز هم از راه همان فهرست سنجیده می‌شود، این
         فقط یک ادعای تبلیغاتی نبود. */
      setCoaches(list.filter(c => (c.status ?? 'accepted') === 'accepted'));
      /* ── نامک مربی برای ردیف‌های قدیمی ──
         ردیف‌هایی که پیش از این تغییر ذخیره شده‌اند فقط `id` دارند.
         فهرست عمومی مربیان هم `id` دارد هم `slug`، پس نگاشت از
         همان‌جا ساخته می‌شود و دکمه‌ی «مشاهده صفحه مربی» درست می‌رود. */
      /* یک درخواست، دو کار: نامک ردیف‌های قدیمی و رشته‌های واقعی
         هر مربی. قبلا فقط وقتی نامک نبود صدا زده می‌شد. */
      if (list.length) {
        void (async () => {
          try {
            const r = await fetch('/api/profiles/coach', { cache: 'no-store' });
            const j = await r.json().catch(() => null) as {
              profiles?: { id?: string; slug?: string; ratingAvg?: unknown; ratingCount?: unknown; data?: { disciplines?: unknown; grades?: unknown; photo?: unknown } }[]
            } | null;
            const map: Record<string, string> = {};
            const info: Record<string, { disciplines: string[]; sinceYear: number; ratingAvg: number; ratingCount: number; photo: string }> = {};
            for (const p of j?.profiles ?? []) {
              if (p.id && p.slug) map[p.id] = p.slug;
              const d = Array.isArray(p.data?.disciplines)
                ? (p.data!.disciplines as unknown[]).filter((x): x is string => typeof x === 'string')
                : [];
              /* ── سابقه هم دستی بود ──
                 ⚠️ فیلد «سابقه» را هم باشگاه‌دار تایپ می‌کرد و معمولا
                 خالی می‌ماند. صفحه‌ی مربیان از سال *اولین مدرک* حسابش
                 می‌کند؛ همان حساب این‌جا هم انجام می‌شود تا دو عدد
                 متفاوت برای یک نفر وجود نداشته باشد. */
              const grades = Array.isArray(p.data?.grades) ? p.data!.grades as { year?: unknown }[] : [];
              const yr = parseInt(String(grades[0]?.year ?? ''), 10);
              /* با هر دو کلید نگه داشته می‌شود: ردیف قدیمی `id` دارد و
                 ردیف تازه `slug`. */
              /* ⚠️ «امتیاز» هم فیلد دستی باشگاه بود. حالا از ستون
                 تجمیعی خود پروفایل می‌آید که تریگر جدول نظرها
                 نگهش می‌دارد (مهاجرت ۰۸۹). */
              /* ── عکس پروفایل ──
                 ردیفِ مربی روی رکوردِ باشگاه عکس ندارد (فقط نام و متنِ
                 دستیِ باشگاه‌دار)، پس کارت همیشه حرفِ اولِ نام را
                 می‌گذاشت. عکس از همین پاسخ می‌آید — همان درخواستی که
                 برای نامک و رشته و امتیاز هم زده می‌شود. */
              const entry = {
                disciplines: d,
                sinceYear: Number.isNaN(yr) ? 0 : yr,
                ratingAvg: Number(p.ratingAvg ?? 0),
                ratingCount: Number(p.ratingCount ?? 0),
                photo: typeof p.data?.photo === 'string' ? p.data.photo : '',
              };
              if (p.id) info[p.id] = entry;
              if (p.slug) info[p.slug] = entry;
            }
            setCoachSlugs(map);
            setCoachInfo(info);
          } catch { /* شبکه — متن دستی باشگاه می‌ماند، نه صفحه‌ی خالی */ }
        })();
      }
    }
    if (Array.isArray(club.albums)) setClubAlbums(club.albums as ClubAlbum[]);
    if (club.clubStats && typeof club.clubStats === 'object') {
      setClubStats(p => ({ ...p, ...(club.clubStats as Partial<ClubStats>) }));
    }
  }, [club]);

  useEffect(() => {
    if (!id) return;
    /* اعضا و مسابقات از سرور شمرده می‌آیند. تا امروز از localStorage
       خوانده می‌شدند، یعنی فقط در مرورگر خود باشگاه‌دار عددی داشتند و
       هر بازدیدکننده‌ی دیگری جای آن‌ها را خالی می‌دید. */
    fetch(`/api/clubs/${id}/stats`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j) setLiveStats({ members: Number(j.members) || 0, tournaments: Number(j.tournaments) || 0, bookings: Number(j.bookings) || 0 }); })
      .catch(() => { /* بی‌صدا — کارت آمار بدون این دو هم رندر می‌شود */ });
  }, [id]);

  const compressImage = (file: File): Promise<string> =>
    new Promise(resolve => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const MAX = 800;
        const scale = Math.min(MAX / img.width, MAX / img.height, 1);
        const canvas = document.createElement('canvas');
        canvas.width  = Math.round(img.width  * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = url;
    });

  const handleAlbumUpload = async (tId: string, files: FileList) => {
    const key = `tournament-album-${tId}`;
    let album: TournAlbum;
    try { album = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return; }
    if (!album) return;
    for (const file of Array.from(files)) {
      const isImg = file.type.startsWith('image/');
      const isVid = file.type.startsWith('video/');
      if (!isImg && !isVid) continue;
      const dataUrl = isImg ? await compressImage(file) : '';
      const item: AlbumItem = {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: isImg ? 'image' : 'video',
        dataUrl,
        name: file.name,
        caption: '',
        uploadedAt: new Date().toISOString(),
      };
      album.items.push(item);
    }
    try { localStorage.setItem(key, JSON.stringify(album)); } catch {}
    setTournAlbums(prev => prev.map(a => a.tournamentId === tId ? album : a));
  };

  const isOwner = !!(user?.primaryRole === 'admin' || user?.primaryRole === 'club_owner');

  /* اگر باشگاه نیامد باید همان را بگوییم. پیش‌تر state با یک باشگاه
     ساختگی مقداردهی شده بود، پس شکست درخواست یا شناسه‌ی اشتباه به
     نمایش «باشگاه سنچوری تهران» با تلفن و نشانی جعلی ختم می‌شد. */
  /* وضعیت بستن رزرو — همان مسیری که صفحه‌ی رزرو می‌خواند، تا هر دو
     یک چیز بگویند. شکستش دکمه را نمی‌بندد: بدترین حالت این است که
     کاربر یک صفحه جلوتر پیام را ببیند. */
  useEffect(() => {
    fetch(`/api/clubs/${id}/booking-status`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j) setBookingStatus(j); })
      .catch(() => { /* بی‌صدا */ });
  }, [id]);

  useEffect(() => {
    /* اگر سرور باشگاه را داده، فقط ۴۰۴ِ واقعی «پیدا نشد» است؛ قطعی/کندیِ
       شبکه یا ۵xx محتوای دیده‌شده را با پیامِ خطا عوض نکند */
    api.get(`/clubs/${id}`)
      .then(r => { if (r.data?.id) setClub(r.data); else if (!initialClub) setNotFound(true); })
      .catch((e: { response?: { status?: number } }) => {
        if (!initialClub || e?.response?.status === 404) setNotFound(true);
      })
      .finally(() => setLoading(false));
  }, [id]);

  /* ── فاصله: فقط مختصاتِ واقعیِ همین باشگاه، فقط با اجازه‌ی قبلی ──
     پنجره‌ی «اجازه‌ی موقعیت» دیگر با باز شدنِ صفحه نمی‌آید (اجازه را در
     لحظه‌ی کار می‌خواهند، نه در ورود)؛ اگر کاربر قبلاً — مثلاً در «نزدیکِ
     من» — اجازه داده، فاصله نشان داده می‌شود. باشگاهِ بی‌مختصات فاصله ندارد. */
  useEffect(() => {
    if (loading || notFound) return;
    const lat = Number(club.latitude), lng = Number(club.longitude);
    if (!hasCoords(lat, lng)) return;
    if (!navigator.geolocation || !navigator.permissions?.query) return;
    let alive = true;
    void (async () => {
      try {
        const st = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        if (!alive || st.state !== 'granted') return;
        navigator.geolocation.getCurrentPosition(pos => {
          if (alive) setDistance(faDistance(distanceKm(pos.coords.latitude, pos.coords.longitude, lat, lng)));
        });
      } catch (e) {
        /* مرورگری که Permissions API ندارد — فاصله نشان داده نمی‌شود، همین */
        console.warn('[club] geolocation permission query failed', e);
      }
    })();
    return () => { alive = false; };
  }, [loading, notFound, club.latitude, club.longitude]);

  const images   = club.images?.length ? club.images : ['/images/clubs/club6.webp'];
  const { isOpen, closeTime, allDay, todayKey } = useClubOpenStatus(club.workingHours);
  const hasStory = !!club.hasActiveStory;

  useEffect(() => {
    if (images.length <= 1) return;
    if (prefersReducedMotion()) return;
    /* چرخش پس از بارگذاریِ کاملِ صفحه شروع می‌شود، نه از هیدریشن (آذرِ ۱۴۰۵):
       اسلایدِ دوم که پیش از پایانِ بارگذاری محو شود «بزرگ‌ترین تصویر» (LCP) را
       چند ثانیه عقب می‌برد — Lighthouse روی گوشی ۹٫۴ ثانیه داد، و آمارِ کاربرانِ
       واقعیِ گوگل هم همان را می‌شمارد. روی شبکه‌ی تند فرقی دیده نمی‌شود. */
    /* سقفِ ۶ ثانیه: با تعامل، آمار و نقشه دیر بار می‌شوند و `load` ممکن است
       خیلی دیر برسد — اسلایدر نباید بی‌پایان بایستد */
    let t: ReturnType<typeof setInterval> | undefined;
    let cap: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (t) return;
      window.removeEventListener('load', start);
      if (cap) clearTimeout(cap);
      t = setInterval(() => setSlide(s => (s + 1) % images.length), 4500);
    };
    if (document.readyState === 'complete') start();
    else {
      window.addEventListener('load', start, { once: true });
      cap = setTimeout(start, 6000);
    }
    return () => { window.removeEventListener('load', start); if (cap) clearTimeout(cap); if (t) clearInterval(t); };
  }, [images.length]);

  /* اسلایدهایی که یک بار دیده شده‌اند سوار می‌مانند (با opacity صفر) تا محوشدن —
     حتی با پرشِ نقطه به اسلایدِ دور — کار کند؛ فقط فعلی و بعدی تازه بار می‌شوند */
  const [seenSlides, setSeenSlides] = useState<number[]>([0, 1]);
  useEffect(() => {
    const next = (slide + 1) % Math.max(1, images.length);
    setSeenSlides(prev => (prev.includes(slide) && prev.includes(next) ? prev : [...new Set([...prev, slide, next])]));
  }, [slide, images.length]);

  /* وقتی باشگاه رزرو را «همیشه» بسته کرده، بردن کاربر به صفحه‌ی رزرو
     فقط یک کلیک اضافه است تا همان‌جا پیام بسته‌بودن را ببیند. پس
     دکمه از همین‌جا خاموش می‌شود و دلیلش نوشته می‌شود. */
  const bookingClosed = bookingStatus?.always === true;
  const goBook = () => {
    if (bookingClosed) return;
    user ? router.push(`/booking/${club.id}`) : router.push('/login');
  };
  /* رشته‌های واقعی مربی؛ نبودشان یعنی همان متن دستی باشگاه */
  const coachOf = (c: CoachEntry) => coachInfo[c.slug ?? ''] ?? coachInfo[c.id];
  const coachTitle = (c: CoachEntry): string => {
    const d = coachOf(c)?.disciplines ?? [];
    return d.length ? d.map(k => DISCIPLINES.find(x => x.key === k)?.label ?? k).join(' · ') : c.title;
  };
  /* امتیاز فقط وقتی نظری ثبت شده باشد */
  const coachRating = (c: CoachEntry): string => {
    const i = coachOf(c);
    return i && i.ratingCount > 0 ? faDec(i.ratingAvg, 1) : '';
  };
  /* سابقه از سال اولین مدرک؛ نبودش یعنی همان متن دستی باشگاه */
  const coachExp = (c: CoachEntry): string => {
    const y = coachOf(c)?.sinceYear ?? 0;
    if (!y) return c.exp;
    const n = Math.max(0, CUR_JYEAR - y);
    return n > 0 ? `${toFa(n)} سال سابقه` : 'سال اول';
  };

  /* عکس پروفایل مربی؛ نبودش یعنی برگشت به حرفِ اولِ نام */
  const coachPhoto = (c: CoachEntry): string => coachOf(c)?.photo ?? '';

  const popupCoach = activeCoach !== null ? (coaches[activeCoach] ?? null) : null;
  /* نامک ذخیره‌شده اولویت دارد؛ وگرنه از نگاشت فهرست عمومی */
  const popupCoachSlug = popupCoach ? (popupCoach.slug || coachSlugs[popupCoach.id] || '') : '';

  /* مالک از ستون `ownerId` سرور می‌آید — فقط برای نشان‌دادن دکمه؛
     اجازه‌ی واقعی را همان مسیر PUT می‌سنجد. */
  /* ── دو نشانه، با «یا» ──
     پرچم سرور (`isMine`) قطعی است ولی با توکن منقضی بی‌صدا `false`
     می‌شود؛ مقایسه‌ی مرورگر هم به حافظه‌ی محلی تکیه دارد که می‌تواند
     پاک باشد. هرکدام کافی است — اجازه‌ی واقعی را مسیر PUT می‌سنجد. */
  const isClubOwner = (club as { isMine?: boolean }).isMine === true
    || (!!user?.id && !!club.ownerId && user.id === club.ownerId);
  /* باشگاهِ نمایشی (lib/clubs/demo) — علاقه‌مندی و گزارش برایش بی‌معناست */
  const isDemoClub = (club as { is_demo?: boolean }).is_demo === true;

  /* ── تبِ پخش زنده ──
     برای باشگاه‌دار همیشه هست (از همین‌جا پخش را شروع می‌کند) و برای
     بقیه فقط وقتی واقعا پخشی در جریان باشد؛ تبِ خالی برای بازدیدکننده
     فقط شلوغی است. */
  /* تا وقتی خودِ همین تب انتخاب است نگهش می‌داریم: با پایانِ پخش،
     پراندنِ بیننده به تبِ «اطلاعات» بی‌توضیح است و فوکوسش را هم روی
     دکمه‌ای می‌اندازد که دیگر وجود ندارد. پخش‌کننده صفحه‌ی «پایان
     یافت»ِ خودش را دارد. */
  const showLiveTab = isClubOwner || liveSession !== null || tab === 'live';
  /* آخرین جلسه‌ای که این بیننده باز کرده بود — تا وقتی پخش تمام شد،
     پخش‌کننده بتواند پیامِ «پایان یافت» را نشان دهد به‌جای پنلِ خالی. */
  const watchedLive = useRef<LiveSession | null>(null);
  if (liveSession) watchedLive.current = liveSession;
  const CLUB_TABS = showLiveTab
    ? ([...BASE_TABS, { key: 'live' as const, label: 'پخش زنده' }] as const)
    : BASE_TABS;

  /* اگر پخش تمام شد و بازدیدکننده روی همان تب بود، تب ناپدید می‌شود و
     او روی پنلی می‌ماند که دیگر دکمه‌ای ندارد. */
  const onTabKey = useTabKeys(CLUB_TABS.map(x => x.key), tab, setTab, 'ctab-');

  /* ── آیا این باشگاه همین حالا پخش دارد؟ ──
     وقتی روی تبِ پخش هستیم تندتر و با جزئیات (فهرستِ دوربین‌ها) خوانده
     می‌شود؛ بیرونِ آن فقط برای اینکه بدانیم تب را نشان بدهیم یا نه. */
  useEffect(() => {
    if (!club.id) return;
    let alive = true;
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      if (tab === 'live' && liveSession) {
        const s = await fetchLiveSession(liveSession.id);
        if (alive && s !== undefined) setLiveSession(s);
        return;
      }
      const all = await fetchLiveSessions();
      if (!alive || all === undefined) return;
      const hit = all.find(x => x.clubId === club.id && !x.ended) ?? null;
      setLiveSession(prev => (prev?.id === hit?.id ? prev : hit));
    };
    void look();
    const t = window.setInterval(() => void look(), tab === 'live' ? 20_000 : 45_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', look);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [club.id, tab, liveSession?.id]);

  const saveAlbums = async (next: ClubAlbum[]) => {
    setAlbumBusy(true); setAlbumErr('');
    const before = clubAlbums;
    setClubAlbums(next);
    try {
      const r = await apiFetch(`/api/clubs/${club.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ albums: next }),
      });
      if (!r.ok) { setClubAlbums(before); setAlbumErr('ذخیره روی سرور انجام نشد'); }
    } catch {
      setClubAlbums(before); setAlbumErr('ارتباط با سرور برقرار نشد');
    } finally { setAlbumBusy(false); }
  };

  /* ── نگاشت آلبوم باشگاه به مدل مشترک ──
     شکل ذخیره‌ی باشگاه `{id,name,items:[{id,dataUrl,caption}]}` است و
     دست‌نخورده می‌ماند؛ این‌جا فقط برای رندر به همان شکلی درمی‌آید که
     بقیه‌ی نقش‌ها دارند. شناسه‌ی هر عکس «آلبوم/شناسه» است تا حذف
     بداند از کدام آلبوم بردارد. */
  /* ── ویدیوهای گالری باشگاه ──
     ستون `galleryVideos` (مهاجرت ۰۸۸). ستون قدیمی `videos` عمدا
     دست‌نخورده است: آن ویدیوی معرفی باشگاه است، نه گالری. */
  const clubVideos = Array.isArray((club as { galleryVideos?: unknown }).galleryVideos)
    ? ((club as { galleryVideos?: ClubVideo[] }).galleryVideos ?? [])
    : [];

  /* ── دروازه‌ی کانال ──
     باشگاه هفتمین نقشی بود که به این جریان وصل شد و تا امروز
     ویدیوهایش فقط در گالری خودش می‌ماند و به بیلیارد مدیا نمی‌رفت. */
  const { gate: channelGate, ask: askChannel, publish: publishToChannel } =
    /* ⚠️ `ownerId` گاهی از سرور نمی‌آید ولی `isMine` درست است؛
       آن‌وقت کلید خالی یعنی انتشار بی‌صدا رد می‌شد. کلید نشست
       جایگزین درستی است — سرور خودش مالکیت را می‌سنجد. */
    useChannelPublish('club', club.ownerId || user?.id || undefined, isClubOwner, notify);

  const saveClubVideos = async (next: ClubVideo[]) => {
    setAlbumBusy(true); setAlbumErr('');
    try {
      const r = await apiFetch(`/api/clubs/${club.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ galleryVideos: next }),
      });
      if (!r.ok) { setAlbumErr('ذخیره روی سرور انجام نشد'); return false }
      /* پاسخ سرور ردیف تازه است؛ همان را می‌نشانیم تا صفحه با
         دیتابیس یکی بماند. */
      const j = await r.json().catch(() => null) as Record<string, unknown> | null;
      if (j) setClub(c => ({ ...c, ...j }) as typeof c);
      return true
    } catch {
      setAlbumErr('ارتباط با سرور برقرار نشد'); return false
    } finally { setAlbumBusy(false); }
  };

  /* `details` از فرم مشخصات می‌آید (عنوان/دسته/توضیح). */
  const addClubVideos = async (files: File[], album?: string, details?: VideoDetail[]) => {
    const skipped: string[] = [];
    /* ⚠️ فقط ویدیوهایی که *واقعا* ذخیره شدند منتشر می‌شوند؛ وگرنه
       شکست ذخیره در گالری، ویدیوی یتیم در مدیا می‌ساخت. */
    const saved: PublishVideo[] = [];
    let next = clubVideos;
    for (const [i, file] of files.entries()) {
      if (file.size > 25 * 1024 * 1024) { skipped.push(file.name); continue }
      const meta = await videoMeta(file);
      const vid = `v${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
      const base = `clubs/${club.id}/gallery/${vid}`;
      const url = await uploadFile('club-media', file, base);
      if (!url) { skipped.push(file.name); continue }
      const thumb = meta.thumb ? (await uploadFile('club-media', meta.thumb, `${base}-thumb`)) ?? '' : '';
      const title = detailTitle(details, i, file);
      next = [...next, { id: vid, url, thumbnail: thumb, title, duration: formatDuration(meta.durationSec), ...(album ? { album } : {}) }];
      if (!(await saveClubVideos(next))) break
      /* «فقط در گالری بماند» یک تصمیم صریح کاربر است */
      if (details?.[i]?.publish !== false) {
        saved.push({
          title, src: url, thumb, durationSec: meta.durationSec, clubId: club.id,
          category: details?.[i]?.category, description: details?.[i]?.description,
        });
      }
    }
    if (skipped.length) notify(`این ویدیوها اضافه نشدند (سقف ۲۵ مگابایت): ${skipped.join('، ')}`);
    if (saved.length) await publishToChannel(saved, club.name);
  };

  /* ── ویرایش عنوان ویدیو ── (توضیح در بقیه‌ی نقش‌ها) */
  const { dialog: videoEditDialog, edit: editVideo } = useVideoEdit(
    async (target, detail) => {
      /* ⚠️ بدون این، نبود ردیف هم «موفق» شمرده می‌شد و مدیا عوض
         می‌شد در حالی که گالری عنوان قبلی را نشان می‌دهد. */
      if (!clubVideos.some(x => x.url === target.url)) return false;
      return await saveClubVideos(clubVideos.map(x => (x.url === target.url ? { ...x, title: detail.title } : x)));
    },
    notify,
  );

  const deleteClubVideo = async (vid: string) => {
    if (!(await ask('این ویدیو حذف شود؟', { body: 'این کار برگشت‌پذیر نیست', confirmLabel: 'حذف' }))) return;
    await saveClubVideos(clubVideos.filter(v => v.id !== vid));
  };

  /* ── آلبومِ «تصاویر باشگاه» (آذرِ ۱۴۰۵، خواستِ مالک) ──
     عکس‌هایی که باشگاه‌دار در پنلِ باشگاه بارگذاری می‌کند (club.images، همان اسلایدرِ
     هیرو) در تبِ تصاویرِ گالری هم، در آلبومی به همین نام، دیده می‌شوند. کپی نمی‌شوند و از
     همان فهرست ساخته می‌شوند: هر بارگذاری، حذف یا جابه‌جایی در پنل همین‌جا هم هست، و
     حذف و ترتیبشان هم همان‌جاست (پایین: onDelete). همان نشانیِ اسلایدرِ هیرو (۱۲۸۰، کیفیتِ
     ۷۰) تا عکسِ دیده‌شده از کش بیاید، نه دانلودِ دوباره — عکسِ خام گاهی چند مگابایت است. */
  const clubPhotoItems = (Array.isArray(club.images) ? club.images : [])
    .filter((u): u is string => typeof u === 'string' && u.trim() !== '')
    .map((u, i) => ({ id: `${CLUB_PHOTOS_KEY}/${i}`, url: thumbUrl(u, 1280, 70), caption: '', album: CLUB_PHOTOS_ALBUM }));
  const clubGalleryImages = [
    ...clubPhotoItems,
    ...clubAlbums.flatMap(a =>
      a.items.map(it => ({ id: `${a.id}/${it.id}`, url: it.dataUrl, caption: it.caption ?? '', album: a.name }))),
  ];
  /* «تصاویر باشگاه» اول؛ ProfileGallery آلبوم‌های هم‌نام را یکی می‌کند و اولی را نگه می‌دارد */
  const clubAlbumNames = [...(clubPhotoItems.length ? [CLUB_PHOTOS_ALBUM] : []), ...clubAlbums.map(a => a.name)];

  const addClubPhotos = async (files: File[], album?: string) => {
    /* عکس‌های اصلیِ باشگاه یک منبع دارند (پنلِ باشگاه ⟵ club.images و اسلایدرِ هیرو)؛ افزودن از
       این‌جا آلبومی جدا با همان نام می‌ساخت که به هیرو نمی‌رسید و در یک آلبوم عکسِ حذف‌شدنی و
       حذف‌نشدنی کنارِ هم می‌نشاند */
    if (album?.trim() === CLUB_PHOTOS_ALBUM) {
      notify('عکس‌های اصلیِ باشگاه از پنلِ باشگاه اضافه می‌شوند و خودبه‌خود این‌جا هم دیده می‌شوند', 'gold');
      return;
    }
    const items = await Promise.all(files.map(async fl => ({
      id: Math.random().toString(36).slice(2, 9),
      dataUrl: await compressImage(fl),
      name: fl.name, caption: '',
    })));
    const target = album ? clubAlbums.findIndex(a => a.name.trim() === album.trim()) : 0;
    /* نامی که آلبومِ واقعی ندارد ⟵ آلبومِ واقعی با همان نام؛ پیش‌تر عکس بی‌صدا در آلبومِ اول
       می‌نشست */
    if (album && target < 0) {
      await saveAlbums([...clubAlbums, { id: `a${Date.now()}`, name: album, createdAt: new Date().toISOString(), items }]);
      return;
    }
    const at = target >= 0 ? target : 0;
    const next = clubAlbums.length
      ? clubAlbums.map((a, i) => (i === at ? { ...a, items: [...a.items, ...items] } : a))
      : [{ id: `a${Date.now()}`, name: 'گالری', createdAt: new Date().toISOString(), items }];
    await saveAlbums(next);
  };

  const newClubAlbum = async (name: string) => {
    const n = name.trim();
    if (!n || clubAlbums.some(a => a.name.trim() === n)) return;
    await saveAlbums([...clubAlbums, { id: `a${Date.now()}`, name: n, createdAt: new Date().toISOString(), items: [] }]);
  };

  const deleteClubPhoto = async (key: string) => {
    const [albumId, itemId] = key.split('/');
    if (!albumId || !itemId) return;
    if (!(await ask('این تصویر حذف شود؟', { body: 'این کار برگشت‌پذیر نیست', confirmLabel: 'حذف' }))) return;
    await saveAlbums(clubAlbums.map(a =>
      a.id === albumId ? { ...a, items: a.items.filter(it => it.id !== itemId) } : a));
  };

  const copySlugUrl = async () => {
    try { await navigator.clipboard.writeText(`https://billiardhub.net/clubs/${club.slug}`) } catch { /* اجازه نبود */ }
    setSlugCopied(true); setTimeout(() => setSlugCopied(false), 1800);
  };

  /* شماره‌ی تماس با کد شهر — مثلا ۰۲۱-۲۲۸۵۹۵۵۱. شماره بدونِ کد ذخیره
     می‌شود، پس بدونِ این، لینکِ `tel:` هم به جایی نمی‌رسید.
     منطقش در `lib/iran-geo` است تا صفحه‌ی فروشگاه و تولیدکننده هم
     همان یک پیاده‌سازی را داشته باشند. */
  const { text: phoneText, href: phoneHref, digits: phoneDig } =
    iranTel(club.phone, club.province, club.city);

  /* صفر یک عدد درست است، نه «خالی»: باشگاه تازه باید ۰ عضو نشان بدهد
     نه جای خالی. پس برخلاف دو ردیف بعدی این‌جا `|| null` نداریم.

     ── چرا دو ردیفِ آخر مشتق نمی‌شوند ──
     یک‌بار «ظرفیت روزانه» را از میزها × ساعتِ کاری حساب کردم و
     «۸۴ ساعت‌میز» درآمد — واحدی که خودم ساخته بودم و برای هیچ
     باشگاه‌داری معنا نداشت. هر دوی این‌ها **اظهارِ خودِ باشگاه‌دار**اند:
     «۲۰ سال سابقه» یعنی بیست سال است باشگاه دارد، نه بیست سال است در
     بیلیارد هاب ثبت شده؛ و ظرفیت هم عددی است که خودش می‌داند. به
     عددی که وارد می‌کند اعتماد می‌شود و جای دیگری ساخته نمی‌شود. */
  const statsRows = [
    { label: 'اعضای فعال',  v: liveStats ? liveStats.members.toLocaleString('fa-IR') : null,     color: '#C7A66A' },
    { label: 'مسابقات',      v: liveStats ? liveStats.tournaments.toLocaleString('fa-IR') : null, color: '#f59e0b' },
    /* رزروِ پرداخت‌شده یا بازی‌شده — شمرده از bookings، نه اظهارِ باشگاه‌دار */
    { label: 'رزرو موفق',   v: liveStats ? liveStats.bookings.toLocaleString('fa-IR') : null,    color: '#30C55A' },
    { label: 'سال‌ها سابقه', v: clubStats.yearsActive   || null, color: '#a78bfa' },
    { label: 'ظرفیت روزانه', v: clubStats.dailyCapacity || null, color: '#06b6d4' },
  ];

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0A0806', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 20, paddingTop: 72 }}>
      <div style={{ width: 48, height: 48, border: '2px solid rgba(199,166,106,0.10)', borderTop: '2px solid #C7A66A', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.35)', fontFamily: 'Vazirmatn, sans-serif' }}>در حال بارگذاری...</div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  if (notFound) return (
    <div dir="rtl" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, padding: '80px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 44, opacity: 0.15 }}>🎱</div>
      <h1 style={{ fontSize: 19, fontWeight: 800, color: '#111', margin: 0 }}>این باشگاه پیدا نشد</h1>
      <p style={{ fontSize: 14.5, color: 'rgba(0,0,0,0.42)', margin: 0, lineHeight: 2 }}>
        ممکن است حذف شده باشد یا نشانی اشتباه باشد
      </p>
      <Link href="/clubs" style={{ marginTop: 6, padding: '10px 24px', background: 'linear-gradient(135deg,#C7A66A,#A07840)', borderRadius: 12, color: '#fff', fontSize: 15, fontWeight: 700, textDecoration: 'none' }}>
        فهرست باشگاه‌ها
      </Link>
    </div>
  );

  return (
    <>
      <style>{`
        @keyframes spin      { to{transform:rotate(360deg)} }
        @keyframes fadeUp    { from{opacity:0;transform:translateY(18px)} to{opacity:1;transform:translateY(0)} }
        @keyframes fadeIn    { from{opacity:0;transform:translate(-50%,-48%) scale(0.94)} to{opacity:1;transform:translate(-50%,-50%) scale(1)} }
        @keyframes pulse     { 0%,100%{opacity:1} 50%{opacity:0.4} }

        /* تب پخش زنده — قرمز، با نقطه‌ای که فقط هنگام پخش واقعی
           چشمک می‌زند، رنگ باید در حالت انتخاب‌نشده هم دیده شود،
           چون همان نشانه‌ی «این‌جا خبری هست» است. */
        /* ⚠️ متن #ef4444 روی پس‌زمینه‌ی روشن ۳٫۷۶:۱ است و از حد ۴٫۵:۱
           رد نمی‌شود؛ #dc2626 می‌شود ۴٫۸۳:۱. قرمز روشن فقط برای نقطه. */
        .ctab-live { color:#dc2626 !important; font-weight:800; display:inline-flex; align-items:center; justify-content:center; gap:6px }
        .ctab-live[aria-selected="true"] { color:#dc2626 !important }
        .ctab-dot { width:7px; height:7px; border-radius:50%; background:rgba(239,68,68,0.35); flex-shrink:0 }
        .ctab-dot--on { background:#ef4444; animation:pulse 1.4s infinite }
        @media (prefers-reduced-motion: reduce) { .ctab-dot--on { animation:none } }

        /* ⚠️ با تب پنجم، هر ستون روی ۳۷۵ پیکسل حدود ۵۴ پیکسل جا دارد و
           «ساعت کاری» و «پخش زنده» دو خطی می‌شدند و ارتفاع نوار دو
           برابر می‌شد. */
        @media(max-width:600px) {
          .lq-seg-fill > button { font-size:11.5px; white-space:nowrap; padding-inline:4px }
          .ctab-dot { width:5px; height:5px }
          .ctab-live { gap:4px }
        }

        /* ── نشانی اختصاصی روی هدر ──
           آینه‌ی کلاس ch-addr در components/profile/profile-page.css
           (صفحه‌ی داور و مربی) تا هر سه پروفایل یک شکل باشند
           ⚠️ بک‌تیک در این بلوک ننویس: کل CSS داخل یک template
           literal است و بک‌تیک همان‌جا می‌بنددش. */
        .cp-addr {
          display: inline-flex; align-items: center; gap: 7px;
          margin-top: 8px; min-height: 30px; padding: 0 11px;
          border-radius: 999px; cursor: pointer;
          font-family: inherit; font-size: 12px; font-weight: 700;
          color: rgba(255,255,255,0.82);
          background: rgba(255,255,255,0.08);
          border: 1px solid rgba(255,255,255,0.18);
          transition: background .2s, border-color .2s;
          max-width: 100%;
        }
        .cp-addr code {
          direction: ltr; font-family: inherit; font-size: 12px;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
        }
        .cp-addr svg { color: #C7A66A; flex-shrink: 0; }
        .cp-addr:hover { background: rgba(255,255,255,0.14); border-color: rgba(255,255,255,0.32); }
        .cp-addr:focus-visible { outline: 2px solid #C7A66A; outline-offset: 3px; }
        @media (prefers-reduced-motion: reduce) { .cp-addr { transition: none; } }

        /* ── شماره‌ی تماس ──
           لینک بود ولی دقیقا شبیه متن ساده‌ی قبلی: کسی نمی‌فهمید
           زدنی است، حالا تینت طلایی CTA دارد و حلقه‌ی فوکوس. */
        .cp-tel {
          color: #8F6531; text-decoration: none; font-weight: 700;
          border-block-end: 1px dashed rgba(199,166,106,0.55);
          padding-block-end: 1px; transition: color .2s, border-color .2s;
        }
        .cp-tel:hover { color: #C7A66A; border-block-end-color: #C7A66A; }
        .cp-tel:focus-visible {
          outline: 2px solid #C7A66A; outline-offset: 3px; border-radius: 4px;
        }

        /* ── تب‌های جعبه‌ای با خط رنگی بالا ──
           تب‌ها به هم چسبیده‌اند و یک نوار یکپارچه می‌سازند؛ تب فعال
           سفید است با یک خط بنفش نازک بالای خودش

           خط جداکننده فقط روی تب‌های دوم به بعد گذاشته می‌شود،
           وگرنه حاشیه‌ی دو تب همسایه کنار هم می‌نشیند و جداکننده
           دو برابر ضخیم دیده می‌شود. */
        /* نوار تب همان کنترل بخش‌بندی‌شده‌ی مشترک است (globals.css)
           نسخه‌ی محلی چهار عرض متفاوت می‌ساخت و رنگ تأکیدش بنفش بود،
           در حالی که تأکید این صفحه طلایی است. */


        /* این سطح کنار کارت‌های شیشه‌ای می‌نشیند؛ سفید تخت وسطشان مثل
           وصله دیده می‌شد. */
        .coach-card { display:block;width:100%;text-align:start;font:inherit;color:inherit;padding:16px;background:rgba(255,255,255,0.62);border:1px solid rgba(255,255,255,0.70);backdrop-filter:blur(14px) saturate(1.5);-webkit-backdrop-filter:blur(14px) saturate(1.5);border-radius:16px;transition:all 0.3s;cursor:pointer }
        .coach-card:hover { background:rgba(199,166,106,0.03);border-color:rgba(199,166,106,0.28);transform:translateY(-3px) }
        .coach-card:focus-visible { outline:2px solid #C7A66A;outline-offset:3px }

        /* minmax(0,…) نه 1fr: کمینه‌ی «auto» یعنی ستون زیر عرض محتوا
           نمی‌رود، پس یک رشته‌ی بلند nowrap کل صفحه را پهن می‌کند. */
        .info-grid { display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:28px;align-items:start }
        @media(max-width:960px){ .info-grid{grid-template-columns:minmax(0,1fr)} }
        /* هیچ تصویری نباید از قابش بیرون بزند */
        .info-grid img, .gallery-grid img, .album-scroll img { max-width:100% }

        /* آمار میزها — دو ستون؛ «مجموع» تمام‌عرض در انتها */
        .tbl-stats { display:grid;grid-template-columns:1fr 1fr;gap:6px }
        .tbl-stats-total { grid-column:1 / -1 }

        .album-scroll { display:flex;gap:14px;overflow-x:auto;padding-bottom:8px;scrollbar-width:none }
        .album-scroll::-webkit-scrollbar { display:none }

        /* هشت عکس در هر ردیف، با ۴ ستون، هر خانه بزرگ بود و فهرست
           بی‌جهت بلند می‌شد؛ گالری برای مرور است نه تماشای تک‌تک. */
        .gallery-grid { display:grid;grid-template-columns:repeat(8,1fr);gap:6px }
        @media(max-width:900px){ .gallery-grid{grid-template-columns:repeat(6,1fr)} }
        @media(max-width:600px){ .gallery-grid{grid-template-columns:repeat(4,1fr)} }

        .amenity-grid { display:grid;grid-template-columns:1fr 1fr;gap:8px }
        @media(max-width:400px){ .amenity-grid{grid-template-columns:1fr} }

        /* sidebar: hidden on mobile, visible on desktop only */
        .sidebar-col { display:none }
        @media(min-width:960px){ .sidebar-col{display:flex;flex-direction:column;gap:14px} }

        /* mobile-only sections: visible on mobile, hidden on desktop */
        .mobile-only { display:flex;flex-direction:column;gap:14px }
        @media(min-width:960px){ .mobile-only{display:none} }

        .book-fixed {
          position:fixed;bottom:0;left:0;right:0;
          /* ⚠️ ناحیه‌ی امن پایین آیفون: بدون آن دکمه‌ی رزرو زیر نوار خانه
             می‌رفت. ولی ۳۴ پیکسلِ کاملش حاشیه‌ی خودِ سیستم هم هست و خط خانه
             فقط ۱۳ پیکسلِ پایین را می‌گیرد؛ با ۱۶ پیکسلِ قبلی روی آن، نوار
             ۱۲۰ پیکسل از صفحه را می‌خورد و مالک فاصله‌ی زیر دکمه را دید.
             حالا ۲۰ پیکسل روی آیفون و ۸ جایی که ناحیه‌ی امن صفر است. */
          padding:8px 16px max(8px, calc(env(safe-area-inset-bottom) - 14px));
          z-index:200;
          background:#ffffff;
          box-shadow:0 -1px 0 rgba(0,0,0,0.07);
        }
        @media(min-width:960px){ .book-fixed{display:none} }
        .book-btn-desktop:hover { background:rgba(199,166,106,0.20) !important; }

        .table-card { background:rgba(255,255,255,0.62);border:1px solid rgba(255,255,255,0.70);backdrop-filter:blur(14px) saturate(1.5);-webkit-backdrop-filter:blur(14px) saturate(1.5);border-radius:18px;padding:18px 20px;transition:all 0.3s;cursor:pointer }
        .table-card:hover { transform:translateY(-3px); }
        .table-card.vip { background:linear-gradient(135deg,rgba(199,166,106,0.06) 0%,rgba(199,166,106,0.02) 100%); }

        .tourn-card { background:rgba(255,255,255,0.62);border:1px solid rgba(255,255,255,0.70);backdrop-filter:blur(14px) saturate(1.5);-webkit-backdrop-filter:blur(14px) saturate(1.5);border-radius:16px;padding:18px;transition:all 0.3s }
        .tourn-card:hover { transform:translateY(-2px); }

        .hero-top-btn { top: 32px }
        @media(min-width:961px){ .hero-top-btn { top: 36px } }
        /* ۱۰٪ کوچک‌تر، اندازه‌ها اینلاین‌اند و بدون important
           بازنویسی نمی‌شوند — همان تله‌ای که در این پروژه بارها
           پیش آمده. */
        .hero-top-btn { font-size: 13.5px !important; padding: 7px 14px !important; }
        .hero-top-btn > span:last-child { font-size: 12.5px !important; }
      `}</style>

      {/* همان لایه‌ی لیکویید صفحه‌ی مربی. رنگ پایه داخل `.lq-stage` است؛
          پس‌زمینه‌ی مات خود عنصر لکه‌ها را می‌پوشاند. */}
      <div className="lq-stage" style={{ minHeight: '100vh', direction: 'rtl', fontFamily: 'Vazirmatn, sans-serif', paddingBottom: 'calc(72px + env(safe-area-inset-bottom))' }}>

        {/* ══ HERO ══ */}
        <div className="lq-enter-sheen" style={{ position: 'relative', height: 'min(clamp(320px,44vw,510px),65vh)', overflow: 'hidden', background: '#0A0806' }}>
          {/* ⚠️ آبانِ ۱۴۰۵: این‌ها خام و هم‌زمان بار می‌شدند — چهار عکسِ ۲ مگابایتی
              (۸٫۹ مگ برای یک صفحه، ۱۲ ثانیه تا تصویرِ اصلی روی گوشی). حالا اندازه‌ی
              کادر از بهینه‌ساز، و فقط اسلایدهای دیده‌شده به‌علاوه‌ی بعدی ساخته می‌شوند: loading=lazy
              روی عنصرِ absolute با opacity صفر کاری نمی‌کند (همه «در کادر»ند). */}
          {images.map((img, i) => !seenSlides.includes(i) ? null : (
            <img loading={i === slide ? 'eager' : 'lazy'} decoding="async" key={i} src={thumbUrl(img, 1280, 70)} alt=""
              onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.46) saturate(0.68) contrast(1.06)', opacity: i === slide ? 1 : 0, transition: 'opacity 1.4s cubic-bezier(0.4,0,0.2,1)', transform: i === slide ? 'scale(1.03)' : 'scale(1.0)', transitionProperty: 'opacity, transform' }} />
          ))}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom,rgba(4,2,8,0.72) 0%,transparent 28%,transparent 42%,rgba(4,2,8,0.98) 100%)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 70% 60% at 18% 60%,rgba(199,166,106,0.07) 0%,transparent 100%)', pointerEvents: 'none' }} />

          {/* بزرگ‌نمایی تصویر هیرو. نقطه‌ها، دکمه‌ی بازگشت و کارت نام
              بعد از این می‌آیند و رویش می‌نشینند، پس کلیکشان دزدیده
              نمی‌شود. */}
          <button type="button" onClick={() => openImage(images, { index: slide, title: 'تصاویر باشگاه', alt: club.name })}
            aria-label="بزرگ‌نمایی تصویر باشگاه"
            style={{ position: 'absolute', inset: 0, background: 'none', border: 'none', padding: 0, cursor: 'zoom-in' }} />

          {images.length > 1 && (
            <div className="hero-dots" style={{ position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6, zIndex: 10 }}>
              {images.map((_, i) => (
                <button key={i} onClick={() => setSlide(i)} style={{ width: i === slide ? 22 : 6, height: 6, borderRadius: 3, background: i === slide ? '#C7A66A' : 'rgba(255,255,255,0.3)', border: 'none', cursor: 'pointer', padding: 0, transition: 'all 0.4s ease', boxShadow: i === slide ? '0 0 8px rgba(199,166,106,0.6)' : 'none' }} />
              ))}
            </div>
          )}

          {/* Back button — top-right corner */}
          <button onClick={() => router.push('/clubs')} className="hero-top-btn" style={{ position: 'absolute', right: 'clamp(14px,3vw,28px)', zIndex: 10, display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.82)', fontSize: 15, background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 20, padding: '8px 16px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
            <ChevronRight size={14} /> باشگاه‌ها
          </button>

          {/* Status badge — top-left corner */}
          {isOpen !== null && <div className="hero-top-btn" data-club-open={isOpen} style={{ position: 'absolute', insetInlineEnd: 'clamp(14px,3vw,28px)', zIndex: 10, display: 'flex', alignItems: 'center', gap: 7, background: isOpen ? 'rgba(48,197,90,0.12)' : 'rgba(239,68,68,0.12)', backdropFilter: 'blur(16px)', border: `1px solid ${isOpen ? 'rgba(48,197,90,0.28)' : 'rgba(239,68,68,0.28)'}`, borderRadius: 20, padding: '7px 14px' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: isOpen ? '#30C55A' : '#ef4444', animation: 'pulse 2s infinite', display: 'inline-block' }} />
            <span style={{ fontSize: 14, color: isOpen ? '#30C55A' : '#ef4444', fontWeight: 700 }}>{isOpen ? (allDay ? 'باز شبانه‌روزی' : `باز تا ${toFa(closeTime || '')}`) : 'بسته است'}</span>
          </div>}


          {/* ⚠️ کفِ این بلوک با آمدنِ ردیفِ «نشانی اختصاصی» بالاتر رفت.
              پیش‌تر `clamp(28px,5%,48px)` بود و گروهِ آواتار/نام/مدیر
              درست به لبه‌ی پایینِ تصویر می‌چسبید؛ یک ردیفِ سی‌پیکسلیِ
              تازه یعنی یا نشانی از کادر بیرون می‌زد یا چیپ‌های
              شهر/فاصله روی هم می‌افتادند. */}
          <div style={{ position: 'absolute', bottom: 'clamp(52px,8%,76px)', left: 0, right: 0, zIndex: 10, padding: 'clamp(12px,2vw,24px) clamp(16px,4vw,40px) 0' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, marginBottom: 10 }}>
              <div style={{ position: 'relative', flexShrink: 0 }}>
                {hasStory && <div style={{ position: 'absolute', inset: -4, borderRadius: '50%', zIndex: 0, background: 'linear-gradient(45deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5)' }} />}
                {hasStory && <div style={{ position: 'absolute', inset: -1, borderRadius: '50%', zIndex: 1, border: '3px solid rgba(10,8,6,0.92)' }} />}
                {/* دکمه، نه div: هم قاعده‌ی دسترس‌پذیری پروژه، هم اینکه
                    حالا با کیبورد هم باز می‌شود. */}
                <button type="button" onClick={() => { if (hasStory) { setStoryViewer(true); return } openImage(club.logo ?? '', { title: 'لوگوی باشگاه', alt: club.name }) }}
                  aria-label={hasStory ? 'مشاهده استوری باشگاه' : 'بزرگ‌نمایی لوگوی باشگاه'} disabled={!hasStory && !club.logo}
                  /* اندازه با آواتار بقیه‌ی نقش‌ها یکی است — همان
                     clamp(106px,15vw,156px) که در profile-page.css
                     برای هیروی مربی و داور تعریف شده. */
                  style={{ position: 'relative', zIndex: 2, width: 'clamp(106px,15vw,156px)', height: 'clamp(106px,15vw,156px)', padding: 0, borderRadius: '50%', background: club.logo ? 'transparent' : 'rgba(199,166,106,0.18)', border: hasStory ? 'none' : '2px solid rgba(199,166,106,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 900, color: '#C7A66A', fontFamily: 'inherit', backdropFilter: 'blur(20px)', overflow: 'hidden', cursor: (hasStory || club.logo) ? 'pointer' : 'default' }}>
                  {/* لوگوی آپلودشده، وگرنه نشان پیش‌فرض باشگاه —
                      پیش‌تر فقط حرف اول نام نوشته می‌شد. */}
                  <ClubLogo src={club.logo} name={club.name} size="100%" tone="dark" />
                </button>
                {/* ⚠️ این‌جا دو دکمه بود — دوربین (تغییر لوگو) و + (افزودن
                    استوری) — که **هیچ `onClick`ی نداشتند**: کلیک می‌شدند و
                    هیچ اتفاقی نمی‌افتاد. هر دو کار حالا جای درست خودش را
                    در تب «گالری» پنل مدیریت دارد، پس به‌جای وصل‌کردنِ
                    مسیرِ دوم، خودِ دکمه‌ها برداشته شدند. */}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h1 style={{ fontSize: 'clamp(22px, 5.5vw, 55px)', fontWeight: 900, color: '#fff', margin: 0, letterSpacing: '-0.03em', lineHeight: 1.05 }}>{club.name}</h1>
                  {club.verificationStatus === 'verified' && (
                    <VerifiedBadge title="باشگاه تأیید شده" style={{ marginInlineStart: 0 }} />
                  )}
                </div>
                {club.managerName && (
                  <div style={{ fontSize: 'clamp(13px, 2vw, 16px)', color: 'rgba(255,255,255,0.55)', marginTop: 4, fontWeight: 500 }}>
                    مدیریت: {club.managerName}
                  </div>
                )}
                {/* ── نشانی اختصاصی، مثل صفحه‌ی داور ──
                    همان الگوی `ch-addr` در `ProfileHero`: نشانی دیده
                    می‌شود و با یک کلیک کپی. تا امروز فقط در پنلِ خودِ
                    باشگاه‌دار بود، پس بازدیدکننده راهی برای برداشتنِ
                    لینکِ کوتاه نداشت. */}
                {club.slug && (
                  <button type="button" onClick={copySlugUrl} className="cp-addr"
                    aria-label={slugCopied ? `آدرس اختصاصی کپی شد: billiardhub.net/clubs/${club.slug}`
                      : `کپی آدرس اختصاصی: billiardhub.net/clubs/${club.slug}`}>
                    {slugCopied ? <Check size={12} aria-hidden /> : <LinkIcon size={12} aria-hidden />}
                    <code dir="ltr">billiardhub.net/clubs/{club.slug}</code>
                  </button>
                )}
                <span aria-live="polite" style={{
                  position: 'absolute', width: 1, height: 1, overflow: 'hidden',
                  clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap',
                }}>{slugCopied ? 'نشانی در کلیپ‌بورد کپی شد' : ''}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(12px)', borderRadius: 20, padding: '5px 12px', fontSize: 14, color: 'rgba(255,255,255,0.82)' }}>
                <MapPin size={11} style={{ color: '#30C55A' }} />
                {/* استان فقط وقتی می‌آید که با شهر یکی نباشد. برای
                    «تهران / تهران» یا «اصفهان / اصفهان» تکرار بی‌فایده
                    بود و فضای هدر را می‌گرفت. */}
                {club.province && club.province.trim() !== club.city?.trim() ? `${club.province} / ` : ''}{club.city}
              </div>
              {distance && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(48,197,90,0.10)', border: '1px solid rgba(48,197,90,0.22)', borderRadius: 20, padding: '5px 12px', fontSize: 14, color: '#30C55A' }}>
                  <Navigation size={11} /> {distance}
                </div>
              )}
              {/* ⚠️ ستاره‌های هدر حذف شد. عدد «۴.۸» ثابت و ساختگی بود —
                  هیچ نظری پشتش نبود. امتیاز واقعی کارت خودش را پایین
                  صفحه دارد و از نظرهای ثبت‌شده می‌آید. */}
              {/* علاقه‌مندی (آذرِ ۱۴۰۵) — بک‌اند و فهرستِ «علاقه‌مندی‌ها» نوعِ club را از
                  مهاجرت ۰۳۳ داشتند و دکمه import شده بود، ولی هیچ‌جا رندر نمی‌شد.
                  شناسه‌ی uuid، نه نامک: api/favorites فقط uuid می‌پذیرد. */}
              {!isClubOwner && !isDemoClub && (
                <FavoriteButton type="club" id={club.id} showLabel size={14} className="min-h-11" />
              )}
            </div>
          </div>
        </div>

        {/* ══ TABS + CONTENT ══ */}
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: 'clamp(16px,3vw,32px) clamp(12px,3vw,28px)' }}>

          {/* #8: tab bar — centered on mobile, 'مسابقات' replaces 'میز و قیمت' */}
          <div style={{ display: 'flex', marginBottom: 24, justifyContent: 'center' }}>
            <div className="lq-seg lq-seg-fill" role="tablist" aria-label="بخش‌های باشگاه" onKeyDown={onTabKey}>
              {CLUB_TABS.map(t => (
                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
                  id={`ctab-${t.key}`} aria-controls={`cpanel-${t.key}`} tabIndex={tab === t.key ? 0 : -1}
                  className={t.key === 'live' ? 'ctab-live' : undefined}
                  onClick={() => setTab(t.key)}>
                  {t.key === 'live' && <span className={liveSession ? 'ctab-dot ctab-dot--on' : 'ctab-dot'} aria-hidden />}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* ── INFO TAB ── */}
          {tab === 'info' && (
            <div className="info-grid" id="cpanel-info" role="tabpanel" aria-labelledby="ctab-info" style={{ animation: 'fadeUp 0.4s ease both' }}>

              {/* Main column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

                {/* About */}
                <div className="lqg lqg-hover" style={{ padding: 'clamp(16px,3vw,24px)' }}>
                  <h2 style={{ fontSize: 17, fontWeight: 800, color: '#111111', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    درباره باشگاه
                  </h2>
                  <p style={{ fontSize: 15, color: 'rgba(0,0,0,0.50)', lineHeight: 1.9, margin: 0 }}>{club.description}</p>
                  {club.specialFeatures && (
                    <div style={{ marginTop: 14, padding: '12px 14px', background: 'rgba(199,166,106,0.06)', border: '1px solid rgba(199,166,106,0.18)', borderRadius: 12 }}>
                      <div style={{ fontSize: 13, color: '#C7A66A', fontWeight: 700, marginBottom: 5 }}>⭐ امکانات ویژه</div>
                      <p style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)', margin: 0, lineHeight: 1.7 }}>{club.specialFeatures}</p>
                    </div>
                  )}
                </div>



                {/* Amenities */}
                <div className="lqg lqg-hover" style={{ padding: 'clamp(16px,3vw,24px)' }}>
                  <h2 style={{ fontSize: 17, fontWeight: 800, color: '#111111', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    امکانات
                  </h2>
                  <div className="amenity-grid">
                    {[
                      { cond: club.hasCafe,              label: 'کافه و نوشیدنی',   color: '#f59e0b' },
                      { cond: club.hasParking,           label: 'پارکینگ اختصاصی', color: '#06b6d4' },
                      { cond: club.hasWifi,              label: 'اینترنت رایگان',   color: '#a78bfa' },
                      { cond: club.hasProfessionalCoach, label: 'مربی',     color: '#C7A66A' },
                    ].filter(a => a.cond).map((a, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 13px', background: `${a.color}08`, border: `1px solid ${a.color}18`, borderRadius: 12 }}>
                        <Check size={13} style={{ color: a.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)', fontWeight: 500 }}>{a.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* mobile-only: booking summary after amenities */}
                <div className="mobile-only">
                  <div style={{ background: '#FFFFFF', border: '1px solid rgba(199,166,106,0.22)', borderRadius: 20, padding: 20, position: 'relative', overflow: 'hidden' }}>
                    <div style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 120, height: 1, background: 'linear-gradient(90deg,transparent,rgba(199,166,106,0.6),transparent)' }} />
                    <div style={{ fontSize: 15, color: 'rgba(199,166,106,0.85)', fontWeight: 800, marginBottom: 14, textAlign: 'center' }}>آمار میزها</div>
                    {(() => {
                      const types = [
                        { key: 'snookerTables',    label: 'اسنوکر',       color: '#30C55A', rgb: '48,197,90'   },
                        { key: 'pocketTables',     label: 'پاکت بیلیارد', color: '#3b82f6', rgb: '59,130,246'  },
                        { key: 'highballTables',   label: 'هی‌بال',         color: '#8b5cf6', rgb: '139,92,246'  },
                        { key: 'vipSnookerTables', label: 'اسنوکر VIP',    color: '#C7A66A', rgb: '199,166,106' },
                        { key: 'vipPocketTables',  label: 'پاکت VIP',      color: '#C7A66A', rgb: '199,166,106' },
                        { key: 'airHockeyTables',  label: 'ایرهاکی',       color: '#ef4444', rgb: '239,68,68'   },
                        { key: 'dartBoards',       label: 'دارت',           color: '#f59e0b', rgb: '245,158,11'  },
                        { key: 'playstations',     label: 'پلی‌استیشن',     color: '#a78bfa', rgb: '167,139,250' },
                      ];
                      const active = types.filter(t => ((club as any)[t.key] || 0) > 0);
                      const total  = types.reduce((s, t) => s + ((club as any)[t.key] || 0), 0);
                      if (active.length === 0) return (
                        <div style={{ fontSize: 13, color: 'rgba(0,0,0,0.30)', textAlign: 'center', padding: '8px 0' }}>اطلاعات میز ثبت نشده</div>
                      );
                      /* دو ستون به‌جای فهرست تک‌ستونی: هر ردیف فقط یک
                         برچسب کوتاه و یک عدد دارد و نصف عرض برایش کافی
                         است. «مجموع» تمام‌عرض می‌ماند تا از بقیه جدا
                         دیده شود. */
                      return (
                        <div className="tbl-stats">
                          {active.map(t => (
                            <div key={t.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: '7px 11px', background: `rgba(${t.rgb},0.06)`, border: `1px solid rgba(${t.rgb},0.14)`, borderRadius: 10, minWidth: 0 }}>
                              <span style={{ fontSize: 12.5, color: 'rgba(0,0,0,0.45)', fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.label}</span>
                              <span style={{ fontSize: 17, fontWeight: 900, color: t.color, flexShrink: 0 }}>{toFa((club as any)[t.key])}</span>
                            </div>
                          ))}
                          <div className="tbl-stats-total" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 11px', background: 'rgba(0,0,0,0.03)', borderRadius: 10, marginTop: 2 }}>
                            <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.35)', fontWeight: 700 }}>مجموع</span>
                            <span style={{ fontSize: 18, fontWeight: 900, color: 'rgba(0,0,0,0.55)' }}>{toFa(total)}</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* ── #7: Coaches — clickable, popup on click/touch ── */}
                <div className="lqg lqg-hover" style={{ padding: 'clamp(16px,3vw,24px)' }}>
                  <h2 style={{ fontSize: 17, fontWeight: 800, color: '#111111', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    مربیان باشگاه
                  </h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {coaches.length === 0 && (
                      <div style={{ fontSize: 13, color: 'rgba(0,0,0,0.35)', padding: '8px 4px' }}>هنوز مربی‌ای معرفی نشده</div>
                    )}
                    {/* دکمه است نه div: با کیبورد باز می‌شود و صفحه‌خوان
                        می‌شناسدش. aria-label عمدا ندارد — محتوای خودش
                        (نام، رشته، سابقه، امتیاز) نام بهتری است. */}
                    {coaches.map((c, i) => (
                      <button type="button" key={c.id || i} className="coach-card"
                        onClick={() => setActiveCoach(i)}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          {/* عکس پروفایل اگر هست، وگرنه حرفِ اولِ نام.
                              `object-fit: cover` لازم است وگرنه عکسِ
                              غیرمربع کش می‌آید. */}
                          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg,#C7A66A,#A07840)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 900, color: '#fff', flexShrink: 0, overflow: 'hidden' }}>
                            {coachPhoto(c)
                              ? <img src={coachPhoto(c)} alt="" loading="lazy" decoding="async"
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              : c.name[0]}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 16, fontWeight: 800, color: '#111111', marginBottom: 3 }}>{c.name}</div>
                            <div style={{ fontSize: 13, color: 'rgba(0,0,0,0.42)' }}>{coachTitle(c)}{coachExp(c) ? ` · ${coachExp(c)}` : ''}</div>
                          </div>
                          {/* امتیاز واقعی؛ بدون نظر، هیچ عددی نشان
                              داده نمی‌شود — «۰ از ۵» بدتر از نبودنش است. */}
                          {coachRating(c) && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                              <Star size={11} style={{ color: '#f59e0b', fill: '#f59e0b' }} />
                              <span style={{ fontSize: 15, fontWeight: 800, color: '#111111' }}>{coachRating(c)}</span>
                            </div>
                          )}
                          <ChevronLeft size={14} style={{ color: 'rgba(0,0,0,0.25)', flexShrink: 0 }} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* mobile-only: contact + stats after coaches */}
                <div className="mobile-only">
                  <div className="lqg lqg-hover" style={{ padding: 18 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#111111', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                      اطلاعات تماس
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 15, color: 'rgba(0,0,0,0.45)' }}>
                        <MapPin size={14} style={{ color: '#C7A66A', marginTop: 2, flexShrink: 0 }} />
                        <span style={{ lineHeight: 1.6 }}>{club.address}، {club.city}</span>
                      </div>
                      {phoneDig && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
                          <Phone size={14} style={{ color: '#C7A66A', flexShrink: 0 }} />
                          {/* ── چرا لینک و چرا کد شهر ──
                              شماره متنِ ساده بود: روی موبایل زدنش هیچ
                              کاری نمی‌کرد. و چون بدونِ کد شهر ذخیره
                              می‌شود («۲۲۸۵۹۵۵۱»)، حتی کپی‌کردنش هم به
                              تماس نمی‌رسید. `dir="ltr"` لازم است وگرنه
                              رقم‌ها در بافتِ راست‌به‌چپ جابه‌جا دیده
                              می‌شوند. */}
                          <a href={`tel:${phoneHref}`} dir="ltr"
                            className="cp-tel" aria-label="تماس با باشگاه">{phoneText}</a>
                        </div>
                      )}
                      {club.website && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
                          <Globe size={14} style={{ color: '#C7A66A', flexShrink: 0 }} />
                          <a href={club.website} target="_blank" rel="noopener noreferrer" style={{ color: '#C7A66A', textDecoration: 'none' }}>{club.website.replace('https://', '')}</a>
                        </div>
                      )}
                      {club.slug && (
                        /* ⚠️ `alignItems:center` آیکون را وسط *کل* بلوک
                           دوخطی می‌نشاند، نه کنار عنوان. `flex-start`
                           با کمی فاصله‌ی بالا، هم‌ترازش می‌کند. */
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13 }}>
                          <Globe size={14} style={{ color: '#8b5cf6', flexShrink: 0, marginTop: 3 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.35)', marginBottom: 1 }}>آدرس اختصاصی باشگاه</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                              <a href={`/clubs/${club.slug}`} style={{ color: '#8b5cf6', textDecoration: 'none', direction: 'ltr', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                                billiardhub.net/clubs/{club.slug}
                              </a>
                              <button type="button" onClick={copySlugUrl}
                                aria-label={slugCopied ? 'نشانی کپی شد' : 'کپی نشانی باشگاه'}
                                style={{ flexShrink: 0, width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, cursor: 'pointer', border: '1px solid rgba(139,92,246,0.28)', background: 'rgba(139,92,246,0.08)', color: '#8b5cf6', padding: 0 }}>
                                {slugCopied ? <Check size={13} /> : <Copy size={13} />}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="lqg lqg-hover" style={{ padding: 18 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#111111', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                      آمار باشگاه
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {statsRows.map((x, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 10, background: 'rgba(0,0,0,0.02)' }}>
                          <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)' }}>{x.label}</span>
                          <span style={{ fontSize: 16, fontWeight: 800, color: x.v ? x.color : 'rgba(0,0,0,0.25)' }}>{x.v ?? "—"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Location map — last */}
                <div className="lqg" style={{ overflow: 'hidden' }}>
                  <div style={{ padding: '16px 18px 0' }}>
                    <h2 style={{ fontSize: 17, fontWeight: 800, color: '#111111', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
                      موقعیت مکانی
                    </h2>
                  </div>
                  <div style={{ height: 180 }}>
                    {/* فقط با رسیدن به کادرِ دید ساخته می‌شود — components/club/DeferredMapFrame */}
                    <DeferredMapFrame src={`https://maps.google.com/maps?q=${club.latitude},${club.longitude}&z=15&output=embed`} title="نقشه‌ی موقعیت باشگاه" style={{ width: '100%', height: '100%', border: 'none', filter: 'invert(0.9) hue-rotate(180deg) brightness(0.85) contrast(0.9)' }} />
                  </div>
                  <div style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 14, color: 'rgba(0,0,0,0.42)', display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                      <MapPin size={12} style={{ color: '#C7A66A', flexShrink: 0 }} />
                      {/* `overflow`/`text-overflow` روی عنصر inline اثر
                          ندارد — پس `nowrap` کل نشانی بلند را باز
                          می‌کرد و کمینه‌ی عرض ستون را به ۵۴۸ پیکسل
                          می‌رساند؛ نتیجه‌اش بیرون‌زدن کل صفحه در موبایل
                          بود. با `display:block` سه‌نقطه واقعا کار
                          می‌کند و ستون آزادانه کوچک می‌شود. */}
                      <span style={{ display: 'block', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{club.address}، {club.city}</span>
                    </div>
                    <a href={`https://www.google.com/maps?q=${club.latitude},${club.longitude}`} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.20)', borderRadius: 20, color: '#06b6d4', fontSize: 14, fontWeight: 600, textDecoration: 'none', flexShrink: 0 }}>
                      <Navigation size={12} /> مسیریابی
                    </a>
                  </div>
                </div>

                {/* امتیاز و نظرها — آخرین کارت، پس از موقعیت مکانی.
                    پیش‌تر اولین چیزی بود که کاربر می‌دید، در حالی که
                    اول باید بداند باشگاه چیست و کجاست و بعد نظرها. */}
                <div className="lqg lqg-hover" style={{ padding: 'clamp(16px,3vw,24px)' }}>
                  <ClubReviews clubId={id} />
                </div>

                {/* گزارشِ تخلف (آذرِ ۱۴۰۵) — مثلِ صفحه‌ی مربی، زیرِ نظرها؛ با فهرستِ
                    دلیلِ ویژه‌ی باشگاه (lib/moderation/reasons) */}
                {!isClubOwner && !isDemoClub && (
                  <div className="flex justify-end">
                    <ReportButton variant="link" targetType="club" targetId={club.id} targetTitle={club.name}
                      stopPropagation={false} className="min-h-11" />
                  </div>
                )}
              </div>

              {/* Sidebar — desktop only */}
              <div className="sidebar-col">
                <div style={{ background: '#FFFFFF', border: '1px solid rgba(199,166,106,0.22)', borderRadius: 20, padding: 20, position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 120, height: 1, background: 'linear-gradient(90deg,transparent,rgba(199,166,106,0.6),transparent)' }} />
                  <div style={{ fontSize: 12, color: 'rgba(199,166,106,0.70)', fontWeight: 700, marginBottom: 14, textAlign: 'center' }}>آمار میزها</div>
                  {(() => {
                    const types = [
                      { key: 'snookerTables',    label: 'اسنوکر',       color: '#30C55A', rgb: '48,197,90'   },
                      { key: 'pocketTables',     label: 'پاکت بیلیارد', color: '#3b82f6', rgb: '59,130,246'  },
                      { key: 'highballTables',   label: 'هی‌بال',         color: '#8b5cf6', rgb: '139,92,246'  },
                      { key: 'vipSnookerTables', label: 'اسنوکر VIP',    color: '#C7A66A', rgb: '199,166,106' },
                      { key: 'vipPocketTables',  label: 'پاکت VIP',      color: '#C7A66A', rgb: '199,166,106' },
                      { key: 'airHockeyTables',  label: 'ایرهاکی',       color: '#ef4444', rgb: '239,68,68'   },
                      { key: 'dartBoards',       label: 'دارت',           color: '#f59e0b', rgb: '245,158,11'  },
                      { key: 'playstations',     label: 'پلی‌استیشن',     color: '#a78bfa', rgb: '167,139,250' },
                    ];
                    const active = types.filter(t => ((club as any)[t.key] || 0) > 0);
                    const total  = types.reduce((s, t) => s + ((club as any)[t.key] || 0), 0);
                    if (active.length === 0) return (
                      <div style={{ fontSize: 13, color: 'rgba(0,0,0,0.30)', textAlign: 'center', padding: '12px 0 16px' }}>اطلاعات میز ثبت نشده</div>
                    );
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
                        {active.map(t => (
                          <div key={t.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 11px', background: `rgba(${t.rgb},0.06)`, border: `1px solid rgba(${t.rgb},0.14)`, borderRadius: 10 }}>
                            <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.45)', fontWeight: 600 }}>{t.label}</span>
                            <span style={{ fontSize: 17, fontWeight: 900, color: t.color }}>{toFa((club as any)[t.key])}</span>
                          </div>
                        ))}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 11px', background: 'rgba(0,0,0,0.03)', borderRadius: 10, borderTop: '1px dashed rgba(0,0,0,0.07)', marginTop: 2 }}>
                          <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.35)', fontWeight: 700 }}>مجموع</span>
                          <span style={{ fontSize: 18, fontWeight: 900, color: 'rgba(0,0,0,0.55)' }}>{toFa(total)}</span>
                        </div>
                      </div>
                    );
                  })()}
                  <button className="book-btn-desktop" onClick={goBook} disabled={bookingClosed}
                    title={bookingClosed ? 'این باشگاه رزروها را تا اطلاع بعدی بسته است' : undefined}
                    style={{ width: '100%', padding: '13px', background: bookingClosed ? 'rgba(220,38,38,0.08)' : 'rgba(199,166,106,0.12)', border: `1px solid ${bookingClosed ? 'rgba(220,38,38,0.28)' : 'rgba(199,166,106,0.35)'}`, borderRadius: 18, color: bookingClosed ? '#B91C1C' : '#C7A66A', fontSize: bookingClosed ? 13.5 : 16, fontWeight: 800, cursor: bookingClosed ? 'not-allowed' : 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'background 0.25s', lineHeight: 1.7 }}>
                    {bookingClosed
                      ? <>رزروهای این باشگاه تا اطلاع بعدی بسته است</>
                      : <><Calendar size={15} /> رزرو آنلاین</>}
                  </button>
                </div>

                <div className="lqg lqg-hover" style={{ padding: 18 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#111111', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    اطلاعات تماس
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 15, color: 'rgba(0,0,0,0.45)' }}>
                      <MapPin size={14} style={{ color: '#C7A66A', marginTop: 2, flexShrink: 0 }} />
                      <span style={{ lineHeight: 1.6 }}>{club.address}، {club.city}</span>
                    </div>
                    {phoneDig && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
                        <Phone size={14} style={{ color: '#C7A66A', flexShrink: 0 }} />
                        <a href={`tel:${phoneHref}`} dir="ltr"
                          className="cp-tel" aria-label="تماس با باشگاه">{phoneText}</a>
                      </div>
                    )}
                    {club.website && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
                        <Globe size={14} style={{ color: '#C7A66A', flexShrink: 0 }} />
                        <a href={club.website} target="_blank" rel="noopener noreferrer" style={{ color: '#C7A66A', textDecoration: 'none' }}>{club.website.replace('https://', '')}</a>
                      </div>
                    )}
                    {club.slug && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                        <Globe size={14} style={{ color: '#8b5cf6', flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.35)', marginBottom: 1 }}>آدرس اختصاصی باشگاه</div>
                          <a href={`/clubs/${club.slug}`} style={{ color: '#8b5cf6', textDecoration: 'none', direction: 'ltr', display: 'inline-block', fontWeight: 600 }}>
                            billiardhub.net/clubs/{club.slug}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="lqg lqg-hover" style={{ padding: 18 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#111111', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    آمار باشگاه
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {statsRows.map((x, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 10, background: 'rgba(0,0,0,0.02)' }}>
                        <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)' }}>{x.label}</span>
                        <span style={{ fontSize: 16, fontWeight: 800, color: x.v ? x.color : 'rgba(0,0,0,0.25)' }}>{x.v ?? "—"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── #8: TOURNAMENTS TAB ── */}
          {tab === 'tournaments' && (() => {
            /* مسابقات واقعی همین باشگاه از سرور — پیش‌تر از آرایه‌ی
               نمونه فیلتر می‌شد و باشگاه‌های واقعی همیشه فهرست خالی
               می‌دیدند، مگر نامشان اتفاقا با یکی از نمونه‌ها یکی بود. */
            if (clubTournaments === null) return (
              <div id="cpanel-tournaments" role="tabpanel" aria-labelledby="ctab-tournaments" style={{ textAlign: 'center', padding: '60px 20px', color: 'rgba(0,0,0,0.35)' }}>
                در حال دریافت مسابقات…
              </div>
            );
            if (clubTournaments.length === 0) return (
              <div id="cpanel-tournaments" role="tabpanel" aria-labelledby="ctab-tournaments" className="lqg" style={{ animation: 'fadeUp 0.4s ease both', textAlign: 'center', padding: '54px 20px' }}>
                <Trophy size={32} style={{ color: 'rgba(0,0,0,0.18)', marginBottom: 12 }} />
                <p style={{ fontSize: 16, fontWeight: 800, color: '#111', margin: '0 0 6px' }}>هنوز مسابقه‌ای برگزار نشده</p>
                <p style={{ fontSize: 13.5, color: 'rgba(0,0,0,0.42)', margin: '0 0 18px', lineHeight: 2 }}>
                  مسابقات این باشگاه پس از ثبت توسط مدیر باشگاه اینجا نمایش داده می‌شود
                </p>
                <button onClick={() => router.push('/tournaments')} style={{ padding: '11px 20px', background: 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.07)', borderRadius: 14, fontSize: 14, fontWeight: 700, color: 'rgba(0,0,0,0.45)', cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Trophy size={13} /> مشاهده همه مسابقات
                </button>
              </div>
            );
            return (
            <div id="cpanel-tournaments" role="tabpanel" aria-labelledby="ctab-tournaments" style={{ animation: 'fadeUp 0.4s ease both' }}>
              {/* Stats row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 24 }}>
                {[
                  { icon: <Trophy size={20} style={{ color: '#C7A66A' }} />, v: toFa(clubTournaments.length), l: 'مسابقه برگزار شده', c: '#C7A66A', rgb: '199,166,106' },
                  { icon: <Users size={20} style={{ color: '#06b6d4' }} />,   v: toFa(clubTournaments.reduce((s,t) => s + t.registeredCount, 0)), l: 'شرکت‌کننده کل',  c: '#06b6d4', rgb: '6,182,212'   },
                  { icon: <Medal size={20} style={{ color: '#f59e0b' }} />,   v: toFa(clubTournaments.filter(t => t.status === 'finished').length), l: 'مسابقه پایان یافته', c: '#f59e0b', rgb: '245,158,11'  },
                ].map((x, i) => (
                  <div key={i} className="lqg lqg-hover" style={{ border: `1px solid rgba(${x.rgb},0.22)`, padding: '16px 12px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>{x.icon}</div>
                    <div style={{ fontSize: 24, fontWeight: 900, color: x.c, marginBottom: 4 }}>{x.v}</div>
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.40)', fontWeight: 600 }}>{x.l}</div>
                  </div>
                ))}
              </div>

              {/* Tournament list from shared mock data */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {clubTournaments.map((t) => {
                  const statusColor = STATUS_COLORS[t.status];
                  const statusLabel = STATUS_LABELS[t.status];
                  return (
                  <div key={t.id} className="tourn-card" {...pressable(() => router.push(`/tournaments/${t.id}`), 'link')}
                    style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
                      <div style={{ width: 48, height: 48, borderRadius: 14, background: `${statusColor}12`, border: `1px solid ${statusColor}25`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Trophy size={20} style={{ color: statusColor }} />
                      </div>
                      <div style={{ flex: 1, minWidth: 160 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                          <div style={{ fontSize: 17, fontWeight: 800, color: '#111111' }}>{t.name}</div>
                          {t.status === 'registration_open' ? (
                            <span style={{
                              fontSize: 12, color: '#C7A66A',
                              background: 'rgba(199,166,106,0.10)',
                              border: '1px solid rgba(199,166,106,0.38)',
                              borderRadius: 20, padding: '3px 12px', fontWeight: 800, flexShrink: 0,
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              animation: 'pulse 1.6s ease-in-out infinite',
                            }}>
                              <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#C7A66A', display: 'inline-block' }} />
                              در حال ثبت‌نام
                            </span>
                          ) : (
                            <span style={{ fontSize: 12, color: statusColor, background: `${statusColor}12`, border: `1px solid ${statusColor}25`, borderRadius: 20, padding: '2px 10px', fontWeight: 700, flexShrink: 0 }}>
                              {statusLabel}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.42)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={11} style={{ color: '#C7A66A' }} /> {t.date}
                          </span>
                          <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.42)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Users size={11} style={{ color: '#C7A66A' }} /> {toFa(t.registeredCount)} نفر
                          </span>
                          <span style={{ fontSize: 14, color: '#888', display: 'flex', alignItems: 'center', gap: 4 }}>
                            {t.prizeInfo.split('|')[0]?.trim()}
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: 13, color: '#30C55A', background: 'rgba(48,197,90,0.10)', border: '1px solid rgba(48,197,90,0.22)', borderRadius: 20, padding: '4px 12px', fontWeight: 700, flexShrink: 0 }}>
                        {GAME_TYPE_LABELS[t.gameType]}
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
              <button onClick={() => router.push('/tournaments')} style={{ width: '100%', marginTop: 6, padding: '12px', background: 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.07)', borderRadius: 14, fontSize: 14, fontWeight: 700, color: 'rgba(0,0,0,0.45)', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Trophy size={13} /> مشاهده همه مسابقات
              </button>

            </div>
          );})()}

          {/* ── GALLERY TAB ── */}
          {tab === 'gallery' && (
            <div id="cpanel-gallery" role="tabpanel" aria-labelledby="ctab-gallery" style={{ animation: 'fadeUp 0.4s ease both', display: 'flex', flexDirection: 'column', gap: 28 }}>

              {/* ── Tournament albums ── */}
              {tournAlbums.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <h3 style={{ fontSize: 17, fontWeight: 800, color: '#111111', margin: 0 }}>آلبوم‌های مسابقات</h3>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {tournAlbums.map(album => {
                      const isOpen = openAlbumId === album.tournamentId;
                      const cover = album.items.find(i => i.type === 'image')?.dataUrl ?? '/images/clubs/club6.webp';
                      const createdDate = album.createdAt ? new Date(album.createdAt).toLocaleDateString('fa-IR') : '';
                      return (
                        <div key={album.tournamentId} className="lqg" style={{ overflow: 'hidden' }}>
                          {/* Album header */}
                          <div {...pressable(() => setOpenAlbumId(isOpen ? null : album.tournamentId))} aria-expanded={isOpen}
                            style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', cursor: 'pointer' }}>
                            <div style={{ width: 56, height: 56, borderRadius: 12, overflow: 'hidden', flexShrink: 0, background: 'rgba(199,166,106,0.08)', border: '1px solid rgba(199,166,106,0.20)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
                              {album.items.find(i => i.type === 'image')
                                ? <img loading="lazy" decoding="async" src={thumbUrl(cover, 112)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                : '🏆'}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 15, fontWeight: 800, color: '#111', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {album.tournamentName}
                              </div>
                              <div style={{ fontSize: 12, color: '#999', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                <span>📅 {toFa(album.date || createdDate)}</span>
                                <span>🖼 {toFa(album.items.filter(i => i.type === 'image').length)} عکس</span>
                                <span>🎬 {toFa(album.items.filter(i => i.type === 'video').length)} ویدیو</span>
                                {album.bracketResult && <span style={{ color: '#30C55A', fontWeight: 700 }}>✓ نتایج ثبت شده</span>}
                              </div>
                            </div>
                            <div style={{ fontSize: 18, color: '#ccc', flexShrink: 0, transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'none' }}>▾</div>
                          </div>

                          {/* Expanded album content */}
                          {isOpen && (
                            <div style={{ padding: '0 18px 18px', borderTop: '1px solid rgba(0,0,0,0.06)' }}>

                              {/* Upload button (club owner only) */}
                              {isOwner && (
                                <div style={{ paddingTop: 14, marginBottom: 14 }}>
                                  <label style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 8,
                                    padding: '9px 18px', borderRadius: 20, cursor: 'pointer',
                                    background: 'rgba(199,166,106,0.10)', border: '1px solid rgba(199,166,106,0.35)',
                                    fontSize: 13, fontWeight: 700, color: '#A07840',
                                  }}>
                                    <Camera size={14} />
                                    بارگذاری عکس / ویدیو
                                    <input
                                      type="file" accept="image/*,video/*" multiple style={{ display: 'none' }}
                                      onChange={e => { if (e.target.files?.length) handleAlbumUpload(album.tournamentId, e.target.files); e.target.value = ''; }}
                                    />
                                  </label>
                                  <span style={{ fontSize: 11, color: '#bbb', marginRight: 10 }}>عکس و ویدیو پشتیبانی می‌شود</span>
                                </div>
                              )}

                              {/* Media grid */}
                              {album.items.length > 0 && (
                                <div className="gallery-grid" style={{ marginBottom: 16 }}>
                                  {album.items.map(item => (
                                    <div key={item.id} style={{ aspectRatio: '1', borderRadius: 12, overflow: 'hidden', position: 'relative', background: '#f5f5f5', cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                                      {item.type === 'image' ? (
                                        <img loading="lazy" decoding="async" src={thumbUrl(item.dataUrl, 400)} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                      ) : (
                                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.06)', gap: 6 }}>
                                          <div style={{ fontSize: 28 }}>🎬</div>
                                          <div style={{ fontSize: 10, color: '#888', textAlign: 'center', padding: '0 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '90%' }}>{item.name}</div>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {album.items.length === 0 && !album.bracketResult && (
                                <div style={{ padding: '24px 0', textAlign: 'center', color: '#ccc', fontSize: 13 }}>
                                  {isOwner ? 'عکس یا ویدیوی مسابقه را بارگذاری کنید' : 'هنوز محتوایی بارگذاری نشده'}
                                </div>
                              )}

                              {/* Bracket Result */}
                              {album.bracketResult && (
                                <div style={{ marginTop: 12, padding: '16px', background: 'linear-gradient(135deg,rgba(199,166,106,0.08),rgba(199,166,106,0.03))', border: '1px solid rgba(199,166,106,0.25)', borderRadius: 16 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                                    <Trophy size={15} color="#C7A66A" />
                                    <span style={{ fontSize: 14, fontWeight: 800, color: '#A07840' }}>جدول نهایی مسابقات</span>
                                  </div>
                                  <div style={{ fontSize: 15, fontWeight: 900, color: '#C7A66A', marginBottom: 8 }}>
                                    🏆 قهرمان: {album.bracketResult.winner}
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    {album.bracketResult.matches
                                      .filter((m: any) => m.status === 'completed' && m.player1 && m.player2)
                                      .map((m: any, i: number) => (
                                        <div key={i} style={{ fontSize: 12, color: '#666', display: 'flex', gap: 6, alignItems: 'center', padding: '4px 8px', background: 'rgba(255,255,255,0.7)', borderRadius: 8 }}>
                                          <span style={{ color: m.winner?.id === m.player1?.id ? '#30C55A' : '#bbb', fontWeight: 700, flex: 1 }}>{m.player1?.name}</span>
                                          <span style={{ fontWeight: 900, color: '#999', flexShrink: 0 }}>{toFa(m.score1 ?? 0)} – {toFa(m.score2 ?? 0)}</span>
                                          <span style={{ color: m.winner?.id === m.player2?.id ? '#30C55A' : '#bbb', fontWeight: 700, flex: 1, textAlign: 'left' }}>{m.player2?.name}</span>
                                        </div>
                                      ))}
                                  </div>
                                  <div style={{ marginTop: 8, fontSize: 11, color: '#bbb' }}>
                                    ثبت شده: {new Date(album.bracketResult.savedAt).toLocaleDateString('fa-IR')}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Static albums */}
              {/* ── گالری: همان کامپوننت مشترک بقیه‌ی نقش‌ها ──
                  ⚠️ این‌جا نوار آلبوم ۷۷ پیکسلی و یک شبکه‌ی جدا بود.
                  شکل ذخیره‌ی باشگاه دست‌نخورده می‌ماند (جدولش جداست و
                  عوض‌کردنش مهاجرت می‌خواهد)؛ فقط در همین دو خط به مدل
                  مشترک نگاشت می‌شود. */}
              <ProfileGallery
                images={clubGalleryImages}
                videos={clubVideos}
                albumNames={clubAlbumNames}
                onOpenImage={(urls, index, meta, ids) => openImage(urls, {
                  index, ...meta,
                  /* عکس‌های اصلیِ باشگاه از پنلِ باشگاه حذف می‌شوند، نه از گالری: مجموعه‌ای که فقط از
                     آن‌هاست (آلبومِ «تصاویر باشگاه») دکمه‌ی حذف نمی‌گیرد؛ در مجموعه‌ی مخلوطِ تبِ
                     تصاویر، زدنِ حذف روی آن‌ها فقط راهنمایی می‌کند */
                  ...(isClubOwner && !ids.every(x => x.startsWith(`${CLUB_PHOTOS_KEY}/`)) ? {
                    onDelete: (i: number) => ((ids[i] ?? '').startsWith(`${CLUB_PHOTOS_KEY}/`)
                      ? notify('این تصویر از عکس‌های اصلیِ باشگاه است؛ حذف و ترتیبش از پنلِ باشگاه انجام می‌شود', 'gold')
                      : deleteClubPhoto(ids[i] ?? '')),
                  } : {}),
                })}
                onOpenVideo={v => openVideo(v, isClubOwner ? { onDelete: () => deleteClubVideo(v.id), onEdit: () => editVideo(v) } : undefined)}
                canEdit={isClubOwner} busy={albumBusy}
                onAddImages={addClubPhotos} onAddVideos={addClubVideos} beforeAddVideos={() => askChannel(String(club?.name ?? ''))} onNewAlbum={newClubAlbum}
              />
              {albumErr && <p role="alert" style={{ fontSize: 12, color: '#b91c1c', marginTop: 8 }}>{albumErr}</p>}
            </div>
          )}

          {/* ── SCHEDULE TAB ── */}
          {tab === 'schedule' && (
            <div id="cpanel-schedule" role="tabpanel" aria-labelledby="ctab-schedule" style={{ animation: 'fadeUp 0.4s ease both', maxWidth: 400, margin: '0 auto' }}>
              <div className="lqg" style={{ padding: '14px 16px' }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#111111', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                  ساعات کاری هفتگی
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {(['saturday','sunday','monday','tuesday','wednesday','thursday','friday'] as const).map(day => {
                    const hours = (club.workingHours ?? {})[day] as any;
                    if (!hours) return null;
                    const isToday = day === todayKey;
                    return (
                      <div key={day} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px', borderRadius: 9, background: isToday ? 'rgba(199,166,106,0.06)' : 'transparent', border: `1px solid ${isToday ? 'rgba(199,166,106,0.18)' : 'transparent'}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: isToday ? 800 : 500, color: isToday ? '#C7A66A' : 'rgba(0,0,0,0.50)', fontSize: 14, width: 52, flexShrink: 0 }}>{dayNames[day]}</span>
                          {isToday && <span style={{ fontSize: 9, background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.25)', color: '#C7A66A', padding: '1px 6px', borderRadius: 20, fontWeight: 700, flexShrink: 0 }}>امروز</span>}
                        </div>
                        {hours.isOpen ? (
                          <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={9} style={{ color: '#C7A66A' }} />
                            {toFa(hours.open)} — {toFa(hours.close)}
                          </span>
                        ) : (
                          <span style={{ fontSize: 12, color: '#ef4444', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.18)', padding: '1px 8px', borderRadius: 20, fontWeight: 600 }}>تعطیل</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ── LIVE TAB ──
              مدیریتِ پخش این‌جاست، نه در داشبورد: باشگاه‌دار همان‌جایی
              پخش را شروع می‌کند که صفحه‌ی خودِ باشگاه است.

              خودِ پخش در استورِ سراسری زندگی می‌کند، پس عوض‌کردنِ تب
              قطعش نمی‌کند. */}
          {/* کانال‌های سرویسِ پخش (دوربین/OBS) — در هر تب، فقط وقتی زنده‌اند */}
          <div className="mb-6 empty:hidden">
            <LiveChannelsGrid clubId={club.id} hideEmpty heading="پخش زنده‌ی باشگاه" />
          </div>

          {tab === 'live' && (
            <div id="cpanel-live" role="tabpanel" aria-labelledby="ctab-live"
              style={{ animation: 'fadeUp 0.4s ease both', maxWidth: 820, margin: '0 auto' }}>

              {isClubOwner ? (
                <div className="lqg" style={{ padding: 'clamp(16px,3vw,24px)' }}>
                  <h2 style={{ fontSize: 17, fontWeight: 800, color: '#111111', margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    پخش زنده باشگاه
                  </h2>
                  <p style={{ fontSize: 13, color: 'rgba(0,0,0,0.45)', lineHeight: 1.9, margin: '0 0 18px' }}>
                    مسابقات خود را مستقیم از گوشی یا دوربین فیلم‌برداری پخش کنید، پخش شما در صفحه‌ی «پخش زنده» سایت دیده می‌شود
                  </p>
                  {/* باشگاهِ دارای کانالِ آروان ⟵ استودیو (تماشاگرِ نامحدود)؛ وگرنه پخشِ قدیمیِ گوشی‌به‌گوشی */}
                  <LiveStudioLauncher clubId={club.id}
                    fallback={<GoLive clubId={club.id} clubName={club.name} ownerKey={user?.phone || user?.id || 'owner'} />} />
                </div>
              ) : liveSession || watchedLive.current ? (
                <>
                  <LivePlayer
                    sessionId={(liveSession ?? watchedLive.current)!.id}
                    angles={liveSession?.angles ?? []}
                    title={(liveSession ?? watchedLive.current)!.title}
                    viewers={liveSession?.viewers ?? 0}
                    startedAt={(liveSession ?? watchedLive.current)!.startedAt}
                    ended={liveSession === null}
                  />
                  <p style={{ fontSize: 13.5, fontWeight: 700, color: '#111111', margin: '16px 0 0', textAlign: 'center' }}>
                    {(liveSession ?? watchedLive.current)!.title}
                  </p>
                </>
              ) : (
                <div className="lqg" style={{ padding: 'clamp(24px,5vw,40px)', textAlign: 'center' }}>
                  <p style={{ fontSize: 15, fontWeight: 800, color: '#111111', margin: '0 0 8px' }}>
                    این باشگاه در حال حاضر پخش زنده‌ای ندارد
                  </p>
                  <p style={{ fontSize: 13.5, color: 'rgba(0,0,0,0.42)', margin: 0, lineHeight: 2 }}>
                    هر وقت پخشی شروع شود، همین‌جا نمایش داده می‌شود
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky mobile reserve button — نه در تبِ «پخش زنده»: روی دکمه‌های پخش
            و پیش‌نمایشِ دوربین می‌افتاد */}
        {tab !== 'live' && <div className="book-fixed">
          <button onClick={goBook} disabled={bookingClosed}
            title={bookingClosed ? 'این باشگاه رزروها را تا اطلاع بعدی بسته است' : undefined}
            style={{ width: '100%', padding: '10px 14px', border: `1px solid ${bookingClosed ? 'rgba(220,38,38,0.28)' : 'rgba(199,166,106,0.35)'}`, borderRadius: 16, background: bookingClosed ? 'rgba(220,38,38,0.08)' : 'rgba(199,166,106,0.14)', color: bookingClosed ? '#B91C1C' : '#C7A66A', fontSize: bookingClosed ? 13.5 : 15, fontWeight: 800, cursor: bookingClosed ? 'not-allowed' : 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, lineHeight: 1.7 }}>
          {bookingClosed
            ? <>رزروهای این باشگاه تا اطلاع بعدی بسته است</>
            : <><Calendar size={16} /> رزرو آنلاین میز</>}
          </button>
        </div>}
      </div>

      {/* ── #7: Coach popup — click outside (backdrop) to close ── */}
      {popupCoach !== null && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setActiveCoach(null)}
            style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.30)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
          />
          {/* Popup card */}
          <div style={{
            position: 'fixed', left: '50%', top: '50%',
            transform: 'translate(-50%,-50%)',
            zIndex: 1001,
            background: '#FFFFFF',
            borderRadius: 24,
            padding: '28px 28px 24px',
            width: 'min(320px,88vw)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.20)',
            animation: 'fadeIn 0.28s cubic-bezier(0.34,1.56,0.64,1) both',
            direction: 'rtl',
            fontFamily: 'Vazirmatn, sans-serif',
          }}>
            {/* Gold accent line */}
            <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 80, height: 2, background: 'linear-gradient(90deg,transparent,#C7A66A,transparent)', borderRadius: 2 }} />

            {/* Avatar */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <div style={{ width: 68, height: 68, borderRadius: 20, background: 'linear-gradient(135deg,#C7A66A,#A07840)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 29, fontWeight: 900, color: '#fff', overflow: 'hidden' }}>
                {coachPhoto(popupCoach)
                  ? <img src={coachPhoto(popupCoach)} alt={`عکس ${popupCoach.name}`} loading="lazy" decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : popupCoach.name[0]}
              </div>
            </div>

            {/* Info */}
            <div style={{ textAlign: 'center', marginBottom: 18 }}>
              <div style={{ fontSize: 20, fontWeight: 900, color: '#111111', marginBottom: 5 }}>{popupCoach.name}</div>
              <div style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)', marginBottom: 10 }}>{coachTitle(popupCoach)}{coachExp(popupCoach) ? ` · ${coachExp(popupCoach)}` : ''}</div>
              {coachRating(popupCoach) && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 12 }}>
                  <Star size={13} style={{ color: '#f59e0b', fill: '#f59e0b' }} />
                  <span style={{ fontSize: 17, fontWeight: 900, color: '#111111' }}>{coachRating(popupCoach)}</span>
                </div>
              )}
              <div style={{ fontSize: 14, color: 'rgba(0,0,0,0.42)', lineHeight: 1.7, padding: '10px 12px', background: 'rgba(0,0,0,0.03)', borderRadius: 12 }}>
                {popupCoach.bio}
              </div>
            </div>

            {/* CTA — navigate to coach page on second tap/click */}
            <button
              onClick={() => { if (!popupCoachSlug) return; setActiveCoach(null); router.push(`/coaches/${popupCoachSlug}`); }}
              disabled={!popupCoachSlug}
              title={popupCoachSlug ? undefined : 'این مربی هنوز نشانی عمومی ندارد'}
              style={{ width: '100%', padding: '13px', background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.35)', borderRadius: 18, color: '#C7A66A', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              مشاهده صفحه مربی <ChevronLeft size={15} />
            </button>

          </div>
        </>
      )}

      {/* ── نوار پایانی باشگاه ──
          فوتر سایت از این صفحه برداشته شد (مثل صفحه‌ی فروشگاه)، ولی
          صفحه نباید بی‌پایان بماند. این نوار همان کاری را می‌کند که
          فوتر فروشگاه می‌کند: کپی‌رایت خود باشگاه، و نشان پلتفرمی
          که میزبانش است. */}
      {/* ⚠️ این فوتر خواهر لایه‌ی لیکویید است، نه فرزندش. لکه‌های
          رنگی پشت شیشه با position:fixed کشیده می‌شوند و هر خواهر
          بدون z-index زیرشان می‌رود — فوتر نامرئی می‌شد. */}
      <footer style={{ position: 'relative', zIndex: 1, padding: '0 clamp(16px,4vw,32px) 28px' }}>
        <div style={{
          maxWidth: 1240, margin: '0 auto', borderTop: '1px solid #E8E3D6',
          paddingTop: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center',
          justifyContent: 'space-between', gap: 8, fontSize: 11.5, color: '#6F6A5C',
        }}>
          <span>© ۱۴۰۵ {club.name} — تمام حقوق محفوظ است</span>
          <Link href="/" style={{ color: 'inherit', textDecoration: 'none' }}>
            قدرت‌گرفته از بیلیارد <span style={{ fontWeight: 700, color: '#C7A66A' }}>هاب</span>
          </Link>
        </div>
      </footer>

      {imageViewer}
      {videoViewer}
      {channelGate}
      {videoEditDialog}

      {storyViewer && club.storyMediaUrl && (
        <ClubStoryModal
          club={{ name: club.name, logo: club.logo, storyMediaUrl: club.storyMediaUrl, storyType: club.storyType, storyText: club.storyText }}
          onClose={() => setStoryViewer(false)}
        />
      )}
    </>
  );
}
