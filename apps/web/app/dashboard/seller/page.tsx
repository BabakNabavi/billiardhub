'use client'
/* ─────────────────────────────────────────────────────────────
   پنل صاحب فروشگاه — /dashboard/seller
   دسترسی: هرکس نقش «فروشنده» (seller) را گرفته باشد.
   هر فیلد اینجا مستقیما به یک چیز دیدنی در /sellers/<slug> وصل است.
   ───────────────────────────────────────────────────────────── */
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '../../../store/auth.store'
import { apiFetch } from '../../../lib/http'
import StoryManager from '../../../components/seller/StoryManager'
import {
  type SellerProfile,
  emptySellerProfile, findSellerByOwner, findUnclaimedSeller, newSellerSlug, saveSellerProfile, compressImage,
} from '../../../lib/seller-store'
import { ProfileLoadSpinner, ProfileLoadError } from '../../../components/profile/ProfileLoadGate'
import { fetchMyProfileResult, saveProfileRemote } from '../../../lib/profiles/client'
import ProvinceCitySelect from '../../../components/ProvinceCitySelect'
import ClubPicker from '../../../components/ClubPicker'
import ProfileSlugField from '../../../components/ProfileSlugField'
import type { SlugStatus } from '../../../components/SiteAddressField'
import VerificationPrompt from '../../../components/VerificationPrompt'
import VerificationBadges from '../../../components/VerificationBadges'
import { BizCompletenessCard } from '../../../components/business/BizCompletenessCard'
import { sellerCompleteness } from '../../../lib/business/completeness'
import { docTooBig, DOC_TOO_BIG } from '../../../lib/profiles/doc-limit'

const toFa = (v: string | number) => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d] ?? d)
const faToEn = (v: string) =>
  v.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
   .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))

/* برای جواز کسب PDF (تصویر با canvas فشرده می‌شود، PDF مستقیم base64) */
const readAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(new Error('read failed'))
    r.onload = () => resolve(String(r.result))
    r.readAsDataURL(file)
  })

/* ── توکن‌های ظاهری، هم‌راستا با بقیه‌ی داشبوردها ── */
const CARD  = 'rounded-2xl border border-[#E7E2D6] bg-white p-5 sm:p-6'
const LABEL = 'mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]'
const HINT  = 'mt-1 text-[11.5px] text-[#6F6A5C]'
const INPUT = 'w-full rounded-[10px] border border-[#E7E2D6] bg-[#FAFAF7] px-3.5 py-2.5 text-[13.5px] text-[#1C1B17] placeholder:text-[#A69F8E] focus:border-[#14532D] focus:outline-none'
const LQ_BTN = 'inline-flex items-center justify-center gap-2 rounded-[10px] border border-[rgba(10,102,194,0.34)] bg-[rgba(10,102,194,0.12)] px-4 py-2.5 text-[13px] font-semibold text-[#0A66C2] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0'

const Icon = {
  upload: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5-5 5 5"/><path d="M12 5v12"/></svg>,
  trash:  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>,
  store:  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/></svg>,
  plus:   <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>,
  back:   <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>,
  doc:    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h6"/></svg>,
  check:  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
}

/* اسلاگ فروشگاه = همان id در آدرس. فعلا تک‌فروشگاهی نمونه؛ بعدا از سرور می‌آید. */
const DEFAULT_SLUG = '1'

export default function SellerDashboard() {
  const router = useRouter()
  const { user, _hydrated } = useAuthStore()

  const [form, setForm]   = useState<SellerProfile>(() => emptySellerProfile(DEFAULT_SLUG))
  const [loaded, setLoaded] = useState(false)
  /* نامکی که واقعا روی سرور ثبت شده. تا وقتی خالی است فیلد نشانی
     باز می‌ماند؛ نامک خودکار فرم نباید قفلش کند. */
  const [savedSlug, setSavedSlug] = useState<string | null>(null)
  /* خواندنِ نسخه‌ی سرور شکست خورد — فرم باز نمی‌شود، وگرنه کاربر
     روی داده‌ای کار می‌کند که نمی‌دانیم کاملِ کدام نسخه است. */
  const [loadErr, setLoadErr] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [saved, setSaved]   = useState(false)
  const [err, setErr]       = useState('')
  const [busy, setBusy]     = useState(false)
  const [warn, setWarn]     = useState(false)   // هشدار «بدون جواز کسب»
  const [warnAck, setWarnAck] = useState(false) // کاربر یادآوری را دید و ادامه داد
  const [brandInput, setBrandInput] = useState('')
  /* نشانی تکراری نباید ذخیره شود — دکمه‌ی ذخیره منتظر همین می‌ماند */
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle')
  /* کد پستی و موقعیت — همان جریانِ پنلِ تولیدکننده */
  const [postalBusy, setPostalBusy] = useState(false)
  const [postalMsg, setPostalMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [geoBusy, setGeoBusy] = useState(false)
  const [geoErr, setGeoErr] = useState('')

  const logoRef   = useRef<HTMLInputElement>(null)
  const certRef   = useRef<HTMLInputElement>(null)
  const bannerRef = useRef<HTMLInputElement>(null)
  const aboutRef  = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const isSeller = useMemo(() => {
    if (!user) return false
    return [user.primaryRole, ...(user.secondaryRoles ?? [])].includes('seller')
  }, [user])

  /* بعد از هیدریت: فروشگاه خود همین کاربر را بارگذاری کن — بر اساس user.id (که همیشه
     موجود است). شماره‌ی موبایل اختیاری است و نباید مبنای مالکیت باشد، وگرنه فروشگاه با
     مالک خالی ذخیره می‌شد و دیگر پیدا نمی‌شد (فرم خالی می‌ماند).
       • اگر فروشگاه خودش را دارد → همان.
       • وگرنه اگر رکورد قدیمی بی‌صاحبی هست → همین کاربر تصاحبش می‌کند (بازیابی فروشگاهی
         که پیش‌تر بدون شناسه‌ی مالک ذخیره شده بود).
       • وگرنه فرم خالی با اسلاگ *یکتای تازه* (نه «۱») تا روی فروشگاه دیگری ننویسد. */
  useEffect(() => {
    if (!_hydrated) return
    /* گاردِ پاسخِ کهنه: خروجِ کاربر یا «تلاش دوباره» وسطِ بارگذاری
       نباید بگذارد پاسخِ درخواستِ قبلی وضعیتِ تازه را خراب کند. */
    let alive = true
    setLoadErr(false)
    /* ⚠️ بدونِ کاربر چیزی برای خواندن نیست؛ بدونِ این، گاردِ
       «تا نسخه‌ی سرور نرسیده فرم باز نشود» یک اسپینرِ ابدی می‌شد. */
    if (!user) { setLoaded(true); setSavedSlug(''); return }

    /* اول همان چیزی که در مرورگر هست تا فرم فورا پر شود، بعد نسخه‌ی
       سرور که منبع حقیقت است جایش را می‌گیرد. */
    let mine = findSellerByOwner(user)
    if (!mine) {
      const orphan = findUnclaimedSeller()
      if (orphan) {
        mine = { ...orphan, ownerId: user.id, ownerPhone: user.phone ?? orphan.ownerPhone }
        saveSellerProfile(mine)
      }
    }
    const local = mine ?? emptySellerProfile(newSellerSlug(), user.phone ?? '', user.id)
    setForm(local)
    setLoaded(true)

    void (async () => {
      const res = await fetchMyProfileResult<SellerProfile>('seller')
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
      const merged: SellerProfile = {
        ...local, ...remote.data,
        slug: remote.slug, ownerId: remote.ownerId,
        licenseNumber: remote.licenseNumber ?? '',
        status: remote.status === 'pending' ? 'pending' : remote.status,
        verified: remote.verified,
      }
      setForm(merged)
      try { saveSellerProfile(merged) } catch { /* کش مرورگر پر است — مهم نیست */ }
    })()
    return () => { alive = false }
  }, [_hydrated, user?.id, reloadKey])

  const set = <K extends keyof SellerProfile>(k: K, v: SellerProfile[K]) => {
    setForm(f => ({ ...f, [k]: v })); setSaved(false); setErr('')
  }

  /* ── استعلامِ کد پستی ⟵ نشانی، استان، شهر و مختصات ──
     سرور فقط برمی‌گرداند و روی پروفایل نمی‌نویسد (دو نویسنده روی data نشوند)؛
     فرم پر می‌شود و با «ذخیره»ی همیشگی ثبت می‌شود. فیلدی که کاربر در این فاصله
     دستی عوض کرده دست‌نخورده می‌ماند. مختصاتِ «موقعیت فعلی» هم بر تخمینِ مرکزِ
     پلاکِ پستی مقدم است. */
  const lookupPostal = async () => {
    const code = faToEn(form.postalCode ?? '').replace(/\D/g, '')
    if (!/^\d{10}$/.test(code) || !savedSlug) return
    const snap = { address: form.address, province: form.province, city: form.city }
    setPostalBusy(true); setPostalMsg(null)
    try {
      const r = await apiFetch('/api/address/postal-code', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postalCode: code, profileKind: 'seller', profileSlug: savedSlug }),
      })
      const j = await r.json().catch(() => ({}))
      if (j?.found === false) { setPostalMsg({ ok: false, text: 'برای این کد پستی نشانی پیدا نشد، عددش را دوباره چک کنید' }); return }
      if (!r.ok) { setPostalMsg({ ok: false, text: String(j?.message ?? 'استعلام انجام نشد') }); return }
      setForm(f => {
        const keep = (k: 'address' | 'province' | 'city', next: unknown) =>
          f[k] !== snap[k] || !next ? f[k] : String(next)
        const hasCoords = !!Number(f.latitude) && !!Number(f.longitude)
        return {
          ...f,
          postalCode: code,
          address: keep('address', j?.address),
          province: keep('province', j?.geo?.province),
          city: keep('city', j?.geo?.city),
          latitude: hasCoords || !j?.latitude ? f.latitude : String(j.latitude),
          longitude: hasCoords || !j?.longitude ? f.longitude : String(j.longitude),
        }
      })
      setSaved(false)
      setPostalMsg({ ok: true, text: 'نشانی از روی کد پستی پر شد — برای ثبت، «ذخیره» را بزنید' })
    } catch {
      setPostalMsg({ ok: false, text: 'ارتباط با سرور برقرار نشد، اینترنت را چک کنید و دوباره بزنید' })
    } finally { setPostalBusy(false) }
  }

  /* موقعیتِ دقیق از داخلِ خودِ فروشگاه */
  const getLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setGeoErr('مرورگر شما موقعیت مکانی را پشتیبانی نمی‌کند'); return }
    setGeoBusy(true); setGeoErr('')
    navigator.geolocation.getCurrentPosition(
      pos => {
        setForm(f => ({ ...f, latitude: String(pos.coords.latitude), longitude: String(pos.coords.longitude) }))
        setSaved(false); setGeoBusy(false)
      },
      () => { setGeoErr('دسترسی به موقعیت مکانی رد شد — در تنظیمات مرورگر اجازه‌اش را روشن کنید'); setGeoBusy(false) },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const pickImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    apply: (dataUrl: string) => void,
    maxDim = 1280,
  ) => {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true); setErr('')
    try { apply(await compressImage(file, maxDim)) }
    catch { setErr('عکس خوانده نشد، دوباره تلاش کنید') }
    finally { setBusy(false); e.target.value = '' }
  }

  /* اسلایدرهای بنر هدر و «درباره ما» — آرایه‌ی رشته، حداکثر ۳ عکس */
  const addImages = async (e: React.ChangeEvent<HTMLInputElement>, key: 'banners' | 'aboutImages', max = 3) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    setBusy(true); setErr('')
    try {
      const cur = form[key]
      const room = max - cur.length
      if (room <= 0) { setErr(`حداکثر ${toFa(max)} عکس`); return }
      const urls = await Promise.all(files.slice(0, room).map(f => compressImage(f, 1600)))
      set(key, [...cur, ...urls])
    } catch { setErr('آپلود نشد، دوباره تلاش کنید') }
    finally { setBusy(false); e.target.value = '' }
  }

  /* گالری فروشگاه — تا ۱۲ عکس؛ همان گالری‌ای که در صفحه‌ی عمومی نمایش داده می‌شود */
  const addGalleryShots = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    setBusy(true); setErr('')
    try {
      const room = 12 - form.gallery.length
      if (room <= 0) { setErr('حداکثر ۱۲ عکس'); return }
      const urls = await Promise.all(files.slice(0, room).map(f => compressImage(f, 1400, 0.72)))
      set('gallery', [...form.gallery, ...urls.map(u => ({ id: Math.random().toString(36).slice(2, 9), url: u }))])
    } catch { setErr('آپلود نشد، دوباره تلاش کنید') }
    finally { setBusy(false); e.target.value = '' }
  }

  /* جواز کسب — عکس/PDF. مثل گالری فشرده می‌شود (اگر تصویر باشد). */
  const pickCertificate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (docTooBig(file)) { setErr(DOC_TOO_BIG); e.target.value = ''; return }
    setBusy(true); setErr('')
    try {
      const url = file.type.startsWith('image/') ? await compressImage(file, 1400, 0.75) : await readAsDataUrl(file)
      set('certificate', { name: file.name, url })
    } catch { setErr('فایل خوانده نشد، دوباره تلاش کنید') }
    finally { setBusy(false); e.target.value = '' }
  }

  const persist = async () => {
    const ownerName = form.ownerName || [user?.firstName, user?.lastName].filter(Boolean).join(' ')
    /* ── وضعیت را فروشنده تعیین نمی‌کند ──
       تا امروز این‌جا `status: 'approved'` نوشته می‌شد، یعنی فروشگاه
       لحظه‌ی ذخیره خودش را منتشرشده اعلام می‌کرد و در «فروشگاه‌ها» و
       صفحه‌ی اصلی می‌نشست — بی‌آنکه ادمین چیزی دیده باشد. صف تأیید
       عملا تشریفاتی بود و «رد» ادمین هم با اولین ویرایش برمی‌گشت.

       حالا وضعیت اصلا فرستاده نمی‌شود: سرور برای پروفایل تازه
       `pending` می‌گذارد و در ویرایش دست نمی‌زند، پس تصمیم ادمین
       سر جایش می‌ماند. */
    const next: SellerProfile = {
      ...form,
      ownerName,
      ownerId: user?.id || form.ownerId,           // مالکیت به کاربر فعلی گره می‌خورد تا همیشه پیدا شود
      ownerPhone: user?.phone || form.ownerPhone,
      submittedAt: form.submittedAt || new Date().toISOString(),
    }

    /* منبع حقیقت سرور است؛ localStorage فقط کش همین مرورگر می‌ماند */
    if (savedSlug === null) { setErr('نشانی اختصاصی هنوز خوانده نشده — چند لحظه صبر کنید یا صفحه را تازه کنید'); return }
    const res = await saveProfileRemote('seller', next.slug, next as unknown as Record<string, unknown>,
      { number: next.licenseNumber, url: next.certificate?.url ?? '' })
    /* صفحه‌ی همین فروشگاه را مدیر پیش‌تر ساخته ⟵ به همان صفحه برای «درخواست مالکیت» */
    if (!res.ok && res.claimHref) { window.location.assign(`${res.claimHref}#claim`); return }
    if (!res.ok) { setErr(res.message ?? 'ذخیره روی سرور انجام نشد'); return }

    /* از این لحظه نشانی منتشر شده و قفل می‌شود: هر تغییر بعدی
       لینک‌های منتشرشده و `products."storeSlug"` را می‌شکند. */
    if (res.profile?.slug) setSavedSlug(res.profile.slug)

    /* عکس‌ها روی سرور به نشانی Storage تبدیل شده‌اند — همان را کش کن */
    const saved = (res.profile?.data as SellerProfile | undefined) ?? next
    try { saveSellerProfile({ ...next, ...saved, slug: res.profile?.slug ?? next.slug }) } catch { /* کش پر است */ }
    setForm(f => ({ ...f, ...saved }))
    setSaved(true); setErr(''); setWarn(false)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) { setErr('نام فروشگاه لازم است'); return }
    /* نشانی تکراری یا نامعتبر را نگذار به سرور برسد — آن‌جا فقط یک
       ۴۰۹ می‌گیرد و کاربر نمی‌فهمد کدام فیلد مقصر بوده. */
    if (slugStatus === 'taken')   { setErr('این نشانی قبلا گرفته شده است؛ یکی دیگر انتخاب کنید'); return }
    if (slugStatus === 'invalid') { setErr('نشانی نامعتبر است — فقط حروف انگلیسی، عدد و خط تیره'); return }
    /* جواز کسب اجباری نیست (فقط داور مدرکش الزامی است) — یک‌بار یادآوری
       می‌شود و اگر کاربر ادامه بدهد، فروشگاه بدون تیک تأیید ثبت می‌شود. */
    if (!form.certificate && !warnAck) { setWarn(true); return }
    setBusy(true)
    void persist()
      .catch(() => setErr('ذخیره انجام نشد؛ دوباره تلاش کنید'))
      .finally(() => setBusy(false))
  }

  /* تا وقتی auth هیدریت نشده چیزی رندر نمی‌کنیم تا SSR و کلاینت یکی بمانند */
  if (!_hydrated || !loaded) return null



  if (!isSeller) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-6 text-center">
        <div className={`${CARD} max-w-[420px]`}>
          <div className="mx-auto mb-3 w-fit text-[#6F6A5C]">{Icon.store}</div>
          <h1 className="text-[16px] font-semibold">این صفحه مخصوص فروشندگان است</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#5B564B]">
            برای ساختن فروشگاه، اول باید نقش «فروشنده» را بگیرید
          </p>
          <Link href="/profile/role" className={`${LQ_BTN} mt-4`}>انتخاب نقش</Link>
        </div>
      </div>
    )
  }

  /* ── چرا فرم پیش از رسیدنِ نسخه‌ی سرور باز نمی‌شود ──
     ⚠️ افکتِ بالا اول نسخه‌ی مرورگر را می‌نشاند و بعد، با رسیدنِ
     پاسخِ سرور، فرم را بازنویسی می‌کند — با نسخه‌ای که از روی همان
     داده‌ی اولیه ساخته شده، نه از روی چیزی که کاربر در این فاصله
     وارد کرده. روی شبکه‌ی کند هرچه در این چند ثانیه اضافه شود
     بی‌صدا پاک می‌شود و ذخیره‌ی بعدی همان نسخه‌ی ناقص را می‌فرستد.

     ⚠️ جایگاهش بعد از کارتِ نقش است: کاربرِ بدونِ این نقش نباید
     منتظرِ درخواستی بماند که به او ربطی ندارد. */
  if (savedSlug === null && !loadErr) return <ProfileLoadSpinner />
  if (loadErr) return <ProfileLoadError onRetry={() => setReloadKey(k => k + 1)} />

  return (
    <div dir="rtl" className="min-h-screen bg-[#F7F5F0] pb-24 text-[#1C1B17]">
      <div className="mx-auto max-w-[900px] px-4 pt-6 sm:px-6">

        {/* سربرگ */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[19px] font-semibold">پنل فروشگاه</h1>
            <p className="mt-1 text-[12.5px] text-[#6F6A5C]">
              هرچه اینجا وارد کنید، همان روی صفحه‌ی فروشگاه شما دیده می‌شود
            </p>
          </div>
          <Link href={`/sellers/${form.slug}`} className={LQ_BTN}>
            {Icon.back} مشاهده‌ی فروشگاه
          </Link>
        </div>

        <form onSubmit={submit} className="space-y-5">

          {/* وضعیت تأیید — هویت، مدارک و ایمیل */}
          <VerificationBadges />

          {/* چه مانده — زنده با همین فرم به‌روز می‌شود */}
          <BizCompletenessCard subject="فروشگاه" data={sellerCompleteness(form)} />


          {/* ═══ هویت فروشگاه ═══ */}
          <section className={CARD}>
            <h2 className="mb-4 text-[14.5px] font-semibold">هویت فروشگاه</h2>

            {/* لوگو */}
            <div className="mb-5 flex flex-wrap items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-[2.5px] border-white bg-gradient-to-bl from-[#14532D] to-[#1E6B3C] text-white shadow-md">
                {form.logo
                  ? <img loading="lazy" decoding="async" src={form.logo} alt="" className="h-full w-full object-cover"/>
                  : Icon.store}
              </span>
              <div>
                <span className={LABEL}>لوگوی فروشگاه</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => logoRef.current?.click()} disabled={busy} className={LQ_BTN}>
                    {Icon.upload} {form.logo ? 'تغییر لوگو' : 'آپلود لوگو'}
                  </button>
                  {form.logo && (
                    <button type="button" onClick={() => set('logo', '')}
                      className="rounded-[10px] border border-[#E7E2D6] px-3 py-2.5 text-[12.5px] text-[#5B564B] transition hover:text-[#B23B2E]">
                      حذف
                    </button>
                  )}
                </div>
                <p className={HINT}>تا وقتی لوگو آپلود نشود، آیکون پیش‌فرض فروشگاه نمایش داده می‌شود</p>
                <input ref={logoRef} type="file" accept="image/*" className="hidden"
                  onChange={e => pickImage(e, url => set('logo', url), 400)}/>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL} htmlFor="f-title">نام فروشگاه *</label>
                <input id="f-title" className={INPUT} value={form.title}
                  onChange={e => set('title', e.target.value)}/>
                <p className={HINT}>تیتر اصلی بالای صفحه‌ی فروشگاه</p>
              </div>
              {/* فیلد «نام کوتاه (برند)» حذف شد — تنها مصرفش فوتر
                  فروشگاه بود و فوتر حالا نام کامل فروشگاه را نشان
                  می‌دهد، پس یک فیلد اضافه برای پرکردن باقی می‌ماند
                  که هیچ‌جا دیده نمی‌شد. */}
              {/* نشانی اختصاصی — همان چیزی که باشگاه از اول داشت */}
              <div className="sm:col-span-2">
                <ProfileSlugField
                  kind="seller" value={form.slug} label="نام کوتاه صفحه‌ی فروشگاه شما در سایت" savedSlug={savedSlug}
                  onChange={v => set('slug', v)}
                  suggestFrom={form.title}
                  onStatusChange={setSlugStatus}
                />
              </div>
              <div className="sm:col-span-2">
                <ProvinceCitySelect
                  value={{ province: form.province, city: form.city }}
                  onChange={v => setForm(f => ({ ...f, province: v.province, city: v.city }))}
                />
                <p className={HINT}>شهر کنار آیکون لوکیشن، زیر نام فروشگاه نمایش داده می‌شود</p>
              </div>
              <div className="sm:col-span-2">
                <ClubPicker />
              </div>
              <div>
                <label className={LABEL} htmlFor="f-phone">شماره تماس</label>
                <input id="f-phone" className={INPUT} inputMode="tel" value={form.contactPhone}
                  onChange={e => set('contactPhone', e.target.value)} placeholder="66554433"/>
                <p className={HINT}>کنار آیکون تلفن در بالای صفحه</p>
              </div>
            </div>

            <div className="mt-4">
              <label className={LABEL} htmlFor="f-desc">درباره‌ی فروشگاه</label>
              <textarea id="f-desc" rows={3} className={`${INPUT} resize-y leading-relaxed`} value={form.desc}
                onChange={e => set('desc', e.target.value)}
                placeholder="عرضه‌ی مستقیم چوب، میز، توپ و لوازم جانبی حرفه‌ای"/>
              <p className={HINT}>هم زیر نام فروشگاه و هم در باکس «درباره ما» نمایش داده می‌شود</p>
            </div>
          </section>

          {/* ═══ بنر هدر (اسلایدر، حداکثر ۳) ═══ */}
          <section id="f-banner" className={`${CARD} scroll-mt-24`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[14.5px] font-semibold">بنر هدر فروشگاه</h2>
                <p className="mt-1 text-[12px] text-[#6F6A5C]">
                  {form.banners.length ? `${toFa(form.banners.length)} از ۳ عکس` : 'حداکثر ۳ عکس (اسلایدی)؛ اگر خالی باشد بنر پیش‌فرض نمایش داده می‌شود'}
                </p>
              </div>
              <button type="button" onClick={() => bannerRef.current?.click()} disabled={busy || form.banners.length >= 3} className={LQ_BTN}>
                {Icon.upload} افزودن بنر
              </button>
              <input ref={bannerRef} type="file" accept="image/*" multiple className="hidden" onChange={e => addImages(e, 'banners')}/>
            </div>
            {form.banners.length === 0 ? (
              <button type="button" onClick={() => bannerRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E7E2D6] py-9 text-[#6F6A5C] transition-colors hover:border-[#14532D]/40 hover:text-[#14532D]">
                {Icon.upload}<span className="text-[12.5px]">عکس پس‌زمینه‌ی هدر فروشگاه را اضافه کنید</span>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {form.banners.map((url, i) => (
                  <div key={i} className="relative aspect-[16/7] overflow-hidden rounded-xl border border-[#E7E2D6] bg-[#F7F5F0]">
                    <img loading="lazy" decoding="async" src={url} alt="" className="h-full w-full object-cover"/>
                    <button type="button" aria-label="حذف بنر"
                      onClick={() => set('banners', form.banners.filter((_, j) => j !== i))}
                      className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/70 bg-white/85 text-[#5B564B] backdrop-blur-md transition hover:text-[#B23B2E]">
                      {Icon.trash}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ═══ برندهای نمایندگی ═══ */}
          <section className={CARD}>
            <h2 className="text-[14.5px] font-semibold">برندهای نمایندگی</h2>
            <p className="mb-3 mt-1 text-[12px] leading-relaxed text-[#5B564B]">
              اگر نماینده‌ی برند یا برندهایی هستید، اینجا اضافه کنید؛ زیر نام فروشگاه به‌صورت برچسب نمایش داده می‌شوند
            </p>
            {form.brands.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {form.brands.map((b, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E2D6] bg-[#FAFAF7] px-3 py-1.5 text-[12.5px] font-semibold text-[#5B564B]">
                    {b}
                    <button type="button" aria-label={`حذف ${b}`} onClick={() => set('brands', form.brands.filter((_, j) => j !== i))}
                      className="text-[#A69F8E] transition hover:text-[#B23B2E]">✕</button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                className={INPUT} value={brandInput}
                onChange={e => setBrandInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const v = brandInput.trim(); if (v && !form.brands.includes(v)) { set('brands', [...form.brands, v]); setBrandInput('') } } }}
                placeholder="مثلا Predator، Mezz، Aramith…"
              />
              <button type="button" onClick={() => { const v = brandInput.trim(); if (v && !form.brands.includes(v)) { set('brands', [...form.brands, v]); setBrandInput('') } }}
                className={LQ_BTN}>افزودن</button>
            </div>
          </section>

          {/* ═══ راه‌های ارتباطی ═══ */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">راه‌های ارتباطی</h2>
            <p className="mb-4 text-[12px] text-[#6F6A5C]">این‌ها در فوتر فروشگاه دیده می‌شوند</p>

            <div className="mb-4">
              <span className={LABEL}>تلفن‌های فروشگاه</span>
              <div className="space-y-2">
                {form.phones.map((ph, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      className={INPUT} inputMode="tel" value={ph}
                      onChange={e => set('phones', form.phones.map((v, j) => j === i ? e.target.value : v))}
                      placeholder="021-88221100"
                      aria-label={`تلفن ${toFa(i + 1)}`}
                    />
                    {form.phones.length > 1 && (
                      <button type="button" aria-label="حذف تلفن"
                        onClick={() => set('phones', form.phones.filter((_, j) => j !== i))}
                        className="shrink-0 rounded-[10px] border border-[#E7E2D6] px-3 text-[#5B564B] transition hover:text-[#B23B2E]">
                        {Icon.trash}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {form.phones.length < 4 && (
                <button type="button" onClick={() => set('phones', [...form.phones, ''])}
                  className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0A66C2] transition hover:opacity-70">
                  {Icon.plus} افزودن تلفن
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL} htmlFor="f-wa">واتساپ</label>
                <input id="f-wa" className={INPUT} inputMode="tel" value={form.whatsapp}
                  onChange={e => set('whatsapp', e.target.value)} placeholder="989121234567"/>
                {/* نقطه‌ی پایان جمله عمدا نیست: بلافاصله بعد از رقم
                    می‌آید و در فونت فارسی با صفر اشتباه گرفته می‌شود. */}
                <p className={HINT}>با کد کشور و بدون + — مثل ۹۸۹۱۲۱۲۳۴۵۶۷</p>
              </div>
              <div>
                <label className={LABEL} htmlFor="f-insta">اینستاگرام</label>
                <input id="f-insta" className={INPUT} dir="ltr" value={form.instagram}
                  onChange={e => set('instagram', e.target.value.replace(/^@/, ''))} placeholder="procue.ir"/>
                <p className={HINT}>فقط آیدی، بدون @.</p>
              </div>
              <div>
                <label className={LABEL} htmlFor="f-hours">ساعت کاری</label>
                <input id="f-hours" className={INPUT} value={form.hours}
                  onChange={e => set('hours', e.target.value)} placeholder="شنبه تا پنج‌شنبه، ۹ تا ۲۰"/>
              </div>
              <div>
                <label className={LABEL} htmlFor="f-addr">آدرس</label>
                <input id="f-addr" className={INPUT} value={form.address}
                  onChange={e => set('address', e.target.value)} placeholder="تهران، خیابان ولیعصر، پلاک ۴۵"/>
                <p className={HINT}>لینک نقشه‌ی فوتر هم از همین ساخته می‌شود</p>
              </div>
              {/* ── کد پستی و موقعیتِ دقیق ── با مختصات، صفحه‌ی فروشگاه نقشه‌ی واقعی نشان می‌دهد */}
              <div>
                <label className={LABEL} htmlFor="f-postal">کد پستی</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input id="f-postal" className={`${INPUT} sm:w-44 text-end`} dir="ltr" inputMode="numeric" maxLength={10}
                    autoComplete="postal-code" value={form.postalCode ?? ''}
                    onChange={e => { set('postalCode', faToEn(e.target.value).replace(/\D/g, '').slice(0, 10)); setPostalMsg(null) }}
                    placeholder="۱۰ رقم"/>
                  <button type="button" onClick={lookupPostal} className={LQ_BTN}
                    disabled={postalBusy || !savedSlug || !/^\d{10}$/.test(form.postalCode ?? '')}>
                    {postalBusy ? 'در حال استعلام…' : 'استعلام آدرس'}
                  </button>
                </div>
                <p role="status" aria-live="polite"
                  className={`mt-2 text-[12px] font-semibold ${!postalMsg ? 'sr-only' : postalMsg.ok ? 'text-[#0E7A38]' : 'text-[#B23B2E]'}`}>
                  {postalMsg?.text ?? ''}
                </p>
              </div>
              <div>
                <span className={LABEL}>موقعیت فروشگاه روی نقشه</span>
                <button type="button" onClick={getLocation} disabled={geoBusy} className={LQ_BTN}>
                  {geoBusy ? 'در حال دریافت…' : 'دریافت موقعیت فعلی'}
                </button>
                {form.latitude && form.longitude && Number(form.latitude) !== 0 && (
                  <p className="mt-2 text-[12px] font-semibold text-[#0E7A38]">
                    ثبت شد: {Number(form.latitude).toFixed(4)}، {Number(form.longitude).toFixed(4)}
                  </p>
                )}
                {geoErr && <p role="alert" className="mt-2 text-[12px] font-semibold text-[#B23B2E]">{geoErr}</p>}
                <p className={HINT}>داخلِ فروشگاه بزنید تا نقشه در صفحه‌ی فروشگاه دقیق نشان داده شود</p>
              </div>
            </div>
          </section>

          {/* ── چرا «عکس/متن استوری» این‌جا نیست ──
              این دو فیلد یک استوری *دائمی* می‌ساختند: پرکردنشان
              بی‌درنگ حلقه‌ی استوری روی صفحه‌ی فروشگاه می‌گذاشت،
              هیچ «انتشار»ی لازم نداشت، و چون فیلد پروفایل بودند
              هرگز منقضی نمی‌شدند — روزها می‌ماندند. متن خود همین
              بخش هم ادعا می‌کرد «تا ۲۴ ساعت در نوار»، که هیچ‌وقت
              درست نبود.

              استوری واقعی همان جعبه‌ی پایین است: انقضای ۲۴ساعته
              دارد و سرور خودش منقضی‌ها را پاک می‌کند. */}

          {/* ═══ استوری‌های ۲۴ ساعته ═══
              این جعبه پیش‌تر در «فروشگاه من» (فهرست آگهی‌ها) بود —
              جایی که هیچ ربطی به آن نداشت. استوری کنار بقیه‌ی
              تنظیمات ویترین فروشگاه است. */}
          {user?.id && <StoryManager ownerId={user.id} />}

          {/* ═══ عکس‌های «درباره ما» (اسلایدر، حداکثر ۳) ═══ */}
          <section className={CARD}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[14.5px] font-semibold">عکس‌های «درباره ما»</h2>
                <p className="mt-1 text-[12px] text-[#6F6A5C]">
                  {form.aboutImages.length > 0
                    ? `${toFa(form.aboutImages.length)} از ۳ عکس`
                    : 'حداکثر ۳ عکس (اسلایدی) — کنار متن «درباره ما» پایین صفحه نمایش داده می‌شوند'}
                </p>
              </div>
              <button type="button" onClick={() => aboutRef.current?.click()}
                disabled={busy || form.aboutImages.length >= 3} className={LQ_BTN}>
                {Icon.upload} افزودن عکس
              </button>
              <input ref={aboutRef} type="file" accept="image/*" multiple className="hidden" onChange={e => addImages(e, 'aboutImages')}/>
            </div>

            {form.aboutImages.length === 0 ? (
              <button type="button" onClick={() => aboutRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E7E2D6] py-10 text-[#6F6A5C] transition-colors hover:border-[#14532D]/40 hover:text-[#14532D]">
                {Icon.upload}
                <span className="text-[12.5px]">هنوز عکسی اضافه نشده</span>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {form.aboutImages.map((url, i) => (
                  <div key={i} className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E7E2D6] bg-[#F7F5F0]">
                    <img loading="lazy" decoding="async" src={url} alt="" className="h-full w-full object-cover"/>
                    <button type="button" aria-label="حذف عکس"
                      onClick={() => set('aboutImages', form.aboutImages.filter((_, j) => j !== i))}
                      className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/70 bg-white/85 text-[#5B564B] backdrop-blur-md transition hover:text-[#B23B2E]">
                      {Icon.trash}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ═══ گالری تصاویر فروشگاه ═══ */}
          <section id="f-gallery" className={`${CARD} scroll-mt-24`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[14.5px] font-semibold">گالری تصاویر فروشگاه</h2>
                <p className="mt-1 text-[12px] text-[#6F6A5C]">
                  {form.gallery.length > 0
                    ? `${toFa(form.gallery.length)} از ۱۲ عکس`
                    : 'حداکثر ۱۲ عکس — در بخش گالری صفحه‌ی فروشگاه نمایش داده می‌شوند'}
                </p>
              </div>
              <button type="button" onClick={() => galleryRef.current?.click()}
                disabled={busy || form.gallery.length >= 12} className={LQ_BTN}>
                {Icon.upload} افزودن عکس
              </button>
              <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={addGalleryShots}/>
            </div>

            {form.gallery.length === 0 ? (
              <button type="button" onClick={() => galleryRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E7E2D6] py-10 text-[#6F6A5C] transition-colors hover:border-[#14532D]/40 hover:text-[#14532D]">
                {Icon.upload}
                <span className="text-[12.5px]">هنوز عکسی اضافه نشده</span>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {form.gallery.map((shot, i) => (
                  <div key={shot.id} className="relative aspect-square overflow-hidden rounded-xl border border-[#E7E2D6] bg-[#F7F5F0]">
                    <img loading="lazy" decoding="async" src={shot.url} alt="" className="h-full w-full object-cover"/>
                    <button type="button" aria-label="حذف عکس"
                      onClick={() => set('gallery', form.gallery.filter((_, j) => j !== i))}
                      className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/70 bg-white/85 text-[#5B564B] backdrop-blur-md transition hover:text-[#B23B2E]">
                      {Icon.trash}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ═══ محصولات — جای دیگری مدیریت می‌شوند ═══ */}
          <section className={CARD}>
            <h2 className="text-[14.5px] font-semibold">محصولات</h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#5B564B]">
              محصولات، قیمت‌ها و تخفیف‌ها در «فروشگاه من» مدیریت می‌شوند و همان‌ها روی صفحه‌ی فروشگاه می‌آیند
            </p>
            <Link href="/dashboard/shop" className={`${LQ_BTN} mt-3`}>{Icon.back} مدیریت محصولات</Link>
          </section>

          {/* ═══ جواز کسب (اختیاری — برای تیک تأیید) ═══ */}
          <section id="f-license" className={`${CARD} scroll-mt-24`}>
            <h2 className="text-[14.5px] font-semibold">جواز کسب</h2>
            <div className="mb-4 mt-2">
              <VerificationPrompt role="seller" done={!!form.certificate} compact />
            </div>

            {/* ── فیلد «شماره‌ی جواز کسب» برداشته شد ──
                فروشنده خود فایل جواز را آپلود می‌کند و شماره روی
                همان برگه هست؛ تایپ دوباره‌اش فقط یک جای دیگر برای
                غلط تایپی می‌ساخت. استعلام از روی فایل در پنل ادمین
                انجام می‌شود. */}
            {form.certificate ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E7E2D6] bg-[#FAFAF7] p-3">
                {form.certificate.url.startsWith('data:image')
                  ? <img loading="lazy" decoding="async" src={form.certificate.url} alt="" className="h-16 w-16 shrink-0 rounded-lg border border-[#E7E2D6] object-cover"/>
                  : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#E7E2D6] bg-white text-[#0A66C2]">{Icon.doc}</span>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14532D]">
                    <span className="text-[#057642]">{Icon.check}</span> جواز کسب آپلود شد
                  </div>
                  <div className="mt-0.5 truncate text-[11.5px] text-[#6F6A5C]" dir="ltr">{form.certificate.name}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => certRef.current?.click()} disabled={busy} className={LQ_BTN}>تغییر فایل</button>
                  <button type="button" onClick={() => set('certificate', null)}
                    className="rounded-[10px] border border-[#E7E2D6] px-3 py-2.5 text-[12.5px] text-[#5B564B] transition hover:text-[#B23B2E]">حذف</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => certRef.current?.click()} disabled={busy}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E7E2D6] py-10 text-[#6F6A5C] transition-colors hover:border-[#14532D]/40 hover:text-[#14532D]">
                {Icon.upload}
                <span className="text-[12.5px]">جواز کسب را آپلود کنید (عکس یا PDF)</span>
              </button>
            )}
            <input ref={certRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={pickCertificate}/>
          </section>

          {/* ═══ ذخیره ═══ */}
          <div className="sticky bottom-0 -mx-4 border-t border-[#E7E2D6] bg-[#F7F5F0]/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
            <div className="flex flex-wrap items-center justify-end gap-3">
              {err   && <p className="me-auto text-[12.5px] font-semibold text-[#B23B2E]">{err}</p>}
              {saved && !err && <p className="me-auto text-[12.5px] font-semibold text-[#14532D]">ذخیره و منتشر شد ✓ — در صفحه‌ی «فروشگاه‌ها» نمایش داده می‌شود</p>}
              {/* دکمه به طرح LQ (طلایی) */}
              <button type="submit" disabled={busy}
                className="inline-flex items-center gap-2 rounded-[10px] border border-[rgba(10,102,194,0.34)] bg-[rgba(10,102,194,0.12)] px-6 py-2.5 text-[13.5px] font-semibold text-[#0A66C2] transition hover:-translate-y-0.5 hover:bg-[rgba(10,102,194,0.18)] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0">
                ذخیره‌ی تغییرات
              </button>
            </div>
          </div>
        </form>

        {/* هشدار بدون جواز کسب */}
        {warn && (
          <div onClick={() => setWarn(false)} role="presentation"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-5 backdrop-blur-sm">
            <div onClick={e => e.stopPropagation()} className="w-full max-w-[420px] rounded-2xl border border-[#E7E2D6] bg-white p-6 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[rgba(180,60,46,0.10)] text-[#B23B2E]">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg>
              </div>
              <h3 className="text-[16px] font-semibold">جواز کسب آپلود نشده</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#5B564B]">
                برای درخواست تیک تأیید و افزایش اعتبار پروفایل، لطفا جواز کسب فروشگاه خود را آپلود نمایید
                آپلود آن اختیاری است و می‌توانید فروشگاه را بدون آن هم ثبت کنید
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button onClick={() => { setWarn(false); certRef.current?.click() }} className={LQ_BTN}>{Icon.upload} آپلود جواز کسب</button>
                <button onClick={() => { setWarnAck(true); setWarn(false); try { persist() } catch { setErr('حافظه‌ی مرورگر پر است — چند عکس از گالری حذف کنید و دوباره ذخیره کنید') } }}
                  className="rounded-[10px] border border-[#E7E2D6] px-4 py-2.5 text-[13px] text-[#5B564B] transition hover:text-[#1C1B17]">ثبت بدون جواز کسب</button>
              </div>
            </div>
          </div>
        )}

        <button onClick={() => router.push('/dashboard')}
          className="mt-6 text-[12.5px] text-[#6F6A5C] transition hover:text-[#14532D]">
          ← بازگشت به داشبورد
        </button>
      </div>
    </div>
  )
}
