'use client'

/* ─────────────────────────────────────────────────────────────
   پنل بازیکن — تکمیل پروفایل حرفه‌ای.
   تک‌تک فیلدهایی که در صفحه‌ی نمایش پروفایل بازیکن دیده می‌شوند
   این‌جا از کاربر گرفته می‌شود: هویت، رشته، رنکینگ، پرچم‌ها،
   باشگاه، تم کارت، تصویر پس‌زمینه، معرفی/بیوگرافی، شروع فعالیت،
   افتخارات (تایم‌لاین)، آلبوم‌ها و برچسب‌ها.
   ───────────────────────────────────────────────────────────── */

import { useEffect, useRef, useState } from 'react'
import Select from '../../../components/ui/Select'
import Link from 'next/link'
import { useAuthStore } from '../../../store/auth.store'
import ProvinceCitySelect from '../../../components/ProvinceCitySelect'
import ProfileSlugField from '../../../components/ProfileSlugField'
import ClubPicker from '../../../components/ClubPicker'
import { provinceOfCity } from '../../../lib/iran-geo'
import { fetchClubOptions, type ClubOption } from '../../../lib/clubs-data'
import { compressImage } from '../../../lib/seller-store'
import { TONES, normalizePlayerMedia, type PlayerHighlight } from '../../../lib/players-data'
import {
  emptyPlayerProfile, findPlayerByOwner, newPlayerSlug, savePlayerProfile,
  type PlayerProfile,
} from '../../../lib/player-store'
import { ProfileLoadSpinner, ProfileLoadError } from '../../../components/profile/ProfileLoadGate'
import { fetchMyProfileResult, saveProfileRemote } from '../../../lib/profiles/client'
import PlayerDisciplines from '../../../components/player/PlayerDisciplines'
import VerificationBadges from '../../../components/VerificationBadges'
import { Plus, Trash2, Images, Trophy, ArrowLeft, Check } from 'lucide-react'

const CARD   = 'rounded-2xl border border-[#E7E2D6] bg-white p-5 shadow-[0_2px_10px_rgba(28,27,23,0.05)]'
const LQ_BTN = 'inline-flex items-center gap-2 rounded-[10px] border border-[rgba(10,102,194,0.34)] bg-[rgba(10,102,194,0.12)] px-4 py-2.5 text-[13px] font-semibold text-[#0A66C2] transition hover:-translate-y-0.5'
const INPUT  = 'w-full rounded-xl border border-[#E7E2D6] bg-[#FAFAF7] px-3.5 py-2.5 text-[13.5px] text-[#1C1B17] outline-none transition focus:border-[#0A66C2] placeholder:text-[11.5px] placeholder:text-[#A69F8E]'
const LABEL  = 'mb-1.5 block text-[12.5px] font-semibold text-[#5B564B]'
const rid = () => Math.random().toString(36).slice(2, 9)

const TONE_LABEL: Record<keyof typeof TONES, string> = {
  felt: 'نمد سبز', night: 'شب سرمه‌ای', bronze: 'برنز طلایی',
}

export default function PlayerDashboard() {
  const { user, _hydrated } = useAuthStore()

  const [form, setForm]   = useState<PlayerProfile>(() => emptyPlayerProfile('draft'))
  const [bioText, setBioText] = useState('')
  const [tagInput, setTagInput] = useState('')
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

  const sceneRef = useRef<HTMLInputElement>(null)
  const photoRef = useRef<HTMLInputElement>(null)
  const albImgRefs = useRef<Record<string, HTMLInputElement | null>>({})

  /* فرم‌های افزودنی */
  const [hl, setHl]   = useState({ year: '', title: '' })
  const [albTitle, setAlbTitle] = useState('')
  const [clubOptions, setClubOptions] = useState<ClubOption[]>([])
  useEffect(() => { fetchClubOptions().then(setClubOptions) }, [])

  const isPlayer = !!user && [user.primaryRole, ...(user.secondaryRoles ?? [])].includes('player')

  useEffect(() => {
    if (!_hydrated) return
    /* گاردِ پاسخِ کهنه: خروجِ کاربر یا «تلاش دوباره» وسطِ بارگذاری
       نباید بگذارد پاسخِ درخواستِ قبلی وضعیتِ تازه را خراب کند. */
    let alive = true
    setLoadErr(false)
    if (user) {
      const mine = findPlayerByOwner(user)
      const authName = [user.firstName, user.lastName].filter(Boolean).join(' ')
      const base = mine ?? { ...emptyPlayerProfile(newPlayerSlug(), user.id, user.phone ?? ''), name: authName }
      setForm(base)
      setBioText(base.bio.join('\n\n'))

      /* نسخه‌ی سرور مقدم است؛ پروفایل محلی قدیمی یک‌بار بالا می‌رود */
      void (async () => {
        const res = await fetchMyProfileResult<PlayerProfile>('player')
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
        /* ⚠️ ردیف سرور می‌تواند هنوز آلبوم شیئی پیش از مهاجرت داشته
           باشد؛ بدون این تبدیل پنل روی `x.trim` می‌شکند و اولین ذخیره
           عکس‌های داخل آلبوم‌ها را دور می‌ریزد. */
        const merged = { ...base, ...remote.data, ...normalizePlayerMedia(remote.data), slug: remote.slug }
        setForm(merged)
        setBioText((merged.bio ?? []).join('\n\n'))
      })()
    }
    setLoaded(true)
    /* ⚠️ بدونِ کاربر چیزی برای خواندن نیست؛ بدونِ این، گاردِ
       «تا نسخه‌ی سرور نرسیده فرم باز نشود» یک اسپینرِ ابدی می‌شد. */
    if (!user) setSavedSlug('')
    return () => { alive = false }
  }, [_hydrated, user?.id, reloadKey])

  const set = <K extends keyof PlayerProfile>(k: K, v: PlayerProfile[K]) => {
    setForm(f => ({ ...f, [k]: v })); setSaved(false); setErr('')
  }

  /* آواتار کوچک نمایش داده می‌شود؛ ۶۰۰px کافی است و بار شبکه‌ی
     کند را چند برابر کم می‌کند. */
  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    setBusy(true)
    try { set('photo', await compressImage(f, 600, 0.72)) }
    catch { setErr('عکس خوانده نشد') }
    finally { setBusy(false); e.target.value = '' }
  }

  const pickScene = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    setBusy(true)
    try { set('scene', await compressImage(f, 1600, 0.7)) }
    catch { setErr('عکس خوانده نشد') }
    finally { setBusy(false); e.target.value = '' }
  }

  const addTag = () => {
    const v = tagInput.trim()
    if (!v || form.tags.includes(v)) { setTagInput(''); return }
    set('tags', [...form.tags, v]); setTagInput('')
  }

  const addHighlight = () => {
    if (!hl.year.trim() || !hl.title.trim()) { setErr('سال و عنوان افتخار لازم است'); return }
    const item: PlayerHighlight = { year: hl.year.trim(), title: hl.title.trim() }
    set('highlights', [...form.highlights, item]); setHl({ year: '', title: '' })
  }

  /* ── آلبوم‌ها ──
     همان مدل بقیه‌ی نقش‌ها: نام‌ها در `albums` و خود عکس در
     `gallery` با برچسب نام آلبوم. با دو مدل جدا، عکسی که از
     صفحه‌ی عمومی اضافه می‌شد در پنل دیده نمی‌شد. */
  /* ── رسانه همان لحظه ذخیره می‌شود (آبانِ ۱۴۰۵) ──
     تا امروز عکسِ آلبوم فقط در فرم می‌ماند تا «ذخیره»ی پایینِ صفحه — و اگر
     زده نمی‌شد یا اعتبارسنجیِ فیلدِ دیگری (نام لاتین، معرفی…) ردش می‌کرد،
     آلبوم روی صفحه‌ی عمومی خالی می‌ماند. حالا وقتی پروفایل روی سرور هست،
     فقط `gallery` و `albums` روی *نسخه‌ی سرور* عوض و ذخیره می‌شوند —
     بقیه‌ی ویرایش‌های ذخیره‌نشده‌ی فرم بی‌اجازه نمی‌روند. پروفایلِ تازه
     (هنوز ذخیره نشده) همان رفتارِ قبلی را دارد: با «ذخیره» می‌رود. */
  /* ⚠️ «عملیات»، نه «آرایه‌ی نهایی»: هر تغییر (افزودن/حذف/برچسب) روی
     *نسخه‌ی تازه‌ی سرور* اعمال می‌شود، نه روی گالریِ حافظه‌ی پنل — وگرنه
     عکسی که از صفحه‌ی عمومی اضافه شده بود با اولین تغییرِ پنل پاک می‌شد.
     و پشتِ‌سرِ‌هم (صف): دو ذخیره‌ی هم‌زمان ترتیبِ رسیدن را تضمین نمی‌کنند
     و حذفِ وسطِ آپلود عکس را برمی‌گرداند. شکست ⟵ فرم به حقیقتِ سرور برمی‌گردد. */
  type Media = { gallery: PlayerProfile['gallery']; albums: string[] }
  const mediaQ = useRef<Promise<unknown>>(Promise.resolve())
  const [mediaBusy, setMediaBusy] = useState(0)
  const mutateMedia = (op: (m: Media) => Media): Promise<boolean> => {
    /* خوش‌بینانه در فرم — با تابعِ به‌روزکننده، نه بستارِ کهنه */
    setForm(f => ({ ...f, ...op({ gallery: f.gallery, albums: f.albums }) }))
    setSaved(false); setErr('')
    if (!savedSlug) return Promise.resolve(true)   // پروفایلِ تازه: با «ذخیره»ی اصلی می‌رود
    const run = async (): Promise<boolean> => {
      const cur = await fetchMyProfileResult<PlayerProfile>('player')
      if (cur.state !== 'found') { setErr('ذخیره‌ی گالری انجام نشد — اتصال را بررسی کنید و دوباره امتحان کنید'); return false }
      const base = normalizePlayerMedia(cur.profile.data)
      const next = op({ gallery: base.gallery, albums: base.albums })
      const res = await saveProfileRemote('player', cur.profile.slug,
        { ...cur.profile.data, gallery: next.gallery, albums: next.albums } as unknown as Record<string, unknown>)
      if (!res.ok) {
        setErr(res.message ?? 'ذخیره‌ی گالری انجام نشد')
        setForm(f => ({ ...f, gallery: base.gallery, albums: base.albums }))
        return false
      }
      /* نشانیِ Storage جای data:URL — وگرنه ذخیره‌ی بعدی دوباره آپلود می‌کرد */
      const saved = res.profile?.data ? normalizePlayerMedia(res.profile.data as Record<string, unknown>) : next
      setForm(f => ({ ...f, gallery: saved.gallery, albums: saved.albums }))
      return true
    }
    setMediaBusy(n => n + 1)
    const p = mediaQ.current.then(run, run).finally(() => setMediaBusy(n => n - 1))
    mediaQ.current = p
    return p
  }

  const addAlbum = () => {
    const n = albTitle.trim()
    if (!n) { setErr('نام آلبوم لازم است'); return }
    if (form.albums.some(x => x.trim() === n)) { setErr('آلبومی با همین نام هست'); return }
    setAlbTitle('')
    void mutateMedia(m => (m.albums.includes(n) ? m : { ...m, albums: [...m.albums, n] }))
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
      void mutateMedia(m => ({ ...m, gallery: [...m.gallery, ...items] }))
    } catch { setErr('آپلود نشد، دوباره تلاش کنید') }
    finally { setBusy(false) }
  }
  const removeGalleryItem = (id: string) => {
    void mutateMedia(m => ({ ...m, gallery: m.gallery.filter(g => g.id !== id) }))
  }
  /* حذف آلبوم فقط برچسب را برمی‌دارد؛ عکس در گالری می‌ماند */
  const removeAlbum = (name: string) => {
    void mutateMedia(m => ({
      albums: m.albums.filter(x => x !== name),
      gallery: m.gallery.map(g => (g.album === name ? { ...g, album: undefined } : g)),
    }))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim())   { setErr('نام و نام‌خانوادگی لازم است'); return }
    if (!form.nameEn.trim()) { setErr('نام لاتین لازم است'); return }
    if (!form.city)          { setErr('شهر را انتخاب کنید'); return }
    if (form.disciplines.length === 0) { setErr('حداقل یک رشته را انتخاب کنید'); return }
    if (!form.intro.trim())  { setErr('معرفی کوتاه لازم است'); return }

    const profile = {
      ...form,
      ownerId: user?.id || form.ownerId,
      ownerPhone: user?.phone || form.ownerPhone,
      nameEn: form.nameEn.trim().toUpperCase(),
      bio: bioText.split(/\n{2,}/).map(s => s.trim()).filter(Boolean),
      status: 'approved' as const,
    }

    /* منبع حقیقت سرور است؛ localStorage فقط کش همین مرورگر می‌ماند.
       تا پیش از این فقط localStorage نوشته می‌شد و پنل ادمین پروفایل را
       اصلا نمی‌دید. */
    if (savedSlug === null) { setErr('نشانی اختصاصی هنوز خوانده نشده — چند لحظه صبر کنید یا صفحه را تازه کنید'); return }
    const res = await saveProfileRemote('player', profile.slug, profile as unknown as Record<string, unknown>)
    /* صفحه‌ی همین بازیکن را مدیر پیش‌تر ساخته ⟵ به همان صفحه برای «درخواست مالکیت» (آذرِ ۱۴۰۵) */
    if (!res.ok && res.claimHref) { window.location.assign(`${res.claimHref}#claim`); return }
    if (!res.ok) { setErr(res.message ?? 'ذخیره روی سرور انجام نشد'); return }

    /* از این لحظه نشانی منتشر شده و قفل می‌شود: هر تغییر بعدی
       لینک‌های منتشرشده را می‌شکند. */
    if (res.profile?.slug) setSavedSlug(res.profile.slug)
    const saved = (res.profile?.data as typeof profile | undefined) ?? profile
    try { savePlayerProfile({ ...profile, ...saved }) } catch { /* کش مرورگر پر است */ }
    setForm(f => ({ ...f, ...saved }))
    setSaved(true); setErr('')
  }

  if (!_hydrated || !loaded) return null



  if (!isPlayer) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-6 text-center font-[Vazirmatn,Tahoma,sans-serif]">
        <div className={`${CARD} max-w-[420px]`}>
          <Trophy size={26} className="mx-auto mb-3 text-[#6F6A5C]" />
          <h1 className="text-[16px] font-semibold">این صفحه مخصوص بازیکنان است</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#5B564B]">برای ساختن پروفایل بازیکن، اول باید نقش «بازیکن» را بگیرید</p>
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

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[19px] font-semibold">پنل بازیکن</h1>
            <p className="mt-1 text-[12.5px] text-[#6F6A5C]">هرچه این‌جا وارد کنید، همان در پروفایل عمومی شما در بخش «بازیکنان» دیده می‌شود</p>
          </div>
          <Link href={`/players/${form.slug}`} className={LQ_BTN}>
            <ArrowLeft size={14} /> مشاهده‌ی پروفایل
          </Link>
        </div>

        <form onSubmit={submit} className="space-y-5">

          {/* وضعیت تأیید — هویت، مدارک و ایمیل */}
          <VerificationBadges />


          {/* ═══ هویت بازیکن ═══ */}
          <section className={CARD}>
            <h2 className="mb-4 text-[14.5px] font-semibold">هویت بازیکن</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL}>نام و نام‌خانوادگی *</label>
                <input className={INPUT} value={form.name} onChange={e => set('name', e.target.value)} placeholder="مثال: آرمان توکلی" />
              </div>
              <div>
                <label className={LABEL}>نام لاتین *</label>
                <input className={INPUT} dir="ltr" style={{ textAlign: 'right' }} value={form.nameEn} onChange={e => set('nameEn', e.target.value)} placeholder="ARMAN TAVAKOLI" />
              </div>
              <div className="sm:col-span-2">
                <PlayerDisciplines
                  value={{ gender: form.gender, entries: form.disciplines }}
                  onChange={v => {
                    setForm(f => ({
                      ...f, gender: v.gender, disciplines: v.entries,
                      /* رشته‌ی اصلی برای صفحاتی که هنوز تک‌رشته‌اند */
                      discipline: (v.entries.find(e => e.discipline !== 'highball')?.discipline ?? f.discipline) as PlayerProfile['discipline'],
                    }))
                    setSaved(false); setErr('')
                  }}
                />
              </div>
                            {/* نشانی اختصاصی سایت — همان چیزی که پنل باشگاه از اول داشت */}
              <div className="sm:col-span-2">
                <ProfileSlugField
                  kind="player" value={form.slug} savedSlug={savedSlug}
                  onChange={v => setForm(f => ({ ...f, slug: v }))}
                  suggestFrom={form.name}
                />
              </div>
<div className="sm:col-span-2">
                <ProvinceCitySelect
                  value={{ province: form.province || provinceOfCity(form.city) || '', city: form.city }}
                  onChange={v => { setForm(f => ({ ...f, province: v.province, city: v.city })); setSaved(false); setErr('') }}
                  required cityLabel="شهر" provinceLabel="استان"
                />
              </div>
              <div className="sm:col-span-2">
                <ClubPicker />
              </div>
              <div>
                <label className={LABEL}>کشور</label>
                <input className={INPUT} value={form.country} onChange={e => set('country', e.target.value)} placeholder="ایران" />
              </div>
              {/* ── رتبه‌ی رنکینگ ملی این‌جا نیست ──
                  رنکینگ را فدراسیون تعیین می‌کند و ادمین در
                  /admin/rankings واردش می‌کند. فیلد آزاد یعنی هر
                  بازیکنی می‌توانست خودش را «رتبه‌ی ۱» معرفی کند. */}
              <div>
                <label className={LABEL}>باشگاه محل تمرین</label>
                {/* فقط باشگاه‌های ثبت‌شده (همان لیست صفحه‌ی /clubs) */}
                <Select
                  value={form.clubName} ariaLabel="باشگاه" placeholder="انتخاب باشگاه…"
                  options={[
                    ...clubOptions.map(c => ({ value: c.name, label: c.name, hint: c.city })),
                    ...(form.clubName && !clubOptions.some(c => c.name === form.clubName)
                      ? [{ value: form.clubName, label: form.clubName }] : []),
                  ]}
                  onChange={v => set('clubName', v)} />
              </div>
              <div>
                <label className={LABEL}>شروع فعالیت</label>
                <input className={INPUT} value={form.careerStart} onChange={e => set('careerStart', e.target.value)} placeholder="مثال: ۱۳۹۴" />
              </div>
              {/* «ملی‌پوش هستم» و «رده‌ی جوانان» برداشته شدند — هر دو
                  ادعای خوداظهار بودند و هیچ‌کس راستی‌آزمایی‌شان
                  نمی‌کرد. رشته و دسته‌ی بازیکن همان بالا انتخاب
                  می‌شود و همان معیار واقعی است. */}
            </div>
          </section>

          {/* ═══ ظاهر کارت ═══ */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">ظاهر کارت و پس‌زمینه</h2>
            <p className="mb-4 text-[12px] text-[#6F6A5C]">تم رنگی کارت و تصویر پس‌زمینه‌ی سینمایی پروفایل شما</p>
            <div className="mb-4 flex flex-wrap gap-2">
              {(Object.keys(TONES) as (keyof typeof TONES)[]).map(k => {
                const t = TONES[k]
                const on = form.tone === k
                return (
                  <button key={k} type="button" onClick={() => set('tone', k)}
                    className={`inline-flex items-center gap-2 rounded-[10px] border px-3.5 py-2 text-[12.5px] font-semibold transition ${on ? 'border-[rgba(10,102,194,0.5)] bg-[rgba(10,102,194,0.13)] text-[#0A66C2]' : 'border-[#E7E2D6] bg-white text-[#5B564B]'}`}>
                    <span className="h-4 w-7 rounded-md" style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }} />
                    {TONE_LABEL[k]}
                    {on && <Check size={13} />}
                  </button>
                )
              })}
            </div>
              {/* ⚠️ ردیف حالا چهار دکمه و دو پیش‌نمایش دارد؛ بدون
                  شکستن، روی ۳۷۵px برچسب‌ها له می‌شوند. */}
            <div className="flex flex-wrap items-center gap-3">
              <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
              <button type="button" onClick={() => photoRef.current?.click()} className={LQ_BTN} disabled={busy}>
                <Images size={14} /> {form.photo ? 'تغییر عکس پروفایل' : 'آپلود عکس پروفایل'}
              </button>
              {form.photo && (
                <div className="flex items-center gap-3">
                  <img loading="lazy" decoding="async" src={form.photo} alt="پیش‌نمایش عکس پروفایل"
                    className="h-14 w-14 rounded-lg border border-[#E7E2D6] object-cover" />
                  <button type="button" onClick={() => set('photo', '')}
                    className="text-[11.5px] font-semibold text-[#B23B2E]">حذف</button>
                </div>
              )}

              <input ref={sceneRef} type="file" accept="image/*" className="hidden" onChange={pickScene} />
              <button type="button" onClick={() => sceneRef.current?.click()} className={LQ_BTN} disabled={busy}>
                <Images size={14} /> {form.scene ? 'تغییر تصویر پس‌زمینه' : 'آپلود تصویر پس‌زمینه'}
              </button>
              {form.scene && (
                <>
                  <img loading="lazy" decoding="async" src={form.scene} alt="" className="h-14 w-24 rounded-lg border border-[#E7E2D6] object-cover" />
                  <button type="button" onClick={() => set('scene', '')} className="text-[11.5px] font-semibold text-[#B23B2E]">حذف</button>
                </>
              )}
            </div>
          </section>

          {/* ═══ معرفی و بیوگرافی ═══ */}
          <section className={CARD}>
            <h2 className="mb-4 text-[14.5px] font-semibold">معرفی و بیوگرافی</h2>
            <div className="space-y-4">
              <div>
                <label className={LABEL}>معرفی کوتاه (یک خط) *</label>
                <input className={INPUT} value={form.intro} onChange={e => set('intro', e.target.value)} placeholder="مثال: مرد شماره‌ی یک اسنوکر ایران…" />
              </div>
              <div>
                <label className={LABEL}>بیوگرافی <span className="font-normal text-[#A69F8E]">— هر پاراگراف با یک خط خالی جدا شود</span></label>
                <textarea className={`${INPUT} min-h-[120px] leading-7`} value={bioText} onChange={e => { setBioText(e.target.value); setSaved(false) }} placeholder="داستان، مسیر حرفه‌ای و سبک بازی…" />
              </div>
              <div>
                <label className={LABEL}>برچسب‌ها <span className="font-normal text-[#A69F8E]">— برای اتصال به اخبار و ویدیوهای مرتبط</span></label>
                <div className="flex gap-2">
                  <input className={INPUT} value={tagInput} onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} placeholder="مثال: تیم ملی + Enter" />
                  <button type="button" aria-label="افزودن برچسب" onClick={addTag} className={LQ_BTN}><Plus size={14} /></button>
                </div>
                {form.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {form.tags.map(t => (
                      <span key={t} className="inline-flex items-center gap-1 rounded-full border border-[#E7E2D6] bg-[#FAFAF7] px-2.5 py-1 text-[11.5px] font-semibold text-[#5B564B]">
                        {t}
                        <button type="button" onClick={() => set('tags', form.tags.filter(x => x !== t))} className="text-[#B23B2E]">×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ═══ افتخارات ═══ */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">افتخارات و دستاوردها</h2>
            <p className="mb-4 text-[12px] text-[#6F6A5C]">به‌شکل تایم‌لاین در پروفایل نمایش داده می‌شود</p>
            {form.highlights.length > 0 && (
              <div className="mb-4 space-y-2">
                {form.highlights.map((h, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl border border-[#EFEBE1] bg-[#FAFAF7] px-3 py-2.5">
                    <span className="text-[13px] font-bold text-[#0A66C2]">{h.year}</span>
                    <span className="flex-1 text-[13px] font-semibold">{h.title}</span>
                    <button aria-label={`حذف افتخار ${h.title}`} type="button" onClick={() => set('highlights', form.highlights.filter((_, x) => x !== i))}
                      className="rounded-lg p-1.5 text-[#B23B2E] transition hover:bg-[rgba(178,59,46,0.08)]"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-[#D8D2C4] p-4 sm:flex-row">
              <input className={`${INPUT} sm:w-28`} value={hl.year} onChange={e => setHl(h => ({ ...h, year: e.target.value }))} placeholder="سال — ۱۴۰۵" />
              <input className={INPUT} value={hl.title} onChange={e => setHl(h => ({ ...h, title: e.target.value }))} placeholder="عنوان — مثال: قهرمان مسابقات قهرمانی کشور" />
              <button type="button" onClick={addHighlight} className={`${LQ_BTN} shrink-0`}><Plus size={14} /> افزودن</button>
            </div>
          </section>

          {/* بخش «مسابقات و حضورها» برداشته شد — صفحه‌ی عمومی
              دیگر نشانش نمی‌دهد، پس فرمی که خروجی‌اش دیده نمی‌شود
              فقط وقت کاربر را می‌گرفت. */}

          {/* ═══ گالری ═══ */}
          <section className={CARD}>
            <h2 className="mb-1 text-[14.5px] font-semibold">گالری — آلبوم‌ها</h2>
            <p className="mb-4 text-[12px] text-[#6F6A5C]">مثل «آلبوم مسابقات»، «آلبوم تیم ملی»، «آلبوم تمرینات»…</p>
            {form.albums.map(name => {
              const photos = form.gallery.filter(g => (g.album ?? '') === name)
              return (
                <div key={name} className="mb-3 rounded-xl border border-[#EFEBE1] bg-[#FAFAF7] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold">{name}</div>
                    <div className="flex items-center gap-2">
                      <input ref={el => { albImgRefs.current[name] = el }} type="file" accept="image/*" multiple className="hidden"
                        onChange={e => { void addAlbumPhotos(name, e.target.files); e.target.value = '' }} />
                      <button type="button" onClick={() => albImgRefs.current[name]?.click()} className={LQ_BTN} disabled={busy || mediaBusy > 0}>
                        <Plus size={13} /> عکس
                      </button>
                      <button type="button" disabled={busy || mediaBusy > 0} onClick={() => removeAlbum(name)} aria-label={`حذف آلبوم ${name}`}
                        className="rounded-lg p-2 text-[#B23B2E] transition hover:bg-[rgba(178,59,46,0.08)]"><Trash2 size={15} /></button>
                    </div>
                  </div>
                  {photos.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {photos.map(g => (
                        <span key={g.id} className="relative">
                          <img loading="lazy" decoding="async" src={g.url} alt="" className="h-16 w-24 rounded-lg border border-[#E7E2D6] object-cover" />
                          <button type="button" disabled={busy || mediaBusy > 0} onClick={() => removeGalleryItem(g.id)} aria-label="حذف تصویر"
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
                      <button type="button" disabled={busy || mediaBusy > 0} onClick={() => removeGalleryItem(g.id)} aria-label="حذف تصویر"
                        className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B23B2E] text-[11px] text-white">×</button>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-[#D8D2C4] p-4 sm:flex-row">
              <input className={INPUT} value={albTitle} onChange={e => setAlbTitle(e.target.value)} placeholder="نام آلبوم — مثال: آلبوم مسابقات" />
              <button type="button" onClick={addAlbum} disabled={busy || mediaBusy > 0} className={`${LQ_BTN} shrink-0`}><Plus size={14} /> ساخت آلبوم</button>
            </div>
          </section>

          {/* ═══ ذخیره ═══ */}
          {/* روی موبایل دکمه یک سطر کامل می‌گیرد و وسط‌چین است؛
              کنار متن وضعیت فشرده‌شدنش، هم زشت بود هم هدف لمس را
              از ۴۴px کوچک‌تر می‌کرد. */}
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button type="submit"
              className={`${LQ_BTN} w-full justify-center px-7 py-3 text-[14px] sm:w-auto`}
              disabled={busy}>
              ذخیره و انتشار پروفایل
            </button>
            {saved && <span className="text-[12.5px] font-semibold text-[#0E7A38]">ذخیره و منتشر شد ✓ — در بخش «بازیکنان» نمایش داده می‌شود</span>}
            {err && <span className="text-[12.5px] font-semibold text-[#B23B2E]">{err}</span>}
          </div>
        </form>
      </div>
    </div>
  )
}
