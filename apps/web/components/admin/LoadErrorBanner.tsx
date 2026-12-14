'use client'

/* خطای خواندنِ فهرستِ ادمین — جای «فهرستِ خالیِ دروغین».
   ادمین باید بداند خواندن شکست خورده، نه اینکه چیزی ثبت نشده. */
export function LoadErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-card border border-danger/25 bg-danger/[.08] p-3 text-sm font-semibold text-danger-ink">
      <span>فهرست خوانده نشد: {message}</span>
      <button type="button" onClick={onRetry}
        className="min-h-11 rounded-field border border-danger/25 bg-surface px-3 text-xs font-semibold text-danger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
        تلاش دوباره
      </button>
    </div>
  )
}
