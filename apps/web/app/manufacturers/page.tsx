import { ManufacturersClient } from './ManufacturersClient'
import { loadPublicProfiles } from '@/lib/profiles/public-list'
import type { ManufacturerProfile } from '@/lib/manufacturer-store'

/* SEO: the manufacturer list (and its profile links) is rendered on the server,
   same pattern as /coaches. Before this the initial HTML had no manufacturer at
   all. ISR 60s; bustProfileCaches revalidates /manufacturers. */
export const revalidate = 60

export default async function ManufacturersPage() {
  const profiles = await loadPublicProfiles<ManufacturerProfile>('manufacturer')
  return <ManufacturersClient initialProfiles={profiles} />
}
