// Tatoeba → src/data/sentences/{L1..L7}.json: `node tools/sentences.mjs` (after ingest). Deterministic.
// A sentence is kept only when:
//   - it is already simplified (opencc t2s leaves it unchanged: the text is never edited, in case it is ND);
//   - it holds only Han characters and Chinese punctuation (no digits or Latin letters, so ruby lines up);
//   - it segments completely into HSK words (longest match, fewest pieces), plus a few common names;
//   - every word's pinyin, as pinyin-pro reads it in context, is one of that word's dictionary readings
//     (a neutral-tone difference defers to the dictionary). Anything else is a conflict and the sentence is dropped.
// Its level is the highest HSK band among its words. Each word keeps at most MAX_PER_WORD examples, so common
// words don't crowd out the rest. English translations prefer CC0 ones. Credits: tools/attribution.mjs.
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import * as OpenCC from 'opencc-js'
import { pinyin as pinyinPro } from 'pinyin-pro'
import { isHan, toMarked } from '../src/lib/pinyin.ts'
import { isJunkMeaning, loadCedict } from './lib/cedict.mjs'

const RAW = 'tools/raw/tatoeba'
const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']
const MAX_PER_WORD = 12
const MAX_LEN = 30
const t2s = OpenCC.Converter({ from: 't', to: 'cn' })

const words = LEVELS.flatMap((l) => JSON.parse(readFileSync(`src/data/lexicon/${l}.json`, 'utf8')).words)
const byId = new Map(words.map((w) => [w.id, w]))
const rank = (w) => LEVELS.indexOf(w.level)

// common Tatoeba names (CC-CEDICT proper nouns): allowed in sentences, and they don't raise the level
const cedict = loadCedict()
const NAMES = new Map()
for (const n of ['汤姆', '玛丽', '约翰', '杰克', '比尔', '凯特', '露西', '鲍勃', '迈克', '肯', '吉姆', '艾米', '大卫', '安娜', '保罗', '莉莉', '史密斯', '布朗']) {
  const e = (cedict.get(n) ?? []).find((x) => /^[A-Z]/.test(x.num))
  if (e) NAMES.set(n, { num: e.num, gloss: e.defs[0] })
}

const PUNCT = /^[，。！？、；：“”‘’（）《》…—·「」『』,.!?;:'"()\s]$/
const MAXW = Math.max(...words.map((w) => [...w.id].length))

// CC-CEDICT's "also pr. [shui2]" notes: a reading pinyin-pro may use where the dictionary gives another
const alsoPr = new Map()
for (const [simp, list] of cedict)
  for (const e of list)
    for (const d of e.defs) for (const m of d.matchAll(/also pr\. \[([^\]]+)\]/g)) alsoPr.set(`${simp}|${e.num.toLowerCase()}`, [...(alsoPr.get(`${simp}|${e.num.toLowerCase()}`) ?? []), m[1].toLowerCase().replace(/u:/g, 'ü')])

/** Does pinyin-pro's context reading `got` agree with a dictionary reading of `piece`? Returns that reading. */
function agree(piece, readings, got) {
  const g = got.toLowerCase().split(' ')
  for (const r of readings) {
    const d = r.toLowerCase().split(' ')
    if (d.length !== g.length) continue
    const alts = alsoPr.get(`${piece}|${r.toLowerCase()}`) ?? []
    if (alts.some((a) => a === got.toLowerCase())) return r
    const pc = [...piece]
    const ok = d.every((x, i) => {
      const y = g[i]
      if (x === y) return true
      // pinyin-pro misreads the grammar characters (努力地 as dì, 还是 as huán shì): no veto there
      if (GRAMMAR_WORDS.has(pc[i]) && charReadings(pc[i]).has(x)) return true
      // a neutral tone either side defers to the dictionary
      if (x.slice(0, -1) === y.slice(0, -1) && (x.endsWith('5') || y.endsWith('5'))) return true
      // erhua: pinyin-pro reads 儿 as er2/er5, the dictionary writes r5
      return x === 'r5' && /^er[25]$/.test(y)
    })
    if (ok) return r
  }
  return null
}

/**
 * Fewest-pieces segmentation into HSK words and names in which every piece's dictionary reading agrees with
 * pinyin-pro's reading in context (so 都会 "metropolis" can't swallow 都 + 会). Returns the pieces with the
 * dictionary reading each one takes, or null.
 */
function segment(chars, pp) {
  const n = chars.length
  const best = Array.from({ length: n + 1 }, () => null)
  best[0] = []
  for (let i = 0; i < n; i++) {
    if (!best[i]) continue
    if (PUNCT.test(chars[i])) {
      if (!best[i + 1] || best[i + 1].length > best[i].length) best[i + 1] = best[i]
      continue
    }
    for (let k = Math.min(MAXW, n - i); k >= 1; k--) {
      const piece = chars.slice(i, i + k).join('')
      const w = byId.get(piece)
      if (!w && !NAMES.has(piece)) continue
      const readings = w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : [NAMES.get(piece).num]
      const r = agree(piece, readings, pp.slice(i, i + k).join(' '))
      if (!r) continue
      const cand = [...best[i], [i, i + k, piece, r]]
      if (!best[i + k] || best[i + k].length > cand.length) best[i + k] = cand
    }
  }
  return best[n]
}

/**
 * Dictionary compounds beat pinyin-pro: where consecutive words together make a CC-CEDICT word with a single
 * reading (教 + 书 = 教书 jiāo shū), each word takes its share of that reading, provided it is one of the word's own
 * readings. Returns how many words changed reading. Mutates `seg`.
 */
// grammar words keep their everyday reading: a compound like 到了 dào liǎo "at last" or 穿着 chuān zhuó "attire"
// mustn't turn the 了 of 春天到了 or the 着 of 她穿着 into liǎo or zhuó
const GRAMMAR_WORDS = new Set(['了', '着', '得', '过', '都', '的', '地', '会', '还'])

/** A grammar character's dictionary readings (numeric, lowercase). */
const charReadingsCache = new Map()
function charReadings(c) {
  if (!charReadingsCache.has(c)) {
    const w = byId.get(c)
    charReadingsCache.set(c, new Set([...(w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : []), ...(cedict.get(c) ?? []).map((e) => e.num)].map((x) => x.toLowerCase())))
  }
  return charReadingsCache.get(c)
}

const AFTER_ZHAO = new Set(['睡', '找', '猜', '见', '买', '够', '点', '打'])
const HUAN_BEFORE = new Set(['钱', '书', '债', '清', '款', '账'])
const DI_AFTER = new Set(['一', '这', '那', '块', '片', '种'])
const pos0 = (id) => byId.get(id)?.pos?.[0] ?? ''

/**
 * The reading of a grammar word standing on its own, by its neighbours (pinyin-pro is unreliable on these).
 * Always one of the word's own dictionary readings.
 */
export function grammarReading(id, prev, prev2, next) {
  const has = (n) => charReadings(id).has(n)
  switch (id) {
    case '的':
      return 'de5'
    case '都':
      return 'dou1'
    case '会':
      return 'hui4'
    case '过':
      return 'guo4'
    case '地':
      return prev && DI_AFTER.has(prev) && has('di4') ? 'di4' : 'de5'
    case '还':
      // 还给 is hái gěi "also gave" or huán gěi "give back": undecidable here, so the sentence goes
      if (next === '给') return 'drop'
      return next && HUAN_BEFORE.has(next) && has('huan2') ? 'huan2' : 'hai2'
    case '了':
      // a potential complement: 到不了, 说明不了
      return (prev === '不' || prev === '得') && prev2 && /^[va]/.test(pos0(prev2)) && has('liao3') ? 'liao3' : 'le5'
    case '着':
      if ((next === '凉' || next === '急') && has('zhao2')) return 'zhao2'
      if ((prev && AFTER_ZHAO.has(prev)) || ((prev === '不' || prev === '得') && prev2 && AFTER_ZHAO.has(prev2))) return 'zhao2'
      return 'zhe5'
    case '得': {
      // must: after a pronoun (or an adverb) and before a verb: 我得走了
      if (next && /^v/.test(pos0(next)) && (!prev || pos0(prev) === 'r' || ['就', '还', '也', '都', '又', '可', '总', '必须'].includes(prev))) return 'dei3'
      // to get, at the end of a clause after something that isn't a verb: 先到先得
      if (!next && prev && !/^[va]/.test(pos0(prev)) && has('de2')) return 'de2'
      return 'de5'
    }
  }
  return null
}

function preferCompounds(chars, seg) {
  let changed = 0
  for (let a = 0; a < seg.length; a++) {
    for (let b = a + 1; b < Math.min(seg.length, a + 4); b++) {
      const [s] = seg[a]
      const e = seg[b][1]
      if (seg.slice(a, b + 1).some((t, i, xs) => i && xs[i - 1][1] !== t[0])) break // punctuation in between
      const compound = chars.slice(s, e).join('')
      const lines = (cedict.get(compound) ?? []).filter((x) => x.num === x.num.toLowerCase() && !x.defs.every(isJunkMeaning))
      const nums = [...new Set(lines.map((x) => x.num.toLowerCase()))]
      if (nums.length !== 1) continue
      const parts = nums[0].split(' ')
      let k = 0
      const next = []
      let ok = true
      for (const t of seg.slice(a, b + 1)) {
        const n = t[1] - t[0]
        const share = parts.slice(k, k + n).join(' ')
        k += n
        const w = byId.get(t[2])
        const own = w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : []
        const hit = own.find((r) => r.toLowerCase() === share)
        if (!hit || (GRAMMAR_WORDS.has(t[2]) && hit !== t[3])) {
          ok = false
          break
        }
        next.push(hit)
      }
      if (!ok || k !== parts.length) continue
      seg.slice(a, b + 1).forEach((t, i) => {
        if (t[3] !== next[i]) {
          t[3] = next[i]
          changed++
        }
      })
    }
  }
  return changed
}

/** Why a sentence has no segmentation: no HSK cover at all, or only covers whose readings disagree. */
function coverable(chars) {
  const n = chars.length
  const reach = Array.from({ length: n + 1 }, () => false)
  reach[0] = true
  for (let i = 0; i < n; i++) {
    if (!reach[i]) continue
    if (PUNCT.test(chars[i])) reach[i + 1] = true
    for (let k = 1; k <= Math.min(MAXW, n - i); k++) {
      const piece = chars.slice(i, i + k).join('')
      if (byId.has(piece) || NAMES.has(piece)) reach[i + k] = true
    }
  }
  return reach[n]
}

const stats = { grammar: 0, compound: 0, read: 0, traditional: 0, script: 0, long: 0, unknown: 0, conflict: 0, noEnglish: 0, capped: 0, kept: 0 }
const conflicts = []

// English translations, CC0 first
const links = new Map()
for (const line of readFileSync(`${RAW}/cmn-eng_links.tsv`, 'utf8').split('\n')) {
  const [a, b] = line.split('\t')
  if (a && b) links.set(a, [...(links.get(a) ?? []), b])
}
const cc0 = new Set(readFileSync(`${RAW}/eng_sentences_CC0.tsv`, 'utf8').split('\n').map((l) => l.split('\t')[0]))
const wantEng = new Set([...links.values()].flat())
const eng = new Map()
for await (const line of createInterface({ input: createReadStream(`${RAW}/eng_sentences_detailed.tsv`), crlfDelay: Infinity })) {
  const [id, , text, user] = line.split('\t')
  if (wantEng.has(id)) eng.set(id, { text, user })
}

const kept = []
for (const line of readFileSync(`${RAW}/cmn_sentences_detailed.tsv`, 'utf8').split('\n')) {
  const [id, lang, text, user] = line.split('\t')
  if (lang !== 'cmn' || !text) continue
  stats.read++
  if (t2s(text) !== text) {
    stats.traditional++
    continue
  }
  if (![...text].every((c) => isHan(c) || PUNCT.test(c))) {
    stats.script++
    continue
  }
  if ([...text].length > MAX_LEN) {
    stats.long++
    continue
  }
  // pinyin-pro in context, one syllable per Han character, citation tones
  const chars = [...text]
  const pp = pinyinPro(text, { toneType: 'num', type: 'array', toneSandhi: false }).map((x) => x.replace(/0$/, '5').replace('v', 'ü'))
  if (pp.length !== chars.length) {
    stats.conflict++
    continue
  }
  const seg = segment(chars, pp)
  if (!seg) {
    if (!coverable(chars)) stats.unknown++
    else {
      stats.conflict++
      if (conflicts.length < 300) conflicts.push(`${text} — pinyin-pro: ${pp.filter((x, i) => !PUNCT.test(chars[i])).join(' ')}`)
    }
    continue
  }
  // grammar words standing alone take their reading from their neighbours
  let undecided = false
  seg.forEach((t, i) => {
    if (!GRAMMAR_WORDS.has(t[2])) return
    // neighbours across punctuation don't count: a clause boundary ends the context
    const near = (j) => (seg[j] && (j < i ? seg[j][1] === seg[j + 1][0] : seg[j - 1][1] === seg[j][0]) ? seg[j][2] : undefined)
    const prev = near(i - 1)
    const r = grammarReading(t[2], prev, prev && near(i - 2), near(i + 1))
    if (r === 'drop') undecided = true
    const w = byId.get(t[2])
    const own = w ? [w.num, ...(w.readings ?? []).map((x) => x.num)] : []
    const hit = r && own.find((x) => x.toLowerCase() === r)
    if (hit && hit !== t[3]) {
      t[3] = hit
      stats.grammar++
    }
  })
  if (undecided) {
    stats.conflict++
    continue
  }
  stats.compound += preferCompounds(chars, seg)
  const syl = seg.flatMap((x) => x[3].split(' '))
  const ens = (links.get(id) ?? []).map((x) => ({ id: x, ...eng.get(x) })).filter((x) => x.text).sort((a, b) => Number(cc0.has(b.id)) - Number(cc0.has(a.id)))
  if (!ens.length) {
    stats.noEnglish++
    continue
  }
  const hsk = seg.filter(([, , p]) => byId.has(p))
  if (!hsk.length) continue
  const lv = LEVELS[Math.max(...hsk.map(([, , p]) => rank(byId.get(p))))]
  // JS string offsets for the word spans (Han characters outside the BMP take two code units)
  const offs = []
  let o = 0
  for (const c of chars) {
    offs.push(o)
    o += c.length
  }
  offs.push(o)
  kept.push({
    id: `t:${id}`,
    zh: text,
    py: syl.map(toMarked).join(' '),
    en: ens.slice(0, 3).map((x) => x.text),
    lv,
    w: seg.map(([s, e, p]) => [offs[s], offs[e], p]),
    credit: { zh: user, en: ens.slice(0, 3).map((x) => x.user) },
    enIds: ens.slice(0, 3).map((x) => x.id),
  })
}

// coverage: how much of running text (every segmented sentence, before the cap) the N most frequent HSK words cover
{
  const tokens = new Map()
  let total = 0
  for (const s of kept)
    for (const [, , p] of s.w) {
      total++
      if (byId.has(p)) tokens.set(p, (tokens.get(p) ?? 0) + 1)
    }
  // order words by the HSK list's frequency rank, the order a learner meets them
  const order = [...words].sort((a, b) => a.freq - b.freq)
  const points = []
  let covered = 0
  order.forEach((w, i) => {
    covered += tokens.get(w.id) ?? 0
    const n = i + 1
    if (n <= 100 ? n % 10 === 0 : n <= 1000 ? n % 50 === 0 : n % 250 === 0 || n === order.length) points.push([n, Math.round((covered / total) * 1000) / 1000])
  })
  mkdirSync('src/data/stats', { recursive: true })
  writeFileSync('src/data/stats/coverage.json', JSON.stringify({ $comment: 'Share of word tokens in Tatoeba Mandarin sentences covered by the N most frequent HSK words (HSK frequency order). Generated by tools/sentences.mjs.', tokens: total, points }) + '\n')
}

// cap examples per word, shortest sentences first, so every word gets its share
kept.sort((a, b) => a.zh.length - b.zh.length || (a.id < b.id ? -1 : 1))
const uses = new Map()
const shipped = []
for (const s of kept) {
  const ids = [...new Set(s.w.map((x) => x[2]).filter((x) => byId.has(x)))]
  if (ids.every((x) => (uses.get(x) ?? 0) >= MAX_PER_WORD)) {
    stats.capped++
    continue
  }
  for (const x of ids) uses.set(x, (uses.get(x) ?? 0) + 1)
  shipped.push(s)
}
stats.kept = shipped.length
shipped.sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)))

mkdirSync('src/data/sentences', { recursive: true })
for (const lv of LEVELS) {
  const list = shipped.filter((s) => s.lv === lv).map(({ credit: _c, enIds: _e, ...s }) => s)
  writeFileSync(`src/data/sentences/${lv}.json`, JSON.stringify({ $schema: '../../../schemas/sentences.schema.json', level: lv, sentences: list }) + '\n')
}
writeFileSync('src/data/names.json', JSON.stringify({ $comment: 'Names allowed in example sentences, with their CC-CEDICT reading.', names: Object.fromEntries([...NAMES].map(([k, v]) => [k, { pinyin: toMarked(v.num), gloss: v.gloss }])) }, null, 1) + '\n')
// the credit list's input: who wrote each shipped sentence and its translations
writeFileSync('tools/reports/tatoeba-shipped.json', JSON.stringify(shipped.map((s) => [s.id.slice(2), s.credit.zh, s.enIds, s.credit.en])) + '\n')

const covered = words.filter((w) => uses.has(w.id)).length
const rep = [
  '# Sentence report',
  '',
  'Generated by tools/sentences.mjs. Do not edit.',
  '',
  `Read ${stats.read} Mandarin sentences. Dropped: ${stats.traditional} in traditional characters (t2s would change them), ${stats.script} with digits or Latin letters, ${stats.long} longer than ${MAX_LEN} characters, ${stats.unknown} with a word outside HSK, ${stats.conflict} where pinyin-pro's reading of a word isn't one of its dictionary readings, ${stats.noEnglish} with no English translation, ${stats.capped} only repeating words that already had ${MAX_PER_WORD} examples.`,
  '',
  `${stats.grammar} readings of grammar words (的 地 得 了 着 过 都 会 还) standing alone were set by their neighbours, not pinyin-pro (努力地 de, 我得走 děi, 睡不着 zháo, 到不了 liǎo).`,
  '',
  `${stats.compound} word readings were set by a CC-CEDICT compound they form (教 + 书 → 教书 jiāo shū) instead of pinyin-pro’s guess; grammar words (了 着 得 过 都 的 地 会 还) are never changed this way.`,
  "",
  `Kept ${stats.kept}: ${LEVELS.map((l) => `${l} ${shipped.filter((s) => s.lv === l).length}`).join(' · ')}. ${covered} of ${words.length} HSK words have at least one example. ${shipped.filter((s) => s.enIds.some((x) => cc0.has(x))).length} sentences have a CC0 English translation first.`,
  '',
  '## Reading conflicts (first 300)',
  '',
  ...conflicts.map((c) => `- ${c}`),
]
writeFileSync('tools/reports/sentences.md', rep.join('\n') + '\n')
console.log(rep.slice(4, 7).join('\n'))
