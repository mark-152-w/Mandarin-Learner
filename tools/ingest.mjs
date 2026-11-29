// Build the word and character data from the pinned sources: `npm run data:ingest` (after `npm run data:fetch`).
// Output is deterministic.
//   src/data/lexicon/L1…L7.json   HSK 3.0 words by band (word.schema.json)
//   src/data/lexicon/index.json   [id, numeric pinyin, gloss, level, freq] rows for search
//   src/data/lexicon/idioms.json  the idioms ([id, pinyin, level, meanings]) and every word of 4+ characters
//   src/data/syllables.json       the pinyin syllable inventory (from CC-CEDICT) and a speakable character per
//                                 syllable+tone (from HSK one-character words), for the grader and the tone trainer
//   public/data/chars.json        character data for every HSK character (Make Me a Hanzi, LGPL: a separate file)
//   public/strokes/{core,ext}/*.json  stroke data per character (hanzi-writer-data, Arphic PL); core = HSK 1–4
//   tools/reports/ingest.md       counts and every judgement call (readings chosen, missing data)
import { idiomRows } from './lib/idioms.mjs'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pinyin as pinyinPro } from 'pinyin-pro'
import { isHan, stripTones, toMarked } from '../src/lib/pinyin.ts'
import { isJunkMeaning, loadCedict, normNum } from './lib/cedict.mjs'

const RAW = 'tools/raw'
const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']
const CORE = new Set(['L1', 'L2', 'L3', 'L4'])
const report = []
const note = (s) => report.push(s)

const writeJson = (file, data, compact = false) => {
  mkdirSync(file.split('/').slice(0, -1).join('/'), { recursive: true })
  writeFileSync(file, (compact ? JSON.stringify(data) : JSON.stringify(data, null, 1)) + '\n')
}

// ------------------------------------------------------------------ sources
const hsk = JSON.parse(readFileSync(join(RAW, 'hsk/complete.json'), 'utf8'))
const cedict = loadCedict()
const hsk2 = new Map()
const overrides = JSON.parse(readFileSync('tools/overrides.json', 'utf8')).words
for (let i = 1; i <= 6; i++)
  // the lowest level wins: that's the reading a learner meets first (还 hái at level 1, huán later)
  for (const e of JSON.parse(readFileSync(join(RAW, `hsk2/hsk-level-${i}.json`), 'utf8')))
    if (!hsk2.has(e.hanzi)) {
      hsk2.set(e.hanzi, e.pinyin)
    }

/** Numeric pinyin of a marked string, for comparing readings ("dōng xi" → "dong1 xi5"). */
const toNum = (marked) =>
  marked
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .map((s) => {
      const d = s.normalize('NFD')
      const t = d.includes('̄') ? 1 : d.includes('́') ? 2 : d.includes('̌') ? 3 : d.includes('̀') ? 4 : 5
      return `${stripTones(s)}${t}`
    })
    .join(' ')
const same = (a, b) => a.toLowerCase().replace(/\s+/g, ' ') === b.toLowerCase().replace(/\s+/g, ' ')

// ------------------------------------------------------------------ syllables
const syllables = new Set()
for (const list of cedict.values())
  for (const e of list) for (const s of e.num.toLowerCase().split(' ')) if (/^[a-zü]+[1-5]$/.test(s) && !s.startsWith('xx')) syllables.add(s.replace(/[1-5]$/, ''))

/** Split toneless-or-marked pinyin written without spaces into inventory syllables (longest first, backtracking). */
function splitSyllables(chunk) {
  const base = stripTones(chunk).toLowerCase()
  const memo = new Map()
  const go = (i) => {
    if (i === base.length) return []
    if (memo.has(i)) return memo.get(i)
    let out = null
    for (let k = Math.min(6, base.length - i); k >= 1 && !out; k--) {
      const piece = base.slice(i, i + k)
      if (!syllables.has(piece)) continue
      const rest = go(i + k)
      if (rest) out = [[i, i + k], ...rest]
    }
    memo.set(i, out)
    return out
  }
  return go(0)
}

/** The HSK list's "numeric" field is sometimes marked or unspaced ("yǎnli", "zhe4 shíhòu"): normalise it. */
function fixNum(raw) {
  const out = []
  for (let chunk of raw.trim().split(/\s+/)) {
    if (/^[a-zü]+[1-5]$/i.test(chunk)) {
      out.push(chunk)
      continue
    }
    const digit = /([1-5])$/.exec(chunk)?.[1]
    if (digit) chunk = chunk.slice(0, -1)
    const nfc = chunk.normalize('NFC')
    const parts = splitSyllables(nfc)
    if (!parts) return null
    // map the spans back onto the marked string: stripping tones keeps one character per letter in NFC
    const letters = [...nfc]
    parts.forEach(([a, b], k) => {
      const syl = letters.slice(a, b).join('')
      const n = toNum(syl)
      out.push(k === parts.length - 1 && digit ? n.replace(/[1-5]$/, digit) : n)
    })
  }
  return out.join(' ')
}

/** A phrase CC-CEDICT lacks (不太, 帮手): its reading put together from CEDICT words, matching the given syllables. */
function composeFromCedict(hanzi, num) {
  const target = num.toLowerCase().split(' ').map((x) => x.replace(/[1-5]$/, ''))
  const n = [...hanzi].length
  if (target.length !== n) return null
  const chars = [...hanzi]
  const best = Array.from({ length: n + 1 }, () => null)
  best[0] = []
  for (let i = 0; i < n; i++) {
    if (!best[i]) continue
    for (let k = n - i; k >= 1; k--) {
      const piece = chars.slice(i, i + k).join('')
      const want = target.slice(i, i + k).join(' ')
      const hit = (cedict.get(piece) ?? []).find((e) => e.num.toLowerCase().replace(/[1-5]/g, '') === want && !e.defs.every(isJunkMeaning))
      if (hit && (!best[i + k] || best[i + k].length > best[i].length + 1)) best[i + k] = [...best[i], hit.num]
    }
  }
  return best[n] ? best[n].join(' ') : null
}

// ------------------------------------------------------------------ words
/** The sense to gloss with: CC-CEDICT's first, unless tools/overrides.json names another of its senses. */
const glossMisses = []
function glossSense(id, meanings) {
  const want = overrides[id]?.gloss
  if (!want) return 0
  const i = meanings.findIndex((m) => m.toLowerCase().startsWith(want.toLowerCase()))
  if (i < 0) glossMisses.push(`${id}: "${want}"`)
  return Math.max(0, i)
}
const gloss = (meanings, from = 0) => {
  let g = (meanings[from] ?? meanings[0] ?? '').split(';')[0].replace(/\s*\(CL:[^)]*\)/g, '').replace(/\s*\(e\.g\.[^)]*\)/g, '').trim()
  // leading labels like "(pronoun)" or "(third-person singular) (since …)" go, unless they are the whole sense
  const bare = g.replace(/^(\([^()]*(?:\([^()]*\)[^()]*)*\)\s*)+/, '')
  if (bare && /[a-z]/i.test(bare)) g = bare
  if (g.length > 40) {
    const cut = g.slice(0, 39)
    const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '))
    g = `${cut.slice(0, at > 20 ? at : 39).replace(/[,\s]+$/, '')}…`
  }
  return g
}

/** "erhua variant of 一點|一点[yi1 dian3]" says nothing on its own: borrow the base word's meanings. */
function resolveVariant(meanings) {
  const m = /^(?:erhua |old |archaic )?(?:variant|form) of (?:[^|[\s]+\|)?([^[\s|]+)(?:\[([^\]]+)\])?/.exec(meanings[0] ?? '')
  if (!m) return meanings
  const base = (cedict.get(m[1]) ?? []).find((e) => (m[2] ? same(e.num, normNum(m[2])) : true) && !e.defs.every(isJunkMeaning))
  return base ? [...base.defs.filter((d) => !isJunkMeaning(d)), ...meanings] : meanings
}

/** CEDICT's senses for one reading of a word: the main line first, measure words split out of "CL:" notes. */
function cedictSenses(simp, num) {
  const lines = (cedict.get(simp) ?? []).filter((e) => same(e.num, num)).sort((a, b) => b.defs.length - a.defs.length)
  if (!lines.length) return null
  const defs = lines.flatMap((l) => l.defs)
  const classifiers = []
  const meanings = []
  for (const d of defs) {
    const cl = /^CL:(.*)$/.exec(d)
    if (cl) {
      for (const m of cl[1].matchAll(/(?:[^|,[]+\|)?([^|,[]+)\[/g)) classifiers.push(m[1])
      continue
    }
    for (const part of d.split(/;\s*/)) if (part && !meanings.includes(part)) meanings.push(part)
  }
  const real = meanings.filter((m) => !isJunkMeaning(m))
  return { trad: lines[0].trad, meanings: resolveVariant(real.length ? real : meanings), classifiers: [...new Set(classifiers)] }
}

const words = []
const choices = { single: 0, hsk2: 0, 'pinyin-pro': 0, first: 0 }
const firstPicks = []
const cedictMissing = []
let composedCount = 0
for (const e of hsk) {
  const bands = e.level.filter((l) => l.startsWith('new-')).map((l) => Number(l.slice(4)))
  if (!bands.length) continue
  const level = `L${Math.min(...bands)}`
  const newest = e.level.find((l) => l.startsWith('newest-'))
  const forms = e.forms.map((f) => ({
    num: fixNum(normNum(f.transcriptions.numeric)) ?? fixNum(f.transcriptions.pinyin) ?? normNum(f.transcriptions.numeric),
    trad: f.traditional,
    meanings: resolveVariant(f.meanings),
    classifiers: f.classifiers ?? [],
  }))
  // genuine readings: not only surname / variant-of / Taiwan-only; lowercase (common words) first
  let plausible = forms.filter((f) => !f.meanings.every(isJunkMeaning))
  const lower = plausible.filter((f) => f.num[0] === f.num[0].toLowerCase())
  if (lower.length) plausible = lower
  if (!plausible.length) plausible = forms
  // the same reading twice (two CEDICT lines): keep the first, merging meanings
  const uniq = []
  // within one reading, the CEDICT line with the most senses is the main word (隻 zhī the measure word, not 秖 zhī)
  plausible = plausible
    .map((f, i) => ({ f, i, first: plausible.findIndex((g) => same(g.num, f.num)) }))
    .sort((a, b) => a.first - b.first || b.f.meanings.length - a.f.meanings.length || a.i - b.i)
    .map((x) => x.f)
  for (const f of plausible) {
    const prev = uniq.find((u) => same(u.num, f.num))
    if (prev) prev.meanings = [...new Set([...prev.meanings, ...f.meanings])]
    else uniq.push({ ...f })
  }
  let primary = uniq[0]
  let confidence = 'single'
  if (uniq.length > 1) {
    const h2 = hsk2.get(e.simplified)
    const pp = pinyinPro(e.simplified, { toneType: 'num', type: 'array', toneSandhi: false }).map((s) => s.replace(/0$/, '5').replace('v', 'ü')).join(' ')
    const byH2 = h2 && uniq.find((u) => same(u.num, toNum(h2)))
    const byPP = uniq.find((u) => same(u.num, pp))
    const forced = overrides[e.simplified]?.reading && uniq.find((u) => same(u.num, overrides[e.simplified].reading))
    if (forced) [primary, confidence] = [forced, 'hsk2']
    else if (byH2) [primary, confidence] = [byH2, 'hsk2']
    else if (byPP) [primary, confidence] = [byPP, 'pinyin-pro']
    else {
      confidence = 'first'
      firstPicks.push(`${e.simplified}: ${uniq.map((u) => toMarked(u.num)).join(' / ')}`)
    }
  }
  choices[confidence]++
  // the reading must exist in today's CC-CEDICT too, whole or put together from its words
  if (!(cedict.get(e.simplified) ?? []).some((c) => same(c.num, primary.num))) {
    const composed = composeFromCedict(e.simplified, primary.num)
    if (composed) {
      composedCount++
      primary.num = composed
    } else cedictMissing.push(`${e.simplified} ${primary.num}`)
  }
  const chars = [...e.simplified].filter(isHan)
  // senses from today's CC-CEDICT (the HSK list's copies sometimes merge two lines); its own only for phrases CEDICT lacks
  for (const f of uniq) {
    const c = cedictSenses(e.simplified, f.num)
    if (c) Object.assign(f, c)
  }
  const w = {
    id: e.simplified,
    hanzi: e.simplified,
    ...(primary.trad && primary.trad !== e.simplified ? { trad: primary.trad } : {}),
    pinyin: toMarked(primary.num),
    num: primary.num,
    level,
    pos: e.pos ?? [],
    freq: e.frequency,
    gloss: gloss(primary.meanings, glossSense(e.simplified, primary.meanings)),
    meanings: primary.meanings,
    ...(primary.classifiers.length ? { classifiers: primary.classifiers } : {}),
    chars,
    ...(uniq.length > 1
      ? {
          readings: uniq
            .filter((u) => u !== primary)
            .map((u) => ({ pinyin: toMarked(u.num), num: u.num, meanings: u.meanings, ...(u.classifiers.length ? { classifiers: u.classifiers } : {}) })),
          confidence,
        }
      : {}),
    ...(newest && `L${newest.slice(7)}` !== level ? { newest: `L${newest.slice(7)}` } : {}),
  }
  words.push(w)
}
words.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.freq - b.freq || (a.id < b.id ? -1 : 1))

for (const lv of LEVELS) writeJson(`src/data/lexicon/${lv}.json`, { $schema: '../../../schemas/word.schema.json', level: lv, words: words.filter((w) => w.level === lv) })
writeJson('src/data/lexicon/index.json', words.map((w) => [w.id, w.num, w.gloss, w.level, w.freq]), true)
// the dictionary's idioms (a sense marked "(idiom)"), so the idiom trainer needn't load every band
writeJson('src/data/lexicon/idioms.json', idiomRows(words), true)

note(`## Words\n`)
note(`${words.length} HSK 3.0 words: ${LEVELS.map((l) => `${l} ${words.filter((w) => w.level === l).length}`).join(' · ')}.\n`)
note(`Primary reading: ${choices.single} had one genuine reading; of the rest, ${choices.hsk2} were settled by the HSK 2.0 list, ${choices['pinyin-pro']} by pinyin-pro, and ${choices.first} took CC-CEDICT's first (listed below for review). Every other genuine reading is kept in \`readings\` with its own meanings.\n`)
note(`${composedCount} phrases CC-CEDICT doesn't list whole had their reading put together from its words. Readings found nowhere in CC-CEDICT: ${cedictMissing.length}${cedictMissing.length ? `\n\n${cedictMissing.map((x) => `- ${x}`).join('\n')}` : ''}\n`)

// ------------------------------------------------------------------ characters and strokes
const hanzi = new Map()
for (const line of readFileSync(join(RAW, 'makemeahanzi/dictionary.txt'), 'utf8').split('\n')) {
  if (!line) continue
  const c = JSON.parse(line)
  hanzi.set(c.character, c)
}
const strokeDir = 'node_modules/hanzi-writer-data'
const charLevel = new Map()
for (const w of words) for (const c of w.chars) if (!charLevel.has(c) || LEVELS.indexOf(w.level) < LEVELS.indexOf(charLevel.get(c))) charLevel.set(c, w.level)

const wordsByChar = new Map()
for (const w of words) for (const c of new Set(w.chars)) wordsByChar.set(c, [...(wordsByChar.get(c) ?? []), w])

// Shanghainese readings of single characters, from Wiktionary (CC BY-SA)
const wuByChar = new Map()
if (existsSync(join(RAW, 'wiktionary/wu.jsonl'))) {
  for (const line of readFileSync(join(RAW, 'wiktionary/wu.jsonl'), 'utf8').split('\n')) {
    if (!line) continue
    const e = JSON.parse(line)
    if ([...e.word].length !== 1) continue
    const rs = e.sounds.filter((s) => s.zh_pron && s.tags.includes('Shanghai') && s.raw_tags?.includes('Wugniu')).map((s) => s.zh_pron)
    if (rs.length) wuByChar.set(e.word, [...new Set([...(wuByChar.get(e.word) ?? []), ...rs])])
  }
}

rmSync('public/strokes', { recursive: true, force: true })
mkdirSync('public/strokes/core', { recursive: true })
mkdirSync('public/strokes/ext', { recursive: true })
copyFileSync(join(strokeDir, 'ARPHICPL.TXT'), 'public/strokes/ARPHICPL.TXT')
const chars = []
const missingStrokes = []
const missingHanzi = []
for (const [c, lv] of [...charLevel].sort((a, b) => LEVELS.indexOf(a[1]) - LEVELS.indexOf(b[1]) || (a[0] < b[0] ? -1 : 1))) {
  const h = hanzi.get(c)
  const strokeFile = join(strokeDir, `${c}.json`)
  let strokes = 0
  if (existsSync(strokeFile)) {
    strokes = JSON.parse(readFileSync(strokeFile, 'utf8')).strokes.length
    copyFileSync(strokeFile, `public/strokes/${CORE.has(lv) ? 'core' : 'ext'}/${c}.json`)
  } else missingStrokes.push(c)
  if (!h) missingHanzi.push(c)
  const ex = (wordsByChar.get(c) ?? []).slice(0, 8).map((w) => w.id)
  chars.push({
    c,
    level: lv,
    pinyin: h?.pinyin ?? [],
    def: h?.definition ?? '',
    decomp: h?.decomposition ?? '',
    radical: h?.radical ?? '',
    ...(h?.etymology ? { etym: { type: h.etymology.type, ...(h.etymology.hint ? { hint: h.etymology.hint } : {}), ...(h.etymology.semantic ? { semantic: h.etymology.semantic } : {}), ...(h.etymology.phonetic ? { phonetic: h.etymology.phonetic } : {}) } } : {}),
    strokes,
    ...(wuByChar.has(c) ? { wu: wuByChar.get(c).map((r) => ({ r })) } : {}),
    inWords: ex,
  })
}
// the radicals HSK characters use most, with Make Me a Hanzi's meaning for each (Unit 0's radical list and drills)
const radicalCount = new Map()
for (const c of chars) if (c.radical) radicalCount.set(c.radical, [...(radicalCount.get(c.radical) ?? []), c])
const radicals = [...radicalCount]
  .filter(([r]) => hanzi.get(r)?.definition)
  .sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))
  .slice(0, 60)
  .map(([r, cs]) => ({ r, def: hanzi.get(r).definition, pinyin: hanzi.get(r).pinyin ?? [], count: cs.length, examples: cs.filter((c) => ['L1', 'L2'].includes(c.level)).slice(0, 6).map((c) => c.c) }))
writeJson('public/data/chars.json', { $schema: '../../schemas/char.schema.json', source: 'Make Me a Hanzi (LGPL-3.0); Shanghainese readings from Wiktionary (CC BY-SA 4.0)', chars, radicals }, true)
note(`## Characters\n`)
note(`${chars.length} characters (${chars.filter((c) => CORE.has(c.level)).length} in HSK 1–4, precached with their strokes). ${wuByChar.size} characters have Wiktionary Shanghainese readings; ${chars.filter((c) => c.wu).length} of the HSK characters.\n`)
note(`Characters without stroke data: ${missingStrokes.length ? missingStrokes.join(' ') : 'none'}. Without a Make Me a Hanzi entry: ${missingHanzi.length ? missingHanzi.join(' ') : 'none'}.\n`)

// one HSK one-character word per syllable+tone, lowest band first: TTS reads a character reliably, bare pinyin not
const examples = {}
for (const w of words) {
  if (w.chars.length !== 1 || w.hanzi.length !== 1 || w.num !== w.num.toLowerCase()) continue
  if (!examples[w.num]) examples[w.num] = w.hanzi
}
writeJson('src/data/syllables.json', { syllables: [...syllables].sort(), examples }, true)
note(`## Syllables\n`)
note(`${syllables.size} toneless syllables in CC-CEDICT; ${Object.keys(examples).length} syllable+tone pairs have an HSK one-character word to speak.\n`)

if (firstPicks.length) note(`## Readings chosen without a second source (review)\n\n${firstPicks.map((x) => `- ${x}`).join('\n')}\n`)
if (glossMisses.length) {
  console.error(`overrides.json: these glosses match none of the word's CC-CEDICT senses:\n${glossMisses.join('\n')}`)
  process.exitCode = 1
}
writeFileSync('tools/reports/ingest.md', `# Ingest report\n\nGenerated by tools/ingest.mjs. Do not edit.\n\n${report.join('\n')}`)
console.log(report.slice(0, 8).join('\n'))

// ------------------------------------------------------------------ build cache for validate.mjs (committed, not shipped)
// every CC-CEDICT word → its readings, so hand-written pinyin can be checked in CI without the raw download
{
  const readings = {}
  for (const [simp, list] of [...cedict].sort((a, b) => (a[0] < b[0] ? -1 : 1))) readings[simp] = [...new Set(list.map((e) => e.num))]
  mkdirSync('tools/cache', { recursive: true })
  writeFileSync('tools/cache/cedict-readings.json', JSON.stringify(readings) + '\n')
}
