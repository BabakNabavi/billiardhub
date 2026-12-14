/* قیفِ ۳۰ روزِ اخیر و روندِ ماهانه — شمارِ واقعی از جدول‌ها؛ «—» یعنی هنوز اندازه نمی‌گیریم */

import { fa, statFa, type Report } from './types'

export function FunnelCards({ funnel, months }: Pick<Report, 'funnel' | 'months'>) {
  const steps: [string, number | null, string][] = [
    ['شروع ثبت‌نام', funnel.registerStart, 'کد پیامکی ثبت‌نام فرستاده شد'],
    ['ثبت‌نام کامل', funnel.registered, 'حساب ساخته شد'],
    ['انتخاب نقش حرفه‌ای', funnel.businessRole, 'باشگاه‌دار، مربی، فروشنده، داور یا بازیکن'],
    ['ساخت صفحه', funnel.pageCreated, 'صفحه‌ی هر پنج نوع'],
    ['پروفایل ۸۰٪+', funnel.profileComplete, 'از صفحه‌های همین بازه'],
  ]
  return (
    <section className="adm-card grid gap-4" aria-labelledby="funnel-h">
      <h2 id="funnel-h" className="text-base font-semibold text-ink">قیف ثبت‌نام · ۳۰ روز اخیر</h2>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {steps.map(([label, n, hint]) => (
          <li key={label} className="rounded-field bg-black/[.03] p-3">
            <div className="text-xl font-semibold text-ink">{statFa(n)}</div>
            <div className="text-sm font-semibold text-ink">{label}</div>
            <div className="text-xs text-ink-3">{hint}</div>
          </li>
        ))}
      </ol>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <caption className="sr-only">ثبت‌نام در شش ماه اخیر</caption>
          <thead><tr><th scope="col">ماه</th><th scope="col">کاربر تازه</th><th scope="col">باشگاه</th><th scope="col">مربی</th><th scope="col">فروشگاه</th><th scope="col">داور</th><th scope="col">بازیکن</th></tr></thead>
          <tbody>
            {months.map(m => (
              <tr key={m.key}><th scope="row" className="text-start text-sm font-semibold">{m.key}</th><td>{fa(m.users)}</td><td>{fa(m.club)}</td><td>{fa(m.coach)}</td><td>{fa(m.seller)}</td><td>{fa(m.referee ?? 0)}</td><td>{fa(m.player ?? 0)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
