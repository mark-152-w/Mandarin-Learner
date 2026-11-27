// Validate every shipped data file and the Chinese text rules. Exit 1 on errors.
//   node tools/validate.mjs
// Checks:
//   - JSON Schema for every file that declares one (src/data, public/data);
//   - the lexicon: readings consistent (marks ≡ numbers), each a CC-CEDICT reading (whole, or composed from its
//     words), a gloss, a level, a character entry and a stroke file for every character;
//   - tools/overrides.json: each gloss is one of the word's senses, each reading one of its readings;
//   - sentences: simplified, spans cover the text, word ids exist, pinyin = the words' readings, a credit line;
//   - Chinese written by hand (zh + py pairs in content JSON and in src/**/*.ts(x), <Zh py> in JSX,
//     {{zh:汉字|pīn yīn}} in markdown): simplified, and the pinyin matches a split of the text into dictionary
//     words with those exact readings. Citation tones only: sandhi is never written.
// Build caches (tools/cache, committed) stand in for the raw downloads, so this runs in CI.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import * as OpenCC from 'opencc-js'
import { isHan, toMarked, toNumeric } from '../src/lib/pinyin.ts'
import { declaredSchema, loadValidator } from './lib/schemas.mjs'
import { allowedTones, expectedSyllables } from '../src/engine/pinyinGrade.ts'

const errors = []
const warnings = []
const err = (file, msg) => errors.push(`${file}: ${msg}`)
const warn = (file, msg) => warnings.push(`${file}: ${msg}`)
const t2s = OpenCC.Converter({ from: 't', to: 'cn' })
const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))

function* files(dir, ext) {
  if (!existsSync(dir)) return
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) yield* files(p, ext)
    else if (ext.some((e) => f.endsWith(e))) yield p
  }
}

// ------------------------------------------------------------------ schemas
const validate = loadValidator()
let checked = 0
for (const dir of ['src/data', 'public/data'])
  for (const file of files(dir, ['.json'])) {
    const data = readJson(file)
    const schema = declaredSchema(data)
    if (!schema) continue
    checked++
    for (const e of validate(schema, data).slice(0, 20)) err(file, e)
  }
for (const f of ['src/data/errors.json', 'src/data/tags.json']) {
  const ids = readJson(f).items.map((x) => x.id)
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (dup.length) err(f, `duplicate ids: ${dup.join(', ')}`)
}

// ------------------------------------------------------------------ dictionary
const cedict = readJson('tools/cache/cedict-readings.json')
const words = LEVELS.flatMap((l) => (existsSync(`src/data/lexicon/${l}.json`) ? readJson(`src/data/lexicon/${l}.json`).words : []))
const byId = new Map(words.map((w) => [w.id, w]))
const names = existsSync('src/data/names.json') ? readJson('src/data/names.json').names : {}
const lower = (s) => s.toLowerCase()

/** Every reading a word can have: HSK readings, CC-CEDICT readings, name readings (numeric, lowercase). */
function readingsOf(piece) {
  const out = new Set()
  const w = byId.get(piece)
  if (w) for (const r of [w.num, ...(w.readings ?? []).map((x) => x.num)]) out.add(lower(r))
  for (const r of cedict[piece] ?? []) out.add(lower(r))
  if (names[piece]) out.add(lower(toNumeric(names[piece].pinyin)))
  return out
}

const MAXW = 12
/**
 * Can `zh` (Han characters only) be split into dictionary words whose readings are exactly `num` (one numeric
 * syllable per character)? Returns the split, or null.
 */
export function matchReading(zh, num) {
  const chars = [...zh].filter(isHan)
  const syl = num.split(' ').map(lower)
  if (chars.length !== syl.length) return null
  const best = Array.from({ length: chars.length + 1 }, () => null)
  best[0] = []
  for (let i = 0; i < chars.length; i++) {
    if (!best[i]) continue
    for (let k = 1; k <= Math.min(MAXW, chars.length - i); k++) {
      const piece = chars.slice(i, i + k).join('')
      if (readingsOf(piece).has(syl.slice(i, i + k).join(' ')) && !best[i + k]) best[i + k] = [...best[i], piece]
    }
  }
  return best[chars.length]
}

/** Check one hand-written zh/py pair. */
function checkPair(file, zh, py) {
  if (t2s(zh) !== zh) err(file, `not simplified: ${zh} (simplified: ${t2s(zh)})`)
  const clean = py.replace(/[，。！？、；：,.!?;:"“”‘’（）()…—]/g, ' ').trim()
  const num = toNumeric(clean)
  if (!matchReading(zh, num)) err(file, `pinyin doesn't match the dictionary: ${zh} | ${py}`)
}

// ------------------------------------------------------------------ the lexicon
const overrides = readJson('tools/overrides.json').words
const strokeFiles = new Set([...files('public/strokes', ['.json'])].map((f) => f.split('/').pop().replace('.json', '')))
const charData = existsSync('public/data/chars.json') ? new Map(readJson('public/data/chars.json').chars.map((c) => [c.c, c])) : new Map()
for (const w of words) {
  const f = `lexicon:${w.id}`
  if (toMarked(w.num) !== w.pinyin) err(f, `pinyin ${w.pinyin} ≠ numeric ${w.num}`)
  if (!w.gloss) err(f, 'no gloss')
  if (!w.meanings.length) err(f, 'no meanings')
  if (!cedict[w.id]?.some((r) => lower(r) === lower(w.num)) && !matchReading(w.id, w.num)) err(f, `reading ${w.num} isn't CC-CEDICT's`)
  for (const c of w.chars) {
    if (!strokeFiles.has(c)) err(f, `no stroke file for ${c}`)
    if (!charData.has(c)) err(f, `no character entry for ${c}`)
  }
  if (t2s(w.id) !== w.id) warn(f, `id has characters OpenCC would convert (${t2s(w.id)})`)
}
for (const [id, o] of Object.entries(overrides)) {
  const w = byId.get(id)
  if (!w) {
    err('tools/overrides.json', `${id} isn't an HSK word`)
    continue
  }
  if (!o.note) err('tools/overrides.json', `${id} has no note`)
  if (o.gloss && !w.meanings.some((m) => m.toLowerCase().startsWith(o.gloss.toLowerCase()))) err('tools/overrides.json', `${id}: "${o.gloss}" isn't one of its senses`)
  if (o.reading && lower(w.num) !== lower(o.reading)) err('tools/overrides.json', `${id}: reading ${o.reading} wasn't applied`)
}

// ------------------------------------------------------------------ sentences
const credits = existsSync('public/credits/tatoeba.txt')
  ? new Set(readFileSync('public/credits/tatoeba.txt', 'utf8').split('\n').map((l) => /^(\d+)\t/.exec(l)?.[1]).filter(Boolean))
  : new Set()
let sentences = 0
for (const lv of LEVELS) {
  const file = `src/data/sentences/${lv}.json`
  if (!existsSync(file)) continue
  for (const s of readJson(file).sentences) {
    sentences++
    const f = `${file} ${s.id}`
    if (t2s(s.zh) !== s.zh) err(f, 'not simplified')
    if (!credits.has(s.id.slice(2))) err(f, 'no credit line in public/credits/tatoeba.txt')
    const han = [...s.zh].filter(isHan)
    const syl = s.py.split(' ')
    if (han.length !== syl.length) err(f, 'pinyin syllables ≠ characters')
    // spans: in order, inside the text, covering every Han character
    let cover = 0
    let pos = 0
    let k = 0
    for (const [a, b, id] of s.w) {
      if (a < pos) err(f, 'overlapping spans')
      pos = b
      const piece = s.zh.slice(a, b)
      if (piece !== id) err(f, `span ${a}–${b} is ${piece}, not ${id}`)
      if (!byId.has(id) && !names[id]) err(f, `unknown word ${id}`)
      const n = [...piece].filter(isHan).length
      const reading = toNumeric(syl.slice(k, k + n).join(' '))
      if (!readingsOf(id).has(lower(reading))) err(f, `${id} read ${reading}, not a dictionary reading`)
      k += n
      cover += n
    }
    if (cover !== han.length) err(f, 'spans don’t cover the sentence')
  }
}

// ------------------------------------------------------------------ hand-written Chinese
let pairs = 0
const PAIR_RES = [
  // object literals: zh: '童生', py: 'tóng shēng' (either order, same object)
  /\bzh:\s*'([^']+)',\s*py:\s*'([^']+)'/g,
  /\bpy:\s*'([^']+)',\s*zh:\s*'([^']+)'/g,
  // JSX: <Zh py="lǐ yú">鲤鱼…</Zh>
  /<Zh\b[^>]*\bpy="([^"]+)"[^>]*>([^<{]+)<\/Zh>/g,
  // markdown: {{zh:汉字|hàn zì}}
  /\{\{zh:([^|}]+)\|([^}]+)\}\}/g,
]
const flip = new Set([1, 2]) // which patterns capture py first
for (const file of files('src', ['.ts', '.tsx'])) {
  if (file.includes('.test.') || file.endsWith('content.gen.ts')) continue
  const text = readFileSync(file, 'utf8')
  PAIR_RES.forEach((re, i) => {
    for (const m of text.matchAll(re)) {
      const [zh, py] = flip.has(i) ? [m[2], m[1]] : [m[1], m[2]]
      if (zh.includes('${') || py.includes('${')) continue
      pairs++
      checkPair(file, zh.trim(), py.trim())
    }
  })
  // achievement titles: def('id', '童生', 'tóng shēng', …)
  for (const m of text.matchAll(/\bdef\(\s*'[^']+',\s*'([^']+)',\s*'([^']*)'/g)) {
    if (!m[2]) continue
    pairs++
    checkPair(file, m[1], m[2])
  }
}
function walk(file, v) {
  if (typeof v === 'string') {
    for (const m of v.matchAll(/\{\{zh:([^|}]+)\|([^}]+)\}\}/g)) {
      pairs++
      checkPair(file, m[1], m[2])
    }
  } else if (Array.isArray(v)) v.forEach((x) => walk(file, x))
  else if (v && typeof v === 'object') {
    if (typeof v.zh === 'string' && typeof v.py === 'string' && !v.wu) {
      pairs++
      checkPair(file, v.zh, v.py)
      // "said *ní hǎo*": the spoken form must be one the sandhi rules allow for this reading
      const said = typeof v.note === 'string' ? /said \*([^*]+)\*/.exec(v.note)?.[1] : undefined
      if (said) {
        const exp = expectedSyllables(toNumeric(v.py))
        const got = expectedSyllables(toNumeric(said))
        const allowed = allowedTones(exp, [...v.zh].filter(isHan))
        const ok = got.length === exp.length && got.every((g, i) => g.s === exp[i].s && allowed[i].has(g.t ?? 5))
        if (!ok) err(file, `"said ${said}" isn't what the tone rules give for ${v.zh} ${v.py}`)
      }
    }
    for (const x of Object.values(v)) walk(file, x)
  }
}
for (const file of files('src/data/content', ['.json'])) walk(file, readJson(file))

for (const w of warnings.slice(0, 50)) console.log(`warning: ${w}`)
for (const e of errors.slice(0, 200)) console.log(`error: ${e}`)
console.log(`validate: ${checked} files, ${words.length} words, ${sentences} sentences, ${pairs} hand-written zh/py pairs; ${errors.length} errors, ${warnings.length} warnings`)
process.exitCode = errors.length ? 1 : 0
