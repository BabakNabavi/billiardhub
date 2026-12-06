/* آزمونِ امتیازِ کامل‌بودنِ پروفایلِ مربی (lib/coach/completeness) — بی‌دیتابیس، بی‌شبکه.
       node scripts/test-coach-completeness.mjs */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ts = createRequire(import.meta.url)('typescript')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const js = ts.transpileModule(readFileSync(join(ROOT, 'lib/coach/completeness.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText
const C = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

let count = 0
function check(name, test) { test(); count++; console.log(`  ✓ ${name}`) }

const FULL = {
  photo: 'https://x/p.jpg', coverImage: 'https://x/c.jpg',
  fullBio: 'ب'.repeat(C.FULL_BIO_MIN),
  grades: [{ key: 'g1' }], coachingSince: '', studentLevels: ['beginner'],
  gallery: [{ url: 'a' }, { url: 'b' }, { url: 'c' }], videos: [{ url: 'v' }],
}

check('وزن‌ها جمعاً ۱۰۰ و کلیدها یکتا', () => {
  const { items } = C.coachCompleteness({})
  assert.equal(items.reduce((s, i) => s + i.weight, 0), 100)
  assert.equal(new Set(items.map(i => i.key)).size, items.length)
})

check('پروفایلِ کامل ۱۰۰، خالی صفر', () => {
  assert.equal(C.coachCompleteness(FULL).score, 100)
  assert.equal(C.coachCompleteness({}).score, 0)
  assert.equal(C.coachCompleteness({ photo: null, grades: null, videos: null }).score, 0, 'null از سرور نمی‌ترکاند')
})

check('فاصله‌ی خالی پر حساب نمی‌شود؛ معرفیِ کوتاه کافی نیست', () => {
  const r = C.coachCompleteness({ ...FULL, photo: '   ', fullBio: 'ب'.repeat(C.FULL_BIO_MIN - 1) + '      ' })
  assert.equal(r.score, 100 - 20 - 25)
  assert.deepEqual(r.items.filter(i => !i.done).map(i => i.key), ['photo', 'fullBio'])
  assert.deepEqual(r.items.find(i => i.key === 'fullBio').progress, { have: C.FULL_BIO_MIN - 1, need: C.FULL_BIO_MIN })
  assert.equal(C.bioChars('😀ب'), 2, 'شکلک یک نویسه است')
})

check('رسانه‌ی بی‌نشانی شمرده نمی‌شود؛ گالری سه عکس می‌خواهد', () => {
  const r = C.coachCompleteness({ ...FULL, videos: [{ url: '' }, {}], gallery: [{ url: 'a' }, { url: 'b' }, { url: '' }] })
  assert.equal(r.items.find(i => i.key === 'video').done, false)
  assert.equal(r.items.find(i => i.key === 'gallery').done, false)
  assert.equal(r.score, 100 - 20 - 10)
  assert.deepEqual(r.items.find(i => i.key === 'gallery').progress, { have: 2, need: 3 })
})

check('شکلِ خرابِ سرور کارت را نمی‌خواباند', () => {
  const r = C.coachCompleteness({ gallery: {}, videos: [null, { url: 5 }], grades: 'x', studentLevels: {}, photo: 7 })
  assert.equal(r.score, 0)
})

check('سابقه: درجه یا سالِ شروع، هر کدام کافی است', () => {
  const exp = p => C.coachCompleteness({ ...FULL, ...p }).items.find(i => i.key === 'experience').done
  assert.equal(exp({ grades: [], coachingSince: '1395' }), true)
  assert.equal(exp({ grades: [{ key: 'g' }], coachingSince: '' }), true)
  assert.equal(exp({ grades: [], coachingSince: '' }), false)
})

console.log(`\n  نتیجه: ${count} موفق، 0 ناموفق — بی‌شبکه`)
