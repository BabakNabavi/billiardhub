'use client'

/* ─────────────────────────────────────────────────────────────
   پروفایل عمومی داور — همان طرح صفحه‌ی مربی.

   ── چه چیزی رفت ──
   ۱۰ داور ساختگی روی /referees/1..10 عمومی بودند: نام، مدرک و
   شماره‌ی تلفن قابل شماره‌گیری آدم‌هایی که وجود ندارند. فهرست
   /referees خالی است و هیچ لینکی به آن‌ها نمی‌داد، ولی نشانی‌ها
   زنده بودند. همان کاری که با صفحه‌ی مربی شد.

   هیرو، گالری و خط زمان از `components/profile/*` می‌آیند — یک
   طرح، دو مصرف‌کننده.
   ───────────────────────────────────────────────────────────── */

import { applyImagePatch } from '@/lib/profiles/edit-image'
import { OwnerEditLink } from '@/components/profile/OwnerEditLink'
import { editHrefOf } from '@/lib/profile-edit-links'
import { useChannelPublish, type PublishVideo } from '@/components/media/useChannelPublish'
import { useVideoEdit } from '@/components/media/useVideoEdit'
import { detailTitle, type VideoDetail } from '@/lib/media/video-details'
import { useState, useEffect, useRef } from 'react'
import { csrfToken } from '@/lib/http'
import ProfileHero from '../../../components/profile/ProfileHero'
import ProfileGallery from '../../../components/profile/ProfileGallery'
import GradeLadder from '../../../components/profile/GradeLadder'
import ProfileContactLinks from '../../../components/profile/ProfileContactLinks'
import { useProfileSections } from '@/hooks/use-profile-sections'
import { toFaDigits } from '@/lib/jalali'
import '../../../components/profile/profile-page.css'
import { fetchProfileResult, type PublicProfile } from '../../../lib/profiles/client'
import { useOwnerEdit } from '../../../lib/profiles/use-owner-edit'
import { compressImage } from '../../../lib/seller-store'
import { uploadFile } from '../../../lib/supabase'
import { videoMeta, formatDuration } from '../../../lib/video-thumb'
/* ⚠️ prompt/confirm بومی در این پروژه ممنوع است (گارد ایستا دارد):
   جریان را قفل می‌کنند، استایل سایت را نمی‌گیرند و روی وب‌ویو
   اپ رفتارشان یکسان نیست. `askText`/`ask` همان کار را با پنجره‌ی
   خود سایت می‌کنند. */
import { ask, notify } from '../../../lib/ui/dialogs'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { useProfileImageViewer } from '@/components/ProfileImageViewer'
import { useProfileVideoViewer } from '@/components/profile/ProfileVideoViewer'
import { normalizeDigits, keepLatinProps } from '@/lib/text-fa'

import {
  getRefereeProfile, badgeFromGrades, disciplineLabel, GRADES,
  type RefereeProfile,
} from '../../../lib/referee-store'

/* ترتیبِ نوارِ تب. بیرونِ کامپوننت چون مرجعش باید بین رندرها یکی بماند. */
const SECTION_IDS = ['credentials', 'about', 'media', 'contact'] as const

/* همان سقفی که پنل اعمال می‌کند */
const MAX_VIDEO_MB = 250

/* ─── انواع ─── */
interface GImg  { id:string; url:string; caption:string; album?:string }
/* `url` نشانی فایل است؛ ردیف قدیمی فقط بندانگشتی دارد و کارت
   بی‌پخش رندر می‌شود. */
interface VItem { id:string; url?:string; thumbnail:string; title:string; duration:string; album?:string }

/* دقیقا همان چیزی که پنل داور ذخیره می‌کند، نه یک ابرمجموعه.
   فیلدهای مرده‌ی نسخه‌ی قبلی (افتخارات، استوری، رنگ نشان) با
   حذف داده‌ی نمایشی رفتند. */
interface RefereeView {
  id:string; name:string; city:string; verified:boolean
  photo?:string; coverImage?:string
  bio:string; fullBio:string
  disciplines:string[]
  phone:string; whatsapp:string; instagram?:string; telegram?:string
  gallery:GImg[]; videos:VItem[]
}

function mapLocalToView(p: RefereeProfile): RefereeView {
  return {
    id: p.slug,
    name: `${p.firstNameFa} ${p.lastNameFa}`.trim(),
    city: p.city,
    verified: p.verified,
    photo: p.photo || undefined,
    coverImage: p.coverImage || undefined,
    bio: p.shortBio,
    fullBio: p.fullBio,
    /* ⚠️ `?? []`: این نگاشت حالا روی سرور هم اجرا می‌شود؛ ردیفِ قدیمیِ بی‌این آرایه دیگر کلِ صفحه را می‌اندازد، نه فقط مرورگر را */
    disciplines: p.disciplines ?? [],
    phone: p.phone,
    whatsapp: p.whatsapp,
    instagram: p.instagram || undefined,
    telegram: p.telegram || undefined,
    gallery: p.gallery.map(g => ({ id: g.id, url: g.url, caption: g.caption, album: g.album })),
    videos: p.videos.map(v => ({ id: v.id, url: v.url, thumbnail: v.thumbnail, title: v.title, duration: v.duration, album: v.album })),
  }
}

/* ─── Page ─── */
/* همان شکلی که پاسخِ API در اثرِ پایین می‌گیرد */
const fromRemote = (p: PublicProfile<RefereeProfile>): RefereeProfile => ({ ...p.data, slug: p.slug, verified: p.verified })

export function RefereeProfileClient({ initial }: { initial: PublicProfile<RefereeProfile> | null }) {
  const { id } = useParams<{id:string}>()
  /* پروفایلِ تأییدشده همراهِ HTML می‌آید (page.tsx) ⟵ بی‌اسکلت و بی‌پرش (آذرِ ۱۴۰۵).
     درخواستِ مرورگرِ پایین همچنان می‌رود و مالکیت و نسخه‌ی تازه را می‌آورد؛
     دکمه‌های ویرایش تا آن پاسخ بسته‌اند (ownerId فقط از همان پاسخ)؛ ذخیره هم تا تأییدِ سرور
     نسخه‌ی کاملِ مالک را زیرِ نسخه‌ی صفحه می‌گذارد (useOwnerEdit). */
  const [localP, setLocalP]   = useState<RefereeProfile | null>(() => (initial ? fromRemote(initial) : null))
  const [checked, setChecked] = useState(initial != null)
  /* با نسخه‌ی سرور، کشِ محلی رویش نمی‌نشیند — کهنه‌تر از سرور است */
  const hadServer = useRef(initial != null)
  /* شبکه شکست، نه اینکه پروفایل نباشد — بدون این، قطعی اینترنت
     پیام «این داور وجود ندارد» می‌گرفت. */
  const [netFail, setNetFail] = useState(false)
  /* مالک ردیف — از ستون سرور، نه از داده‌ی داخل فرم. فقط برای
     نشان‌دادن دکمه‌های ویرایش؛ اجازه‌ی واقعی روی سرور سنجیده می‌شود. */
  const [ownerId, setOwnerId] = useState<string | null>(null)
  /* پرچم قطعی سرور — مقایسه‌ی مرورگر فقط فالبک است */
  const [mine, setMine] = useState<boolean | undefined>(undefined)
  const [vidBusy, setVidBusy] = useState(false)
  /* انتشار در بیلیارد مدیا — پنجره فقط وقتی باز می‌شود که کانال
     همین نقش نباشد. آپلود گالری هرگز به نتیجه‌اش وابسته نیست. */
  const [reloadKey, setReloadKey] = useState(0)

  /* ── چرا سرور هم خوانده می‌شود ──
     این صفحه فقط `localStorage` را می‌دید، یعنی پروفایل تنها در
     مرورگر خود صاحبش دیده می‌شد. حافظه‌ی محلی اول می‌آید چون فوری
     است؛ پاسخ سرور رویش می‌نشیند. */
  useEffect(() => {
    setNetFail(false)
    if (!id) { setChecked(true); return }
    if (!hadServer.current) setLocalP(getRefereeProfile(id))
    /* بازدیدکننده‌ی بی‌نشست با نسخه‌ی سرور (آذرِ ۱۴۰۵): همه‌چیز همراهِ HTML آمده و این
       درخواست فقط «مالکِ من است؟» را می‌پرسید — برای مهمان همیشه «نه». روی شبکه‌ی کند
       یعنی همان پروفایل دوبار دانلود می‌شد. با نشست (کوکیِ CSRF) همچنان می‌رود. */
    if (hadServer.current && !csrfToken()) return
    let alive = true
    void (async () => {
      try {
        const r = await fetchProfileResult<RefereeProfile>('referee', id)
        if (!alive) return
        if (r.state === 'found') {
          setLocalP({ ...(r.profile.data as RefereeProfile), slug: r.profile.slug, verified: r.profile.verified })
          setOwnerId(r.profile.ownerId)
          setMine(r.isMine === true)
        }
        else if (r.state === 'error') setNetFail(true)
      } catch {
        /* `fetchProfileResult` خودش خطا را می‌گیرد؛ تور ایمنی است
           تا استثنای غیرمنتظره صفحه را به «پیدا نشد» نیندازد. */
        if (alive) setNetFail(true)
      } finally {
        if (alive) setChecked(true)
      }
    })()
    return () => { alive = false }
  }, [id, reloadKey])

  const referee = localP ? mapLocalToView(localP) : null
  const { open: openImage, viewer: imageViewer } = useProfileImageViewer()
  const { open: openVideo, viewer: videoViewer } = useProfileVideoViewer()

  /* ── ویرایش درجا ──
     ⚠️ این فراخوانی *باید* پیش از هر `return` شرطی باشد. یک‌بار
     پایین‌تر — بعد از گارد اسکلت و گارد «پیدا نشد» — نوشته شد و
     صفحه با React #310 («تعداد هوک‌ها عوض شد») سفید می‌شد؛ برای
     همه، نه فقط مالک.

     صاحب پروفایل بدون رفتن به داشبورد عکس/ویدیو/آلبوم اضافه و حذف
     می‌کند. `apply` کل پروفایل را با یک فیلد عوض‌شده ذخیره می‌کند و
     نشانی Storage را که سرور برمی‌گرداند می‌نشاند. */
  const edit = useOwnerEdit<RefereeProfile>('referee', id, localP, ownerId, setLocalP, mine)
  const { gate: channelGate, ask: askChannel, publish: publishToChannel } = useChannelPublish('referee', ownerId ?? undefined, edit.isOwner, notify)

  /* ⚠️ این هوک باید **بالای** returnهای زودهنگام بماند. قبلا پایین‌تر
     بود و نتیجه‌اش این بود که رندر اول (`checked === false`، یعنی
     اسکلت) یک هوک کمتر صدا می‌زد و رندر بعدی — وقتی داده می‌رسید —
     یکی بیشتر. React با خطای #310 کل صفحه را می‌انداخت، پس صفحه‌ی
     مربی و داور *همیشه* بعد از لود شدن می‌ترکید و کاربر «مشکلی پیش
     آمد» می‌دید. هر هوک تازه‌ای هم از این به بعد باید همین‌جا، بالای
     خط `if (!checked)` اضافه شود. */
  /* ── ویرایش عنوان ویدیو ──
     عنوان دو نسخه دارد: ردیف گالری پروفایل و ردیف بیلیارد مدیا.
     هوک دومی را می‌زند، این تابع اولی را. کلید نشانی فایل است،
     چون گالری شناسه‌ی ردیف مدیا را ندارد. */
  /* ⚠️ بالای هر early return — این فایل قبلا دقیقا با یک هوکِ
     زیرِ گارد، خطای React #310 روی سایتِ زنده داد. */
  useProfileSections(SECTION_IDS, [checked, reloadKey])

  const { dialog: videoEditDialog, edit: editVideo } = useVideoEdit(
    async (target, detail) => {
      /* ⚠️ `map` بدون تطبیق هم «موفق» برمی‌گردد. اگر نشانی جور نشود
         (کدگذاری متفاوت، ردیف بی‌url)، هوک «شد» می‌شنید و مدیا را
         عوض می‌کرد در حالی که گالری عنوان قبلی را نشان می‌دهد —
         یعنی دو عنوان برای یک ویدیو. */
      let hit = false
      const ok = await edit.apply(prof => {
        const list = prof.videos ?? []
        hit = list.some(x => x.url === target.url)
        if (!hit) return prof
        return { ...prof, videos: list.map(x => (x.url === target.url ? { ...x, title: detail.title } : x)) }
      })
      return ok && hit
    },
    notify,
  )

  if (!checked) {
    return (
      /* ⚠️ اسکلت باید *چیدمانِ تازه* را بگوید: هیرو ← نوارِ تب ←
         یک ستون. نسخه‌ی قبلی هنوز دو ستونیِ قدیمی بود و لحظه‌ی
         رسیدنِ داده همان پرشی را می‌داد که اسکلت برای نبودنش هست.
         ⚠️ کلاسِ `ch-ch` اجباری است: `.ch-skel-tabs` فقط زیرِ آن
         استایل دارد. */
      <div className="ch-page ch-ch ch-skel" role="status" aria-busy="true" aria-label="در حال بارگذاری پروفایل داور">
        <div className="ch-skel-hero" />
        <div className="ch-skel-tabs" />
        <div className="ch-body"><div className="ch-wrap">
          <div className="ch-skel-line ch-skel-sm" />
          <div className="ch-skel-card" />
        </div></div>
      </div>
    )
  }

  if (!referee) {
    return (
      <div className="lq-stage ch-notfound">
        <div className="lqg ch-notfound-card">
          <h1>{netFail ? 'بارگذاری نشد' : 'این داور پیدا نشد'}</h1>
          <p>{netFail
            ? 'ارتباط با سرور برقرار نشد، اتصال اینترنت را بررسی کنید و دوباره تلاش کنید'
            : 'ممکن است نشانی اشتباه باشد یا پروفایل هنوز تأیید نشده باشد'}</p>
          {/* راه بازگشت در حالت خطا هم می‌ماند — شاید شبکه برنگردد. */}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {netFail && (
              <button type="button" className="btn btn-glass btn-sm" style={{ minHeight: 44 }}
                onClick={() => { setChecked(false); setReloadKey(k => k + 1) }}>تلاش دوباره</button>
            )}
            <Link href="/referees" className="btn btn-glass btn-sm" style={{ minHeight: 44 }}>بازگشت به داوران</Link>
          </div>
        </div>
      </div>
    )
  }

  /* ── داده‌ی مشتق ──
     همه از فیلدهای واقعی می‌آید؛ هیچ عدد ساختگی ساخته نمی‌شود. */
  const badge = localP ? badgeFromGrades(localP.grades) : null
  const grade = badge ? { label: badge.label, dots: badge.dots } : undefined
  const disciplines = referee.disciplines.map(k => ({ label: disciplineLabel(k) }))

  /* بر اساس رتبه مرتب می‌شود نه سال — همان دلیل صفحه‌ی مربی:
     چیپ هیرو از `badgeFromGrades` می‌آید که رتبه‌ای است، و اگر
     خط زمان با سال مرتب شود نشان «بالاترین درجه» به ردیف اشتباه
     می‌چسبد. */
  /* ⚠️ نردبان به *کلید* نیاز دارد نه برچسب: برچسب متنِ نمایشی است و
     ممکن است عوض شود، ولی کلید همان چیزی است که `GRADES` می‌شناسد. */
  /* ⚠️ کلیدی که `GRADES` نمی‌شناسد باید *همین‌جا* بیفتد، نه در
     نردبان: نردبان بی‌صدا ردش می‌کرد ولی آمارِ هیرو می‌شمردش، و
     پروفایلی با کلیدِ ناشناخته «۲ درجه‌ی ثبت‌شده» را کنارِ
     «هنوز درجه‌ای ثبت نشده» نشان می‌داد. */
  const earned = new Map(
    (localP?.grades ?? [])
      .filter(g => GRADES.some(x => x.key === g.key))
      .map(g => [g.key, g.year] as const),
  )

  /* «از سال» = کوچک‌ترین سال واقعی. ارقام فارسی و عربی نرمال
     می‌شوند وگرنه `Number('۱۳۹۸')` برابر NaN است. */
  const sinceYear = (() => {
    const years = (localP?.grades ?? [])
      .map(g => Number(normalizeDigits(String(g.year))))
      .filter(n => Number.isFinite(n) && n > 0)
    return years.length ? String(Math.min(...years)) : ''
  })()

  const paragraphs = (referee.fullBio || referee.bio || '').split(/\n{2,}/).map(s => s.trim()).filter(Boolean)
  const publicUrl = `www.billiardhub.net/referees/${referee.id}`

  const latin = localP ? `${localP.firstNameEn} ${localP.lastNameEn}`.trim().toUpperCase() : ''

  const addImages = async (files: File[], album?: string) => {
    const items = await Promise.all(files.map(async fl => ({
      id: `m${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
      url: await compressImage(fl, 1000, 0.68),
      caption: '',
      /* از داخل آلبوم که اضافه شود، همان‌جا می‌نشیند */
      ...(album ? { album } : {}),
    })))
    await edit.apply(d => ({ ...d, gallery: [...d.gallery, ...items] }))
  }
  /* ── ویدیو از گالری خود کاربر ──
     ⚠️ نسخه‌ی اول نشانی آپارات/یوتیوب می‌پرسید — کاربر درست گفت که
     این اصلا کار این دکمه نیست. حالا مثل عکس فایل انتخاب می‌شود و
     همان مسیر آپلودی می‌رود که پنل استفاده می‌کند
     (`profiles/videos/<userId>/…` در Storage، نه data:URL داخل jsonb
     که ردیف را می‌ترکاند). */
  /* `details` از فرم مشخصات می‌آید (عنوان/دسته/توضیح). تا دیروز
     عنوان نام فایل بود و همان به مدیا می‌رفت. */
  const addVideoFiles = async (files: File[], album?: string, details?: VideoDetail[]) => {
    /* ورودی ترکیبی داخل آلبوم می‌تواند چند ویدیو بدهد؛ یکی‌یکی و
       ترتیبی بالا می‌روند تا هر کدام روی نسخه‌ی تازه‌ی پروفایل بنشیند. */
    setVidBusy(true)
    /* پیام‌ها ته کار یک‌جا داده می‌شوند: `notify` یک نوار است و
       فراخوانی پشت هم فقط آخری را نشان می‌دهد. */
    const skipped: string[] = []
    const shipped: PublishVideo[] = []
    try {
      for (const [i, file] of files.entries()) {
        if (file.size > MAX_VIDEO_MB * 1024 * 1024) { skipped.push(file.name); continue }
        const meta = await videoMeta(file)
        const vid = `v${Date.now()}${Math.random().toString(36).slice(2, 6)}`
        const base = `profiles/videos/${ownerId ?? 'anon'}/${vid}`
        const url = await uploadFile('club-media', file, base)
        if (!url) { skipped.push(file.name); continue }
        const thumb = meta.thumb ? (await uploadFile('club-media', meta.thumb, `${base}-thumb`)) ?? '' : ''
        const ok = await edit.apply(d => ({
          ...d,
          videos: [...d.videos, { id: vid, url, thumbnail: thumb, title: detailTitle(details, i, file), duration: formatDuration(meta.durationSec), ...(album ? { album } : {}) }],
        }))
        /* ذخیره که شکست خورد، ادامه‌ی آپلود فقط فایل یتیم می‌سازد */
        if (!ok) break
        /* ⚠️ فقط ویدیویی که *در گالری ذخیره شد* منتشر می‌شود. پیش‌تر
           این خط بالای `break` بود و ویدیویی که ذخیره‌اش شکست خورده
           بود هم به مدیا می‌رفت: در بیلیارد مدیا زنده، در پروفایل
           نبود، و کاربر پیام «ذخیره انجام نشد» دیده بود. */
        /* «فقط در گالری بماند» یک تصمیم صریح کاربر است */
        if (details?.[i]?.publish !== false) {
          shipped.push({
            title: detailTitle(details, i, file), src: url, thumb, durationSec: meta.durationSec,
            category: details?.[i]?.category, description: details?.[i]?.description,
          })
        }
      }
    } finally {
      setVidBusy(false)
      if (shipped.length) void publishToChannel(shipped, String(referee?.name ?? '')).catch(() => {})
      if (skipped.length) notify(`این ویدیوها اضافه نشدند (سقف ${MAX_VIDEO_MB} مگابایت): ${skipped.join('، ')}`)
    }
  }
  /* ⚠️ نسخه‌ی قبلی نام آلبوم را روی «آخرین عکس بدون آلبوم»
     می‌نشاند، چون آلبوم فقط از روی رسانه‌ها ساخته می‌شد و آلبوم خالی
     ممکن نبود. نتیجه‌اش این بود که آلبوم تازه‌ی خالی، یکی از عکس‌های
     تب تصاویر را با خودش می‌برد. حالا فقط نام اعلام می‌شود. */
  const newAlbum = async (name: string) => {
    const n = name.trim()
    if (!n) return
    await edit.apply(d => {
      const list = d.albums ?? []
      if (list.some(x => x.trim() === n)) return d
      return { ...d, albums: [...list, n] }
    })
  }

  const deleteVideo = async (id: string) => {
    if (!(await ask('این ویدیو حذف شود؟', { body: 'این کار برگشت‌پذیر نیست', confirmLabel: 'حذف' }))) return
    await edit.apply(d => ({ ...d, videos: d.videos.filter(v => v.id !== id) }))
  }
  const editImage = async (id: string, patch: { caption: string; album: string }) => {
    await edit.apply(d => applyImagePatch({ ...d, gallery: d.gallery ?? [] }, id, patch) as typeof d)
  }

  /* ⚠️ با شناسه، نه با اندیس: داخل آلبوم اندیس خانه به زیرمجموعه
     برمی‌گشت و این فیلتر روی کل گالری بود — یعنی حذف از داخل آلبوم
     عکس دیگری را می‌برد. */
  const deleteImage = async (id: string) => {
    if (!(await ask('این تصویر حذف شود؟', { body: 'این کار برگشت‌پذیر نیست', confirmLabel: 'حذف' }))) return
    await edit.apply(d => ({ ...d, gallery: d.gallery.filter(g => g.id !== id) }))
  }

  return (
    <div className="ch-page ch-ch ch-rf">
      {/* ⚠️ آمار فقط چیزی را می‌شمارد که واقعا در پروفایل هست. برای
          داور هیچ «تعداد مسابقه» یا «فینال» در این پروژه ثبت
          نمی‌شود، پس ساخته هم نمی‌شود. */}
      <ProfileHero
        name={referee.name}
        nameLatin={latin || undefined}
        city={referee.city}
        photo={referee.photo}
        cover={referee.coverImage}
        verified={referee.verified}
        grade={grade}
        disciplines={disciplines}
        onOpenPhoto={u => openImage(u, { title: referee.name, alt: `عکس ${referee.name}` })}
        /* صاحبِ صفحه ⟵ پنلِ ویرایش (آذرِ ۱۴۰۵) */
        actions={edit.isOwner ? <OwnerEditLink href={editHrefOf('referee')} /> : undefined}
        role="referee" backHref="/referees" backLabel="داوران"
        publicUrl={publicUrl}
        posterBase="referee"
        stats={
          <ul className="ch-stats">
            {grade && <li><b dir="auto" {...keepLatinProps(grade.label, 'ch-stats-t ch-iso')}>{grade.label}</b><span>بالاترین درجه</span></li>}
            {earned.size > 0 && (
              <li><b>{toFaDigits(String(earned.size))}</b><span>درجه‌ی ثبت‌شده</span></li>
            )}
            {sinceYear && <li><b>{toFaDigits(sinceYear)}</b><span>شروع داوری</span></li>}
            {disciplines.length > 0 && (
              <li><b>{toFaDigits(String(disciplines.length))}</b><span>رشته</span></li>
            )}
            {referee.videos.length > 0 && (
              <li><b>{toFaDigits(String(referee.videos.length))}</b><span>ویدیو</span></li>
            )}
          </ul>
        }
      />

      <nav className="ch-tabsbar" aria-label="بخش‌های صفحه">
        <div className="ch-wrap ch-tabsbar-in">
          <a href="#credentials">اعتبارنامه</a>
          <a href="#about">معرفی</a>
          <a href="#media">رسانه</a>
          <a href="#contact">هماهنگی</a>
        </div>
      </nav>

      <div className="ch-body">
        <div className="ch-wrap">

          {/* ── نردبانِ اعتبارنامه — محورِ صفحه ── */}
          <section id="credentials" tabIndex={-1} className="ch-sec ch-rv" aria-labelledby="rf-cred-h">
            <div className="ch-sec-head">
              <h2 id="rf-cred-h">اعتبارنامه‌ی داوری</h2>
              <span className="en">CREDENTIALS</span>
              <span className="rule" aria-hidden />
            </div>
            <div className="ch-card ch-ladder">
              <GradeLadder grades={GRADES} earned={earned} verified={referee.verified}
                emptyText="هنوز درجه‌ای برای این داور ثبت نشده است" />
            </div>
          </section>

          <div className="ch-two">
            <section id="about" tabIndex={-1} className="ch-sec ch-rv" aria-labelledby="ch-about-h">
              <div className="ch-sec-head">
                <h2 id="ch-about-h">معرفی</h2>
                <span className="en">ABOUT</span>
                <span className="rule" aria-hidden />
              </div>
              {paragraphs.length === 0
                ? <p className="ch-empty">این داور هنوز معرفی‌ای ننوشته است</p>
                : paragraphs.map((t, i) => <p key={i} className="ch-prose">{t}</p>)}
            </section>

            {/* ── هماهنگی، نه رزرو ──
                ⚠️ داور خدمتی نمی‌فروشد؛ این کارت راهِ تماسِ باشگاه و
                برگزارکننده برای *دعوت به داوری* است. با عنوانِ
                «رزرو» یا «درخواست خدمت» نقشِ او را اشتباه نشان
                می‌داد. */}
            <section id="contact" tabIndex={-1} className="ch-sec ch-rv" aria-labelledby="rf-contact-h">
              <div className="ch-sec-head">
                <h2 id="rf-contact-h">هماهنگی داوری</h2>
                <span className="en">CONTACT</span>
                <span className="rule" aria-hidden />
              </div>
              <div className="ch-card rf-contact">
                <p className="rf-contact-note">
                  برای دعوت به داوری مسابقه یا هماهنگی حضور، از این راه‌ها تماس بگیرید
                </p>
                <ProfileContactLinks
                  phone={referee.phone} whatsapp={referee.whatsapp}
                  instagram={referee.instagram} telegram={referee.telegram}
                  empty={<p className="ch-empty">راه ارتباطی ثبت نشده است</p>} />
              </div>
            </section>
          </div>

          <section id="media" tabIndex={-1} className="ch-sec ch-rv">
            <ProfileGallery
              images={referee.gallery}
              videos={referee.videos}
              onOpenImage={(urls, index, meta, ids) => openImage(urls, {
                index, ...meta,
                ...(edit.isOwner ? { onDelete: (i: number) => deleteImage(ids[i] ?? '') } : {}),
              })}
              onOpenVideo={v => openVideo(v, edit.isOwner ? { onDelete: () => deleteVideo(v.id), onEdit: () => editVideo(v) } : undefined)}
              albumNames={localP?.albums ?? []}
              canEdit={edit.isOwner} busy={edit.saving || vidBusy}
              onAddImages={addImages} onAddVideos={addVideoFiles} beforeAddVideos={() => askChannel(String(referee?.name ?? ''))} onNewAlbum={newAlbum}
                onEditImage={editImage}
            />
            {edit.error && <p className="ch-empty" role="alert">{edit.error}</p>}
          </section>

        </div>
      </div>

      {imageViewer}
      {videoViewer}
      {channelGate}
      {videoEditDialog}
    </div>
  )
}
