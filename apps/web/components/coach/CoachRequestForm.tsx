'use client'

/* ─────────────────────────────────────────────────────────────
   فرمِ درخواستِ کلاس یا مشاوره از مربی — سمتِ شاگرد (آذرِ ۱۴۰۵).

   شاگرد زمان تعیین نمی‌کند: نوع، رشته، سطح، روزها و بازه‌ی ساعتی که آزاد است
   (پیشنهاد، نه رزرو — آذرِ ۱۴۰۵) و پیامی کوتاه. مربی پیامکی با نام و شماره‌ی
   شاگرد می‌گیرد، خودش تماس می‌گیرد و زمانِ نهایی را او تعیین می‌کند.
   گزینه‌ها از lib/coach/request-options (همان کلیدهای API و مهاجرت).

   ── چرا وضعیت در مرورگر خوانده می‌شود ──
   «وارد شده‌ای؟ درخواستِ بازی داری؟» به نشستِ همین بازدیدکننده بسته است و
   apiFetch روی ۴۰۱ نشست را یک‌بار تازه می‌کند؛ رندرِ سرور نمی‌تواند کوکیِ
   تازه بنویسد و کاربرِ واردشده با توکنِ کهنه را «مهمان» می‌دید.
   ───────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Send } from 'lucide-react'
import { ChoiceChips } from '../ui/ChoiceChips'
import { apiFetch } from '../../lib/http'
import { toFaDigits } from '../../lib/jalali'
import {
  REQUEST_KINDS, REQUEST_LEVELS, REQUEST_DAYS, REQUEST_HOUR_MIN, REQUEST_HOUR_MAX, REQUEST_MESSAGE_MAX, scheduleText,
} from '../../lib/coach/request-options'
import { offerPrefill } from '../../lib/coach/offerings'
import { RequestSkeleton, GuestState, SelfState, ErrorState, UnavailableState, OpenState, SentState } from './CoachRequestStates'

type View =
  | { v: 'loading' } | { v: 'guest'; next?: string } | { v: 'self' } | { v: 'error' } | { v: 'unavailable' } | { v: 'sent' }
  | { v: 'open'; id: string; title: string; status: string; createdAt: string }
  | { v: 'form'; phone: string }

/* «کلاس خصوصی» در فرم «کلاس» است: از «کلاس‌ها و هزینه‌ها»ی پروفایل کلینیکِ گروهی و بسته هم
   همین نوع را می‌گیرند (API فقط class|consult دارد). برچسبِ پیامک (kindLabel) دست نمی‌خورد —
   الگوهای ملی‌پیامک ثبت‌شده‌اند؛ نوعِ دقیق در آغازِ پیام می‌آید (offerPrefill). */
const FORM_KINDS = REQUEST_KINDS.map(k => (k.key === 'class' ? { ...k, label: 'کلاس' } : k))

interface StatusReply { self?: boolean; phone?: string; open?: { id: string; title: string; status: string; createdAt: string } | null }

export function CoachRequestForm({ coachSlug, coachName, disciplines }: {
  coachSlug: string
  coachName: string
  /** رشته‌های خودِ مربی با برچسب — از سرور، تا فرم فهرستِ رشته‌ها را در باندل نکشد */
  disciplines: { key: string; label: string }[]
}) {
  const [view, setView] = useState<View>({ v: 'loading' })
  const [kind, setKind] = useState<string[]>([])
  const [discipline, setDiscipline] = useState<string[]>([])
  const [level, setLevel] = useState<string[]>([])
  const [days, setDays] = useState<string[]>([])
  /* '' ⟵ بی‌بازه؛ بازه یا کامل است یا نیست (همان CHECKِ مهاجرتِ ۱۱۹) */
  const [hourFrom, setHourFrom] = useState('')
  const [hourTo, setHourTo] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const self = `/coaches/${coachSlug}/request`

  const load = useCallback(async () => {
    try {
      const r = await apiFetch(`/api/coach/requests?coach=${encodeURIComponent(coachSlug)}`, { cache: 'no-store' })
      if (r.status === 401) {
        /* مهمان پس از ورود به همین فرم برمی‌گردد — `?offer=` معتبر همراهش بماند */
        const offer = new URLSearchParams(window.location.search).get('offer')
        setView({ v: 'guest', next: offer && offerPrefill(offer) ? `?offer=${encodeURIComponent(offer)}` : '' })
        return
      }
      /* ۴۰۴ خطای شبکه نیست: مربی نمایشی است، یا پس از رندرِ صفحه از تأیید افتاده یا
         مسدود شده — «تلاش دوباره» هیچ‌وقت درست نمی‌شد */
      if (r.status === 404) { setView({ v: 'unavailable' }); return }
      if (!r.ok) { setView({ v: 'error' }); return }
      const j = await r.json() as StatusReply
      if (j.self) setView({ v: 'self' })
      else if (j.open) setView({ v: 'open', ...j.open })
      else {
        /* از «کلاس‌ها و هزینه‌ها»ی پروفایل (`?offer=`، فازِ ۲-۱): نوع و آغازِ پیام پیش‌پر —
           فقط اگر خالی‌اند، تا «تلاش دوباره» نوشته‌ی کاربر را پاک نکند. خواندنِ نشانی در همین
           کال‌بک است، نه در رندر: صفحه از کش می‌آید و رندرِ سرور نشانی را نمی‌داند */
        const pre = offerPrefill(new URLSearchParams(window.location.search).get('offer'))
        if (pre) {
          setKind(k => (k.length ? k : [pre.kind]))
          setMessage(m => m || pre.message)
        }
        setView({ v: 'form', phone: j.phone ?? '' })
      }
    } catch (e) {
      console.error('[coach-request] status', e)
      setView({ v: 'error' })
    }
  }, [coachSlug])

  useEffect(() => { void load() }, [load])

  const send = async (method: 'POST' | 'PATCH', body: object): Promise<{ ok: boolean; status: number; message?: string }> => {
    setBusy(true); setErr('')
    try {
      const r = await apiFetch('/api/coach/requests', {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const j = await r.json().catch(() => ({})) as { message?: string }
      return { ok: r.ok, status: r.status, message: j.message }
    } catch {
      return { ok: false, status: 0, message: 'ارتباط با سرور برقرار نشد' }
    } finally { setBusy(false) }
  }

  const submit = async () => {
    const r = await send('POST', {
      coachSlug, kind: kind[0], discipline: discipline[0] ?? null, level: level[0], days,
      hourFrom: hourFrom ? Number(hourFrom) : null, hourTo: hourTo ? Number(hourTo) : null, message,
    })
    if (r.ok) setView({ v: 'sent' })
    else if (r.status === 401) setView({ v: 'guest' })
    else if (r.status === 404) setView({ v: 'unavailable' })
    else setErr(r.message ?? 'ارسال درخواست انجام نشد')
  }

  const cancel = async (id: string) => {
    const r = await send('PATCH', { id, action: 'cancelled' })
    if (r.ok) { setView({ v: 'loading' }); void load() }
    else setErr(r.message ?? 'لغو درخواست انجام نشد')
  }

  if (view.v === 'loading') return <RequestSkeleton />
  if (view.v === 'guest') return <GuestState next={`${self}${view.next ?? ''}`} />
  if (view.v === 'self') return <SelfState />
  if (view.v === 'error') return <ErrorState onRetry={() => { setView({ v: 'loading' }); void load() }} />
  if (view.v === 'unavailable') return <UnavailableState back={`/coaches/${coachSlug}`} />
  if (view.v === 'sent') return <SentState coachName={coachName} back={`/coaches/${coachSlug}`} />
  if (view.v === 'open') {
    return <OpenState title={view.title} status={view.status} createdAt={view.createdAt} coachName={coachName}
      busy={busy} err={err} onCancel={() => void cancel(view.id)} />
  }

  const needDiscipline = disciplines.length > 1
  /* نیمه‌بازه («از ۱۷» بی «تا») ارسال نمی‌شود — پیامِ زیرِ دکمه می‌گوید چرا */
  const hoursHalf = !!hourFrom !== !!hourTo
  const ready = kind.length > 0 && level.length > 0 && (!needDiscipline || discipline.length > 0) && !hoursHalf

  /* پیشرفتِ فرم: فقط گام‌های اجباری */
  const required = needDiscipline ? 3 : 2
  const done = (kind.length > 0 ? 1 : 0) + (level.length > 0 ? 1 : 0) + (needDiscipline && discipline.length > 0 ? 1 : 0)

  /* خلاصه‌ی انتخاب‌های خودِ کاربر — داده‌ی ساختگی نیست */
  const pick = (list: readonly { key: string; label: string }[], keys: readonly string[]) =>
    keys.map(k => list.find(x => x.key === k)?.label).filter((x): x is string => !!x)
  const summary = [
    ...pick(FORM_KINDS, kind).map(l => ({ k: `kind-${l}`, l })),
    ...pick(disciplines, discipline).map(l => ({ k: `disc-${l}`, l })),
    ...pick(REQUEST_LEVELS, level).map(l => ({ k: `level-${l}`, l })),
  ]
  const sched = scheduleText({ days, hourFrom: hourFrom && hourTo ? Number(hourFrom) : null, hourTo: hourFrom && hourTo ? Number(hourTo) : null })
  if (sched) summary.push({ k: 'sched', l: sched })

  const faH = (h: number) => toFaDigits(h)
  const fromOpts = Array.from({ length: REQUEST_HOUR_MAX - REQUEST_HOUR_MIN }, (_, i) => REQUEST_HOUR_MIN + i)
  const toOpts = Array.from({ length: REQUEST_HOUR_MAX - REQUEST_HOUR_MIN }, (_, i) => REQUEST_HOUR_MIN + 1 + i)
    .filter(h => !hourFrom || h > Number(hourFrom))

  return (
    <form className="cr-glass p-6 sm:p-8" onSubmit={e => { e.preventDefault(); if (ready && !busy) void submit() }}>
      <div className="cr-progress mb-8" role="progressbar" aria-label="پیشرفت تکمیل فرم"
        aria-valuemin={0} aria-valuemax={required} aria-valuenow={done}>
        <i style={{ ['--p' as string]: done / required }} />
      </div>

      <ChoiceChips step={1} legend="نوع درخواست" name="kind" options={FORM_KINDS} value={kind} onChange={setKind} disabled={busy} />
      {needDiscipline && (
        <ChoiceChips step={2} legend="رشته" name="discipline" options={disciplines} value={discipline} onChange={setDiscipline} disabled={busy} />
      )}
      {disciplines.length === 1 && (
        <p className="mt-8 text-sm text-ink-2">رشته: <b className="font-semibold text-ink">{disciplines[0]!.label}</b></p>
      )}
      <ChoiceChips step={needDiscipline ? 3 : 2} legend="سطح شما" name="level" options={REQUEST_LEVELS} value={level} onChange={setLevel} disabled={busy} />
      <ChoiceChips step={needDiscipline ? 4 : 3} legend="روزهایی که آزادید" hint="اختیاری، پیشنهاد شما به مربی" name="days" multiple
        options={REQUEST_DAYS} value={days} onChange={setDays} disabled={busy} />

      {/* بازه‌ی ساعت — پیشنهاد است؛ زمانِ نهایی را مربی در تماس تعیین می‌کند */}
      <fieldset className="m-0 mt-6 border-0 p-0" aria-describedby="cr-hours-hint">
        <legend className="p-0 text-sm font-semibold text-ink">
          <span className="cr-legend-row"><span>ساعت‌هایی که آزادید</span><span className="cr-hint">اختیاری</span></span>
        </legend>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-ink-2">
            از ساعت
            <select className="cr-field" value={hourFrom} disabled={busy}
              onChange={e => { const v = e.target.value; setHourFrom(v); if (v && hourTo && Number(hourTo) <= Number(v)) setHourTo('') }}>
              <option value="">انتخاب</option>
              {fromOpts.map(h => <option key={h} value={h}>{faH(h)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-2">
            تا ساعت
            <select className="cr-field" value={hourTo} disabled={busy} onChange={e => setHourTo(e.target.value)}>
              <option value="">انتخاب</option>
              {toOpts.map(h => <option key={h} value={h}>{h === 24 ? `${faH(24)} (نیمه‌شب)` : faH(h)}</option>)}
            </select>
          </label>
        </div>
        <p id="cr-hours-hint" className="mt-2 text-xs text-ink-3">مثلا شنبه و دوشنبه از ساعت ۱۷ تا ۲۰؛ مربی در تماس، زمان کلاس را با شما هماهنگ می‌کند</p>
      </fieldset>

      <div className="mt-8">
        <label htmlFor="cr-msg" className="cr-legend-row text-sm font-semibold text-ink">
          <span aria-hidden className="cr-step-n">{toFaDigits(needDiscipline ? 5 : 4)}</span>
          <span>پیام کوتاه</span>
          <span className="cr-hint">اختیاری</span>
        </label>
        <textarea
          id="cr-msg" rows={3} value={message} disabled={busy} maxLength={REQUEST_MESSAGE_MAX}
          onChange={e => setMessage(e.target.value.slice(0, REQUEST_MESSAGE_MAX))}
          aria-describedby="cr-msg-count"
          placeholder="مثلا هدفتان از کلاس، سابقه بازی یا محدوده‌ای که برایتان راحت‌تر است"
          className="cr-field mt-3"
        />
        <p id="cr-msg-count" className="mt-1 text-end text-xs tabular-nums text-ink-3">
          {toFaDigits(message.length)} از {toFaDigits(REQUEST_MESSAGE_MAX)}
        </p>
      </div>

      {summary.length > 0 && (
        <div className="cr-sum mt-6">
          <span className="text-xs text-ink-2">درخواست شما</span>
          {summary.map(x => <span key={x.k} className="cr-pill">{x.l}</span>)}
        </div>
      )}

      <p className="mt-6 text-xs leading-loose text-ink-2">
        {view.phone
          ? <>با ارسال درخواست، شماره موبایل شما <span dir="ltr">{toFaDigits(view.phone)}</span> برای هماهنگی به {coachName} داده می‌شود</>
          : 'برای ارسال درخواست باید شماره موبایل حسابتان ثبت شده باشد'}
      </p>
      {err && <p role="alert" className="mt-3 text-sm font-semibold text-danger-ink">{err}</p>}

      <button type="submit" className="cr-cta mt-6"
        data-ready={ready && view.phone ? '' : undefined}
        aria-busy={busy || undefined} aria-disabled={busy || undefined}
        onClick={e => { if (busy) e.preventDefault() }}
        disabled={!ready || !view.phone}>
        {busy ? <><Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden />در حال ارسال</>
          : <><Send size={18} aria-hidden className="-scale-x-100" />ارسال درخواست</>}
      </button>
      {!ready && (
        <p className="mt-3 text-center text-xs text-ink-2">
          {hoursHalf ? 'برای بازه ساعت، هم «از ساعت» و هم «تا ساعت» را انتخاب کنید' : `نوع درخواست${needDiscipline ? '، رشته' : ''} و سطح را انتخاب کنید`}
        </p>
      )}
    </form>
  )
}
