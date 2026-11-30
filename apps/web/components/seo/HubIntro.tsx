import { HUB_INTROS, type HubKey } from '@/lib/seo/hub-intros'

/* Server-rendered intro at the bottom of a hub page (after the list, before
   the footer), so the hero and the list layout stay exactly as they were.
   Plain text in the initial HTML: what the page is about, for readers and
   crawlers. No JS.
   `className` replaces the outer box when the page already provides the
   container (e.g. /shop renders it inside its list column). */
const BOX = 'mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-8'

export function HubIntro({ hub, className = BOX }: { hub: HubKey; className?: string }) {
  const { title, paragraphs } = HUB_INTROS[hub]
  const id = `hub-intro-${hub}`
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className="text-xl font-semibold text-gray-900">{title}</h2>
      <div className="mt-3 max-w-3xl space-y-2 text-sm leading-7 text-gray-600">
        {paragraphs.map(p => <p key={p}>{p}</p>)}
      </div>
    </section>
  )
}
