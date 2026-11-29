import 'server-only'
import { revalidatePath, revalidateTag } from 'next/cache'
import { revalidateHomeFeatured } from '@/lib/home-featured'
import type { ProfileKind } from './server'

/* صفحه‌ی فهرستِ هر نوع پروفایل (ISR ‏۶۰ ثانیه) */
const LIST_PATH: Record<ProfileKind, string> = {
  seller: '/sellers', manufacturer: '/manufacturers', coach: '/coaches',
  referee: '/referees', technician: '/services', player: '/players',
}

/**
 * پس از هر ساخت/ویرایش/تأیید/حذفِ پروفایل صدا زده شود.
 * پیش‌تر هیچ کشی باطل نمی‌شد و پروفایلِ تازه تا یک دقیقه (فهرست) و تا دقیقه‌ی بعدش
 * (کارتِ هیرو و صفحه‌ی اصلی) دیده نمی‌شد.
 * شکستِ باطل‌سازی هرگز نباید ذخیره را بشکند.
 */
export function bustProfileCaches(kind: ProfileKind): void {
  try {
    revalidatePath(LIST_PATH[kind])
    revalidatePath('/')
    revalidateTag('home-hero', { expire: 0 })
    revalidateHomeFeatured()
  } catch (e) {
    console.error('[profiles] cache bust failed:', e instanceof Error ? e.message : e)
  }
}
