'use client'
import { useState, useEffect } from 'react'
import { provinceOfCity } from '../../../lib/iran-geo'
import { fetchFreshMedia, FRESH_MEDIA_FAIL } from '../../../lib/profiles/fresh-media'
import AuthGuard from '../../../components/AuthGuard'
import { AlertDialog } from '../../../components/market/AdFormFields'
import Select from '../../../components/ui/Select'

/* ارقام فارسی — همه‌ی عددهای این پنل فارسی دیده می‌شوند */
const faNum = (v: string | number) => String(v).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d] ?? d)
import VerificationBadges from '../../../components/VerificationBadges'
import Link from 'next/link'
import ClubInvites from '../../../components/coach/ClubInvites'
import SessionInbox from '../../../components/coach/SessionInbox'
import { CoachRequestInbox } from '../../../components/coach/CoachRequestInbox'
import { useAuthStore } from '../../../store/auth.store'
import { isValidSlug, autoSlug } from '../../../lib/slug'
import { ProfileLoadSpinner, ProfileLoadError } from '../../../components/profile/ProfileLoadGate'
import { fetchMyProfileResult, saveProfileRemote } from '../../../lib/profiles/client'
import ProvinceCitySelect from '../../../components/ProvinceCitySelect'
import ProfileSlugField from '../../../components/ProfileSlugField'
import ClubPicker from '../../../components/ClubPicker'
import { PillChoice } from '../../../components/coach/PillChoice'
import { CoachStatsCard } from '../../../components/coach/CoachStatsCard'
import { CoachShareKit } from '../../../components/coach/CoachShareKit'
import { CoachCardFields, CoachCardReminder } from '../../../components/coach/CoachCardFields'
import { CoachCompletenessCard } from '../../../components/coach/CoachCompletenessCard'
import { CoachOfferingsEditor } from '../../../components/coach/CoachOfferingsEditor'
import { CoachPackagesEditor } from '../../../components/coach/CoachPackagesEditor'
import { CoachCitiesEditor } from '../../../components/coach/CoachCitiesEditor'
import { allCities, cardCitiesLabel, cleanExtraCities, type CityRef } from '../../../lib/coach/cities'
import FaNumberInput from '../../../components/ui/FaNumberInput'
import { cleanOfferings, cleanPackages, offeringsProblems, type CoachOffering, type CoachPackage } from '../../../lib/coach/offerings'
import { parseValidUntil } from '../../../lib/coach/credential'
import { priceShort } from '../../../lib/coach/list-card'
import { REQUEST_LEVELS } from '../../../lib/coach/request-options'
import {
  GRADES, DISCIPLINES, COACH_GENDERS, badgeFromGrades, coachingSinceYear, disciplineLabel, getCoachProfiles, saveCoachProfile, findCoachByOwner, findUnclaimedCoach,
  type CoachProfile, type CoachGrade, type CoachMedia, type CoachVideo,
} from '../../../lib/coach-store'
import VerificationPrompt from '../../../components/VerificationPrompt'
import { docTooBig, DOC_TOO_BIG } from '../../../lib/profiles/doc-limit'

/* ─── Tokens ─── */
const GOLD   = '#C7A66A'
const GOLD_D = '#8F6531'
const BG     = '#F6F4F0'
const TEXT   = '#111110'
const TEXT_S = 'rgba(17,17,16,0.52)'
const TEXT_M = 'rgba(17,17,16,0.30)'
const CBOR   = '1px solid rgba(17,17,16,0.10)'

const fileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader()
  r.onload  = () => resolve(String(r.result))
  r.onerror = reject
  r.readAsDataURL(file)
})

/* Downscale + re-encode images to keep localStorage well under quota. */
const compressImage = (file: File, maxDim: number, quality = 0.72): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read failed'))
    reader.onload = () => {
      const dataUrl = String(reader.result)
      const im = document.createElement('img')
      im.onerror = () => resolve(dataUrl)
      im.onload = () => {
        let w = im.naturalWidth || im.width
        let h = im.naturalHeight || im.height
        if (w >= h && w > maxDim)      { h = Math.round((h * maxDim) / w); w = maxDim }
        else if (h > w && h > maxDim)  { w = Math.round((w * maxDim) / h); h = maxDim }
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) { resolve(dataUrl); return }
        ctx.drawImage(im, 0, 0, w, h)
        try { resolve(canvas.toDataURL('image/jpeg', quality)) } catch { resolve(dataUrl) }
      }
      im.src = dataUrl
    }
    reader.readAsDataURL(file)
  })

/* Re-compress an existing data URL (e.g. images loaded from a saved draft). */
const compressDataUrl = (dataUrl: string, maxDim: number, quality = 0.72): Promise<string> =>
  new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image')) { resolve(dataUrl); return }
    const im = document.createElement('img')
    im.onerror = () => resolve(dataUrl)
    im.onload = () => {
      let w = im.naturalWidth || im.width
      let h = im.naturalHeight || im.height
      if (w >= h && w > maxDim)      { h = Math.round((h * maxDim) / w); w = maxDim }
      else if (h > w && h > maxDim)  { w = Math.round((w * maxDim) / h); h = maxDim }
      const canvas = document.createElement('canvas')
      canvas.width = w; canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) { resolve(dataUrl); return }
      ctx.drawImage(im, 0, 0, w, h)
      try { resolve(canvas.toDataURL('image/jpeg', quality)) } catch { resolve(dataUrl) }
    }
    im.src = dataUrl
  })


const emptyForm = {
  slug: '', firstNameFa: '', lastNameFa: '', firstNameEn: '', lastNameEn: '',
  province: '', city: '', disciplines: [] as string[], shortBio: '', fullBio: '',
  /* شهرهای دیگرِ تدریس (آذرِ ۱۴۰۵) — lib/coach/cities */
  extraCities: [] as CityRef[],
  /* برای فیلترهای فهرستِ مربیان (آذرِ ۱۴۰۵) */
  gender: '' as '' | 'male' | 'female', teachesWomen: false, studentLevels: [] as string[], coachingSince: '',
  /* «معتبر تا»ِ کارتِ مربیگری، `YYYY/MM` شمسی (lib/coach/credential) */
  credentialValidUntil: '',
  /* انواعِ دیگرِ کلاس و بسته‌ها (فازِ ۲-۱) — هنگامِ پرشدن پاک‌سازی می‌شوند، در ویرایش خام می‌مانند */
  offerings: [] as CoachOffering[], packages: [] as CoachPackage[],
  grades: [] as CoachGrade[], gallery: [] as CoachMedia[], videos: [] as CoachVideo[],
  /* نام آلبوم‌ها. ⚠️ بدون این، پرکردن فرم از نسخه‌ی محلی آلبوم‌های
     خالی را می‌انداخت و ذخیره‌ی بعدی پاکشان می‌کرد. */
  albums: [] as string[],
  phone: '', whatsapp: '', instagram: '', telegram: '',
  photo: '', coverImage: '', certificate: null as { name: string; url: string } | null,
}
type FormState = typeof emptyForm

/* small style helpers */
const card: React.CSSProperties = { background: '#fff', border: CBOR, borderRadius: 16, padding: '22px 24px', boxShadow: '0 2px 16px rgba(17,17,16,0.05)' }
const inp:  React.CSSProperties = { width: '100%', padding: '10px 13px', border: '1px solid rgba(17,17,16,0.14)', borderRadius: 10, fontSize: 14, fontFamily: 'inherit', background: '#fff', color: TEXT, outline: 'none' }
/* ── چرا فیلد ناقص حاشیه‌ی قرمز می‌گیرد ──
   تا امروز فقط یک متن ریز قرمز زیر فیلد می‌آمد و یک نوار بالای
   صفحه. کاربری که ته فرم بلند دکمه را می‌زند، نه نوار را می‌بیند
   و نه آن متن را — پیام می‌گوید «فیلدهای الزامی را کامل کنید» و
   او دنبال فیلدی می‌گردد که پیدا نمی‌شود.

   خود کادر باید قرمز شود؛ همان چیزی که چشم از دور می‌بیند. */

const inpErr: React.CSSProperties = {
  ...inp, borderColor: 'rgba(239,68,68,0.75)', background: 'rgba(239,68,68,0.035)',
}

const inpRO: React.CSSProperties = { ...inp, background: 'rgba(17,17,16,0.045)', color: 'rgba(17,17,16,0.60)', cursor: 'not-allowed' }
/* نام فارسی هر فیلد — پیام خطا باید بگوید کدام‌یک، نه «یکی از».
   کلیدها همان‌هایی‌اند که `validate` می‌سازد. */
const FIELD_LABELS: Record<string, string> = {
  firstNameFa: 'نام (فارسی)',
  lastNameFa: 'نام خانوادگی (فارسی)',
  firstNameEn: 'نام (انگلیسی)',
  lastNameEn: 'نام خانوادگی (انگلیسی)',
  province: 'استان',
  city: 'شهر',
  slug: 'نام کوتاه صفحه‌ی شما',
  disciplines: 'رشته‌های تخصصی',
  gender: 'جنسیت مربی',
  fullBio: 'معرفی کامل',
}

const lbl:  React.CSSProperties = { display: 'block', fontSize: 12.5, fontWeight: 700, color: TEXT_S, marginBottom: 6 }
/* راهنمای ریز زیر فیلد — بر خلاف placeholder با تایپ‌کردن ناپدید نمی‌شود */
const hint: React.CSSProperties = { fontSize: 11.5, color: TEXT_M, marginTop: 5, lineHeight: 1.7 }

/* ── برچسب فیلد لاتین ──
   خود ورودی `dir="ltr"` و چپ‌چین است ولی برچسبش مثل بقیه‌ی صفحه
   راست‌چین می‌ماند: «First name (English)» آن‌طرف کادر می‌افتد و چشم
   برای هر فیلد دو بار جهت عوض می‌کند. برچسب هم چپ می‌رود تا بالای
   شروع همان متنی بنشیند که توصیفش می‌کند. */
const lblLtr: React.CSSProperties = { ...lbl, textAlign: 'left', direction: 'ltr' }
const lqBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.34)', color: GOLD_D, borderRadius: 10, fontWeight: 700, fontSize: 14, padding: '11px 22px', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'none' }
const sectionTitle = (t: string, n: number) => (
  <h2 style={{ fontSize: 15, fontWeight: 800, color: TEXT, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 9 }}>
    <span style={{ width: 24, height: 24, borderRadius: 8, background: 'rgba(199,166,106,0.14)', color: GOLD_D, fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{n}</span>
    {t}
  </h2>
)

function CoachDashboardInner() {
  const { user, _hydrated } = useAuthStore()
  const [form, setForm]       = useState<FormState>(emptyForm)
  const [errors, setErrors]   = useState<Record<string, string>>({})
  /* پیام خطا وسط صفحه می‌آید، نه نواری بالای فرم بلند که
     کاربر ته صفحه هرگز نمی‌بیندش. */
  /* عنوان هم در حالت می‌نشیند: همین پنجره برای «فرم کامل نیست»،
     «آپلود نشد» و «ذخیره روی سرور انجام نشد» استفاده می‌شود و یک
     عنوان ثابت روی هر سه، دو تای آخر را دروغ می‌کرد. */
  const [alert, setAlert] = useState<{ title: string; lines: string[] } | null>(null)
  /* مبلغ و مدت جلسه ستون ردیف‌اند نه بخشی از فرم jsonb — پس حالت
     جدا دارند و کنار ذخیره فرستاده می‌شوند. */
  const [sessionPrice, setSessionPrice] = useState('')
  const [sessionMin, setSessionMin] = useState('60')
  /* شماره‌ی کارتِ مربیگری هم ستون است (`license_number`، خصوصی)، نه jsonb */
  const [cardNumber, setCardNumber] = useState('')
  /* نامکی که واقعا روی سرور ثبت شده. تا وقتی خالی است فیلد نشانی
     باز می‌ماند؛ نامک خودکار فرم نباید قفلش کند. */
  const [savedSlug, setSavedSlug] = useState<string | null>(null)
  /* خواندنِ نسخه‌ی سرور شکست خورد — فرم باز نمی‌شود، وگرنه کاربر
     روی داده‌ای کار می‌کند که نمی‌دانیم کاملِ کدام نسخه است. */
  const [loadErr, setLoadErr] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [warnOpen, setWarn]   = useState(false)
  const [submitted, setSubmitted] = useState(false)
  /* ── «ذخیره‌نشده» برای کارتِ کامل‌بودن ──
     پیوندِ رسانه‌ی آن کارت پنل را ترک می‌کند و پنل گاردِ ترک ندارد. مبنا همان
     فرمی است که پس از خواندنِ سرور یا ذخیره روی صفحه نشسته: `baseTick` در همان
     دسته‌ی `setForm` بالا می‌رود، پس مبنا همان شیءِ تازه است. مقایسه با مرجع است،
     نه محتوا — تایپ و پاک‌کردن هم «تغییر» حساب می‌شود؛ محافظه‌کارانه و بی‌هزینه
     (JSON کردنِ فرمِ عکس‌دار در هر کلید روی گوشیِ ضعیف گران است). */
  const [baseTick, setBaseTick] = useState(0)
  const [base, setBase] = useState<{ tick: number; form: FormState; price: string; min: string; card: string } | null>(null)
  if (baseTick > 0 && base?.tick !== baseTick) setBase({ tick: baseTick, form, price: sessionPrice, min: sessionMin, card: cardNumber })
  const dirty = !base || form !== base.form || sessionPrice !== base.price || sessionMin !== base.min || cardNumber !== base.card


  /* prefill from the logged-in user; load existing submission if any.
     مالکیت بر اساس user.id است، نه شماره‌ی موبایل اختیاری — وگرنه پروفایلی که با
     شماره‌ی خالی ذخیره شده بود دیگر پیدا نمی‌شد و فرم خالی باز می‌شد. رکورد قدیمی
     بی‌صاحب را همین کاربر تصاحب می‌کند تا داده‌اش برگردد. */
  useEffect(() => {
    if (!_hydrated) return
    /* گاردِ پاسخِ کهنه: خروجِ کاربر یا «تلاش دوباره» وسطِ بارگذاری
       نباید بگذارد پاسخِ درخواستِ قبلی وضعیتِ تازه را خراب کند. */
    let alive = true
    setLoadErr(false)
    let mine = findCoachByOwner(user)
    if (!mine && user) {
      const orphan = findUnclaimedCoach()
      if (orphan) { mine = { ...orphan, ownerId: user.id, ownerPhone: user.phone ?? orphan.ownerPhone }; saveCoachProfile(mine) }
    }
    if (mine) {
      setForm({
        slug: mine.slug, firstNameFa: user?.firstName || mine.firstNameFa, lastNameFa: user?.lastName || mine.lastNameFa,
        firstNameEn: mine.firstNameEn, lastNameEn: mine.lastNameEn, province: mine.province, city: mine.city,
        disciplines: mine.disciplines, shortBio: mine.shortBio, fullBio: mine.fullBio,
        grades: mine.grades, gallery: mine.gallery, videos: mine.videos, albums: mine.albums ?? [],
        phone: mine.phone, whatsapp: mine.whatsapp, instagram: mine.instagram, telegram: mine.telegram,
        photo: mine.photo, coverImage: mine.coverImage, certificate: mine.certificate,
        gender: mine.gender ?? '', teachesWomen: mine.teachesWomen === true,
        studentLevels: mine.studentLevels ?? [], coachingSince: mine.coachingSince ?? '',
        credentialValidUntil: mine.credentialValidUntil ?? '',
        offerings: cleanOfferings(mine.offerings), packages: cleanPackages(mine.packages),
        extraCities: cleanExtraCities(mine.extraCities, mine.city),
      })
    } else if (user) {
      setForm(f => ({ ...f, firstNameFa: user.firstName || '', lastNameFa: user.lastName || '', city: user.city || '', province: provinceOfCity(user.city || ''), phone: user.phone || '' }))
    }

    /* نسخه‌ی سرور مقدم است. اگر کاربر پروفایل محلی قدیمی داشت و روی
       سرور نبود، همان‌جا بالا فرستاده می‌شود تا داده‌ی موجود از دست نرود. */
    void (async () => {
      const res = await fetchMyProfileResult<Record<string, unknown>>('coach')
      /* خطا ⇒ نمی‌دانیم چیزی ثبت شده یا نه؛ نشانی قفل می‌ماند. */
      if (!alive) return
      if (res.state === 'error') { setLoadErr(true); return }
      const remote = res.state === 'found' ? res.profile : null
      if (!remote) {
        /* ⚠️ این‌جا قبلا پروفایلِ محلی **بی‌اجازه روی سرور ذخیره
           می‌شد** و بعد نشانیِ اختصاصی قفل می‌شد: کاربر پنل را
           باز می‌کرد، هنوز چیزی تایید نکرده بود، و نامکِ خودکار
           برایش ثبت و دائمی شده بود. تا وقتی خودش «ذخیره» را
           نزند چیزی روی سرور نمی‌رود. */
        setSavedSlug('')
        return
      }
      setSavedSlug(remote.slug)
      /* مبلغ و مدت جلسه از ستون ردیف می‌آیند، نه از jsonb */
      if (remote.sessionPrice !== undefined) setSessionPrice(String(remote.sessionPrice || ''))
      setCardNumber(remote.licenseNumber ?? '')
      if (remote.sessionMin !== undefined) setSessionMin(String(remote.sessionMin || 60))
      /* ── چرا نام حساب دوباره نوشته می‌شود ──
         داده‌ی سرور روی مقدارهای پیش‌پرشده می‌نشیند. پروفایلی که با
         نام خالی ذخیره شده، دقیقا همان بن‌بستی را برمی‌گرداند که این
         تغییر برای بستنش بود: فیلد قفل‌شده‌ی خالی اجباری. تا وقتی
         حساب نام دارد، همان مرجع است. */
      /* ── چرا داده‌ی سرور مستقیم spread نمی‌شود ──
         مسیر ذخیره فقط `typeof === object` را می‌سنجد، پس ردیفی با
         `fullBio: null` ممکن است. `validate` بلافاصله `.trim()` روی
         همان می‌زند و کل صفحه به error boundary می‌رود. فقط
         رشته‌ها و آرایه‌های واقعی پذیرفته می‌شوند؛ بقیه نادیده. */
      setForm(f => ({
        ...f,
        ...safeRemote(remote.data),
        /* safeRemote هر آرایه‌ای را می‌پذیرد؛ ویرایشگر شکلِ درست می‌خواهد */
        offerings: cleanOfferings(remote.data?.offerings), packages: cleanPackages(remote.data?.packages),
        extraCities: cleanExtraCities(remote.data?.extraCities, typeof remote.data?.city === 'string' ? remote.data.city : ''),
        ...(user?.firstName ? { firstNameFa: user.firstName } : {}),
        ...(user?.lastName ? { lastNameFa: user.lastName } : {}),
        slug: remote.slug,
      }))
      setBaseTick(t => t + 1)
    })()
    return () => { alive = false }
  }, [_hydrated, user?.id, reloadKey])


  /* قفل فقط وقتی که حساب واقعا نام دارد — وگرنه کاربر راهی برای
     پرکردن یک فیلد اجباری نمی‌داشت. */
  /* هر کدام جدا: حسابی که فقط نام دارد نباید اجازه‌ی بازنویسی همان
     نام را بدهد، ولی نام خانوادگی نداشته‌اش باید قابل تایپ باشد. */
  /* `trim` لازم است: نام فقط-فاصله قفل می‌کرد ولی از اعتبارسنجی
     رد نمی‌شد — همان بن‌بست فیلد اجباری غیرقابل تایپ. */
  const firstLocked = !!user?.firstName?.trim()
  const lastLocked = !!user?.lastName?.trim()
  /* ── چرا خطا همین‌جا پاک می‌شود ──
     `errors` فقط موقع ارسال ساخته می‌شد، پس کادر قرمز بعد از اصلاح
     فیلد قرمز می‌ماند تا ارسال بعدی — کاربر فکر می‌کرد هنوز ایراد
     دارد. */
/* فقط کلیدهایی که خود فرم دارد، و فقط با نوع درست. هرچه غیر این
   باشد نادیده گرفته می‌شود — مقدار پیش‌فرض فرم سر جایش می‌ماند. */
function safeRemote(raw: unknown): Partial<FormState> {
  if (!raw || typeof raw !== 'object') return {}
  const src = raw as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(src)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v
    else if (Array.isArray(v)) out[k] = v
    else if (v && typeof v === 'object') out[k] = v
    /* null و undefined عمدا رد می‌شوند */
  }
  return out as Partial<FormState>
}

  /* ── چرا جدا از `set` هم لازم است ──
     `ProvinceCitySelect` و `ProfileSlugField` و چیپ‌های رشته مستقیم
     `setForm` صدا می‌زنند، پس کادر قرمزشان تا ارسال بعدی می‌ماند.
     این تابع همان پاک‌سازی را جدا در دسترس می‌گذارد. */
  const clearErr = (...keys: string[]) =>
    setErrors(prev => {
      if (!keys.some(k => prev[k])) return prev
      const n = { ...prev }
      for (const k of keys) n[k] = ''
      return n
    })

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm(f => ({ ...f, [k]: v }))
    clearErr(k as string)
  }

  const curJYear = (() => { try { return parseInt(new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric' }).format(new Date()), 10) || 1405 } catch { return 1405 } })()
  const YEARS = Array.from({ length: 61 }, (_, i) => curJYear - i)

  const toggleDiscipline = (k: string) =>
    setForm(f => ({ ...f, disciplines: f.disciplines.includes(k) ? f.disciplines.filter(x => x !== k) : [...f.disciplines, k] }))

  const gradeSelected = (k: string) => form.grades.some(g => g.key === k)
  // grades are cumulative: selecting one auto-selects all lower grades; deselecting drops it + all higher
  const toggleGrade = (idx: number) =>
    setForm(f => {
      const g = GRADES[idx]!
      const isOn = f.grades.some(x => x.key === g.key)
      const yearOf = (k: string) => f.grades.find(x => x.key === k)?.year ?? ''
      if (isOn) {
        const keep = new Set(GRADES.slice(0, idx).map(x => x.key))
        return { ...f, grades: f.grades.filter(x => keep.has(x.key)) }
      }
      return { ...f, grades: GRADES.slice(0, idx + 1).map(x => ({ key: x.key, label: x.label, year: yearOf(x.key) })) }
    })
  const setGradeYear = (k: string, year: string) =>
    setForm(f => ({ ...f, grades: f.grades.map(g => (g.key === k ? { ...g, year } : g)) }))

  /* پیشنهاد نشانی حالا داخل خود `SiteAddressField` است */
  const slugTaken = () => {
    const p = getCoachProfiles()[form.slug]
    if (!p) return false
    const mine = (p.ownerId && p.ownerId === user?.id) || (p.ownerPhone && p.ownerPhone === user?.phone) || (!p.ownerId && !p.ownerPhone)
    return !mine
  }

  const addPhoto = async (file?: File) => { if (file) set('photo', await compressImage(file, 480, 0.82)) }
  const addCover = async (file?: File) => { if (file) set('coverImage', await compressImage(file, 1280, 0.72)) }
  /* ⚠️ گالری و ویدیو از این پنل برداشته شدند — مربی همان کار را در
     صفحه‌ی خودش با دکمه‌ی + در تب‌های تصاویر/ویدیو/آلبوم انجام
     می‌دهد. ولی `form.gallery`، `form.videos` و `form.albums` عمدا
     در حالت می‌مانند: `doSubmit` کلِ پروفایل را می‌نویسد، پس اگر
     این‌ها از فرم بیفتند هر ذخیره‌ی پنل رسانه‌ی موجود را پاک
     می‌کند. */

  const addCertificate = async (file?: File) => {
    if (!file) return
    /* PDFِ بزرگ همین‌جا گفته می‌شود، نه موقعِ ثبت (lib/profiles/doc-limit) */
    if (docTooBig(file)) {
      setAlert({ title: 'حجم فایل مدرک زیاد است', lines: [DOC_TOO_BIG] })
      return
    }
    const url = file.type.startsWith('image/') ? await compressImage(file, 1500, 0.8) : await fileToDataUrl(file)
    set('certificate', { name: file.name, url })
  }


  /* ── validation ── */
  const validate = (): boolean => {
    const e: Record<string, string> = {}
    if (!form.firstNameFa.trim()) e.firstNameFa = 'الزامی'
    if (!form.lastNameFa.trim())  e.lastNameFa  = 'الزامی'
    /* نام انگلیسی و «معرفی کامل» از آذرِ ۱۴۰۵ اختیاری‌اند (ثبت‌نامِ کوتاه‌تر):
       نام لاتین فقط نوشته‌ی تزئینیِ هدر است و معرفی را کارتِ «کامل بودن
       پروفایل» با بیشترین وزن یادآوری می‌کند. */
    if (!form.province.trim())    e.province    = 'الزامی'
    if (!form.city.trim())        e.city        = 'الزامی'
    /* نشانی اختیاری است؛ خالی ⟵ هنگام ذخیره خودکار ساخته می‌شود */
    if (form.slug.trim()) {
      if (!isValidSlug(form.slug)) e.slug = 'فقط حروف انگلیسی، عدد و خط تیره (۲ تا ۶۰ کاراکتر)'
      else if (slugTaken())         e.slug = 'این نشانی قبلا استفاده شده است'
    }
    if (form.disciplines.length === 0) e.disciplines = 'حداقل یک رشته را انتخاب کنید'
    /* جنسیت برای فیلترِ «مربی خانم/آقا» است؛ بی‌آن، مربی در آن فیلتر هرگز پیدا نمی‌شود */
    if (!form.gender) e.gender = 'الزامی'
    setErrors(e)
    const keys = Object.keys(e)
    if (keys.length) {
      /* ── چرا نام فیلدها در پیام می‌آید ──
         «فیلدهای الزامی را تکمیل کنید» به کاربر نمی‌گوید کدام‌یک، و او
         در فرمی با بیست فیلد دنبالش می‌گردد. حالا فهرست می‌آید، خود
         کادرها قرمز می‌شوند، و صفحه روی اولینشان می‌ایستد. */
      /* پیام خود فیلد هم می‌آید وقتی چیزی بیش از «الزامی» دارد —
         «این نشانی قبلا استفاده شده» را نباید به «آدرس اختصاصی»
         تقلیل داد. */
      setAlert({
        title: 'فرم کامل نیست',
        lines: keys.map(k => {
          const name = FIELD_LABELS[k] ?? k
          return e[k] && e[k] !== 'الزامی' ? `${name} — ${e[k]}` : name
        }),
      })
      requestAnimationFrame(() => {
        /* `city` مقصد خودش را ندارد و زیر همان بلوک استان است — بدون
           این، رایج‌ترین حالت ناقص (استان پر، شهر خالی) هیچ‌جا نمی‌رفت. */
        const el = document.querySelector<HTMLElement>(
          `[data-field="${keys[0]}"],[data-field-alt="${keys[0]}"]`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el?.focus?.()
      })
      return false
    }
    setAlert(null)
    return true
  }

  const doSubmit = async () => {
    setWarn(false)
    /* همان چیزی که واقعاً فرستاده می‌شود — دکمه حینِ ذخیره قفل نیست؛ ویرایشِ وسطِ
       فشرده‌سازی و آپلود نباید پس از موفقیت «ذخیره‌شده» حساب شود (مبنای `dirty`) */
    const sent = { form, price: sessionPrice, min: sessionMin, card: cardNumber }
    // re-compress every image (covers images loaded from an earlier draft, not just fresh uploads)
    const [photo, coverImage] = await Promise.all([
      compressDataUrl(form.photo, 480, 0.8),
      compressDataUrl(form.coverImage, 1200, 0.7),
    ])
    /* ── رسانه از سرور، نه از فرم ──
       ⚠️ فرم در لحظه‌ی باز شدنِ پنل پر می‌شود. اگر کاربر پنل را باز
       بگذارد و در تبِ دیگر از صفحه‌ی عمومیِ خودش عکس اضافه کند،
       نوشتنِ `form.gallery` آن عکس‌ها را بی‌صدا پاک می‌کند —
       `POST` کلِ `data` را جایگزین می‌کند و patch جزئی ندارد.
       اگر خواندن نشد، ذخیره **انجام نمی‌شود**. */
    const fresh = await fetchFreshMedia('coach')
    if (fresh.state === 'error') { setAlert(FRESH_MEDIA_FAIL); return }
    /* ⚠️ `none` یعنی هنوز ردیفی روی سرور نیست — پیش‌نویسی که فقط
       در localStorage است. آن‌جا باید *خودِ فرم* برود، وگرنه اولین
       ذخیره رسانه‌ی همان پیش‌نویس را پاک می‌کند. */
    const src = fresh.state === 'ok'
      ? { gallery: fresh.media.gallery as CoachMedia[], videos: fresh.media.videos as CoachVideo[], albums: fresh.media.albums }
      : { gallery: form.gallery, videos: form.videos, albums: form.albums }
    const gallery = await Promise.all(src.gallery.map(async g => ({ ...g, url: await compressDataUrl(g.url, 1000, 0.68) })))
    const videos  = await Promise.all(src.videos.map(async v => ({ ...v, thumbnail: await compressDataUrl(v.thumbnail, 700, 0.7) })))
    const certificate = form.certificate && form.certificate.url.startsWith('data:image')
      ? { ...form.certificate, url: await compressDataUrl(form.certificate.url, 1300, 0.75) }
      : form.certificate
    const profile: CoachProfile = {
      ...form, photo, coverImage, gallery, videos, certificate,
      albums: src.albums,
      slug: form.slug.trim().toLowerCase() || autoSlug('c'),
      status: 'pending',
      verified: false,
      freeCoach: !form.certificate,
      submittedAt: new Date().toISOString(),
      ownerId: user?.id || '',
      ownerPhone: user?.phone || '',
    }
    /* منبع حقیقت سرور است؛ localStorage فقط کش همین مرورگر می‌ماند.
       تا پیش از این فقط localStorage نوشته می‌شد، یعنی پروفایل هیچ‌وقت
       به دیتابیس نمی‌رسید و پنل ادمین آن را نمی‌دید. */
    if (savedSlug === null) { setAlert({ title: 'یک لحظه', lines: ['نشانی اختصاصی هنوز خوانده نشده — چند لحظه صبر کنید یا صفحه را تازه کنید'] }); return }
    const res = await saveProfileRemote('coach', profile.slug, profile as unknown as Record<string, unknown>,
      { number: cardNumber.trim(), url: profile.certificate?.url ?? '' },
      { price: Number(sessionPrice) || 0, minutes: Number(sessionMin) || 60 })
    /* صفحه‌ی همین مربی را مدیر پیش‌تر ساخته ⟵ به همان صفحه برای «درخواست مالکیت» */
    if (!res.ok && res.claimHref) { window.location.assign(`${res.claimHref}#claim`); return }
    if (!res.ok) {
      setAlert({ title: 'ذخیره نشد', lines: [res.message ?? 'ذخیره روی سرور انجام نشد'] })
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    /* از این لحظه نشانی منتشر شده و قفل می‌شود: هر تغییر بعدی
       لینک‌های منتشرشده و ارجاع‌های ذخیره‌شده را می‌شکند. */
    if (res.profile?.slug) setSavedSlug(res.profile.slug)

    /* عکس‌ها روی سرور به نشانی Storage تبدیل شده‌اند */
    const saved = (res.profile?.data as typeof profile | undefined) ?? profile
    try {
      saveCoachProfile({ ...profile, ...saved })
    } catch {
      /* کش مرورگر پر است — مهم نیست، داده روی سرور ذخیره شده */
    }
    setSubmitted(true)
    /* tick همان می‌ماند تا بررسیِ حینِ رندر این مبنا را با فرمِ فعلی بازنویسی نکند */
    setBase(b => ({ tick: b?.tick ?? baseTick, ...sent }))
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const onSubmit = () => {
    /* ماه یا سالِ تنها ذخیره نمی‌شود (سرور هم شکلِ ناقص را می‌اندازد) — بی‌صدا گم نشود */
    if (form.credentialValidUntil && !parseValidUntil(form.credentialValidUntil)) {
      setAlert({ title: 'تاریخ اعتبار کارت ناقص است', lines: ['ماه و سال پایان اعتبار کارت را هر دو انتخاب کنید، یا «پاک کردن تاریخ» را بزنید'] })
      return
    }
    /* پاک‌سازِ سرور ردیفِ نامعتبر را بی‌صدا می‌اندازد — پیش از ذخیره گفته شود */
    const offerIssues = offeringsProblems(form.offerings, form.packages)
    if (offerIssues.length) {
      setAlert({ title: 'انواع کلاس یا بسته‌ها کامل نیست', lines: offerIssues })
      document.getElementById('coach-classes')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (!validate()) { window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    if (!form.certificate) { setWarn(true); return }  // no certificate → warn first
    void doSubmit()
  }

  /* ── success screen ── */
  if (submitted) {
    return (
      <div style={{ direction: 'rtl', fontFamily: "'Vazirmatn',Tahoma,sans-serif", background: BG, minHeight: '100vh', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...card, maxWidth: 460, textAlign: 'center', padding: '36px 30px' }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(5,118,66,0.10)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' }}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#057642" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 800, marginBottom: 10 }}>اطلاعات شما ثبت شد</h1>
          <p style={{ fontSize: 13.5, color: TEXT_S, lineHeight: 1.9, marginBottom: 8 }}>
            پروفایل شما منتشر شد و از همین حالا در فهرست مربیان دیده می‌شود
          </p>
          <p style={{ fontSize: 12.5, color: TEXT_M, lineHeight: 1.9, marginBottom: 22 }}>
            {form.certificate
              ? 'تیک آبی پس از بررسی مدرک مربیگری شما توسط ادمین اضافه می‌شود'
              : 'چون مدرکی آپلود نکرده‌اید، به‌عنوان «مربی آزاد» (بدون تیک آبی) نمایش داده می‌شوید'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href={`/coaches/${form.slug}`} style={lqBtn}>مشاهده پروفایل</Link>
            <button onClick={() => setSubmitted(false)} style={{ ...lqBtn, background: 'transparent', border: '1px solid rgba(17,17,16,0.14)', color: TEXT_S }}>ویرایش اطلاعات</button>
          </div>
          <div style={{ marginTop: 16, fontSize: 12, color: TEXT_M, direction: 'ltr' }}>www.billiardhub.net/coaches/{form.slug}</div>
        </div>
      </div>
    )
  }

  const err = (k: string) => errors[k] ? <span style={{ display: 'block', color: '#ef4444', fontSize: 11.5, marginTop: 4 }}>{errors[k]}</span> : null
  const star = <span style={{ color: '#ef4444' }}> *</span>

  /* ── چرا فرم پیش از رسیدنِ نسخه‌ی سرور باز نمی‌شود ──
     ⚠️ افکتِ بالا وقتی پاسخِ سرور رسید `setForm` می‌زند و کلیدهایی را
     که سرور فرستاده بازنویسی می‌کند — از جمله چیزی که کاربر در همان
     چند ثانیه تایپ کرده. روی شبکه‌ی کند این یعنی متنِ نوشته‌شده
     بی‌صدا برمی‌گردد به نسخه‌ی سرور، و ذخیره‌ی بعدی همان را می‌فرستد.
     تا وقتی پایه‌ی داده نرسیده، چیزی برای ویرایش وجود ندارد.
     (همان باگی که در پنلِ تولیدکننده «دو محصول ثبت کردم، یکی ماند»
     دیده شد.) */
  if (savedSlug === null && !loadErr) return <ProfileLoadSpinner bg={BG} />
  if (loadErr) return <ProfileLoadError bg={BG} onRetry={() => setReloadKey(k => k + 1)} />

  return (
    <div style={{ direction: 'rtl', fontFamily: "'Vazirmatn',Tahoma,sans-serif", background: BG, minHeight: '100vh', color: TEXT }}>
      <div style={{ maxWidth: 860, margin: '0 auto', padding: '28px clamp(16px,4vw,32px) 80px' }}>

        {/* Header */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.30)', color: GOLD_D, fontSize: 11, fontWeight: 800, borderRadius: 20, padding: '4px 12px', letterSpacing: '0.08em', marginBottom: 10 }}>
            COACH DASHBOARD
          </div>
          <h1 style={{ fontSize: 'clamp(22px,3vw,28px)', fontWeight: 900, letterSpacing: '-0.02em' }}>داشبورد مربی</h1>
          <p style={{ fontSize: 13.5, color: TEXT_S, marginTop: 6 }}>اطلاعات زیر را تکمیل کنید تا صفحه‌ی پروفایل مربی شما ساخته شود</p>
        </div>


        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* وضعیت تأیید — هویت، مدارک و ایمیل */}
          <VerificationBadges />

          {/* ── باکس استوری این‌جا نیست ──
              استوری بلافاصله منتشر می‌شود و ربطی به ثبت پروفایل ندارد؛
              وسط فرم ثبت فقط حواس را پرت می‌کرد و کاربر فکر می‌کرد
              بخشی از تکمیل پروفایل است. جایش پنل خود کاربر است، نه
              فرم ثبت. */}

          {/* دعوت‌ها و جلسه‌ها بالای فرم‌اند: تصمیم‌اند، نه ویرایش */}
          <ClubInvites />
          {/* درخواست‌های تازه (بی‌زمان، آذرِ ۱۴۰۵)؛ صندوقِ قدیمی فقط جلسه‌های
              زمان‌دارِ پیش از آن را نشان می‌دهد و بی‌جلسه چیزی رندر نمی‌کند */}
          <CoachRequestInbox />
          <SessionInbox />
          {/* یادآوریِ تمدیدِ کارتِ مربیگری — فقط وقتی تا ماهِ بعد تمام می‌شود یا تمام شده */}
          <CoachCardReminder validUntil={form.credentialValidUntil} />
          {/* آمار و کیتِ اشتراک‌گذاری (آذرِ ۱۴۰۵) — فقط وقتی پروفایل روی سرور ثبت شده */}
          <CoachStatsCard />
          {savedSlug && (
            <CoachShareKit slug={savedSlug} card={{
              name: `${form.firstNameFa} ${form.lastNameFa}`.trim(),
              photo: form.photo,
              disciplines: form.disciplines.map(disciplineLabel),
              grade: badgeFromGrades(form.grades)?.label ?? '',
              city: cardCitiesLabel(allCities(form.city, form.extraCities)),
              since: coachingSinceYear(form),
              priceText: Number(sessionPrice) > 0 ? `هر جلسه ${priceShort(Number(sessionPrice))}` : 'هزینه: توافقی',
            }} />
          )}
          {/* کامل بودن پروفایل (فازِ ۲-۸) — زنده با همین فرم؛ پیوندهایش به بخش‌های پایین (`#coach-…`) */}
          <CoachCompletenessCard profile={form} slug={savedSlug || null} dirty={dirty} />

          {/* 1 — Basic info */}
          <div style={card}>
            {sectionTitle('اطلاعات پایه', 1)}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14 }}>
              {/* ── چرا این دو فیلد گاهی قفل نیستند ──
                  نام از حساب کاربری می‌آمد، قفل بود و ستاره هم نداشت —
                  ولی `validate` اجباری‌اش می‌دانست. حسابی که نام فارسی
                  نداشت، فرمی می‌ساخت که **هرگز ثبت نمی‌شد**: کاربر همه‌ی
                  فیلدهای ستاره‌دار را پر می‌کرد، پیام «فیلدهای الزامی را
                  کامل کنید» می‌گرفت، و فیلد مقصر نه ستاره داشت نه قابل
                  تایپ بود.

                  حالا قفل فقط وقتی است که واقعا مقداری از حساب آمده. */}
              <div><label style={lbl}>نام{firstLocked ? null : star}</label><input
                style={firstLocked ? inpRO : (errors.firstNameFa ? inpErr : inp)}
                value={form.firstNameFa} onChange={e => set('firstNameFa', e.target.value)}
                disabled={firstLocked} placeholder={firstLocked ? '—' : 'مثال: احمد'}
                data-field="firstNameFa" />{err('firstNameFa')}</div>
              <div><label style={lbl}>نام خانوادگی{lastLocked ? null : star}</label><input
                style={lastLocked ? inpRO : (errors.lastNameFa ? inpErr : inp)}
                value={form.lastNameFa} onChange={e => set('lastNameFa', e.target.value)}
                disabled={lastLocked} placeholder={lastLocked ? '—' : 'مثال: رضایی'}
                data-field="lastNameFa" />{err('lastNameFa')}</div>
              <div style={{ gridColumn: '1 / -1', fontSize: 11.5, color: TEXT_M, marginTop: -6 }}>
                {firstLocked && lastLocked
                  ? 'نام و نام خانوادگی از اطلاعات حساب کاربری شما گرفته شده و قابل تغییر نیست'
                  : 'حساب شما نام ثبت‌شده ندارد؛ همین‌جا وارد کنید'}
              </div>
              <div><label style={lblLtr}>Last name (English)</label><input data-field="lastNameEn" style={{ ...(errors.lastNameEn ? inpErr : inp), direction: 'ltr', textAlign: 'left' }} value={form.lastNameEn} onChange={e => set('lastNameEn', e.target.value)} />{err('lastNameEn')}</div>
              <div><label style={lblLtr}>First name (English)</label><input data-field="firstNameEn" style={{ ...(errors.firstNameEn ? inpErr : inp), direction: 'ltr', textAlign: 'left' }} value={form.firstNameEn} onChange={e => set('firstNameEn', e.target.value)} />{err('firstNameEn')}</div>
                            {/* نشانی اختصاصی سایت — همان چیزی که پنل باشگاه از اول داشت */}
              <div style={{ gridColumn: '1 / -1' }}>
                <div data-field="slug"> {/* نشانی اختصاصی */}
                <ProfileSlugField
                  kind="coach" value={form.slug} savedSlug={savedSlug}
                  onChange={v => { setForm(f => ({ ...f, slug: v })); clearErr('slug') }}
                  suggestFrom={`${form.firstNameEn || form.firstNameFa} ${form.lastNameEn || form.lastNameFa}`}
                />
                </div>
              </div>
<div style={{ gridColumn: '1 / -1' }}>
                <div data-field="province" data-field-alt="city"> {/* استان و شهر */}
                <ProvinceCitySelect
                  value={{ province: form.province, city: form.city }}
                  onChange={v => { setForm(f => ({ ...f, province: v.province, city: v.city })); clearErr('province', 'city') }}
                  required cityError={errors.city} provinceError={errors.province}
                />
                </div>
              </div>
              {/* شهرهای دیگرِ محلِ تدریس — هر تعداد (آذرِ ۱۴۰۵، خواستِ مالک) */}
              <div style={{ gridColumn: '1 / -1' }}>
                <CoachCitiesEditor primaryCity={form.city}
                  value={form.extraCities.filter(c => c.city !== form.city)}
                  onChange={v => set('extraCities', v)} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                {/* عضویت (club_members) — یک باشگاه برای هر حساب، برای شمارِ اعضا. با
                    «باشگاه‌های محل تدریس» (دعوتِ باشگاه، کارتِ بالای صفحه) فرق دارد و
                    برچسبش همین را می‌گوید تا مربی دو مفهوم را با هم اشتباه نگیرد (آذرِ ۱۴۰۵). */}
                <ClubPicker label="باشگاهی که عضو آن هستید"
                  hint="فقط در شمار اعضای باشگاه حساب می‌شود؛ باشگاه‌های محل تدریس از کارت «باشگاه‌های محل تدریس» بالای همین صفحه می‌آیند" />
              </div>
            </div>

            <div data-field="disciplines" style={{ marginTop: 16 }}>
              <label style={lbl}>رشته‌های تخصصی (می‌توانید چند مورد انتخاب کنید){star}</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {DISCIPLINES.map(d => {
                  const on = form.disciplines.includes(d.key)
                  return (
                    <button key={d.key} type="button" onClick={() => toggleDiscipline(d.key)} style={{
                      padding: '8px 16px', borderRadius: 20, cursor: 'pointer', fontSize: 13, fontWeight: on ? 800 : 600, fontFamily: 'inherit',
                      border: on ? '1px solid rgba(199,166,106,0.45)' : '1px solid rgba(17,17,16,0.12)',
                      background: on ? 'rgba(199,166,106,0.14)' : '#fff', color: on ? GOLD_D : TEXT_S,
                    }}>{d.label}</button>
                  )
                })}
              </div>
              {err('disciplines')}
            </div>

            {/* جنسیت — برای فیلترِ «مربی خانم/آقا» در فهرستِ مربیان (آذرِ ۱۴۰۵) */}
            <div className="mt-4">
              <PillChoice legend="جنسیت مربی" required field="gender" options={COACH_GENDERS}
                value={form.gender ? [form.gender] : []}
                onChange={v => set('gender', (v[0] ?? '') as FormState['gender'])}
                error={errors.gender} />
            </div>

            <div id="coach-photos" className="scroll-mt-24" style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 16 }}>
              <div>
                <label style={lbl}>عکس پروفایل</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 60, height: 60, borderRadius: '50%', overflow: 'hidden', background: 'rgba(17,17,16,0.05)', flexShrink: 0, border: CBOR }}>
                    {form.photo && <img loading="lazy" decoding="async" src={form.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                    <label style={{ ...lqBtn, background: 'transparent', border: '1px solid rgba(17,17,16,0.14)', color: TEXT_S, fontSize: 13, padding: '9px 16px' }}>
                      {form.photo ? 'تغییر عکس' : 'انتخاب عکس'}
                      <input type="file" accept="image/*" hidden onChange={e => addPhoto(e.target.files?.[0])} />
                    </label>
                    {form.photo && <button type="button" onClick={() => set('photo', '')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b91c1c', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', padding: 0 }}>حذف عکس</button>}
                  </div>
                </div>
              </div>
              <div>
                <label style={lbl}>عکس بکگراند (کاور پروفایل)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 100, height: 60, borderRadius: 10, overflow: 'hidden', background: 'rgba(17,17,16,0.05)', flexShrink: 0, border: CBOR }}>
                    {form.coverImage && <img loading="lazy" decoding="async" src={form.coverImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                    <label style={{ ...lqBtn, background: 'transparent', border: '1px solid rgba(17,17,16,0.14)', color: TEXT_S, fontSize: 13, padding: '9px 16px' }}>
                      {form.coverImage ? 'تغییر عکس' : 'انتخاب عکس'}
                      <input type="file" accept="image/*" hidden onChange={e => addCover(e.target.files?.[0])} />
                    </label>
                    {form.coverImage && <button type="button" onClick={() => set('coverImage', '')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b91c1c', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', padding: 0 }}>حذف عکس</button>}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2 — About */}
          <div id="coach-about" className="scroll-mt-24" style={card}>
            {sectionTitle('معرفی', 2)}
            <div style={{ marginBottom: 14 }}>
              <label style={lbl}>بیو کوتاه (یک خط، برای کارت مربیان)</label>
              <input style={inp} value={form.shortBio} onChange={e => set('shortBio', e.target.value)} placeholder="مربی ملی‌پوش با ۱۵ سال سابقه" />
            </div>
            <div>
              <label style={lbl}>معرفی کامل (اختیاری؛ بعداً هم می‌توانید بنویسید)</label>
              <textarea data-field="fullBio" style={{ ...(errors.fullBio ? inpErr : inp), minHeight: 120, resize: 'vertical', lineHeight: 1.9 }} value={form.fullBio} onChange={e => set('fullBio', e.target.value)} placeholder="درباره‌ی سوابق، روش تدریس و تخصص خود بنویسید..." />
              {err('fullBio')}
            </div>
          </div>

          {/* درجه و سالِ شروع با هم — هدفِ «درجه مربیگری یا سال شروع» در کارتِ کامل‌بودن؛
              مربیِ آزاد فقط سالِ شروع دارد و نباید زیرِ فهرستِ درجه‌ها دنبالش بگردد */}
          <div id="coach-grades" className="scroll-mt-24 flex flex-col gap-4">
            {/* 3 — Coaching grades */}
            <div style={card}>
              {sectionTitle('درجه مربیگری', 3)}
              <div style={{ background: 'rgba(199,166,106,0.08)', border: '1px solid rgba(199,166,106,0.22)', borderRadius: 10, padding: '10px 14px', fontSize: 12.5, color: GOLD_D, lineHeight: 1.8, marginBottom: 14 }}>
                مدارکی که دریافت کرده‌اید را به‌ترتیب انتخاب کنید و سال دریافت هر کدام را وارد نمایید
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {GRADES.map((g, idx) => {
                  const on = gradeSelected(g.key)
                  const yr = form.grades.find(x => x.key === g.key)?.year ?? ''
                  return (
                    /* ── سال زیر نام درجه می‌نشیند، نه کنارش ──
                       قبلا هر دو در یک ردیف افقی بودند: نام درجه با
                       `flex:1` و دراپ‌داون سال با عرض ثابت ۱۵۰. روی
                       عرض موبایل چیزی حدود نصف ردیف را همان دراپ‌داون
                       می‌گرفت و فهرست درجه‌ها این شکلی خوانده می‌شد:
                       «توجیهی — سال دریافت». یعنی فیلد سال وسط فهرست
                       درجه‌ها می‌افتاد.

                       حالا ردیف بالا فقط انتخاب درجه است و سال، وقتی
                       درجه‌ای تیک خورد، زیرش با برچسب خودش باز می‌شود. */
                    <div key={g.key} style={{ padding: '9px 12px', borderRadius: 10, border: on ? '1px solid rgba(199,166,106,0.40)' : '1px solid rgba(17,17,16,0.10)', background: on ? 'rgba(199,166,106,0.07)' : '#fff' }}>
                      <button type="button" onClick={() => toggleGrade(idx)} style={{ display: 'flex', alignItems: 'center', gap: 9, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', width: '100%', textAlign: 'start', padding: 0 }}>
                        <span style={{ width: 19, height: 19, borderRadius: 6, flexShrink: 0, border: on ? 'none' : '1.5px solid rgba(17,17,16,0.22)', background: on ? GOLD : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>}
                        </span>
                        <span dir="auto" className={g.label.startsWith('WPBSA') ? 'bh-latin' : undefined} style={{ fontSize: 13.5, fontWeight: on ? 700 : 500, color: on ? TEXT : TEXT_S, unicodeBidi: 'isolate' }}>{g.label}</span>
                      </button>
                      {on && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, paddingInlineStart: 28 }}>
                          <span style={{ fontSize: 12, color: TEXT_S, flexShrink: 0 }}>سال دریافت</span>
                          <div style={{ maxWidth: 130, flex: 1 }}>
                          <Select
                              compact value={yr} ariaLabel={`سال دریافت ${g.label}`} placeholder="انتخاب"
                            options={YEARS.map(y => ({ value: String(y), label: faNum(y) }))}
                            onChange={v => setGradeYear(g.key, v)} />
                        </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* سالِ شروعِ مربیگری — «مربیگری از سالِ …» روی کارتِ فهرست. خالی ⟵ قدیمی‌ترین
                سالِ درجه‌ها (lib/coach/meta.coachingSinceYear)؛ مربیِ آزادِ بی‌درجه فقط از این راه
                سال می‌گیرد. */}
            <div style={card}>
              <p style={lbl}>سال شروع مربیگری</p>
              <div className="max-w-48">
                <Select value={form.coachingSince} ariaLabel="سال شروع مربیگری" placeholder="انتخاب سال"
                  options={[{ value: '', label: 'ثبت نشود' }, ...YEARS.map(y => ({ value: String(y), label: faNum(y) }))]}
                  onChange={v => set('coachingSince', v)} />
              </div>
              <p style={hint}>روی کارت شما در فهرست مربیان نوشته می‌شود «مربیگری از سال …»؛ اگر خالی بماند، سال قدیمی‌ترین مدرک شما نمایش داده می‌شود</p>
            </div>
          </div>

          {/* کلاس‌ها و شاگردها — مبلغ و مدت، سطح‌ها و آموزش به بانوان. مبلغ را مربی
              خودش می‌گذارد؛ خالی یعنی «توافقی». پرداخت مستقیم بینِ مربی و شاگرد است
              (تصمیمِ مالک: نه درگاه، نه کمیسیون). */}
          <div id="coach-classes" className="scroll-mt-24" style={card}>
            {sectionTitle('کلاس‌ها و شاگردها', 4)}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14 }}>
              <div>
                <label style={lbl}>مبلغ هر جلسه (تومان)</label>
                <FaNumberInput value={sessionPrice} onChange={setSessionPrice} grouped maxLength={9}
                  dir="ltr" placeholder="0" style={inp} ariaLabel="مبلغ هر جلسه (تومان)" />
              </div>
              <div>
                <label style={lbl}>مدت جلسه (دقیقه)</label>
                <FaNumberInput value={sessionMin} onChange={setSessionMin} maxLength={3}
                  dir="ltr" placeholder="60" style={inp} ariaLabel="مدت جلسه (دقیقه)" />
              </div>
            </div>
            <p style={{ fontSize: 12, color: TEXT_S, lineHeight: 1.9, margin: '10px 0 0' }}>
              اگر مبلغ را وارد کنید روی پروفایل و کارت شما نمایش داده می‌شود؛ خالی بگذارید تا «توافقی» نوشته شود.
              پرداخت مستقیم بین شما و شاگرد است
            </p>

            <div className="mt-6 flex flex-col gap-6">
              <CoachOfferingsEditor value={form.offerings} onChange={v => set('offerings', v)} />
              <CoachPackagesEditor value={form.packages} onChange={v => set('packages', v)} singlePrice={Number(sessionPrice) || 0} />
            </div>

            <div className="mt-6 flex flex-col gap-4">
              <PillChoice legend="سطح شاگردانی که می‌پذیرید" hint="چند انتخابی" multiple
                options={REQUEST_LEVELS} value={form.studentLevels} onChange={v => set('studentLevels', v)} />
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
                <input type="checkbox" checked={form.teachesWomen} onChange={e => set('teachesWomen', e.target.checked)}
                  className="h-5 w-5 shrink-0 cursor-pointer accent-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep" />
                به بانوان هم آموزش می‌دهم
              </label>
            </div>
          </div>

          {/* 5 — Contact */}
          <div style={card}>
            {sectionTitle('راه‌های ارتباطی', 5)}
            <p style={{ fontSize: 12.5, color: TEXT_M, marginBottom: 14 }}>هر کدام را که پر کنید، آیکونش در بخش «راه‌های ارتباطی» پروفایل نمایش داده می‌شود</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14 }}>
              {/* ── چرا این دو راهنما ──
                  دو فیلد دو قالب متفاوت می‌خواهند و از روی برچسبشان
                  معلوم نیست: تماس با صفر اول، واتساپ با کد کشور و
                  بدون صفر. تنها نشانه، `placeholder` بود که با اولین
                  کاراکتر تایپ‌شده ناپدید می‌شود. */}
              <div>
                <label style={lbl}>شماره تماس</label>
                <input style={{ ...inp, direction: 'ltr', textAlign: 'left' }} inputMode="tel" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="09121234567" />
                <div style={hint}>با صفر اول و بدون فاصله — <span className="bh-latin" dir="ltr">09121234567</span></div>
              </div>
              <div>
                <label style={lbl}>واتساپ</label>
                <input style={{ ...inp, direction: 'ltr', textAlign: 'left' }} inputMode="tel" value={form.whatsapp} onChange={e => set('whatsapp', e.target.value)} placeholder="989121234567" />
                <div style={hint}>با کد کشور و بدون صفر و بدون + — <span className="bh-latin" dir="ltr">989121234567</span></div>
              </div>
              <div><label style={lbl}>اینستاگرام</label><input style={{ ...inp, direction: 'ltr', textAlign: 'left' }} value={form.instagram} onChange={e => set('instagram', e.target.value)} placeholder="coach.username" /></div>
              <div><label style={lbl}>تلگرام</label><input style={{ ...inp, direction: 'ltr', textAlign: 'left' }} value={form.telegram} onChange={e => set('telegram', e.target.value)} placeholder="coach_username" /></div>
            </div>
          </div>

          {/* 6 — Certificate (last) */}
          <div style={card}>
            {sectionTitle('آپلود آخرین مدرک مربیگری', 6)}
            <VerificationPrompt role="coach" done={!!form.certificate} style={{ marginBottom: 14 }} />
            {form.certificate && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid rgba(5,118,66,0.25)', background: 'rgba(5,118,66,0.06)', borderRadius: 10, padding: '11px 14px', marginBottom: 10 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#057642" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                <span style={{ flex: 1, fontSize: 13, color: TEXT, direction: 'ltr', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{form.certificate.name}</span>
                <button type="button" onClick={() => set('certificate', null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: TEXT_M, fontSize: 12, fontWeight: 700, fontFamily: 'inherit' }}>حذف</button>
              </div>
            )}
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, border: '1.5px dashed rgba(199,166,106,0.45)', borderRadius: 12, padding: '20px', cursor: 'pointer', color: GOLD_D, fontWeight: 700, fontSize: 13.5 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
              {form.certificate ? 'آپلود مدرک جدید (جایگزین مدرک قبلی)' : 'انتخاب فایل مدرک (تصویر یا PDF)'}
              <input type="file" accept="image/*,.pdf" hidden onChange={e => addCertificate(e.target.files?.[0])} />
            </label>
            <CoachCardFields number={cardNumber} onNumber={setCardNumber}
              validUntil={form.credentialValidUntil} onValidUntil={v => set('credentialValidUntil', v)} />
          </div>

          {/* Submit */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 4 }}>
            <button type="button" onClick={onSubmit} style={{ ...lqBtn, padding: '13px 34px', fontSize: 15 }}>ثبت اطلاعات</button>
          </div>
        </div>
      </div>

      {/* No-certificate warning */}
      {warnOpen && (
        <div onClick={() => setWarn(false)} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.40)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, direction: 'rtl' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 20, padding: '28px 26px', width: 'min(440px,92vw)', boxShadow: '0 28px 70px rgba(0,0,0,0.20)', fontFamily: "'Vazirmatn',Tahoma,sans-serif" }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(245,158,11,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2.2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
            </div>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 10 }}>مدرک مربیگری آپلود نشده است</h3>
            <p style={{ fontSize: 13.5, color: TEXT_S, lineHeight: 2 }}>در صورت آپلود نکردن مدرک مربیگری پروفایل شما تیک آبی تایید دریافت نخواهد کرد و عنوان «مربی آزاد» را خواهید داشت</p>
            <div style={{ display: 'flex', gap: 10, marginTop: 22, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button onClick={() => setWarn(false)} style={{ ...lqBtn, background: 'transparent', border: '1px solid rgba(17,17,16,0.14)', color: TEXT_S }}>انصراف و آپلود مدرک</button>
              <button onClick={() => void doSubmit()} style={lqBtn}>ثبت به‌عنوان مربی آزاد</button>
            </div>
          </div>
        </div>
      )}
      {/* پنجره‌ی خطا وسط صفحه — همان کامپوننتی که فرم آگهی هم دارد */}
      <AlertDialog
        open={!!alert}
        title={alert?.title ?? ''}
        lines={alert?.lines ?? []}
        onClose={() => setAlert(null)}
      />
    </div>
  )
}

/* ── چرا گارد ──
   بدون آن، کاربر واردنشده کل فرم را پر می‌کرد و بعد آپلود و ذخیره
   با ۴۰۱ برمی‌گشت — و پیام «ویدیو بالا نرفت» او را دنبال فایل و
   اینترنت می‌فرستاد، نه دکمه‌ی ورود. پنل داور از اول این را داشت. */
export default function CoachDashboardPage() {
  return (
    <AuthGuard>
      <CoachDashboardInner />
    </AuthGuard>
  )
}
