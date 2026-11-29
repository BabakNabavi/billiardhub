'use client'

import { Star } from 'lucide-react'
import type { RoleStateView, RoleStatus } from '@/lib/roles/state'
import { hexToRgba, type RoleMeta } from './role-meta'

/* ─────────────────────────────────────────────────────────────
   کارتِ رنگیِ نقش — همان شیشه‌ی «بیشتر» که مالک دوست دارد؛ فقط حالا وضعیتش از
   وضعیتِ یکپارچه‌ی سرور (lib/roles/state) می‌آید، نه از تاریخچه‌ی درخواست.

   • نقشِ دارنده: تیکِ رنگی؛ «نقش اصلی» ستاره می‌گیرد؛ ضربه ⟵ مدیریتِ همان نقش
   • نقشِ نگرفته: ضربه ⟵ افزودن به فهرستِ درخواست
   • انتخاب‌شده برای مدیریت: حلقه‌ی هم‌رنگِ نقش
   ───────────────────────────────────────────────────────────── */

const STATUS_COLOR: Record<RoleStatus, string> = {
  active: '#8F6531',
  pending: '#B45309',
  rejected: '#B23B2E',
  revoked_self: 'rgba(0,0,0,0.55)',
  revoked_admin: '#B23B2E',
  profile_hidden: '#B45309',
  none: 'rgba(0,0,0,0.5)',
}

export function RoleCard({ role, state, isQueued, blocked, selected = false, loading = false, onPress }: {
  role: RoleMeta
  /** وضعیتِ یکپارچه — برای «کاربر عادی» نیست */
  state?: RoleStateView
  isQueued: boolean
  blocked: boolean
  /** نقشِ دارنده‌ای که پنلِ مدیریتش باز است */
  selected?: boolean
  /** وضعیتِ سرور هنوز نیامده — کارت‌ها نباید «نقشِ نگرفته» بنمایند */
  loading?: boolean
  onPress: () => void
}) {
  const held = !!state?.held
  const status = state?.status ?? 'none'
  const locked = status === 'revoked_admin'
  const isActive = isQueued || held || status === 'pending'
  const disabled = blocked || locked || loading
  const statusText = state?.label ?? ''
  const faded = !held && (status === 'rejected' || status === 'revoked_self' || locked)
  const Icon = role.Icon
  const rgba = (a: number) => hexToRgba(role.color, a)

  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep"
      aria-pressed={held ? selected : isQueued}
      aria-label={statusText ? `${role.label} — ${statusText}` : role.label}
      title={blocked ? 'با انتخاب یک نقش تخصصی، «کاربر عادی» غیرفعال می‌شود' : statusText || undefined}
      style={{
        position: 'relative', overflow: 'hidden',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9,
        padding: '16px 8px 12px',
        borderRadius: 20,
        background: isActive ? rgba(0.14) : 'rgba(255,255,255,0.55)',
        backdropFilter: 'blur(30px) saturate(200%)',
        WebkitBackdropFilter: 'blur(30px) saturate(200%)',
        border: `1px solid ${isActive ? rgba(0.5) : 'rgba(255,255,255,0.82)'}`,
        boxShadow: selected
          ? `inset 0 1.5px 0 rgba(255,255,255,0.9), 0 0 0 2px ${role.color}, 0 10px 28px ${rgba(0.28)}`
          : isActive
            ? `inset 0 1.5px 0 rgba(255,255,255,0.9), 0 8px 26px ${rgba(0.20)}`
            : 'inset 0 1.5px 0 rgba(255,255,255,0.95), 0 6px 22px rgba(0,0,0,0.06)',
        cursor: disabled ? (blocked ? 'not-allowed' : 'default') : 'pointer',
        opacity: blocked ? 0.4 : faded ? 0.6 : 1,
        transition: 'transform 0.26s cubic-bezier(0.22,1,0.36,1), background 0.26s, border-color 0.26s, box-shadow 0.26s',
        WebkitTapHighlightColor: 'transparent',
        fontFamily: 'inherit', transform: 'translateY(0)',
      }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.transform = 'translateY(-4px)' }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
    >
      {/* top sheen */}
      <span aria-hidden style={{ position: 'absolute', top: 0, insetInline: 0, height: '46%', background: 'linear-gradient(180deg,rgba(255,255,255,0.5) 0%,rgba(255,255,255,0) 100%)', pointerEvents: 'none', borderRadius: '20px 20px 0 0' }} />

      {/* حلقه‌ی وضعیت */}
      <span aria-hidden style={{
        position: 'absolute', top: 8, insetInlineStart: 8,
        width: 16, height: 16, borderRadius: '50%',
        border: `1.5px solid ${isActive ? role.color : 'rgba(0,0,0,0.12)'}`,
        background: (held || isQueued) ? role.color : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s', zIndex: 2,
      }}>
        {(held || isQueued) && (
          <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
            <path d="M1 3L3 5L7 1" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        )}
        {status === 'pending' && !isQueued && !held && (
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#f59e0b' }} />
        )}
        {(status === 'rejected' || locked) && !isQueued && !held && (
          <span style={{ fontSize: 10, color: '#B23B2E', fontWeight: 700 }}>✕</span>
        )}
      </span>

      {/* نقش اصلی */}
      {state?.primary && (
        <span aria-hidden style={{ position: 'absolute', top: 6, insetInlineEnd: 8, zIndex: 2, display: 'flex' }}>
          <Star size={14} color={role.color} fill={role.color} />
        </span>
      )}

      {/* آیکن */}
      <span aria-hidden style={{
        width: 46, height: 46, borderRadius: 14, position: 'relative', zIndex: 1, flexShrink: 0,
        background: `linear-gradient(135deg,${rgba(0.20)},${rgba(0.08)})`,
        border: `1px solid ${rgba(0.32)}`,
        boxShadow: `0 4px 14px ${rgba(0.26)}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={21} color={role.color} style={{ filter: `drop-shadow(0 0 5px ${rgba(0.55)})` }} />
      </span>

      {/* برچسب — فقط وقتی کارت برای افزودن انتخاب شده کم‌رنگ می‌شود؛ نقشِ دارنده خوانا می‌ماند */}
      <span style={{
        fontSize: 12, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, whiteSpace: 'nowrap',
        color: '#334155', position: 'relative', zIndex: 1,
        opacity: isQueued ? 0.26 : 1,
        transition: 'opacity 0.26s ease',
      }}>
        {role.label}
      </span>

      {statusText && (
        <span style={{ fontSize: 10, color: STATUS_COLOR[status], position: 'relative', zIndex: 1, fontWeight: held ? 700 : 400 }}>
          {statusText}
        </span>
      )}
    </button>
  )
}
