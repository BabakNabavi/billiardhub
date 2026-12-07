'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useAuthStore } from '../../../store/auth.store'
import {
   updateCoachProfile, badgeFromGrades, disciplineLabel,
  certificationLines, type CoachProfile,
} from '../../../lib/coach-store'
import { fetchAdminProfiles, patchAdminProfile } from '../../../lib/admin/profile-rows'
import ScrollList from '../../../components/ui/ScrollList'
import { AdminHeader } from '../../../components/admin/AdminHeader'
import { LoadErrorBanner } from '../../../components/admin/LoadErrorBanner'
import { CoachFunnelCard } from '../../../components/admin/CoachFunnelCard'
import { CoachChatsCard } from '../../../components/admin/CoachChatsCard'
import VerifiedBadge from '../../../components/VerifiedBadge'
import { credentialState, validUntilLabel } from '../../../lib/coach/credential'

const ADMIN_PHONE = '09121327283'

const GOLD_D = '#8F6531'
const BG     = '#F6F4F0'
const TEXT   = '#111110'
const TEXT_S = 'rgba(17,17,16,0.52)'
const TEXT_M = 'rgba(17,17,16,0.30)'
const CBOR   = '1px solid rgba(17,17,16,0.10)'
const card: React.CSSProperties = { background: '#fff', border: CBOR, borderRadius: 16, boxShadow: '0 2px 16px rgba(17,17,16,0.05)' }

const STATUS: Record<string, { label: string; color: string; bg: string }> = {
  pending:  { label: 'در انتظار بررسی', color: '#B45309', bg: 'rgba(245,158,11,0.12)' },
  approved: { label: 'تایید شده',        color: '#057642', bg: 'rgba(5,118,66,0.10)' },
  rejected: { label: 'رد شده',           color: '#b91c1c', bg: 'rgba(239,68,68,0.10)' },
}

const btn = (bg: string, color: string, border: string): React.CSSProperties => ({
  padding: '8px 14px', borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
  fontFamily: 'inherit', border, background: bg, color, display: 'inline-flex', alignItems: 'center', gap: 6,
})

type Row = CoachProfile & { id: string; licenseUrl: string; licenseVerified: boolean; licenseNumber: string }
type ExpectCredential = { validUntil: string; licenseNumber: string; certificateUrl: string }

export default function AdminCoachesPage() {
  const { user, _hydrated } = useAuthStore()
  const [list, setList]         = useState<Row[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [tick, setTick]         = useState(0)
  const [err,  setErr]          = useState('')

  /* منبع: جدول `profiles` روی سرور — نه localStorage. تا امروز این
     فهرست از مرورگر خود ادمین خوانده می‌شد، پس پروفایلی که مربی روی
     دستگاه خودش ساخته بود اصلا این‌جا دیده نمی‌شد. */
  useEffect(() => {
    void (async () => {
      let rows: Awaited<ReturnType<typeof fetchAdminProfiles<CoachProfile>>>
      try { rows = await fetchAdminProfiles<CoachProfile>('coach'); setLoadErr('') }
      catch (e) { setLoadErr(e instanceof Error && e.message ? e.message : 'خواندن فهرست انجام نشد'); return }
      /* اگر سرور در دسترس نبود، کش محلی بهتر از فهرست خالی است */
      /* ⚠️ اینجا فالبک localStorage بود: اگر سرور فهرست خالی
         برمی‌گرداند — یا درخواست ۴۰۳/قطع می‌شد — ادمین کش مرورگر
         *خودش* را می‌دید. آن کش وضعیت لحظه‌ی ثبت را دارد
         (pending, verified=false)، پس پروفایل تأییدشده «در انتظار»
         نشان داده می‌شد و تأیید دوباره هیچ اثری نداشت.
         فهرست خالی سرور یعنی خالی. */
      setList(rows)
    })()
  }, [tick])

  const isAdmin = !!user && (user.phone === ADMIN_PHONE || user.primaryRole === 'admin')
  /* ⚠️ کش محلی فقط *بعد از* موفقیت سرور به‌روز می‌شود.
     پیش‌تر بی‌قیدوشرط نوشته می‌شد: سرور ۴۰۳ می‌داد، ردیف روی صفحه
     عوض‌شده به‌نظر می‌رسید و با اولین بازخوانی برمی‌گشت. */
  /* ⚠️ خود ردیف را می‌گیرد: PATCH با شناسه می‌رود (نامک فقط داخل
     هر نقش یکتاست و بین نقش‌ها به ردیف اشتباه می‌خورد) و کش
     محلی با نامک کلید می‌خورد. */
    /* ⚠️ `licenseVerified` ستون ردیف است نه فیلد فرم، پس در تایپ
   پروفایل نیست و جدا اضافه می‌شود. */
  const act = async (
    row: { id: string; slug: string },
    patch: Partial<CoachProfile> & { licenseVerified?: boolean; expectCredential?: ExpectCredential },
  ) => {
    const res = await patchAdminProfile(row, patch as Record<string, unknown>)
    if (!res.ok) { setErr(res.message ?? 'انجام نشد'); if (res.status === 409) setTick(t => t + 1); return }
    setErr('')
    const { expectCredential: _seen, ...local } = patch
    void _seen
    updateCoachProfile(row.slug, local)
    setTick(t => t + 1)
  }

  if (!_hydrated) {
    return <div style={{ direction: 'rtl', fontFamily: "'Vazirmatn',Tahoma,sans-serif", background: BG, minHeight: '100vh' }} />
  }

  if (!isAdmin) {
    return (
      <div style={{ direction: 'rtl', fontFamily: "'Vazirmatn',Tahoma,sans-serif", background: BG, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, color: TEXT }}>
        <div style={{ ...card, padding: '32px 28px', textAlign: 'center', maxWidth: 380 }}>
          <p style={{ fontSize: 17, fontWeight: 800, marginBottom: 8 }}>دسترسی محدود</p>
          <p style={{ fontSize: 13.5, color: TEXT_S, lineHeight: 1.9, marginBottom: 18 }}>این صفحه فقط برای ادمین سیستم قابل دسترسی است</p>
          <Link href="/" style={{ color: GOLD_D, fontWeight: 700, fontSize: 14 }}>بازگشت به خانه ←</Link>
        </div>
      </div>
    )
  }

  const pending = list.filter(c => c.status === 'pending')
  /* کارتی که مربی تازه ثبت یا تمدید کرده (تأییدِ قبلی با تغییر برداشته شده) — حتی برای
     مربیِ تیک‌دار. بالای فهرست، تا «معتبر تا …»ِ او منتظرِ باز کردنِ تصادفیِ ردیف نماند. */
  const cardPending = (c: Row) => !!c.credentialValidUntil && !c.licenseVerified && !!c.licenseUrl
  const ordered = [...list].sort((a, b) => Number(cardPending(b)) - Number(cardPending(a)))
  const cardCount = list.filter(cardPending).length

  return (
    <main className="adm-page">
      <AdminHeader
        title="تایید مربیان"
        description={<>
          درخواست‌های ثبت‌شده‌ی مربیان را بررسی کنید، تایید به معنی اجازه‌ی داشتن پروفایل در سایت است؛ در صورت آپلود مدرک می‌توانید تیک آبی بدهید، در غیر این صورت مربی «آزاد» معرفی می‌شود
          <span className="mt-2 block text-xs text-ink-2">در انتظار: {pending.length} · کل: {list.length}{cardCount > 0 && <> · <b className="text-danger-ink">کارت در انتظار بررسی: {cardCount}</b></>}</span>
        </>} />
      {loadErr && <LoadErrorBanner message={loadErr} onRetry={() => setTick(t => t + 1)} />}

      {/* بازدید ⟵ درخواست ⟵ تماس (آذرِ ۱۴۰۵) — جدا از فهرستِ تأیید، با خواندنِ خودش */}
      <CoachFunnelCard />
      {/* گفتگوهای مربی و شاگرد (فازِ ۲-۷) — بسته، برای اختلاف؛ پیش از مهاجرتِ ۱۲۰ پنهان */}
      <CoachChatsCard />

        {/* شکست سرور باید دیده شود، وگرنه ادمین دکمه را می‌زند و
            فکر می‌کند انجام شد. */}
        {err && (
          <div role="alert" style={{ margin: '0 0 14px', padding: '10px 14px', borderRadius: 12,
            background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.28)',
            color: '#991B1B', fontSize: 12.5, fontWeight: 800 }}>{err}</div>
        )}

        {list.length === 0 ? (
          <div style={{ ...card, padding: '48px 24px', textAlign: 'center', color: TEXT_M, fontSize: 14 }}>هنوز درخواستی ثبت نشده است</div>
        ) : (
          <ScrollList count={list.length} min={5} gap={12}>
            {ordered.map(c => {
              const st = STATUS[c.status] ?? STATUS.pending!
              const b  = badgeFromGrades(c.grades)
              const isOpen = expanded === c.slug
              const hasCert = !!c.certificate
              return (
                <div key={c.slug} style={card}>
                  {/* Row header */}
                  <div style={{ padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    <div style={{ width: 44, height: 44, borderRadius: '50%', overflow: 'hidden', background: 'rgba(17,17,16,0.06)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: CBOR }}>
                      {c.photo ? <img loading="lazy" decoding="async" src={c.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontWeight: 800, color: TEXT_M }}>{c.firstNameFa[0] ?? '؟'}</span>}
                    </div>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 15.5, fontWeight: 800 }}>{c.firstNameFa} {c.lastNameFa}</span>
                        {c.verified && <VerifiedBadge title="تیک آبی" style={{ marginInlineStart: 0 }} />}
                        {cardPending(c) && (
                          <span className="rounded-chip border border-danger/30 bg-danger/[.06] px-2 py-1 text-xs font-semibold text-danger-ink">کارت تازه برای بررسی</span>
                        )}
                        {c.freeCoach && c.status === 'approved' && !c.verified && (
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: TEXT_S, background: 'rgba(17,17,16,0.05)', border: CBOR, borderRadius: 20, padding: '2px 8px' }}>مربی آزاد</span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: TEXT_S, marginTop: 3, direction: 'ltr', textAlign: 'right' }}>
                        {c.firstNameEn} {c.lastNameEn} · /coaches/{c.slug}
                      </div>
                      <div style={{ fontSize: 12, color: TEXT_M, marginTop: 3 }}>
                        {[c.province, c.city].filter(Boolean).join('، ') || '—'} · {c.disciplines.map(disciplineLabel).join('، ') || '—'}{b ? ` · ${b.label}` : ''}
                      </div>
                    </div>
                    <span style={{ ...btn(st.bg, st.color, `1px solid ${st.color}30`), cursor: 'default' }}>{st.label}</span>
                    <span style={{ ...btn(hasCert ? 'rgba(5,118,66,0.08)' : 'rgba(17,17,16,0.04)', hasCert ? '#057642' : TEXT_M, hasCert ? '1px solid rgba(5,118,66,0.20)' : CBOR), cursor: 'default' }}>
                      {hasCert ? 'مدرک آپلود شده' : 'بدون مدرک'}
                    </span>
                    <button onClick={() => setExpanded(isOpen ? null : c.slug)} style={btn('transparent', TEXT_S, CBOR)}>
                      {isOpen ? 'بستن' : 'جزئیات'}
                    </button>
                  </div>

                  {/* Details */}
                  {isOpen && (
                    <div style={{ borderTop: CBOR, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {c.fullBio && <p style={{ fontSize: 13, color: TEXT_S, lineHeight: 1.9 }}>{c.fullBio}</p>}
                      {c.grades.length > 0 && (
                        <div>
                          <div style={{ fontSize: 11.5, fontWeight: 700, color: TEXT_M, marginBottom: 6 }}>درجات مربیگری</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {certificationLines(c.grades).map((l, i) => (
                              <span key={i} dir="auto" style={{ fontSize: 12, color: GOLD_D, background: 'rgba(199,166,106,0.10)', border: '1px solid rgba(199,166,106,0.24)', borderRadius: 20, padding: '3px 10px', unicodeBidi: 'isolate' }}>{l}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5, color: TEXT_S }}>
                        {c.phone     && <span>تماس: <span style={{ direction: 'ltr', display: 'inline-block' }}>{c.phone}</span></span>}
                        {c.whatsapp  && <span>واتساپ: <span style={{ direction: 'ltr', display: 'inline-block' }}>{c.whatsapp}</span></span>}
                        {c.instagram && <span>اینستاگرام: <span style={{ direction: 'ltr', display: 'inline-block' }}>@{c.instagram}</span></span>}
                        {c.telegram  && <span>تلگرام: <span style={{ direction: 'ltr', display: 'inline-block' }}>@{c.telegram}</span></span>}
                        {c.gallery.length > 0 && <span>تصاویر: {c.gallery.length}</span>}
                        {c.videos.length  > 0 && <span>ویدیوها: {c.videos.length}</span>}
                      </div>
                      {/* کارتِ مربیگری (آذرِ ۱۴۰۵): «تایید مدرک» یعنی همین شماره و تاریخ روی
                          تصویرِ مدرک دیده شد — پس از آن «معتبر تا …» روی پروفایل عمومی می‌شود.
                          مربی هر کدام را عوض کند، تأیید خودبه‌خود برداشته می‌شود. */}
                      {(c.licenseNumber || c.credentialValidUntil) && (
                        <div className="flex flex-wrap gap-4 text-xs text-ink-2">
                          {c.licenseNumber && <span>شماره کارت: <bdi dir="ltr" className="font-semibold text-ink">{c.licenseNumber}</bdi></span>}
                          {c.credentialValidUntil && (
                            <span>
                              معتبر تا: <b className="text-ink">{validUntilLabel(c.credentialValidUntil) || c.credentialValidUntil}</b>
                              {credentialState(c.credentialValidUntil) === 'expired' && <span className="ms-2 font-semibold text-danger-ink">منقضی شده</span>}
                            </span>
                          )}
                          <span className="text-ink-3">با تصویر مدرک مقایسه کنید، بعد «تایید مدرک» را بزنید</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        {c.certificate && (
                          <a href={c.certificate.url} target="_blank" rel="noopener noreferrer" style={btn('rgba(37,99,235,0.08)', '#2563EB', '1px solid rgba(37,99,235,0.22)')}>
                            مشاهده مدرک ({c.certificate.name.length > 22 ? c.certificate.name.slice(0, 22) + '…' : c.certificate.name})
                          </a>
                        )}
                        <Link href={`/coaches/${c.slug}`} style={btn('transparent', GOLD_D, '1px solid rgba(199,166,106,0.34)')}>مشاهده پروفایل</Link>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div style={{ borderTop: CBOR, padding: '13px 18px', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button onClick={() => act(c, { status: 'approved' })} style={btn('rgba(5,118,66,0.10)', '#057642', '1px solid rgba(5,118,66,0.24)')}>
                      تایید و انتشار پروفایل
                    </button>
                    <button
                      onClick={() => hasCert && act(c, { status: 'approved', verified: true, freeCoach: false })}
                      disabled={!hasCert}
                      title={hasCert ? '' : 'ابتدا مربی باید مدرک آپلود کند'}
                      style={{ ...btn('rgba(0,149,246,0.10)', '#0095F6', '1px solid rgba(0,149,246,0.28)'), opacity: hasCert ? 1 : 0.45, cursor: hasCert ? 'pointer' : 'not-allowed' }}>
                      <VerifiedBadge title="" style={{ marginInlineStart: 0 }} />
                      اعطای تیک آبی تایید
                    </button>
                    <button onClick={() => act(c, { status: 'approved', verified: false, freeCoach: true })} style={btn('rgba(17,17,16,0.04)', TEXT_S, CBOR)}>
                      مربی آزاد
                    </button>
                    {/* ⚠️ تایید مدرک ستون جداگانه‌ای است
                        (license_verified) و شمارنده داشبورد آن را هم
                        می‌شمارد. تا امروز هیچ دکمه‌ای این ستون را عوض
                        نمی‌کرد، پس نشان «در انتظار» روی داشبورد برای
                        پروفایلی که از هر نظر تایید شده بود هرگز پاک
                        نمی‌شد و ادمین می‌دید دکمه‌ها کاری نمی‌کنند. */}
                    {c.licenseUrl && !c.licenseVerified && (
                      /* همان شماره، تاریخ و تصویری که ادمین دید همراهِ تأیید می‌رود؛ اگر مربی
                         در این فاصله عوضشان کرده باشد، سرور ۴۰۹ می‌دهد و فهرست تازه می‌شود */
                      <button onClick={() => act(c, { licenseVerified: true, expectCredential: {
                        validUntil: c.credentialValidUntil ?? '', licenseNumber: c.licenseNumber, certificateUrl: c.certificate?.url ?? '' } })}
                        style={btn('rgba(124,58,237,0.10)', '#6D28D9', '1px solid rgba(124,58,237,0.26)')}>
                        تایید مدرک
                      </button>
                    )}
                    {c.licenseVerified && (
                      <span style={{ ...btn('rgba(5,118,66,0.08)', '#057642', '1px solid rgba(5,118,66,0.20)'), cursor: 'default' }}>
                        مدرک تایید شده
                      </span>
                    )}
                    <button onClick={() => act(c, { status: 'rejected' })} style={{ ...btn('transparent', '#b91c1c', '1px solid rgba(239,68,68,0.24)'), marginInlineStart: 'auto' }}>
                      رد درخواست
                    </button>
                  </div>
                </div>
              )
            })}
          </ScrollList>
        )}
    </main>
  )
}
