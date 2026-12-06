import { CoachesClient } from './CoachesClient'
import { HubIntro } from '@/components/seo/HubIntro'
import { CoachCityLinks } from '@/components/coach/list/CoachCityLinks'
import { loadCoachCards } from '@/lib/coach/list-card-server'

/* رندرِ سرورِ فهرستِ مربیان (آذرِ ۱۴۰۵): کارت‌ها همراهِ HTML، نه پس از دانلودِ JS
   و یک درخواستِ جدا. ISRِ ۶۰ ثانیه: فهرست برای همه یکی است.
   به کلاینت فقط شکلِ باریکِ کارت می‌رود (lib/coach/list-card) — ردیفِ کامل گالری و
   معرفیِ بلند را هم در HTML می‌نشاند. `generatedAt` به مرورگر می‌گوید این نسخه
   چقدر تازه است تا بی‌دلیل همان فهرست را دوباره نگیرد. */
export const revalidate = 60

export default async function CoachesPage() {
  const cards = await loadCoachCards()
  return (
    <>
      <CoachesClient initialCards={cards} generatedAt={Date.now()} />
      {cards && <CoachCityLinks cards={cards} />}
      <HubIntro hub="coaches" />
    </>
  )
}
