import { apiFetch } from '@/lib/http'

/* ── بازکردنِ مدرک برای ادمین ──
   مدرکِ باشگاه، مدرکِ صفحه‌ی انتخابِ نقش و PDFِ کارتِ پروفایل در باکتِ خصوصی‌اند
   و لینکِ مستقیم ندارند؛ از مسیرِ مجوزدار یک لینکِ امضاشده‌ی کوتاه‌عمر گرفته
   می‌شود. بقیه (عکسِ مدرک در باکتِ عمومی) مستقیم باز می‌شوند — فقط https.

   پنجره **پیش از** await باز می‌شود، وگرنه مرورگر آن را pop-up ناخواسته
   می‌شمارد و می‌بندد. */

export type DocOwner = 'club' | 'role' | 'profile'

/** مسیرِ امضا، یا null اگر مدرک عمومی است */
export function signedDocEndpoint(owner: DocOwner, id: string, ref: string): string | null {
  const q = encodeURIComponent(id)
  if (owner === 'club') return `/api/clubs/${q}/license-doc`
  if (owner === 'role' && ref.startsWith('documents/roles/')) return `/api/admin/role-doc?id=${q}`
  if (owner === 'profile' && ref.startsWith('documents/profiles/')) return `/api/admin/role-doc?profile=${q}`
  return null
}

/** باز می‌کند؛ پیامِ خطا برمی‌گرداند یا null */
export async function openAdminDoc(owner: DocOwner, id: string, ref: string): Promise<string | null> {
  const endpoint = signedDocEndpoint(owner, id, ref)
  if (!endpoint) {
    if (!/^https:\/\//i.test(ref)) return 'نشانی مدرک معتبر نیست'
    window.open(ref, '_blank', 'noopener')
    return null
  }
  const w = window.open('', '_blank')
  try {
    const r = await apiFetch(endpoint, { cache: 'no-store' })
    const j = await r.json().catch(() => ({})) as { url?: string; message?: string }
    if (!r.ok || !j.url) { w?.close(); return j.message || 'مدرک باز نشد' }
    if (w) {
      w.opener = null
      w.location.href = j.url
    }
    else window.open(j.url, '_blank', 'noopener')
    return null
  } catch (e) {
    console.error('[open-doc]', e instanceof Error ? e.message : e)
    w?.close()
    return 'خطا در ارتباط با سرور'
  }
}
