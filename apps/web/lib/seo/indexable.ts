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
       at least MIN_ABOUT_WITH_IMAGE chars plus a photo/logo.
   ───────────────────────────────────────────────────────────── */

export type IndexKind = 'player' | 'coach' | 'referee' | 'seller' | 'manufacturer' | 'technician'

export const MIN_ABOUT = 80
export const MIN_ABOUT_WITH_IMAGE = 30

/** jsonb keys the signals are read from — also the sitemap's select list */
export const SIGNAL_KEYS = [
  'firstNameFa', 'lastNameFa', 'title', 'brand', 'name',
  'intro', 'desc', 'description', 'about', 'bio', 'fullBio', 'shortBio',
  'photo', 'logo', 'scene',
] as const

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const first = (...vs: unknown[]) => {
  for (const v of vs) { const s = str(v); if (s) return s }
  return ''
}

export interface ProfileSignals { name: string; about: string; image: string }

export function profileSignals(kind: IndexKind, d: Record<string, unknown>): ProfileSignals {
  const name =
    kind === 'coach' || kind === 'referee' ? [str(d.firstNameFa), str(d.lastNameFa)].filter(Boolean).join(' ')
    : kind === 'seller' ? first(d.title, d.brand)
    : kind === 'technician' ? first(d.brand, d.name)
    : str(d.name)
  /* the longest real text wins: a one-line intro next to a full bio must
     not hide the bio */
  const texts = [d.fullBio, d.bio, d.about, d.description, d.desc, d.intro, d.shortBio].map(str).filter(Boolean)
  const about = texts.sort((a, b) => b.length - a.length)[0] ?? ''
  const image = first(d.photo, d.logo, d.scene)
  return { name, about, image }
}

export function isIndexableProfile(p: { status: string; isDemo: boolean; signals: ProfileSignals }): boolean {
  if (p.status !== 'approved' || p.isDemo || !p.signals.name) return false
  const len = p.signals.about.replace(/\s+/g, ' ').length
  return len >= MIN_ABOUT || (len >= MIN_ABOUT_WITH_IMAGE && !!p.signals.image)
}
