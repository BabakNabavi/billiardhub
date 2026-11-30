// Readable ad URLs (lib/market/ad-url): slug, param parsing, canonical check.
// Run: npm run test:ad-url   (tsx, because the module is TypeScript)
import { adSlug, adPath, adIdFromParam, isCanonicalAdParam } from '../lib/market/ad-url.ts'
import { productTitle } from '../lib/market/title.ts'

let pass = 0, fail = 0
const eq = (name, got, want) => {
  if (got === want) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name}  ← got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`) }
}

const U = '561e77ab-1234-4abc-8def-0123456789ab'

console.log('adSlug')
eq('persian + latin brand', adSlug("چوب اسنوکر O'min Classic"), 'چوب-اسنوکر-omin-classic')
eq('persian digits, comma, zwnj, bang', adSlug('میز ۹ فوت، دست‌دوم!'), 'میز-9-فوت-دست-دوم')
eq('arabic yeh/kaf, extra spaces', adSlug('كيف چوب   يك تكه'), 'کیف-چوب-یک-تکه')
eq('accented latin keeps base letter', adSlug('Café crème'), 'cafe-creme')
eq('madda survives', adSlug('آینه'), 'آینه')
eq('punctuation only', adSlug('!!!'), '')
eq('long title cut at a word', adSlug('چوب '.repeat(30)).length <= 60, true)

console.log('adPath')
const p = adPath(U, { title: 'چوب اسنوکر', brand: "O'min", model: 'Classic' })
eq('slug form', decodeURIComponent(p), `/shop/چوب-اسنوکر-omin-classic-${U}`)
eq('no fields -> bare uuid', adPath(U), `/shop/${U}`)
eq('empty title -> default name', decodeURIComponent(adPath(U, { title: '' })), `/shop/محصول-${U}`)
eq('card (modernized name) == page (raw title)',
  adPath(U, { name: productTitle({ title: 'اکسسوری اکسسوری جاسوییچی' }) }),
  adPath(U, { title: 'اکسسوری اکسسوری جاسوییچی' }))
eq('card == page for «سایر: سایر:»',
  adPath(U, { name: productTitle({ title: 'سایر: سایر: x' }) }),
  adPath(U, { title: 'سایر: سایر: x' }))

console.log('adIdFromParam')
eq('bare uuid', adIdFromParam(U), U)
eq('encoded slug', adIdFromParam(p.slice(6)), U)
eq('decoded slug', adIdFromParam(decodeURIComponent(p.slice(6))), U)
eq('uppercase uuid -> lowercase', adIdFromParam(U.toUpperCase()), U)
eq('no hyphen before uuid', adIdFromParam(`abc${U}`), null)
eq('hyphen but empty slug', adIdFromParam(`-${U}`), null)
eq('not a uuid', adIdFromParam('abc'), null)
eq('malformed %', adIdFromParam(`%E0%A4-${U}`), U)

console.log('isCanonicalAdParam')
eq('encoded param', isCanonicalAdParam(p.slice(6), p), true)
eq('decoded param', isCanonicalAdParam(decodeURIComponent(p.slice(6)), p), true)
eq('double-encoded param', isCanonicalAdParam(encodeURIComponent(p.slice(6)), p), true)
eq('bare uuid is not canonical', isCanonicalAdParam(U, p), false)
eq('uppercase is not canonical', isCanonicalAdParam(p.slice(6).toUpperCase(), p), false)
eq('redirect target is stable', isCanonicalAdParam(adPath(adIdFromParam(U.toUpperCase()), { title: 'چوب اسنوکر', brand: "O'min", model: 'Classic' }).slice(6), p), true)

console.log(fail ? `\n❌  ${pass} قبول · ${fail} رد` : `\n✅  ${pass} قبول`)
process.exit(fail ? 1 : 0)
