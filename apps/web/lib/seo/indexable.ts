/* ─────────────────────────────────────────────────────────────
   Indexability of a public profile (player, coach, referee, seller,
   manufacturer, technician). Pure: no server or React imports, so the
   page metadata and the sitemap apply exactly the same rule.

   Why: Search Console listed approved profiles that carry little more
   than a name ("Crawled – currently not indexed"). Offering Google a page
   it judges thin wastes crawl budget and drags the site's quality signal.
   Such a page stays visible to people but gets `noindex, follow` and is
   left out of the sitemap. It becomes indexable on its own as soon as the
   owner fills it in. No data is invented to cross the line.

   Threshold (documented in docs/seo/REPORT.md):
     - approved, not a demo profile, and has a display name; and
     - an about/bio text of at least MIN_ABOUT chars, or
       at least MIN_ABOUT_WITH_EXTRA chars plus a photo/logo, or (businesses
       only: seller, manufacturer, technician) plus a street address.
   ───────────────────────────────────────────────────────────── */

export type IndexKind = 'player' | 'coach' | 'referee' | 'seller' | 'manufacturer' | 'technician'

export const MIN_ABOUT = 80
export const MIN_ABOUT_WITH_EXTRA = 30
/* a street address, not just a city name */
const MIN_ADDRESS = 12
const BUSINESS: ReadonlySet<IndexKind> = new Set(['seller', 'manufacturer', 'technician'])

/** jsonb keys the signals are read from — also the sitemap's select list
 *  (selected with `data->key`, so arrays arrive as arrays, exactly as the page sees them) */
export const SIGNAL_KEYS = [
  'firstNameFa', 'lastNameFa', 'title', 'brand', 'name',
  'intro', 'desc', 'description', 'about', 'bio', 'fullBio', 'shortBio',
  'photo', 'logo', 'scene', 'address',
] as const

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
/* text fields may be arrays of paragraphs (player.bio is string[]) */
const txt = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean).join(' ') : str(v))
const first = (...vs: unknown[]) => {
  for (const v of vs) { const s = str(v); if (s) return s }
  return ''
}

export interface ProfileSignals { name: string; about: string; image: string; address: string }

export function profileSignals(kind: IndexKind, d: Record<string, unknown>): ProfileSignals {
  const name =
    kind === 'coach' || kind === 'referee' ? [str(d.firstNameFa), str(d.lastNameFa)].filter(Boolean).join(' ')
    : kind === 'seller' ? first(d.title, d.brand)
    : kind === 'technician' ? first(d.brand, d.name)
    : str(d.name)
  /* the longest real text wins: a one-line intro next to a full bio must
     not hide the bio */
  const texts = [d.fullBio, d.bio, d.about, d.description, d.desc, d.intro, d.shortBio].map(txt).filter(Boolean)
  const about = texts.sort((a, b) => b.length - a.length)[0] ?? ''
  const image = first(d.photo, d.logo, d.scene)
  /* only a business's address is a public content signal (a person's is private) */
  const address = BUSINESS.has(kind) ? str(d.address) : ''
  return { name, about, image, address }
}

export function isIndexableProfile(p: { status: string; isDemo: boolean; signals: ProfileSignals }): boolean {
  if (p.status !== 'approved' || p.isDemo || !p.signals.name) return false
  const len = p.signals.about.replace(/\s+/g, ' ').length
  const extra = !!p.signals.image || p.signals.address.length >= MIN_ADDRESS
  return len >= MIN_ABOUT || (len >= MIN_ABOUT_WITH_EXTRA && extra)
}

/* ── باشگاه (آذرِ ۱۴۰۵) ──
   صفحه‌ی باشگاه حتی بی‌متن آدرس، میزها، ساعات و نقشه دارد، پس قاعده‌ی متنِ
   ۸۰ نویسه‌ای پروفایل‌ها این‌جا نمی‌آید — دو باشگاهِ واقعیِ ایندکس‌شده را بیرون
   می‌انداخت. کم‌محتوا یعنی فقط نام و آدرس: همان صفحه‌ای که مدیر برای کسب‌وکارِ
   تازه می‌سازد (lib/business/claim) و هنوز هیچ اطلاعاتِ دیگری ندارد. چنین صفحه‌ای
   دیده و دنبال می‌شود ولی تا یکی از این نشانه‌ها را نگیرد ایندکس نمی‌شود. */
export interface ClubIndexInput {
  isActive?: boolean | null; is_demo?: boolean | null; verificationStatus?: string | null
  name?: string | null; address?: string | null; description?: string | null; phone?: string | null
  logo?: string | null; images?: unknown
  snookerTables?: number | null; pocketTables?: number | null; highballTables?: number | null
  vipSnookerTables?: number | null; vipPocketTables?: number | null
}
export const CLUB_INDEX_COLUMNS = 'name,address,description,phone,logo,images,"isActive",is_demo,"verificationStatus","snookerTables","pocketTables","highballTables","vipSnookerTables","vipPocketTables"'

export function isIndexableClub(c: ClubIndexInput): boolean {
  if (c.isActive === false || c.is_demo === true) return false
  if (c.verificationStatus !== 'verified' && c.verificationStatus !== 'approved') return false
  if (!str(c.name) || str(c.address).length < MIN_ADDRESS) return false
  const tables = [c.snookerTables, c.pocketTables, c.highballTables, c.vipSnookerTables, c.vipPocketTables]
    .reduce<number>((t, v) => t + (Number(v) || 0), 0)
  const image = !!str(c.logo) || (Array.isArray(c.images) && c.images.some(x => !!str(x)))
  return image || txt(c.description).length >= MIN_ABOUT_WITH_EXTRA || !!str(c.phone) || tables > 0
}
