'use client'

/* ─────────────────────────────────────────────────────────────
   بوردِ یکپارچه‌ی نقش‌ها در /profile/role.

   ── چرا ──
   همین اطلاعات چهار بار پشتِ هم تکرار می‌شد: «نقش اصلی شما»، «نقش‌های فعال شما»،
   سه کارتِ آمار، شبکه‌ی کارت‌های رنگی و «نقش‌های تأییدشده — تکمیل پروفایل». هر
   کدام هم از منبعِ دیگری می‌خواند و با هم نمی‌خواندند (داوری که پروفایل دارد
   نبود؛ باشگاه‌دارِ واقعی «رد شده» می‌خورد).

   ── حالا ──
   یک عنوان و یک خلاصه، شبکه‌ی کارت‌های رنگی (همان‌ها — وضعیتشان از `states`ِ
   سرور)، و یک پنلِ مدیریتِ تکیِ نقشِ انتخاب‌شده که همه‌ی کارها را دارد: پنل،
   تکمیل پروفایل، اصلی‌کردن و حذف. ضربه روی نقشِ دارنده ⟵ مدیریت؛ ضربه روی
   نقشِ نگرفته ⟵ افزودن به درخواست.
   ───────────────────────────────────────────────────────────── */

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Star, Trash2, UserRoundPen, X } from 'lucide-react'
import { apiFetch } from '@/lib/http'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { buttonClasses } from '@/components/ui/button-classes'
import { rolePanelPath, type RoleValue as PanelRole } from '@/lib/roles'
import { revokeConsequences } from '@/lib/roles/revoke-logic'
import type { RoleStateView } from '@/lib/roles/state'
import { RoleCard } from './RoleCard'
import { ROLES, ROLE_MAP, toFarsiDigits, hexToRgba, type RoleValue } from './role-meta'

export interface LockedRole { role: string; reason: string }
type Roles = { primaryRole: string; secondaryRoles: string[] }

const PROFILE_TEXT: Record<'club' | 'profile', Record<'published' | 'hidden' | 'none', string>> = {
  profile: {
    published: 'پروفایل عمومی شما منتشر است',
    hidden: 'پروفایل منتشر نیست',
    none: 'هنوز پروفایلی ساخته نشده',
  },
  club: {
    published: 'باشگاه شما تأیید و منتشر شده است',
    hidden: 'باشگاه شما هنوز تأیید نشده است',
    none: 'هنوز باشگاهی ثبت نشده',
  },
}

export function RolesBoard({ states, locked, queued, blockedUser, canChangePrimary, loading, onToggleQueue, onChanged, notify }: {
  states: RoleStateView[]
  locked: LockedRole[]
  queued: ReadonlySet<RoleValue>
  /** «کاربر عادی» با نقشِ تخصصی (دارنده یا در صفِ انتخاب) کنار هم نمی‌شود */
  blockedUser: boolean
  canChangePrimary: boolean
  loading: boolean
  onToggleQueue: (role: RoleValue) => void
  onChanged: (r: Roles) => void
  notify: (msg: string) => void
}) {
  const [managed, setManaged] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const byRole = new Map(states.map(s => [s.role, s]))
  const active = states.filter(s => s.held).length
  const pending = states.filter(s => s.status === 'pending').length

  const cur = managed ? byRole.get(managed) : undefined
  /* نقش از دست رفت (حذف شد) ⟵ پنل خودبه‌خود بسته می‌ماند */
  const open = cur?.held ? cur : undefined
  const meta = open ? ROLE_MAP[open.role as RoleValue] : undefined

  const call = async (fn: () => Promise<Response>, okMsg: string, after?: () => void) => {
    setBusy(true)
    try {
      const res = await fn()
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { notify(j?.message ?? 'انجام نشد'); return }
      onChanged({ primaryRole: j.primaryRole, secondaryRoles: j.secondaryRoles })
      notify(okMsg)
      after?.()
    } catch { notify('خطا در ارتباط با سرور') } finally { setBusy(false) }
  }

  const makePrimary = () => open && void call(
    () => apiFetch('/api/roles/my', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ primaryRole: open.role }),
    }),
    `نقش اصلی شما «${meta?.label}» شد`)

  const remove = () => open && void call(
    () => apiFetch('/api/roles/my?role=' + encodeURIComponent(open.role), { method: 'DELETE' }),
    `نقش «${meta?.label}» حذف شد`,
    () => { setConfirmDelete(false); setManaged(null) })

  const profileKind = open?.role === 'club_owner' ? 'club' : 'profile'

  return (
    <section aria-labelledby="roles-board-title" className="mb-4">
      {/* عنوان + خلاصه (جای سه کارتِ آمار و دو عنوانِ تکراری) */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="roles-board-title" className="m-0 text-base font-semibold text-ink">نقش‌های شما</h2>
        {!loading && (
          <>
            <span className="rounded-full bg-gold/[.14] px-3 py-1 text-xs font-semibold text-gold-text">
              {toFarsiDigits(active)} نقش فعال
            </span>
            {pending > 0 && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                {toFarsiDigits(pending)} در انتظار تأیید
              </span>
            )}
          </>
        )}
      </div>
      <p className="mb-4 mt-0 text-xs leading-loose text-ink-2">
        برای مدیریتِ یک نقش فعال روی کارتش بزنید، و برای گرفتنِ نقشِ تازه کارتِ آن را انتخاب کنید
      </p>

      {/* همان کارت‌های رنگی */}
      <div className="mb-4 grid grid-cols-4 gap-2">
        {ROLES.map(role => {
          const st = byRole.get(role.value)
          return (
            <RoleCard key={role.value} role={role} state={st}
              isQueued={queued.has(role.value)}
              blocked={role.value === 'user' && blockedUser}
              selected={!!open && open.role === role.value}
              loading={loading}
              onPress={() => {
                if (st?.held) setManaged(m => (m === role.value ? null : role.value))
                else onToggleQueue(role.value)
              }} />
          )
        })}
      </div>

      {/* پنلِ مدیریتِ نقشِ انتخاب‌شده */}
      {open && meta && (
        <div className="lq-rise rounded-panel border bg-surface p-4 shadow-e1"
          style={{ borderColor: hexToRgba(meta.color, 0.45) }}
          role="region" aria-label={`مدیریت نقش ${meta.label}`}>
          <div className="flex items-center gap-3">
            <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-field"
              style={{ background: hexToRgba(meta.color, 0.14), border: `1px solid ${hexToRgba(meta.color, 0.4)}` }}>
              <meta.Icon size={20} color={meta.color} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                {meta.label}
                {open.primary && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gold/[.14] px-2 py-1 text-xs font-semibold text-gold-text">
                    <Star size={12} aria-hidden fill="currentColor" />نقش اصلی
                  </span>
                )}
              </p>
              <p className="m-0 mt-1 text-xs text-ink-2">{PROFILE_TEXT[profileKind][open.profile]}</p>
            </div>
            <button type="button" onClick={() => setManaged(null)} aria-label="بستن پنل مدیریت نقش"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-field text-ink-2 hover:bg-line/[.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
              <X size={18} aria-hidden />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={rolePanelPath(open.role as PanelRole)} className={buttonClasses({ variant: 'primary', size: 'sm' })}>
              پنل {meta.label} <ArrowLeft size={14} aria-hidden />
            </Link>
            <Link href={`/profile/setup?role=${encodeURIComponent(open.role)}`} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
              <UserRoundPen size={14} aria-hidden />تکمیل پروفایل
            </Link>
            {canChangePrimary && !open.primary && (
              <button type="button" disabled={busy} onClick={makePrimary} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                <Star size={14} aria-hidden />اصلی کردن
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}
              className={buttonClasses({ variant: 'danger-ghost', size: 'sm', className: 'ms-auto' })}>
              <Trash2 size={14} aria-hidden />حذف نقش
            </button>
          </div>
          {canChangePrimary && !open.primary && (
            <p className="m-0 mt-3 text-xs text-ink-2">آگهی و استوری شما با نشان نقش اصلی منتشر می‌شود</p>
          )}
        </div>
      )}

      {/* نقش‌هایی که مدیریت برداشته */}
      {locked.length > 0 && (
        <div className="mt-4 rounded-card bg-danger/[.06] p-3">
          <div className="mb-1 text-xs font-semibold text-danger-ink">برداشته‌شده توسط مدیریت سایت</div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {locked.map(l => (
              <li key={l.role} className="text-xs leading-loose text-ink-2">
                <span className="font-semibold text-ink">{ROLE_MAP[l.role as RoleValue]?.label ?? l.role}</span>
                {l.reason ? ` — ${l.reason}` : ''}
              </li>
            ))}
          </ul>
          <p className="m-0 mt-1 text-xs text-ink-2">برای بررسی دوباره از بخش پشتیبانی پیگیری کنید</p>
        </div>
      )}

      <ConfirmDialog open={confirmDelete && !!meta} busy={busy} title={meta ? `حذف نقش «${meta.label}»` : ''}
        confirmLabel="حذف نقش" onCancel={() => setConfirmDelete(false)} onConfirm={() => remove()}
        body={open ? (
          <ul className="flex list-disc flex-col gap-1 ps-4 text-start text-xs leading-loose">
            {revokeConsequences(open.role, 'self').map(t => <li key={t}>{t}</li>)}
          </ul>
        ) : null} />
    </section>
  )
}
