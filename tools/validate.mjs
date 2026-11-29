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
import { pinyin as pinyinPro } from 'pinyin-pro'
import { isHan, toMarked, toNumeric } from '../src/lib/pinyin.ts'
import { isWiktionaryReading, loadWiktionaryCache, wiktionaryChecks, wuReading } from './lib/wuphrase.mjs'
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
    // a cloze prompt: the sentence with the answer in the gap must read as py with one of the answer's readings there
    if (v.prompt?.zh?.includes('___') && typeof v.prompt.py === 'string' && v.accept?.[0]) {
      pairs++
      const zs = v.prompt.zh.split('___')
      const ps = v.prompt.py.split('___').map((x) => toNumeric(x.replace(/[，。！？、；：,.!?;:"“”‘’（）()…—]/g, ' ').trim()))
      const full = zs.join(v.accept[0])
      // the answer's readings: as one word, or character by character (多了); each also fully neutral (起来 qi5 lai5)
      const own = [...readingsOf(v.accept[0])]
      const byChar = [...v.accept[0]].filter(isHan).reduce((acc, c) => acc.flatMap((a) => [...readingsOf(c)].map((r) => (a ? `${a} ${r}` : r))), [''])
      const answers = [...own, ...byChar].flatMap((r) => [r, r.replace(/\d/g, '5')])
      if (zs.length !== 2 || ps.length !== 2) err(file, `one gap, in both zh and py: ${v.prompt.zh} | ${v.prompt.py}`)
      else if (!answers.some((r) => matchReading(full, [ps[0], r, ps[1]].filter(Boolean).join(' ')))) err(file, `pinyin doesn't match the dictionary: ${full} | ${v.prompt.py}`)
      if (t2s(full) !== full) err(file, `not simplified: ${full}`)
      const { prompt, ...rest } = v
      void prompt
      for (const x of Object.values(rest)) walk(file, x)
      return
    }
    if (typeof v.zh === 'string' && typeof v.py === 'string' && !v.wu) {
      pairs++
      if (v.zh.includes('___')) err(file, `a gap outside a cloze item: ${v.zh}`)
      else checkPair(file, v.zh, v.py)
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

// ------------------------------------------------------------------ idioms
{
  const strip = (s) => s.replace(/[，。！？、；：,.!?;:"“”‘’（）()…—\s]/g, '')
  const known = new Set(Object.keys(cedict).map(strip))
  const ids = new Set()
  for (const f of files('src/data/content/idioms', ['.json'])) {
    for (const it of readJson(f).items) {
      const where = `${f}: ${it.id}`
      if (ids.has(it.id)) err(f, `duplicate idiom id ${it.id}`)
      ids.add(it.id)
      if (!known.has(strip(it.zh))) err(where, `${it.zh} isn't in CC-CEDICT`)
      if (it.kind === 'chengyu' && [...it.zh].length !== 4) err(where, `a 成语 has four characters: ${it.zh}`)
      const w = byId.get(it.zh)
      if (w && w.level !== it.level) err(where, `level ${it.level}, but the word list has ${w.level}`)
      if (!w && it.level !== 'L7') warn(where, `not in the word list: level L7 expected, not ${it.level}`)
      // every example uses the idiom (for a 歇后语, at least its first half)
      for (const k of ['meaning', 'literal']) if (it[k] && isHan([...it[k]].find((c) => isHan(c)) ?? ' ')) err(where, `${k} is shown in English choices; no hanzi in it: ${it[k]}`)
      const head = it.zh.split('——')[0]
      for (const e of it.examples) if (!strip(e.zh).includes(strip(head))) err(where, `example doesn't use ${head}: ${e.zh}`)
    }
  }
}

// ------------------------------------------------------------------ Shanghainese
{
  const wk = loadWiktionaryCache()
  const ids = new Set()
  for (const f of files('src/data/content/wu', ['.json'])) {
    for (const p of readJson(f).items) {
      if (ids.has(p.id)) err(f, `duplicate phrase id ${p.id}`)
      ids.add(p.id)
      if (p.seg && p.seg.replaceAll('|', '') !== p.wu) err(f, `${p.id}: seg ${p.seg} doesn't spell ${p.wu}`)
      const r = wuReading(p.wu, wk, p.pick, p.seg)
      if (r.missing.length) err(f, `${p.id}: no Wiktionary reading for ${r.missing.join(' ')}`)
      for (const b of r.badPicks) err(f, `${p.id}: ${b}`)
      if (p.rom !== r.rom) err(f, `${p.id}: rom ${p.rom} isn't Wiktionary's ${r.rom} (run node tools/fill-wu.mjs)`)
      const want = wiktionaryChecks(p, r).map((x) => x.text)
      const have = (p.why ?? []).filter((x) => x.check === 'wiktionary').map((x) => x.text)
      if (want.join('\n') !== have.join('\n')) err(f, `${p.id}: the Wiktionary review notes are stale (run node tools/fill-wu.mjs)`)
      if (!!p.review !== !!p.why?.length) err(f, `${p.id}: review must be set exactly when there are notes`)
    }
  }
  // {{wu:X|rom}} in any content: one of Wiktionary's readings per word
  const wuMd = (file, v) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(/\{\{wu:([^|}]+)(?:\|([^}]+))?\}\}/g)) {
        if (!m[2]) err(file, `{{wu:${m[1]}}} has no romanisation (run node tools/fill-wu.mjs)`)
        else if (!isWiktionaryReading(m[1], m[2], wk)) err(file, `{{wu:${m[1]}|${m[2]}}} isn't a Wiktionary reading`)
      }
    } else if (Array.isArray(v)) v.forEach((x) => wuMd(file, x))
    else if (v && typeof v === 'object') Object.values(v).forEach((x) => wuMd(file, x))
  }
  for (const f of files('src/data/content', ['.json'])) wuMd(f, readJson(f))
  // recordings: every listed file exists, belongs to a phrase and names its speaker and licence
  const manifest = 'public/wu/phrases/manifest.json'
  if (existsSync(manifest))
    for (const [id, rec] of Object.entries(readJson(manifest).recordings ?? {})) {
      if (!ids.has(id)) err(manifest, `${id} isn't a phrase`)
      if (!existsSync(`public/wu/phrases/${rec.file}`)) err(manifest, `${id}: no file ${rec.file}`)
      if (!rec.speaker || !rec.licence) err(manifest, `${id}: a recording needs its speaker and licence`)
    }
}

// ------------------------------------------------------------------ stories
{
  const index = existsSync('src/data/stories-index.json') ? readJson('src/data/stories-index.json').stories : []
  const listed = new Set(index.map((x) => x.id))
  const charReadings = (c) => new Set((cedict[c] ?? []).map(lower))
  for (const f of files('src/data/content/stories', ['.json'])) {
    const st = readJson(f)
    if (!listed.has(st.id)) err(f, `${st.id} isn't in src/data/stories-index.json (run node tools/stories.mjs)`)
    listed.delete(st.id)
    for (const [n, py] of Object.entries(st.names ?? {})) {
      const syl = toNumeric(py).split(' ').map(lower)
      if (syl.length !== [...n].length || ![...n].every((c, i) => charReadings(c).has(syl[i]) || readingsOf(n).has(syl.join(' ')))) err(f, `name ${n} ${py}: not the characters' readings`)
    }
    if (!Object.keys(st.names ?? {}).some((n) => st.title.zh.includes(n))) {
      pairs++
      checkPair(f, st.title.zh, st.title.py)
    }
    // a literary text may give a single character a reading pinyin-pro lists for it (说 yuè, classical = 悦)
    const okReading = (piece, num) =>
      readingsOf(piece).has(num) ||
      (st.kind === 'literature' && [...piece].length === 1 && pinyinPro(piece, { multiple: true, type: 'array', toneType: 'num' }).map((x) => x.replace(/0$/, '5')).includes(num))
    st.sentences.forEach((s, i) => {
      for (const t of s.tokens) {
        const han = [...t.t].filter(isHan).length
        if (!han) continue
        pairs++
        if (!t.py) {
          err(f, `sentence ${i + 1}: ${t.t} has no pinyin`)
          continue
        }
        const num = lower(toNumeric(t.py))
        if (num.split(' ').length !== han) err(f, `sentence ${i + 1}: ${t.t} ${t.py}: one syllable per character`)
        if (t.name) {
          if (st.names?.[t.t] !== t.py) err(f, `sentence ${i + 1}: name ${t.t} ${t.py} isn't declared so`)
        } else if (t.w) {
          if (!byId.has(t.w)) err(f, `sentence ${i + 1}: ${t.w} isn't an HSK word`)
          else if (t.lv !== byId.get(t.w).level) err(f, `sentence ${i + 1}: ${t.w} is ${byId.get(t.w).level}, not ${t.lv} (run node tools/stories.mjs)`)
          else if (!okReading(t.w, num)) err(f, `sentence ${i + 1}: ${t.w} read ${t.py}, not a dictionary reading`)
        } else {
          if (!okReading(t.t, num)) err(f, `sentence ${i + 1}: ${t.t} read ${t.py}, not a CC-CEDICT reading`)
          if (!t.g) err(f, `sentence ${i + 1}: ${t.t} is outside HSK and has no gloss`)
        }
        if (t2s(t.t) !== t.t) err(f, `sentence ${i + 1}: ${t.t} isn't simplified`)
      }
    })
  }
  for (const id of listed) err('src/data/stories-index.json', `${id} has no story file`)
}

// ------------------------------------------------------------------ references between content files
{
  const tagIds = new Set(readJson('src/data/tags.json').items.map((t) => t.id))
  const articleIds = new Set([...files('src/data/content/articles', ['.json'])].map((f) => readJson(f).id))
  const itemIds = new Set([...files('src/data/content/exercises', ['.json'])].flatMap((f) => readJson(f).items.map((x) => x.id)))
  const errorIds = new Set(readJson('src/data/errors.json').items.map((t) => t.id))
  for (const t of readJson('src/data/tags.json').items) if (t.article && !articleIds.has(t.article)) err('src/data/tags.json', `${t.id}: no article ${t.article}`)
  const phraseIds = new Set([...files('src/data/content/wu', ['.json'])].flatMap((f) => readJson(f).items.map((x) => x.id)))
  for (const f of files('src/data/content', ['.json'])) {
    const d = readJson(f)
    for (const sec of d.sections ?? []) for (const id of sec.phrases ?? []) if (!phraseIds.has(id)) err(f, `no phrase ${id}`)
    for (const l of d.lessons ?? []) for (const id of l.phrases ?? []) if (!phraseIds.has(id)) err(f, `${l.id}: no phrase ${id}`)
  }
  for (const f of files('src/data/content', ['.json'])) {
    const d = readJson(f)
    for (const t of d.tags ?? []) if (!tagIds.has(t)) err(f, `unknown tag ${t}`)
    for (const x of d.items ?? []) {
      for (const t of x.tags ?? []) if (!tagIds.has(t)) err(f, `${x.id}: unknown tag ${t}`)
      for (const dd of x.distractors ?? []) if (dd.error && !errorIds.has(dd.error)) err(f, `${x.id}: unknown error ${dd.error}`)
      for (const v of x.vocab ?? []) if (!byId.has(v)) err(f, `${x.id}: ${v} isn't an HSK word`)
    }
    if (d.lessons) {
      const lv = LEVELS.indexOf(d.level)
      for (const l of d.lessons) {
        if (l.article && !articleIds.has(l.article)) err(f, `${l.id}: no article ${l.article}`)
        for (const w of l.words ?? []) {
          const word = byId.get(w)
          if (!word) err(f, `${l.id}: ${w} isn't an HSK word`)
          else if (lv >= 0 && LEVELS.indexOf(word.level) > lv) err(f, `${l.id}: ${w} is ${word.level}, above the unit`)
        }
      }
      for (const dr of [...d.lessons.flatMap((l) => l.drills), ...(d.checkpoint ?? [])]) for (const id of dr.items ?? []) if (!itemIds.has(id)) err(f, `no exercise ${id}`)
    }
  }
}

for (const w of warnings.slice(0, 50)) console.log(`warning: ${w}`)
for (const e of errors.slice(0, 200)) console.log(`error: ${e}`)
console.log(`validate: ${checked} files, ${words.length} words, ${sentences} sentences, ${pairs} hand-written zh/py pairs; ${errors.length} errors, ${warnings.length} warnings`)
process.exitCode = errors.length ? 1 : 0
