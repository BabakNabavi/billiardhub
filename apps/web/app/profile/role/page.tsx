'use client'

import { useState, useEffect } from 'react'
import { notify } from '../../../lib/ui/dialogs'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '../../../store/auth.store'
import { csrfToken, apiFetch } from '../../../lib/http'
import { compressPhoto } from '../../../lib/images/compress-photo'
import PlayerDisciplines, { type PlayerDisciplinesValue } from '../../../components/player/PlayerDisciplines'
import { emptyPlayerProfile, findPlayerByOwner, newPlayerSlug, savePlayerProfile } from '../../../lib/player-store'
import Ti from '../../../components/ui/Ti'
import { RolesBoard, type LockedRole } from '../../../components/profile/RolesBoard'
import { ROLE_MAP, toFarsiDigits, hexToRgba, type RoleValue } from '../../../components/profile/role-meta'
import type { RoleStateView } from '../../../lib/roles/state'
import { LOCKED_MESSAGE } from '../../../lib/roles/revoke-logic'

// ─── Types ──────────────────────────────────────────────────────
// ─── Helpers ──────────────────────────────────────────────────
function authHeader(): Record<string, string> {
  /* نشست روی کوکی httpOnly است؛ فقط توکن CSRF لازم است */
  const t = csrfToken()
  return t ? { 'x-csrf-token': t } : {}
}

// ─── Constants ────────────────────────────────────────────────

// ─── DocUploadStep ─────────────────────────────────────────────
function DocUploadStep({
  queued,
  onBack,
  onDone,
}: {
  queued: RoleValue[]
  onBack: () => void
  /** نقش‌هایی که سرور واقعا پذیرفت — رد یا خطا پیامش را همان‌جا نشان می‌دهد */
  onDone: (granted: RoleValue[]) => void
}) {
  /* مسیر مدرک باید زیر شناسه‌ی خود کاربر باشد؛ /api/upload جز این
     را رد می‌کند تا کسی مدرک دیگری را بازنویسی نکند. */
  const { user: me } = useAuthStore()
  const [files, setFiles]     = useState<Record<string, File | null>>({})
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress]   = useState<Record<string, 'idle' | 'uploading' | 'done' | 'error'>>({})

  const rolesNeedDoc = queued.filter(r => ROLE_MAP[r].requiresDoc)
  const rolesNoDoc   = queued.filter(r => !ROLE_MAP[r].requiresDoc)

  const handleSubmit = async () => {
    setUploading(true)
    const granted: RoleValue[] = []

    for (const roleVal of queued) {
      const meta = ROLE_MAP[roleVal]
      let docUrl: string | undefined

      // آپلود مدرک در صورت نیاز
      if (meta.requiresDoc && files[roleVal]) {
        setProgress(p => ({ ...p, [roleVal]: 'uploading' }))
        const formData = new FormData()
        /* عکسِ دوربین چند مگابایت است: سقفِ آپلود ۸ مگابایت است و روی شبکه‌ی کند
           آپلودِ خام نیمه‌کاره قطع می‌شد. PDF همان‌طور می‌رود. */
        const picked = files[roleVal]!
        const toSend = picked.type.startsWith('image/') ? await compressPhoto(picked).catch(() => picked) : picked
        formData.append('file', toSend)
        /* باکت مدارک خصوصی است و لینک عمومی ندارد؛ مسیر برمی‌گردد. */
        formData.append('path', `documents/roles/${me?.id ?? ''}/${roleVal}-${Date.now()}`)

        try {
          const upRes = await apiFetch('/api/upload', {
            method: 'POST',
            headers: authHeader(),
            body: formData,
          })
          if (upRes.ok) {
            const j = await upRes.json()
            /* فایل خصوصی `url` ندارد — `path` همان ارجاع ماندگار است */
            docUrl = j.path ?? j.url
            setProgress(p => ({ ...p, [roleVal]: 'done' }))
          } else {
            /* ⚠️ پیش‌تر این‌جا `continue` بود، یعنی شکست آپلود کل نقش
               را کنار می‌گذاشت و کاربر بی‌هیچ پیامی نقشش را نمی‌گرفت.

               حالا نقش ثبت می‌شود و فقط مدرک همراهش نیست — یعنی
               «تأیید بدون تیک آبی». مدرک را بعدا می‌شود از پروفایل
               اضافه کرد. */
            setProgress(p => ({ ...p, [roleVal]: 'error' }))
            const why = ((await upRes.json().catch(() => ({}))) as { message?: string }).message
            notify(`مدرک آپلود نشد${why ? `: ${why}` : ''} — نقش بدون مدرک ثبت می‌شود و مدرک را بعداً از پنل خود اضافه کنید`)
          }
        } catch {
          setProgress(p => ({ ...p, [roleVal]: 'error' }))
        }
      }

      // ثبت درخواست نقش — پاسخ خوانده می‌شود: نقشِ قفل‌شده یا خطا «فعال شد» نشان داده نشود
      try {
        const res = await apiFetch('/api/roles/request', {
          method: 'POST',
          headers: { ...authHeader(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: roleVal, docUrl }),
        })
        if (res.ok) granted.push(roleVal)
        else notify(((await res.json().catch(() => ({}))) as { message?: string })?.message ?? 'ثبت نقش انجام نشد')
      } catch { notify('خطا در ارتباط با سرور') }
    }

    setUploading(false)
    onDone(granted)
  }

  return (
    <div>
      <button
        onClick={onBack}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: 'none', border: 'none', color: 'rgba(0,0,0,0.45)',
          fontSize: 15, cursor: 'pointer', fontFamily: 'inherit',
          marginBottom: 24, padding: 0,
        }}
      >
        <Ti name="arrow-right" size={18} />
        بازگشت
      </button>

      <div style={{ marginBottom: 20 }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.28)',
          borderRadius: 20, padding: '4px 14px', fontSize: 13, color: '#C7A66A', marginBottom: 14,
        }}>
          <Ti name="upload" size={15} />
          آپلود مدرک تأیید هویت
        </div>
        <p style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)', lineHeight: 1.7 }}>
          برای نقش‌هایی که نیاز به مدرک دارند، فایل خود را آپلود کنید
          <br />
          <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.38)' }}>
            مدارک توسط ادمین بررسی و تأیید خواهند شد
          </span>
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
        {rolesNeedDoc.map(roleVal => {
          const meta = ROLE_MAP[roleVal]
          const file = files[roleVal]
          const st   = progress[roleVal]
          return (
            <div key={roleVal} style={{
              background: '#F7F7F5',
              border: `1px solid ${file ? hexToRgba(meta.color, 0.4) : 'rgba(0,0,0,0.07)'}`,
              borderRadius: 14, padding: '14px 16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <span style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: hexToRgba(meta.color, 0.12),
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Ti name={meta.icon} size={19} color={meta.color} />
                </span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#111111' }}>{meta.label}</div>
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginTop: 2 }}>{meta.docHint}</div>
                </div>
              </div>

              <label style={{
                display: 'flex', alignItems: 'center', gap: 8,
                background: '#F7F7F5', border: '1px dashed rgba(0,0,0,0.08)',
                borderRadius: 10, padding: '10px 14px', cursor: 'pointer',
              }}>
                <Ti name="file-upload" size={20} color={file ? meta.color : '#475569'} />
                <span style={{ fontSize: 13, color: file ? meta.color : '#475569', flex: 1 }}>
                  {file ? file.name : 'انتخاب فایل (JPG / PNG / PDF)'}
                </span>
                {st === 'done'  && <Ti name="check" size={16} color={'#C7A66A'} />}
                {st === 'error' && <Ti name="x" size={16} color={'#ef4444'} />}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  style={{ display: 'none' }}
                  onChange={e => setFiles(f => ({ ...f, [roleVal]: e.target.files?.[0] ?? null }))}
                />
              </label>
            </div>
          )
        })}

        {rolesNoDoc.length > 0 && (
          <div style={{
            background: 'rgba(199,166,106,0.06)', border: '1px solid rgba(199,166,106,0.2)',
            borderRadius: 12, padding: '12px 16px',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <Ti name="info-circle" size={20} color={'#C7A66A'} />
            <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.50)' }}>
              {rolesNoDoc.map(r => ROLE_MAP[r].label).join('، ')} نیازی به مدرک ندارند و سریع‌تر تأیید می‌شوند
            </span>
          </div>
        )}
      </div>

      <button
        onClick={handleSubmit}
        disabled={uploading}
        style={{
          width: '100%', padding: '14px', borderRadius: 12, border: 'none',
          background: uploading ? 'rgba(0,0,0,0.04)' : '#C7A66A',
          color: uploading ? 'rgba(0,0,0,0.35)' : '#FFFFFF',
          fontSize: 16, fontWeight: 700, fontFamily: 'inherit',
          cursor: uploading ? 'not-allowed' : 'pointer', transition: 'all 0.2s',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        }}
      >
        {uploading
          ? <><Ti name="loader-2" size={18} />در حال ارسال...</>
          : <><Ti name="send" size={18} />ارسال درخواست تأیید</>
        }
      </button>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────
export default function RolePage() {
  const router = useRouter()
  const { user, updateUser } = useAuthStore()
  /* وضعیتِ یکپارچه‌ی نقش‌ها از سرور (lib/roles/state) — تنها منبعِ نمایشِ کارت‌ها.
     `requests` فقط تاریخچه است. */
  const [states, setStates] = useState<RoleStateView[]>([])
  const [canChangePrimary, setCanChangePrimary] = useState(false)
  const [queued, setQueued]     = useState<Set<RoleValue>>(new Set())
  const [step, setStep]         = useState<'select' | 'upload'>('select')
  const [toast, setToast]       = useState<string | null>(null)
  const [loading, setLoading]   = useState(true)
  /* مشخصات بازیکن — همان لحظه‌ی انتخاب نقش گرفته می‌شود */
  const [playerInfo, setPlayerInfo] = useState<PlayerDisciplinesValue>({ gender: 'm', entries: [] })
  const [playerErr, setPlayerErr]   = useState('')

  /* اگر قبلا پروفایل بازیکن ساخته، همان مقادیر پیش‌فرض شوند */
  useEffect(() => {
    if (!user) return
    const mine = findPlayerByOwner(user)
    if (mine && mine.disciplines.length > 0) setPlayerInfo({ gender: mine.gender, entries: mine.disciplines })
  }, [user?.id])

  /* نقش‌هایی که مدیریت برداشته — انتخابِ دوباره‌شان بسته است */
  const [locked, setLocked] = useState<LockedRole[]>([])

  /* ⚠️ پاسخ `{ requests, current, locked }` است. تا آذرِ ۱۴۰۵ این‌جا
     `Array.isArray(data)` زده می‌شد و فهرست همیشه خالی می‌ماند: آمار، وضعیتِ
     هر نقش و «مدیریت نقش‌ها» هیچ‌وقت درخواست‌های واقعی را نشان نمی‌دادند. */
  const loadRequests = async () => {
    try {
      const r = await apiFetch('/api/roles/my', { headers: authHeader(), cache: 'no-store' })
      if (!r.ok) { showToast('خواندن نقش‌ها انجام نشد'); return }
      const data = await r.json()
      setLocked(Array.isArray(data?.locked) ? data.locked : [])
      setStates(Array.isArray(data?.states) ? data.states : [])
      setCanChangePrimary(data?.canChangePrimary === true)
      /* نقش‌های واقعیِ سرور جای استورِ مرورگر — اگر مدیریت نقشی را برداشته باشد،
         فهرست بالا دیگر دکمه‌ی حذفی نشان نمی‌دهد که ۴۰۹ بگیرد */
      if (data?.current?.primaryRole) updateUser(data.current)
    } catch { showToast('خطا در ارتباط با سرور') }
  }

  useEffect(() => {
    void loadRequests().finally(() => setLoading(false))
    // فقط یک‌بار هنگامِ باز شدنِ صفحه؛ loadRequests فقط setterها و updateUserِ پایدارِ استور را می‌خواند
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stateMap = new Map(states.map(st => [st.role, st]))

  /* کاربرِ نقش‌دار (دارنده یا در انتظار) «کاربر عادی» نمی‌شود */
  const hasNonUserRole = states.some(st => st.held || st.status === 'pending')

  const toggle = (val: RoleValue) => {
    if (stateMap.get(val)?.held) return   // نقشِ دارنده از بوردِ نقش‌ها مدیریت می‌شود
    if (locked.some(l => l.role === val)) { notify(LOCKED_MESSAGE); return }
    setQueued(prev => {
      const next = new Set(prev)
      if (next.has(val)) { next.delete(val); return next }
      if (val === 'user') {
        // «کاربر عادی» را نمی‌توان همراه یک نقش تخصصی انتخاب کرد
        const proQueued = Array.from(next).some(r => r !== 'user')
        if (proQueued || hasNonUserRole) return next
        next.add('user')
      } else {
        next.add(val)
        next.delete('user')   // انتخاب یک نقش تخصصی، «کاربر عادی» را خاموش می‌کند
      }
      return next
    })
  }

  /* `granted` = نقش‌هایی که سرور پذیرفت. ردشده‌ها (مثلا نقشِ برداشته‌شده از سوی
     مدیریت) پیامشان را جدا گرفته‌اند و نباید در استور «نقشِ فعال» بنشینند */
  const handleDone = (granted: RoleValue[]) => {
    const currentSecondary = user?.secondaryRoles ?? []
    /* «کاربر عادی» نقش نیست و سرور هم ثبتش نمی‌کند؛ نوشتنش این‌جا کاربر را
       تا همگام‌سازیِ بعدی «نقش‌دار» نشان می‌داد */
    const newRoles = granted.filter(r => r !== 'user' && !currentSecondary.includes(r))
    if (newRoles.length > 0) {
      updateUser({ secondaryRoles: [...currentSecondary, ...newRoles] })
    }
    setQueued(new Set())
    setStep('select')
    void loadRequests()
    if (granted.length === 0) return
    showToast('نقش‌های شما فعال شد')
    setTimeout(() => router.push('/dashboard'), 1200)
  }

  const handleSubmitRoles = async () => {
    /* بازیکن بدون رشته معنا ندارد — همان‌جا در جدول رنکینگ جایی نمی‌گیرد */
    if (queued.has('player') && playerInfo.entries.length === 0) {
      setPlayerErr('برای نقش بازیکن، حداقل یک رشته را انتخاب کنید')
      return
    }
    setPlayerErr('')

    if (queued.has('player')) savePlayerBasics()

    /* ── انتخاب نقش، نه درخواست تأیید ──
       این‌جا فقط نقش گرفته می‌شود تا کاربر بتواند شروع کند. روی میز
       ادمین چیزی نمی‌نشیند؛ آن وقتی است که پروفایل تکمیل و «ثبت
       نهایی» شود.

       مدرک اختیاری است: نبودنش یعنی «بدون تیک آبی»، نه «رد». نقشی
       که تیک دارد، کاربر را به مرحله‌ی بارگذاری می‌برد ولی می‌تواند
       ردش کند. */
    const canHaveTick = queuedArr.some(r => ROLE_MAP[r].requiresDoc)
    if (canHaveTick) { setStep('upload'); return }

    const granted: RoleValue[] = []
    for (const roleVal of queuedArr) {
      try {
        const res = await apiFetch('/api/roles/request', {
          method: 'POST',
          headers: { ...authHeader(), 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: roleVal,
            ...(roleVal === 'player' ? { gender: playerInfo.gender, disciplines: playerInfo.entries } : {}),
          }),
        })
        if (res.ok) granted.push(roleVal)
        else notify(((await res.json().catch(() => ({}))) as { message?: string })?.message ?? 'ثبت نقش انجام نشد')
      } catch { notify('خطا در ارتباط با سرور') }
    }
    handleDone(granted)
  }

  /* رشته/دسته‌ها همان‌جا در پروفایل بازیکن می‌نشیند تا پنل بازیکن
     دوباره از صفر نپرسد. */
  const savePlayerBasics = () => {
    if (!user) return
    try {
      const mine = findPlayerByOwner(user)
      const base = mine ?? {
        ...emptyPlayerProfile(newPlayerSlug(), user.id, user.phone ?? ''),
        name: [user.firstName, user.lastName].filter(Boolean).join(' '),
      }
      savePlayerProfile({
        ...base,
        gender: playerInfo.gender,
        disciplines: playerInfo.entries,
        discipline: (playerInfo.entries.find(e => e.discipline !== 'highball')?.discipline ?? base.discipline) as typeof base.discipline,
      })
    } catch { /* حافظه‌ی مرورگر پر است — نباید جلوی گرفتن نقش را بگیرد */ }
  }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  const queuedArr     = Array.from(queued) as RoleValue[]

  return (
    <>
      <div style={{
        minHeight: '100vh', background: '#F7F7F5',
        fontFamily: 'Vazirmatn, Tahoma, sans-serif', direction: 'rtl',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* liquid orbs */}
        <div style={{ position: 'fixed', width: 340, height: 340, background: 'radial-gradient(circle, rgba(199,166,106,0.18) 0%, transparent 70%)', top: -100, right: -80, pointerEvents: 'none', filter: 'blur(50px)', zIndex: 0 }} />
        <div style={{ position: 'fixed', width: 280, height: 280, background: 'radial-gradient(circle, rgba(199,166,106,0.1) 0%, transparent 70%)', bottom: 100, left: -60, pointerEvents: 'none', filter: 'blur(60px)', zIndex: 0 }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 480, margin: '0 auto', padding: '36px 16px 100px' }}>

          {step === 'select' && (
            <>
              {/* Header */}
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  background: 'rgba(199,166,106,0.12)', border: '1px solid rgba(199,166,106,0.28)',
                  borderRadius: 20, padding: '4px 14px', fontSize: 13, color: '#C7A66A', marginBottom: 14,
                }}>
                  <Ti name="shield-check" size={15} />
                  هویت حرفه‌ای شما
                </div>
                <h1 style={{ fontSize: 24, fontWeight: 700, color: '#111111', marginBottom: 8, lineHeight: 1.5 }}>
                  {loading || states.some(st => st.held || st.status === 'pending') ? 'مدیریت نقش‌ها' : 'نقش‌های خود را انتخاب کنید'}
                </h1>
                <p style={{ fontSize: 15, color: 'rgba(0,0,0,0.45)', lineHeight: 1.7 }}>
                  می‌توانید همزمان چند نقش داشته باشید
                </p>
              </div>

              {/* ── بوردِ یکپارچه‌ی نقش‌ها ──
                  نقش اصلی، نقش‌های فعال، آمار، کارت‌های رنگی و «تکمیل پروفایل» که
                  پیش‌تر چهار بخشِ تکراری بودند، حالا یک بورد با یک پنلِ مدیریت‌اند
                  (components/profile/RolesBoard). */}
              <RolesBoard
                states={states}
                locked={locked}
                queued={queued}
                blockedUser={queuedArr.some(r => r !== 'user') || hasNonUserRole}
                canChangePrimary={canChangePrimary}
                loading={loading}
                onToggleQueue={toggle}
                notify={showToast}
                onChanged={r => { updateUser(r); void loadRequests() }}
              />

              {/* Chips انتخاب‌شده */}
              {queued.size > 0 && (
                <div style={{
                  background: '#F7F7F5', border: '1px solid rgba(0,0,0,0.07)',
                  borderRadius: 14, padding: '14px 16px', marginBottom: 16,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#C7A66A', display: 'inline-block' }} />
                    {toFarsiDigits(queued.size)} نقش جدید برای درخواست
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {queuedArr.map(val => {
                      const r = ROLE_MAP[val]
                      return (
                        <button key={val} onClick={() => toggle(val)} style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          padding: '4px 10px 4px 6px', borderRadius: 20, fontSize: 12,
                          border: `1px solid ${hexToRgba(r.color, 0.35)}`,
                          background: hexToRgba(r.color, 0.1), color: r.color,
                          cursor: 'pointer', fontFamily: 'inherit',
                        }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: r.color }} />
                          {r.label}
                          <Ti name="x" size={12} style={{ marginRight: 2 }} />
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* مشخصات بازیکن — همان دسته‌بندی بخش رنکینگ */}
              {queued.has('player') && (
                <div style={{
                  background: '#fff', border: '1px solid rgba(0,0,0,0.07)',
                  borderRadius: 16, padding: '16px', marginBottom: 16,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                    <Ti name="chart-bar" size={17} color={'#C7A66A'} />
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#111111' }}>مشخصات بازیکن</span>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'rgba(0,0,0,0.45)', lineHeight: 1.7, marginBottom: 14 }}>
                    این‌ها تعیین می‌کنند در کدام جدول رنکینگ قرار بگیرید
                  </p>
                  <PlayerDisciplines
                    value={playerInfo}
                    onChange={v => { setPlayerInfo(v); setPlayerErr('') }}
                    error={playerErr}
                  />
                </div>
              )}

              {/* دکمه‌ها */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  onClick={handleSubmitRoles}
                  disabled={queued.size === 0}
                  onMouseEnter={e => { if (queued.size > 0) e.currentTarget.style.transform = 'translateY(-1px)' }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
                  style={{
                    width: '100%', padding: '14px', borderRadius: 12,
                    border: `1px solid ${queued.size === 0 ? 'transparent' : 'rgba(199,166,106,0.34)'}`,
                    background: queued.size === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(199,166,106,0.12)',
                    color: queued.size === 0 ? 'rgba(0,0,0,0.35)' : '#8F6531',
                    fontSize: 16, fontWeight: 700, fontFamily: 'inherit',
                    cursor: queued.size === 0 ? 'not-allowed' : 'pointer',
                    transition: 'transform 0.2s ease, background 0.2s ease, color 0.2s ease, border-color 0.2s ease',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transform: 'translateY(0)',
                  }}
                >
                  <Ti name="check" size={18} />
                  {queued.size === 0
                    ? 'نقش جدیدی انتخاب کنید'
                    : `تأیید — فعال‌سازی ${toFarsiDigits(queued.size)} نقش`}
                </button>
                <button onClick={() => router.push('/dashboard')} style={{
                  width: '100%', padding: 12, borderRadius: 12,
                  border: '1px solid rgba(0,0,0,0.07)', background: 'transparent',
                  color: 'rgba(0,0,0,0.45)', fontSize: 15, fontFamily: 'inherit', cursor: 'pointer',
                }}>
                  بازگشت به داشبورد
                </button>
              </div>
            </>
          )}

          {/* مرحله‌ی بارگذاری مدرک — تا امروز نوشته شده بود ولی هرگز
              رندر نمی‌شد، پس نقش‌های مدرک‌خواه بدون مدرک ثبت می‌شدند. */}
          {step === 'upload' && (
            <DocUploadStep
              queued={queuedArr}
              onBack={() => setStep('select')}
              onDone={handleDone}
            />
          )}

        </div>

        {/* Toast */}
        {toast && (
          <div style={{
            position: 'fixed', bottom: `calc(32px + env(safe-area-inset-bottom))`, left: '50%', transform: 'translateX(-50%)',
            background: '#C7A66A', color: '#FFFFFF', fontSize: 14, fontWeight: 700,
            fontFamily: 'Vazirmatn, Tahoma, sans-serif', padding: '10px 24px',
            borderRadius: 24, boxShadow: '0 4px 24px rgba(199,166,106,0.35)',
            zIndex: 100, whiteSpace: 'nowrap', maxWidth: '90vw', textAlign: 'center',
          }}>
            {toast}
          </div>
        )}
      </div>
    </>
  )
}
