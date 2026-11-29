// Original stories and dialogues: `node tools/stories.mjs` (needs tools/raw/cedict; exit 1 on problems).
// tools/stories/*.txt → src/data/content/stories/<id>.json + src/data/stories-index.json; report tools/reports/stories.md.
//
// Source format (UTF-8):
//
//     id: st-l1-01
//     kind: story                     (story | dialogue)
//     level: L1
//     title: 我的家 | My family
//     names: 小明, 王老师                 names used in the text (optional); see below
//     ---
//     我叫小明。 | My name is Xiaoming.   one sentence per line: Chinese | English; a blank line starts a paragraph
//     小明: 你好！ | Hi!                  dialogues: "Speaker: text | English"
//     ---
//     ? What is Xiaoming's job? | (questions in English)
//     + He's a student.                the right answer
//     - He's a teacher.                wrong answers
//     ! Reason shown after answering (optional).
//
// Every token is segmented and read the way the sentence pipeline reads Tatoeba (tools/lib/reading.mjs): pieces are
// HSK words, then other CC-CEDICT words, then the declared names, and each piece's dictionary reading must agree with
// pinyin-pro in context. A word may be followed by {=gloss} for a contextual gloss, {@jiao1} for a reading pinyin-pro
// gets wrong (checked: one of the word's own readings in CC-CEDICT, or pinyin-pro's for a single character), and {/} marks a word boundary the split must keep (四个{/}人). A name is read as CC-CEDICT has
// it, or character by character where each character has a single reading; otherwise give it: 小明=xiao3 ming2
// (validated against the characters' readings). Nothing is written from memory.
//
// Literature (kind: literature) adds header lines `author: 鲁迅 | Lu Xun (1881–1936)`, `source: <key>` (a text in
// tools/sources.json → wikisource.texts) and `about:` (an English introduction, markdown). Its lines are written exactly
// as the pinned source prints them, in traditional characters (checked verbatim); the build converts them with
// OpenCC. {~上} after a character: the pinned edition prints 上 there, and the line keeps an earlier printing's reading.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pinyin as pinyinPro } from 'pinyin-pro'
import * as OpenCC from 'opencc-js'
import { isHan, toMarked } from '../src/lib/pinyin.ts'
import { isJunkMeaning, loadCedict } from './lib/cedict.mjs'
import { makeReader } from './lib/reading.mjs'

const SRC = 'tools/stories'
const OUT = 'src/data/content/stories'
const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']
const t2s = OpenCC.Converter({ from: 't', to: 'cn' })

const words = LEVELS.flatMap((l) => JSON.parse(readFileSync(`src/data/lexicon/${l}.json`, 'utf8')).words)
const hsk = new Map(words.map((w) => [w.id, w]))
const cedict = loadCedict()
const byId = new Map()
const glossOf = new Map()
for (const [simp, list] of cedict) {
  // a sense marked "(old) I; my" is a real (literary) sense, not a cross-reference: older texts need it (吾)
  const junk = (d) => isJunkMeaning(d) && !/^\(old\) (?!variant)/i.test(d.trim())
  const real = list.filter((e) => !e.defs.every(junk))
  // common words first, then proper nouns (上海), so a capitalised entry never hides a common one
  const ordered = [...real.filter((e) => e.num === e.num.toLowerCase()), ...real.filter((e) => e.num !== e.num.toLowerCase())]
  const nums = [...new Set(ordered.map((e) => e.num))]
  if (nums.length) {
    byId.set(simp, { id: simp, num: nums[0], readings: nums.slice(1).map((num) => ({ num })) })
    // a plain gloss: no cross-references in brackets (Shanghai municipality (short name 滬|沪[Hu4]) → Shanghai municipality)
    const d = ordered[0].defs.find((x) => !junk(x)) ?? ordered[0].defs[0]
    glossOf.set(simp, d.replace(/\s*\([^)]*[|[][^)]*\)/g, '').trim())
  }
}
for (const w of words) if (!w.id.includes(':')) byId.set(w.id, w)

const problems = []

// Literary texts: tools/raw/wikisource/<key>.html (pinned revisions in tools/sources.json, `npm run data:fetch`). The
// page's text without markup, variant tooltips and footnote markers, whitespace removed: each line of the source file
// must occur in it verbatim. Converted with OpenCC (t → cn); corner brackets become the mainland's curly quotes.
const WIKISOURCE = JSON.parse(readFileSync('tools/sources.json', 'utf8')).wikisource
function sourceText(key) {
  const html = readFileSync(`tools/raw/wikisource/${key}.html`, 'utf8')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/<span class="variant-tooltip">[\s\S]*?<\/span>/g, '')
    .replace(/<sup[^>]*class="reference"[^>]*>[\s\S]*?<\/sup>/g, '')
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#160': ' ', '#039': "'" }
  return html.replace(/<[^>]+>/g, '').replace(/&(#?\w+);/g, (m, e) => ent[e] ?? (e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : m)).replace(/[\s\u200b]+/g, '')
}
// old character forms (旧字形) and variants OpenCC leaves alone → the standard traditional form, before OpenCC
const OLD_FORMS = { 靑: '青', 淸: '清', 楡: '榆', 輭: '軟', 囘: '回', 偸: '偷', 儍: '傻', 煑: '煮', 汚: '污', 嬾: '懶', 鄕: '鄉', 揑: '捏' }
const OLD_RE = new RegExp(`[${Object.keys(OLD_FORMS).join('')}]`, 'g')
const toSimplified = (s) => t2s(s.replace(OLD_RE, (c) => OLD_FORMS[c]))
/** Corner brackets → curly quotes by depth (outer “”, inner ‘’), whichever bracket the printing used for which. */
function curlyQuotes(text) {
  let depth = 0
  return [...text].map((c) => ('「『'.includes(c) ? (depth++ ? '‘' : '“') : '」』'.includes(c) ? (--depth ? '’' : '”') : c)).join('')
}
const report = ['# Stories and dialogues', '', 'Generated by tools/stories.mjs: every polyphone choice, every word above the story’s level or outside HSK, and every name, for review.', '']

/** A declared name's reading: CC-CEDICT's, the characters' single readings, or the hint (checked against them). */
function nameReading(name, hint, where) {
  const e = byId.get(name)
  if (e && !hint) return e.num
  const chars = [...name]
  const syl = hint ? hint.trim().split(/\s+/) : []
  if (hint && syl.length !== chars.length) return problems.push(`${where}: name ${name}=${hint}: one syllable per character`), null
  const out = []
  for (let i = 0; i < chars.length; i++) {
    const rs = [...new Set((cedict.get(chars[i]) ?? []).map((x) => x.num.toLowerCase()))]
    if (hint) {
      if (!rs.includes(syl[i].toLowerCase())) return problems.push(`${where}: name ${name}: ${syl[i]} isn't a reading of ${chars[i]} (${rs.join(', ')})`), null
      out.push(syl[i].toLowerCase())
    } else if (rs.length === 1) out.push(rs[0])
    else return problems.push(`${where}: name ${name}: ${chars[i]} has several readings (${rs.join(', ')}); write ${name}=…`), null
  }
  return out.join(' ')
}

function parse(file) {
  const text = readFileSync(`${SRC}/${file}`, 'utf8').replace(/\r/g, '')
  const [head, body, quiz = ''] = text.split(/^---$/m)
  const meta = Object.fromEntries(head.trim().split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]))
  return { meta, body, quiz }
}

/** Segment one line: tokens [{t, w?, py?, g?, name?}], or null with a problem noted. */
function tokenize(raw, R, where, level, literary = null) {
  // {=gloss} after a word: remember where it ends; {/}: a word boundary the split must respect (四{/}个人)
  const glosses = new Map()
  const cuts = new Set()
  let text = ''
  const picks = new Map()
  let original = ''
  for (const m of raw.matchAll(/([^{]+)|\{=([^}]*)\}|\{@([^}]*)\}|\{~([^}]*)\}|\{\/\}/g)) {
    // a literary text is written as the source has it; OpenCC converts it piece by piece (so hint positions hold)
    if (m[1]) {
      original += m[1]
      text += literary ? toSimplified(m[1]) : m[1]
    } else if (m[2] !== undefined) glosses.set([...text].length, m[2].trim())
    else if (m[3] !== undefined) picks.set([...text].length, m[3].trim().toLowerCase())
    else if (m[4] !== undefined) {
      // {~上} after a character: the pinned edition prints 上 there; the text keeps an earlier printing's reading
      original = [...original].slice(0, -1).join('') + m[4]
      variants.push(`${where}: ${[...text].at(-1)} where the source has ${m[4]}`)
    } else cuts.add([...text].length)
  }
  text = literary ? curlyQuotes(text).trim() : text.trim()
  if (literary && !literary.text.includes(original.replace(/\s+/g, ''))) problems.push(`${where}: not verbatim in the source (${literary.key}): ${original.trim()}`)
  if (t2s(text) !== text) problems.push(`${where}: not simplified: ${text} (${t2s(text)})`)
  const chars = [...text]
  const pp = pinyinPro(text, { toneType: 'num', type: 'array', toneSandhi: false }).map((x) => x.replace(/0$/, '5').replace('v', 'ü'))
  if (pp.length !== chars.length) return problems.push(`${where}: ${text}: pinyin-pro split it into ${pp.length} for ${chars.length} characters`), null
  const bad = chars.filter((c) => !isHan(c) && !R.PUNCT.test(c))
  if (bad.length) return problems.push(`${where}: ${text}: characters that aren't Chinese or punctuation: ${bad.join(' ')}`), null
  // split at the forced boundaries, each part segmented on its own (pinyin-pro read the whole sentence)
  const bounds = [0, ...[...cuts].sort((x, y) => x - y), chars.length]
  let seg = []
  for (let k = 0; k + 1 < bounds.length && seg; k++) {
    const [a, b] = [bounds[k], bounds[k + 1]]
    const part = R.segment(chars.slice(a, b), pp.slice(a, b))
    seg = part ? [...seg, ...part.map(([s0, e0, id, num]) => [s0 + a, e0 + a, id, num])] : null
  }
  if (!seg) {
    const unknown = chars.filter((c) => isHan(c) && !byId.has(c) && !storyNames.has(c))
    return problems.push(`${where}: ${text}: no split into dictionary words agrees with the readings${unknown.length ? ` (not in CC-CEDICT alone: ${unknown.join('')})` : ''} (pinyin-pro: ${pp.join(' ')})`), null
  }
  const { undecided } = R.applyGrammar(seg)
  if (undecided) problems.push(`${where}: ${text}: 还给 is ambiguous: rephrase`)
  R.preferCompounds(chars, seg)
  const tokens = []
  let pos = 0
  for (const [s, e, id, num0] of seg) {
    for (; pos < s; pos++) tokens.push({ t: chars[pos] })
    // {@jiao1}: a reading pinyin-pro got wrong in context, which must be one of the word's own readings
    let num = num0
    if (picks.has(e)) {
      const entry = byId.get(id)
      // its readings, including CC-CEDICT's variant entries (甚 shén, variant of 什: older texts use them)
      // and, for a single character, pinyin-pro's list of its readings (说 yuè = 悦 in classical texts, which CC-CEDICT lacks)
      const single = [...id].length === 1 ? pinyinPro(id, { multiple: true, type: 'array', toneType: 'num' }).map((x) => x.replace(/0$/, '5')) : []
      const own = [...new Set([...(entry ? [entry.num, ...(entry.readings ?? []).map((r) => r.num)] : []), ...(cedict.get(id) ?? []).map((x) => x.num), ...single].map((x) => x.toLowerCase()))]
      if (own.includes(picks.get(e))) num = picks.get(e)
      else problems.push(`${where}: ${id}{@${picks.get(e)}}: not one of its readings (${own.join(', ')})`)
    }
    const t = chars.slice(s, e).join('')
    const marked = num.split(' ').map((x) => toMarked(x)).join(' ')
    // a name is capitalised, like the names in names.json (Tāng mǔ)
    const tok = { t, py: storyNames.has(id) ? cap(marked) : marked }
    const w = hsk.get(id)
    if (storyNames.has(id)) tok.name = true
    else if (w) {
      tok.w = id
      // the band, so the reader loads only the bands it needs; an HSK 7–9 word also carries its gloss, so the big L7
      // band is loaded only when the learner taps one
      tok.lv = w.level
      if (w.level === 'L7') tok.g = w.gloss
      if (LEVELS.indexOf(w.level) > LEVELS.indexOf(level)) aboveLevel.push(`${t} (${w.level}, ${w.gloss})`)
    } else {
      tok.g = glossOf.get(id) ?? ''
      outside.push(`${t} ${tok.py}: ${tok.g}`)
    }
    if (glosses.has(e)) tok.g = glosses.get(e)
    const entry = byId.get(id)
    if (entry && entry.readings?.length) polyphones.push(`${t} read ${tok.py} (also ${[entry.num, ...entry.readings.map((r) => r.num)].filter((x) => x !== num).map(toMarked).join(', ')})`)
    tokens.push(tok)
    pos = e
  }
  for (; pos < chars.length; pos++) tokens.push({ t: chars[pos] })
  return tokens
}

const cap = (py) => py.charAt(0).toUpperCase() + py.slice(1)
let storyNames = new Map()
let aboveLevel = []
let outside = []
let polyphones = []
const variants = []

mkdirSync(OUT, { recursive: true })
const index = []
for (const file of readdirSync(SRC).filter((f) => f.endsWith('.txt')).sort()) {
  const { meta, body, quiz } = parse(file)
  const where = `${SRC}/${file}`
  for (const k of ['id', 'kind', 'level', 'title']) if (!meta[k]) problems.push(`${where}: no ${k}`)
  storyNames = new Map()
  for (const n of (meta.names ?? '').split(/[,，]/).map((x) => x.trim()).filter(Boolean)) {
    const [name, hint] = n.split('=')
    const r = nameReading(name.trim(), hint, where)
    if (r) storyNames.set(name.trim(), { num: r })
  }
  const R = makeReader({ byId, cedict, names: storyNames })
  aboveLevel = []
  outside = []
  polyphones = []
  let literary = null
  if (meta.kind === 'literature') {
    const text = WIKISOURCE.texts.find((x) => x.key === meta.source)
    if (!text) problems.push(`${where}: source ${meta.source} isn't in tools/sources.json (wikisource.texts)`)
    else literary = { key: meta.source, text: sourceText(meta.source), info: text }
    for (const k of ['author', 'about']) if (!meta[k]) problems.push(`${where}: no ${k}`)
  }
  const [tzh, ten] = meta.title.split('|').map((x) => x.trim())
  const titleTok = tokenize(tzh, R, `${where} title`, meta.level)
  const sentences = []
  let para = true
  for (const line of body.split('\n')) {
    if (!line.trim()) {
      para = true
      continue
    }
    const [zhPart, en] = line.split('|').map((x) => x.trim())
    if (!en) {
      problems.push(`${where}: no English for: ${line}`)
      continue
    }
    let speaker
    let zh = zhPart
    const m = /^([^：:]{1,6}):\s+(.*)$/.exec(zhPart)
    if (meta.kind === 'dialogue' && m) {
      speaker = m[1].trim()
      zh = m[2]
    }
    const tokens = tokenize(zh, R, where, meta.level, literary)
    if (!tokens) continue
    const s = { ...(para ? { para: true } : {}), ...(speaker ? { speaker } : {}), en, tokens }
    sentences.push(s)
    para = false
  }
  // questions
  const questions = []
  let q = null
  const flush = () => {
    if (!q) return
    if (!q.right || q.wrong.length < 2) problems.push(`${where}: question "${q.text}" needs one + and at least two -`)
    else {
      // a fixed order from the id (so the answer isn't always first)
      const opts = [q.right, ...q.wrong]
      const k = [...`${meta.id}${questions.length}`].reduce((n, c) => n + c.charCodeAt(0), 0) % opts.length
      const choices = [...opts.slice(k), ...opts.slice(0, k)]
      questions.push({
        id: `q:${meta.id}:${questions.length + 1}`, type: 'choice', level: meta.level, tags: ['reading'], source: 'handwritten',
        prompt: { en: q.text, instruction: 'About the story' }, choices, answerIndex: choices.indexOf(q.right), ...(q.reason ? { reason: q.reason } : {}),
      })
    }
    q = null
  }
  for (const line of quiz.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith('?')) {
      flush()
      q = { text: line.slice(1).trim(), right: null, wrong: [] }
    } else if (line.startsWith('+') && q) q.right = line.slice(1).trim()
    else if (line.startsWith('-') && q) q.wrong.push(line.slice(1).trim())
    else if (line.startsWith('!') && q) q.reason = line.slice(1).trim()
    else problems.push(`${where}: question line not understood: ${line}`)
  }
  flush()
  if (questions.length < 2) problems.push(`${where}: at least two questions`)

  const story = {
    $schema: '../../../../schemas/story.schema.json', id: meta.id, kind: meta.kind, level: meta.level,
    title: { zh: tzh, py: (titleTok ?? []).filter((t) => t.py).map((t) => t.py).join(' '), en: ten },
    // (validate.mjs checks the title like any hand-written pair)
    ...(storyNames.size ? { names: Object.fromEntries([...storyNames].map(([n, v]) => [n, cap(v.num.split(' ').map((x) => toMarked(x)).join(' '))])) } : {}),
    ...(literary
      ? {
          source: {
            author: Object.fromEntries(['zh', 'en'].map((k, i) => [k, meta.author.split('|')[i]?.trim() ?? ''])),
            about: meta.about,
            published: literary.info.published,
            edition: literary.info.edition,
            url: `https://zh.wikisource.org/w/index.php?oldid=${literary.info.revision}`,
          },
        }
      : {}),
    sentences, questions,
  }
  writeFileSync(`${OUT}/${meta.id}.json`, JSON.stringify(story, null, 1) + '\n')
  const wordSet = new Set(sentences.flatMap((s) => s.tokens.filter((t) => t.w).map((t) => t.w)))
  index.push({ id: meta.id, kind: meta.kind, level: meta.level, title: story.title, ...(literary ? { author: story.source.author.en } : {}), sentences: sentences.length, words: wordSet.size, questions: questions.length })
  report.push(`## ${meta.id} ${tzh} (${meta.level}, ${meta.kind}): ${sentences.length} sentences, ${wordSet.size} HSK words`, '')
  if (storyNames.size) report.push(`- names: ${[...storyNames].map(([n, v]) => `${n} ${toMarked(v.num.split(' ')[0])}…`).join(', ')}`)
  if (aboveLevel.length) report.push(`- above ${meta.level}: ${[...new Set(aboveLevel)].join(' · ')}`)
  if (outside.length) report.push(`- outside HSK (glossed from CC-CEDICT): ${[...new Set(outside)].join(' · ')}`)
  if (polyphones.length) report.push(`- readings chosen: ${[...new Set(polyphones)].join(' · ')}`)
  report.push('')
}
index.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.id.localeCompare(b.id))
writeFileSync('src/data/stories-index.json', JSON.stringify({ $comment: 'Generated by tools/stories.mjs. Do not edit.', stories: index }, null, 1) + '\n')
if (variants.length) report.push('## Readings from an earlier printing ({~…})', '', ...variants.map((v) => `- ${v}`), '')
if (problems.length) report.push('## Problems', '', ...problems.map((p) => `- ${p}`), '')
writeFileSync('tools/reports/stories.md', report.join('\n'))
console.log(`stories: ${index.length} written; ${problems.length} problems`)
for (const p of problems) console.log(`problem: ${p}`)
process.exitCode = problems.length ? 1 : 0
