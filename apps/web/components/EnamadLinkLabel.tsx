'use client'

import { useEffect } from 'react'

/* Accessible name for the Enamad link (Lighthouse link-name, Nov 2026).

   The Enamad markup in EnamadSeal must stay byte-for-byte as Enamad gave
   it, and its <img> has alt='', so the link has no name for screen readers.
   The label is added in the browser after hydration: the served HTML that
   Enamad checks is unchanged, and nothing is added if the label exists. */
export function EnamadLinkLabel() {
  useEffect(() => {
    document.querySelectorAll<HTMLAnchorElement>('.bh-enamad a').forEach(a => {
      if (!a.hasAttribute('aria-label')) a.setAttribute('aria-label', 'نماد اعتماد الکترونیکی اینماد')
    })
  }, [])
  return null
}
