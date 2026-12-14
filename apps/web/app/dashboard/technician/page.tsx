'use client'

/* ─────────────────────────────────────────────────────────────
   پنل متخصص خدمات فنی — تکمیل پروفایل حرفه‌ای.
   هرچه این‌جا ذخیره شود، همان در /services (دایرکتوری) و
   /services/<slug> (پروفایل عمومی) نمایش داده می‌شود.
   مالکیت با user.id — همان الگوی پنل فروشگاه/مربی/داور.
   ───────────────────────────────────────────────────────────── */

import { useEffect, useRef, useState, useMemo } from 'react'
import Select from '../../../components/ui/Select'
import Link from 'next/link'
import { useAuthStore } from '../../../store/auth.store'
import ProvinceCitySelect from '../../../components/ProvinceCitySelect'
import CoverageCitySelect from '../../../components/CoverageCitySelect'
import ProfileSlugField from '../../../components/ProfileSlugField'
import ClubPicker from '../../../components/ClubPicker'
import { compressImage } from '../../../lib/seller-store'
import { normalizeTechMedia, type TechProject, type TechService } from '../../../lib/technicians-data'
import { storedToIds, idsToStored, toServiceId, ALL_TECH_SERVICES } from '@/lib/tech-services'
import { ServicePicker } from '@/components/tech/ServicePicker'
import {
  emptyTechnicianProfile, findTechnicianByOwner, newTechnicianSlug,
  saveTechnicianProfile, TECH_TITLE, type TechnicianProfile,
  // (منبع حقیقت از این پس سرور است؛ این‌ها فقط کش محلی‌اند)
} from '../../../lib/technician-store'
import { ProfileLoadSpinner, ProfileLoadError } from '../../../components/profile/ProfileLoadGate'
import { fetchMyProfileResult, saveProfileRemote } from '../../../lib/profiles/client'
import { telNumber } from '../../../lib/phone-wa'
import { INVALID_MOBILE_MESSAGE } from '../../../lib/auth/phone'
import VerificationBadges from '../../../components/VerificationBadges'
import { Plus, Trash2, Images, Wrench, ArrowLeft, Check } from 'lucide-react'


const CARD   = 'rounded-2xl border border-[#E7E2D6] bg-white p-5 shadow-[0_2px_10px_rgba(28,27,23,0.05)]'
const LQ_BTN = 'inline-flex items-center gap-2 rounded-[10px] border border-[rgba(10,102,194,0.34)] bg-[rgba(10,102,194,0.12)] px-4 py-2.5 text-[13px] font-semibold text-[#0A66C2] transition hover:-translate-y-0.5'
const INPUT  = 'w-full rounded-xl border border-[#E7E2D6] bg-[#FAFAF7] px-3.5 py-2.5 text-[13.5px] text-[#1C1B17] outline-none transition focus:border-[#0A66C2] placeholder:text-[11.5px] placeholder:text-[#A69F8E]'
const rid = () => Math.random().toString(36).slice(2, 9)

export default function TechnicianDashboard() {
  const { user, _hydrated } = useAuthStore()

  const [form, setForm]     = useState<TechnicianProfile>(() => emptyTechnicianProfile('draft'))
  const [aboutText, setAboutText] = useState('')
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

  /* فرم پروژه‌ی جدید */
  const [prj, setPrj] = useState({ title: '', desc: '', city: '', province: '', club: '', service: '' as TechService | '', image: '' })
  const prjImgRef = useRef<HTMLInputElement>(null)
  const photoRef  = useRef<HTMLInputElement>(null)
  /* آلبوم جدید */
  const [albTitle, setAlbTitle] = useState('')
  /* ورودی عکس به‌ازای هر آلبوم — کلید نام آلبوم است، چون آلبوم دیگر
     شناسه ندارد و خود نام هویتش است (همان مدل مربی و داور). */
  const albImgRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const isTechnician = !!user && [user.primaryRole, ...(user.secondaryRoles ?? [])].includes('technician')

  useEffect(() => {
    if (!_hydrated) return
    /* گاردِ پاسخِ کهنه: خروجِ کاربر یا «تلاش دوباره» وسطِ بارگذاری
       نباید بگذارد پاسخِ درخواستِ قبلی وضعیتِ تازه را خراب کند. */
    let alive = true
    setLoadErr(false)
    if (user) {
      const mine = findTechnicianByOwner(user)
      const authName = [user.firstName, user.lastName].filter(Boolean).join(' ')
      /* ⚠️ نام همیشه از حسابِ کاربری می‌آید، نه از ردیفِ پروفایل:
         فیلدش قفل است و اگر ردیفِ قدیمی نامِ دیگری داشته باشد،
         همان قفل با مقدارِ نامرتبط پر می‌شد. */
      const base0 = mine ?? emptyTechnicianProfile(newTechnicianSlug(), user.id, user.phone ?? '')
      const base = authName ? { ...base0, name: authName } : base0
      setForm(base)
      setAboutText(base.about.join('\n\n'))

      /* نسخه‌ی سرور مقدم است؛ پروفایل محلی قدیمی یک‌بار بالا می‌رود */
      void (async () => {
        const res = await fetchMyProfileResult<TechnicianProfile>('technician')
      /* خطا ⇒ نمی‌دانیم چیزی ثبت شده یا نه؛ نشانی قفل می‌ماند. */
      if (!alive) return
      if (res.state === 'error') { setLoadErr(true); return }
      const remote = res.state === 'found' ? res.profile : null
        if (!remote) {
          /* ⚠️ این‌جا قبلا پروفایلِ محلی **بی‌اجازه روی سرور ذخیره
             می‌شد** و بعد نشانی قفل می‌شد. یعنی کاربر پنل را باز
             می‌کرد، هنوز چیزی تایید نکرده بود، و نامکِ خودکار
             (چیزی مثل `technician-7`) برایش ثبت و دائمی شده بود.
             حالا تا وقتی خودش «ذخیره» را نزند چیزی روی سرور نمی‌رود
             و فیلد نشانی باز می‌ماند. */
          setSavedSlug('')
          return
        }
        setSavedSlug(remote.slug)
        /* ⚠️ ردیف سرور می‌تواند هنوز آلبوم شیئی پیش از مهاجرت داشته
           باشد. بدون این تبدیل، پنل روی `x.trim` می‌شکند و — بدتر —
           اولین ذخیره همان شکل را با شکل تازه جایگزین می‌کرد و
           عکس‌های داخل آلبوم‌ها از بین می‌رفت. */
        const merged = { ...base, ...remote.data, ...normalizeTechMedia(remote.data), slug: remote.slug }
        setForm(merged)
        setAboutText((merged.about ?? []).join('\n\n'))
      })()
    }
    setLoaded(true)
    /* ⚠️ بدونِ کاربر چیزی برای خواندن نیست؛ بدونِ این، گاردِ
       «تا نسخه‌ی سرور نرسیده فرم باز نشود» یک اسپینرِ ابدی می‌شد. */
    if (!user) setSavedSlug('')
    return () => { alive = false }
  }, [_hydrated, user?.id, reloadKey])

  const set = <K extends keyof TechnicianProfile>(k: K, v: TechnicianProfile[K]) => {
    setForm(f => ({ ...f, [k]: v })); setSaved(false); setErr('')
  }

  /* ── انتخاب خدمات ──
     ⚠️ از این پس *شناسه* ذخیره می‌شود نه متن فارسی، تا اصلاح
     نگارش یک عنوان انتخاب کسی را نشکند. مقادیر قدیمی که معادل
     تازه ندارند دست‌نخورده کنارشان می‌مانند — داده‌ی این متخصص
     است، پاک نمی‌شود. */
  const pickedIds = useMemo(() => storedToIds(form.services), [form.services])
  /* ⚠️ `trim` این‌جا هم لازم است: `storedToIds` تریم می‌کند، پس بدون
     آن یک مقدار دارای فاصله در *هر دو* سطل می‌افتاد و ذخیره دوبار
     می‌نوشتش. */
  const keptLegacy = useMemo(
    () => [...new Set((form.services ?? [])
      .map(v => String(v).trim())
      .filter(v => v && !toServiceId(v)))],
    [form.services])
  const onPickServices = (ids: string[]) =>
    set('services', idsToStored(ids, keptLegacy) as TechnicianProfile['services'])

  /* ── پروژه‌ها ── */
  const pickPrjImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setBusy(true)
    try { setPrj(p => ({ ...p, image: '' })); const url = await compressImage(file, 1200, 0.7); setPrj(p => ({ ...p, image: url })) }
    catch { setErr('عکس خوانده نشد') }
    finally { setBusy(false); e.target.value = '' }
  }
  const addProject = () => {
    if (!prj.title.trim() || !prj.service) { setErr('عنوان و نوع خدمات پروژه لازم است'); return }
    const p: TechProject = {
      id: rid(), title: prj.title.trim(), desc: prj.desc.trim(),
      city: prj.city.trim() || form.city, club: prj.club.trim() || undefined,
      service: prj.service as TechService,
      image: prj.image || '/images/services/repaire.jfif',
    }
    set('projects', [...form.projects, p])
    setPrj({ title: '', desc: '', city: '', province: '', club: '', service: '', image: '' })
  }

  /* ── آلبوم‌ها ──
     ⚠️ مدل عوض شد و با آن این بخش هم: آلبوم دیگر شیئی با عکس‌های
     داخلش نیست. نام‌ها در `albums` و خود عکس در `gallery` با برچسب
     نام آلبوم می‌نشیند — همان چیزی که صفحه‌ی عمومی رندر می‌کند. با دو
     مدل جدا، عکسی که از صفحه‌ی عمومی اضافه می‌شد در پنل دیده نمی‌شد. */
  const addAlbum = () => {
    const n = albTitle.trim()
    if (!n) { setErr('نام آلبوم لازم است'); return }
    if (form.albums.some(x => x.trim() === n)) { setErr('آلبومی با همین نام هست'); return }
    set('albums', [...form.albums, n]); setAlbTitle('')
  }
  const addAlbumPhotos = async (album: string, files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const items = await Promise.all(Array.from(files).slice(0, 8).map(async f => ({
        id: `m${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
        url: await compressImage(f, 1200, 0.68),
        caption: '',
        ...(album ? { album } : {}),
      })))
      set('gallery', [...form.gallery, ...items])
    } catch { setErr('آپلود نشد، دوباره تلاش کنید') }
    finally { setBusy(false) }
  }
  const removeGalleryItem = (id: string) => set('gallery', form.gallery.filter(g => g.id !== id))
  /* حذف آلبوم فقط برچسب را برمی‌دارد؛ عکس در گالری می‌ماند. پاک‌کردن
     خودکار عکس‌ها با یک کلیک، حذف برگشت‌ناپذیر چند فایل است. */
  const removeAlbum = (name: string) => {
    set('albums', form.albums.filter(x => x !== name))
    set('gallery', form.gallery.map(g => (g.album === name ? { ...g, album: undefined } : g)))
  }

  /* ── ذخیره = انتشار ── */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim())  { setErr('نام و نام‌خانوادگی لازم است'); return }
    if (!form.city)         { setErr('شهر را انتخاب کنید'); return }
    if (!form.services.length) { setErr('حداقل یک نوع خدمات را انتخاب کنید'); return }
    if (!form.phone.trim()) { setErr('شماره تماس لازم است'); return }
    /* ⚠️ بدون این، شماره‌ی خراب ذخیره می‌شد و صفحه‌ی عمومی بی‌صدا
       هیچ دکمه‌ی تماسی نمی‌ساخت. */
    const telOk = telNumber(form.phone)
    if (!telOk) { setErr(INVALID_MOBILE_MESSAGE); return }
    if (form.whatsapp.trim() && !telNumber(form.whatsapp)) {
      setErr('شماره واتساپ معتبر نیست'); return
    }

    const profile = {
      ...form,
      /* ⚠️ ثابت، نه ورودیِ کاربر — فیلدش از فرم برداشته شد */
      title: TECH_TITLE,
      brand: (form.brand ?? '').trim(),
      /* شماره‌ها به شکل متعارف ذخیره می‌شوند، نه همان‌طور که تایپ شدند */
      phone: telOk,
      whatsapp: form.whatsapp.trim() ? telNumber(form.whatsapp) : '',
      ownerId: user?.id || form.ownerId,
      ownerPhone: user?.phone || form.ownerPhone,
      about: aboutText.split(/\n{2,}/).map(s => s.trim()).filter(Boolean),
      coverage: form.coverage.length ? form.coverage : [form.city],
      status: 'approved' as const,
    }

    /* منبع حقیقت سرور است؛ localStorage فقط کش همین مرورگر می‌ماند.
       تا پیش از این فقط localStorage نوشته می‌شد و پنل ادمین پروفایل را
       اصلا نمی‌دید. */
    if (savedSlug === null) { setErr('نشانی اختصاصی هنوز خوانده نشده — چند لحظه صبر کنید یا صفحه را تازه کنید'); return }
    const res = await saveProfileRemote('technician', profile.slug, profile as unknown as Record<string, unknown>)
    if (!res.ok) { setErr(res.message ?? 'ذخیره روی سرور انجام نشد'); return }

    /* از این لحظه نشانی منتشر شده و قفل می‌شود: هر تغییر بعدی
       لینک‌های منتشرشده را می‌شکند. */
    if (res.profile?.slug) setSavedSlug(res.profile.slug)
    const saved = (res.profile?.data as typeof profile | undefined) ?? profile
    try { saveTechnicianProfile({ ...profile, ...saved }) } catch { /* کش مرورگر پر است */ }
    setForm(f => ({ ...f, ...saved }))
    setSaved(true); setErr('')
  }

  if (!_hydrated || !loaded) return null



  if (!isTechnician) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-6 text-center font-[Vazirmatn,Tahoma,sans-serif]">
        <div className={`${CARD} max-w-[420px]`}>
          <Wrench size={26} className="mx-auto mb-3 text-[#6F6A5C]" />
          <h1 className="text-[16px] font-semibold">این صفحه مخصوص متخصصان خدمات فنی است</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#5B564B]">برای ساختن پروفایل، اول باید نقش «خدمات فنی» را بگیرید</p>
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
    <div dir="rtl" className="min-h-screen bg-[#F7F5F0] pb-24 text-[#1C1B17] font-[Vazirmatn,Tahoma,sans-serif]">
      <div className="mx-auto max-w-[900px] px-4 pt-6 sm:px-6">

        {/* سربرگ */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[19px] font-semibold">پنل متخصص خدمات فنی</h1>
            <p className="mt-1 text-[12.5px] text-[#6F6A5C]">هرچه این‌جا وارد کنید، همان در دایرکتوری و پروفایل عمومی شما دیده می‌شود</p>
          </div>
          <Link href={`/services/${form.slug}`} className={LQ_BTN}>
            <ArrowLeft size={14} /> مشاهده‌ی پروفایل
          </Link>
        </div>

        <form onSubmit={submit} className="space-y-5">

          {/* وضعیت تأیید — هویت، مدارک و ایمیل */}
          <VerificationBadges />


          {/* ═══ هویت حرفه‌ای ═══ */}
          <section className={CARD}>
            <h2 className="mb-4 text-[14.5px] font-semibold">هویت حرفه‌ای</h2>

            {/* عکس پروفایل */}
            <div className="mb-5 flex items-center gap-4">
              <div className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-full border-2 border-[rgba(10,102,194,0.45)] bg-gradient-to-bl from-[#FFFDF9] to-[#F5EFE4] shadow-[0_8px_22px_rgba(154,110,56,0.16)]">
                {form.photo
                  ? <img loading="lazy" decoding="async" src={form.photo} alt="" className="h-full w-full object-cover" />
                  : <span className="flex h-full w-full items-center justify-center text-[30px] font-bold text-[#0A66C2]">{(form.name || 'م').slice(0, 1)}</span>}
              </div>
              <div className="flex flex-col gap-2">
                <input ref={photoRef} type="file" accept="image/*" className="hidden"
                  onChange={async e => {
                    const f = e.target.files?.[0]; if (!f) return
                    setBusy(true)
                    try { set('photo', await compressImage(f, 480, 0.82)) }
                    catch { setErr('عکس خوانده نشد') }
                    finally { setBusy(false); e.target.value = '' }
                  }} />
                <button type="button" onClick={() => photoRef.current?.click()} className={LQ_BTN} disabled={busy}>
                  <Images size={14} /> {form.photo ? 'تغییر عکس پروفایل' : 'آپلود عکس پروفایل'}
                </button>
                {form.photo && (
                  <button type="button" onClick={() => set('photo', '')} className="text-right text-[11.5px] font-semibold text-[#B23B2E]">حذف عکس</button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]" htmlFor="tech-name">نام و نام‌خانوادگی</label>
                {/* ⚠️ قفل: نام از حسابِ کاربری می‌آید. اگر این‌جا
                    قابل تایپ بماند، نامِ پروفایلِ عمومی با نامِ
                    احرازشده یکی نمی‌ماند و «تایید هویت» بی‌معنا
                    می‌شود.
                    ⚠️ `readOnly` نه `disabled`: مقدارِ غیرفعال در
                    ترتیب Tab نمی‌آید و صفحه‌خوان ردش می‌کند —
                    کاربر باید بتواند بخواند و کپی کند. */}
                <input
                  id="tech-name" className={`${INPUT} cursor-not-allowed bg-[#F4F2ED] text-[#5B564B]`}
                  value={form.name} readOnly aria-readonly="true"
                  placeholder="از حساب کاربری" />
                <p className="mt-1 text-[11px] text-[#8A8577]">
                  از حساب کاربری‌تان می‌آید، برای تغییر، به تنظیمات حساب بروید
                </p>
              </div>
              {/* نامِ برند/تیم — مثلِ نامِ فروشگاه: اگر پر شود، روی کارت و صفحه
                  جای نامِ شخص می‌نشیند و نامِ شخص زیرش می‌آید */}
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]" htmlFor="tech-brand">نام برند / تیم / کارگاه <span className="font-normal text-[#8A8577]">(اختیاری)</span></label>
                <input
                  id="tech-brand" className={INPUT} maxLength={60}
                  value={form.brand ?? ''} onChange={e => set('brand', e.target.value)}
                  placeholder="مثال: Arta Team" />
                <p className="mt-1 text-[11px] text-[#8A8577]">
                  به‌جای نام شما نمایش داده می‌شود؛ نام شما زیرش می‌آید
                </p>
              </div>
              {/* ⚠️ «عنوان تخصصی» حذف شد: این صفحه فقط یک نوع پروفایل
                  دارد و عنوانش همیشه «خدمات فنی» است. فیلدِ آزاد فقط
                  متن‌های ناهمگون می‌ساخت («تعمیرکار»، «متخصص چوب»، …)
                  که زیر نامِ همه با هم فرق می‌کرد. مقدارش در `submit`
                  ثابت گذاشته می‌شود. */}
                            {/* نشانی اختصاصی سایت — همان چیزی که پنل باشگاه از اول داشت */}
              <div className="sm:col-span-2">
                <ProfileSlugField
                  kind="technician" value={form.slug} savedSlug={savedSlug}
                  onChange={v => setForm(f => ({ ...f, slug: v }))}
                  suggestFrom={form.name}
                />
              </div>
<div className="sm:col-span-2">
                {/* ⚠️ یک جعبه به‌جای دو دراپ‌داون زنجیره‌ای — همان شکلی
                    که فیلترِ شهرِ «خدمات فنی» و «شهرهای تحت پوشش»
                    دارند: شهر تایپ می‌شود و استانش کم‌رنگ کنارش
                    می‌آید. هم جای کمتری می‌گیرد، هم یک مرحله کمتر
                    است، هم با بقیه‌ی سایت یکی می‌شود. */}
                <ProvinceCitySelect
                  variant="box" label="شهر"
                  value={{ province: form.province, city: form.city }}
                  onChange={v => { set('province', v.province); set('city', v.city) }}
                  required
                />
              </div>
              <div>
                {/* ورودی متنی آزاد جای خود را به انتخاب از باشگاه‌های
                    ثبت‌شده داد: عضویت روی `club_members` می‌نشیند و
                    شمارش اعضای باشگاه از همان‌جا می‌آید. با نام دستی،
                    آن عدد هیچ‌وقت درست نمی‌شد. */}
                <ClubPicker label="باشگاه / مجموعه‌ی همکار" />
              </div>
              <div>
                <CoverageCitySelect
                  value={form.coverage}
                  onChange={v => set('coverage', v)} />
              </div>

              {/* ── نحوه و زمان ارائه‌ی خدمات ──
                  ⚠️ هیچ‌کدام اجباری نیست و هیچ‌کدام پیش‌فرض «بله» ندارد:
                  چیزی که متخصص نگفته، در صفحه‌ی عمومی ساخته نمی‌شود. */}
              {/* ⚠️ `fieldset`/`legend` نه `div`/`span`: دو چک‌باکس یک
                  پرسش واحدند و صفحه‌خوان باید آن پرسش را پیش از هر
                  گزینه بخواند. */}
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 block text-[12.5px] font-semibold text-[#5B564B]">خدمات را چطور ارائه می‌دهید؟</legend>
                <div className="flex flex-wrap gap-2">
                  {([['onsite', 'در محل شما'], ['workshop', 'پذیرش در کارگاه']] as const).map(([k, label]) => (
                    /* ⚠️ ورودی `sr-only` است، پس فوکوس کیبورد روی چیزی
                       می‌نشیند که دیده نمی‌شود. حلقه باید روی همین
                       برچسب بیفتد وگرنه کاربر کیبورد گم می‌شود. */
                    <label key={k}
                      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold-deep ${form[k] ? 'border-gold/[.55] bg-gold/[.09] text-[#2B2822]' : 'border-[#E7E2D6] bg-white text-[#5B564B]'}`}>
                      <input type="checkbox" className="sr-only" checked={form[k]}
                        onChange={e => set(k, e.target.checked)} />
                      {/* رنگ تنها نشانه نیست — تیک هم می‌آید */}
                      <span aria-hidden
                        className={`grid size-5 place-items-center rounded-md border-2 ${form[k] ? 'border-gold-deep bg-gold-deep text-white' : 'border-[#D9D2C2] bg-white text-transparent'}`}>
                        <Check size={13} />
                      </span>
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]" htmlFor="tech-hours">ساعت کاری</label>
                <input id="tech-hours" className={INPUT} value={form.hours}
                  aria-describedby="tech-hours-help"
                  onChange={e => set('hours', e.target.value)}
                  placeholder="مثال: شنبه تا چهارشنبه، ۱۰ تا ۲۰ — پنجشنبه تا ۱۴" />
                <p id="tech-hours-help" className="mt-1.5 text-[11.5px] leading-[1.9] text-[#6F6A5C]">
                  خالی بگذارید اگر ساعت ثابتی ندارید؛ در این حالت اصلا نمایش داده نمی‌شود
                </p>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]">معرفی یک‌خطی *</label>
                <input className={INPUT} value={form.intro} onChange={e => set('intro', e.target.value)} placeholder="مثال: پارچه‌کشی مسابقه‌ای و رگلاژ میلی‌متری…" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]">درباره من <span className="font-normal text-[#A69F8E]">— هر پاراگراف با یک خط خالی جدا شود</span></label>
                <textarea className={`${INPUT} min-h-[110px] leading-7`} value={aboutText} onChange={e => { setAboutText(e.target.value); setSaved(false) }} placeholder="سابقه، زمینه‌ی تخصص و نوع خدمات…" />
              </div>
            </div>
          </section>

          {/* ═══ خدمات ═══
              ⚠️ همان کاتالوگی که در پروفایل عمومی دیده می‌شود، فقط
              قابل انتخاب. هر دو از `lib/tech-services` می‌خوانند، پس
              نمی‌توانند از هم جدا بیفتند. */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">خدمات فنی من *</h2>
            <p className="mb-4 text-[12.5px] leading-[1.9] text-[#6F6A5C]">
              فقط چیزهایی را انتخاب کنید که واقعا انجام می‌دهید؛ همین‌ها در صفحه‌ی
              عمومی شما دیده می‌شوند
            </p>
            <ServicePicker
              selected={pickedIds} onChange={onPickServices}
              legacy={keptLegacy}
              onLegacyChange={next => set('services', idsToStored(pickedIds, next))} />
          </section>

          {/* ═══ تماس ═══ */}
          <section className={CARD}>
            <h2 className="mb-4 text-[14.5px] font-semibold">راه‌های ارتباطی</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]">شماره تماس *</label>
                <input className={INPUT} dir="ltr" style={{ textAlign: 'right' }} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="09xxxxxxxxx" />
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]">واتساپ</label>
                <input className={INPUT} dir="ltr" style={{ textAlign: 'right' }} value={form.whatsapp} onChange={e => set('whatsapp', e.target.value)} placeholder="09xxxxxxxxx" />
              </div>
            </div>
          </section>

          {/* ═══ پروژه‌ها ═══ */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">پروژه‌ها و کارهای انجام‌شده</h2>
            <p className="mb-4 text-[12px] text-[#6F6A5C]">به‌شکل پرتفولیو در پروفایل شما نمایش داده می‌شود</p>

            {form.projects.length > 0 && (
              <div className="mb-4 space-y-2">
                {form.projects.map(p => (
                  <div key={p.id} className="flex items-center gap-3 rounded-xl border border-[#EFEBE1] bg-[#FAFAF7] p-2.5">
                    <img loading="lazy" decoding="async" src={p.image} alt="" className="h-12 w-16 rounded-lg border border-[#E7E2D6] object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold">{p.title}</div>
                      <div className="text-[11px] text-[#6F6A5C]">{p.service} · {p.city}{p.club ? ` — ${p.club}` : ''}</div>
                    </div>
                    <button aria-label="حذف نمونه‌کار" type="button" onClick={() => set('projects', form.projects.filter(x => x.id !== p.id))}
                      className="rounded-lg p-2 text-[#B23B2E] transition hover:bg-[rgba(178,59,46,0.08)]"><Trash2 size={15} /></button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-dashed border-[#D8D2C4] p-4 sm:grid-cols-2">
              <input className={INPUT} value={prj.title} onChange={e => setPrj(p => ({ ...p, title: e.target.value }))} placeholder="عنوان پروژه — مثال: بازسازی میز اسنوکر" />
              <Select
                value={prj.service} ariaLabel="نوع خدمات" placeholder="نوع خدمات…"
                /* از همان کاتالوگ واحد، نه فهرست دوم هاردکد */
                options={ALL_TECH_SERVICES.map(s => ({ value: s.title, label: s.title }))}
                onChange={v => setPrj(p => ({ ...p, service: v as TechService }))} />
              {/* ⚠️ ورودی متنی آزاد بود. قاعده‌ی پروژه: هرجا شهر از
                  کاربر گرفته می‌شود باید `ProvinceCitySelect` باشد تا
                  املا یکی بماند — وگرنه «تهران» و «تهرا ن» دو شهر
                  متفاوت می‌شوند و فیلتر دایرکتوری آن نمونه‌کار را
                  پیدا نمی‌کند. خالی‌بودن مجاز است: شهر پروفایل
                  پیش‌فرض می‌شود. */}
              <div className="sm:col-span-2">
                <ProvinceCitySelect
                  variant="box"
                  value={{ province: prj.province, city: prj.city }}
                  onChange={v => setPrj(p => ({ ...p, province: v.province, city: v.city }))}
                  label={`شهر نمونه‌کار (پیش‌فرض: ${form.city || '—'})`}
                />
              </div>
              <input className={INPUT} value={prj.club} onChange={e => setPrj(p => ({ ...p, club: e.target.value }))} placeholder="باشگاه / محل انجام (اگر بود)" />
              <input className={`${INPUT} sm:col-span-2`} value={prj.desc} onChange={e => setPrj(p => ({ ...p, desc: e.target.value }))} placeholder="توضیح کوتاه پروژه…" />
              <div className="flex items-center gap-3 sm:col-span-2">
                <input ref={prjImgRef} type="file" accept="image/*" className="hidden" onChange={pickPrjImage} />
                <button type="button" onClick={() => prjImgRef.current?.click()} className={LQ_BTN}><Images size={14} /> {prj.image ? 'تغییر عکس' : 'عکس پروژه'}</button>
                {prj.image && <img loading="lazy" decoding="async" src={prj.image} alt="" className="h-11 w-16 rounded-lg border border-[#E7E2D6] object-cover" />}
                <button type="button" onClick={addProject} className={`${LQ_BTN} mr-auto`} disabled={busy}><Plus size={14} /> افزودن پروژه</button>
              </div>
            </div>
          </section>

          {/* ═══ گالری / آلبوم‌ها ═══ */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">گالری تصاویر — آلبوم‌ها</h2>
            <p className="mb-4 text-[12px] text-[#6F6A5C]">آلبوم بسازید و عکس‌های هر آلبوم را اضافه کنید</p>

            {form.albums.map(name => {
              const photos = form.gallery.filter(g => (g.album ?? '') === name)
              return (
                <div key={name} className="mb-3 rounded-xl border border-[#EFEBE1] bg-[#FAFAF7] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold">{name}</div>
                    <div className="flex items-center gap-2">
                      <input ref={el => { albImgRefs.current[name] = el }} type="file" accept="image/*" multiple className="hidden"
                        onChange={e => { void addAlbumPhotos(name, e.target.files); e.target.value = '' }} />
                      <button type="button" onClick={() => albImgRefs.current[name]?.click()} className={LQ_BTN} disabled={busy}>
                        <Plus size={13} /> عکس
                      </button>
                      <button type="button" onClick={() => removeAlbum(name)} aria-label={`حذف آلبوم ${name}`}
                        className="rounded-lg p-2 text-[#B23B2E] transition hover:bg-[rgba(178,59,46,0.08)]"><Trash2 size={15} /></button>
                    </div>
                  </div>
                  {photos.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {photos.map(g => (
                        <span key={g.id} className="relative">
                          <img loading="lazy" decoding="async" src={g.url} alt="" className="h-16 w-24 rounded-lg border border-[#E7E2D6] object-cover" />
                          <button type="button" onClick={() => removeGalleryItem(g.id)} aria-label="حذف تصویر"
                            className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B23B2E] text-[11px] text-white">×</button>
                        </span>
                      ))}
                    </div>
                  ) : <p className="text-[11.5px] text-[#A69F8E]">هنوز عکسی ندارد</p>}
                </div>
              )
            })}

            {/* عکس‌های بدون آلبوم — در صفحه‌ی عمومی تب «تصاویر» هستند */}
            {form.gallery.some(g => !(g.album ?? '').trim()) && (
              <div className="mb-3 rounded-xl border border-[#EFEBE1] bg-[#FAFAF7] p-3">
                <div className="mb-2 text-[13px] font-semibold">بدون آلبوم</div>
                <div className="flex flex-wrap gap-2">
                  {form.gallery.filter(g => !(g.album ?? '').trim()).map(g => (
                    <span key={g.id} className="relative">
                      <img loading="lazy" decoding="async" src={g.url} alt="" className="h-16 w-24 rounded-lg border border-[#E7E2D6] object-cover" />
                      <button type="button" onClick={() => removeGalleryItem(g.id)} aria-label="حذف تصویر"
                        className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B23B2E] text-[11px] text-white">×</button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-[#D8D2C4] p-4 sm:flex-row">
              <input className={INPUT} value={albTitle} onChange={e => setAlbTitle(e.target.value)} placeholder="نام آلبوم — مثال: پروژه‌های کرمان" />
              <button type="button" onClick={addAlbum} className={`${LQ_BTN} shrink-0`}><Plus size={14} /> ساخت آلبوم</button>
            </div>
          </section>

          {/* ═══ ذخیره ═══ */}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={`${LQ_BTN} px-7 py-3 text-[14px]`} disabled={busy}>
              ذخیره و انتشار پروفایل
            </button>
            {saved && <span className="text-[12.5px] font-semibold text-[#0E7A38]">ذخیره و منتشر شد ✓ — در «خدمات فنی» نمایش داده می‌شود</span>}
            {err && <span className="text-[12.5px] font-semibold text-[#B23B2E]">{err}</span>}
          </div>
        </form>
      </div>
    </div>
  )
}
