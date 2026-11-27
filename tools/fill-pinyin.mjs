// Fill in the pinyin of hand-written Chinese from the dictionary: `node tools/fill-pinyin.mjs [files…]`.
// Writes `py` into objects that have `zh` but no `py` (article examples, exercise prompts without a gap), and turns
// `{{zh:汉字}}` in markdown into `{{zh:汉字|hàn zì}}`. Readings come from HSK words and CC-CEDICT, chosen in context the
// way the sentence pipeline chooses them (tools/lib/reading.mjs). Every choice between several readings is listed for
// review in tools/reports/fill-pinyin.md. validate.mjs then checks the result like any hand-written pair.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pinyin as pinyinPro } from 'pinyin-pro'
import { isHan, toMarked } from '../src/lib/pinyin.ts'
import { isJunkMeaning, loadCedict } from './lib/cedict.mjs'
import { makeReader } from './lib/reading.mjs'

const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']
const words = LEVELS.flatMap((l) => JSON.parse(readFileSync(`src/data/lexicon/${l}.json`, 'utf8')).words)
const cedict = loadCedict()
// every dictionary word may appear in hand-written text: HSK words keep their data, CEDICT words their readings
const byId = new Map()
for (const [simp, list] of cedict) {
  // common words first, then proper nouns (上海), so a capitalised entry never hides a common one
  const real = list.filter((e) => !e.defs.every(isJunkMeaning))
  const nums = [...new Set([...real.filter((e) => e.num === e.num.toLowerCase()), ...real.filter((e) => e.num !== e.num.toLowerCase())].map((e) => e.num))]
  if (nums.length) byId.set(simp, { id: simp, num: nums[0], readings: nums.slice(1).map((num) => ({ num })) })
}
for (const w of words) byId.set(w.id, w)
const R = makeReader({ byId, cedict })

const review = []
const problems = []

/** The dictionary reading of a text, or null with a problem noted. */
export function readText(zh, where) {
  const chars = [...zh]
  const pp = pinyinPro(zh, { toneType: 'num', type: 'array', toneSandhi: false }).map((x) => x.replace(/0$/, '5').replace('v', 'ü'))
  if (pp.length !== chars.length) {
    problems.push(`${where}: ${zh}: pinyin-pro gave ${pp.length} syllables for ${chars.length} characters`)
    return null
  }
  const seg = R.segment(chars, pp)
  if (!seg) {
    problems.push(`${where}: ${zh}: no split into dictionary words agrees with the readings (pinyin-pro: ${pp.join(' ')})`)
    return null
  }
  const { undecided } = R.applyGrammar(seg)
  if (undecided) review.push(`${where}: ${zh}: 还给 is ambiguous; check 还`)
  R.preferCompounds(chars, seg)
  for (const [s, e, id, num] of seg) {
    const w = byId.get(id)
    const n = 1 + (w?.readings?.length ?? 0)
    if (n > 1) review.push(`${where}: ${zh} — ${id} read ${toMarked(num)} (also ${[w.num, ...w.readings.map((r) => r.num)].filter((x) => x !== num).map(toMarked).join(', ')})`)
    void s
    void e
  }
  return seg.flatMap((t) => t[3].split(' ')).map((x) => toMarked(x)).join(' ')
}

function fill(v, where) {
  if (typeof v === 'string') {
    return v.replace(/\{\{zh:([^|}]+)\}\}/g, (m, zh) => {
      const py = readText(zh, where)
      return py ? `{{zh:${zh}|${py}}}` : m
    })
  }
  if (Array.isArray(v)) return v.map((x) => fill(x, where))
  if (v && typeof v === 'object') {
    const out = {}
    // distractors are single words shown as choices; they carry no pinyin
    for (const [k, x] of Object.entries(v)) out[k] = k === 'distractors' ? x : fill(x, where)
    // a cloze prompt: read the sentence with the answer in the gap, then blank the answer's syllables
    if (out.prompt?.zh?.includes('___') && out.prompt.py === undefined && out.prompt.zh.split('___').length === 2 && out.accept?.[0]) {
      const [before] = out.prompt.zh.split('___')
      const py = readText(out.prompt.zh.replace('___', out.accept[0]), where)
      if (py) {
        const syl = py.split(' ')
        const at = [...before].filter(isHan).length
        const n = [...out.accept[0]].filter(isHan).length
        out.prompt = { zh: out.prompt.zh, py: [...syl.slice(0, at), '___', ...syl.slice(at + n)].join(' '), ...out.prompt }
      }
    }
    if (typeof out.zh === 'string' && out.py === undefined && !out.wu && !out.zh.includes('___') && [...out.zh].some(isHan)) {
      const py = readText(out.zh, where)
      if (py) {
        // keep key order readable: py right after zh
        const ordered = {}
        for (const [k, x] of Object.entries(out)) {
          ordered[k] = x
          if (k === 'zh') ordered.py = py
        }
        return ordered
      }
    }
    return out
  }
  return v
}

function* jsonFiles(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) yield* jsonFiles(p)
    else if (f.endsWith('.json')) yield p
  }
}

const targets = process.argv.slice(2).length ? process.argv.slice(2) : [...jsonFiles('src/data/content')]
let changed = 0
for (const file of targets) {
  const before = readFileSync(file, 'utf8')
  const after = JSON.stringify(fill(JSON.parse(before), file), null, 2) + '\n'
  if (after !== before) {
    writeFileSync(file, after)
    changed++
  }
}
writeFileSync('tools/reports/fill-pinyin.md', `# Pinyin filled in from the dictionary\n\nGenerated by tools/fill-pinyin.mjs. Every choice between readings, for review.\n\n${review.map((r) => `- ${r}`).join('\n')}\n${problems.length ? `\n## Problems\n\n${problems.map((p) => `- ${p}`).join('\n')}\n` : ''}`)
console.log(`fill-pinyin: ${changed} files changed; ${review.length} readings to review; ${problems.length} problems`)
for (const p of problems) console.log(`problem: ${p}`)
process.exitCode = problems.length ? 1 : 0
