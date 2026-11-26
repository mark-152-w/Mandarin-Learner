// Every CJK character the app can show, split into core (precached: UI + everything HSK 1–4 shows) and ext.
// Writes tools/cache/font-chars.json for tools/fonts.py, and is reused by the coverage test.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CJK = /[⺀-⿿　-〿㐀-䶿一-鿿豈-﫿︰-﹏＀-￯]|[\u{20000}-\u{3134F}]/u
const CORE_LEVELS = new Set(['L1', 'L2', 'L3', 'L4'])

function* walk(dir, ext) {
  if (!existsSync(dir)) return
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) yield* walk(p, ext)
    else if (ext.some((e) => f.endsWith(e))) yield p
  }
}
const charsOf = (text) => [...text].filter((c) => CJK.test(c))

export function collectFontChars() {
  const core = new Set()
  const all = new Set()
  const add = (set, text) => charsOf(text).forEach((c) => set.add(c))
  // UI and hand-written content: always core
  for (const f of walk('src', ['.ts', '.tsx', '.css'])) if (!f.includes('.test.') && !f.includes('/data/lexicon/') && !f.includes('/data/sentences/')) add(core, readFileSync(f, 'utf8'))
  for (const f of walk('src/data', ['.json'])) if (!f.includes('/lexicon/') && !f.includes('/sentences/')) add(core, readFileSync(f, 'utf8'))
  add(core, readFileSync('tools/sources.json', 'utf8'))
  // the lexicon and sentences by level
  for (const f of walk('src/data/lexicon', ['.json'])) {
    const lv = /L\d/.exec(f)?.[0]
    add(CORE_LEVELS.has(lv) ? core : all, readFileSync(f, 'utf8'))
  }
  for (const f of walk('src/data/sentences', ['.json'])) add(CORE_LEVELS.has(/L\d/.exec(f)?.[0]) ? core : all, readFileSync(f, 'utf8'))
  if (existsSync('public/data/chars.json'))
    for (const c of JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars) add(CORE_LEVELS.has(c.level) ? core : all, JSON.stringify(c))
  for (const c of core) all.add(c)
  const ext = [...all].filter((c) => !core.has(c))
  return { core: [...core].sort(), ext: ext.sort() }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = collectFontChars()
  writeFileSync('tools/cache/font-chars.json', JSON.stringify(r) + '\n')
  console.log(`font chars: ${r.core.length} core, ${r.ext.length} ext`)
}
