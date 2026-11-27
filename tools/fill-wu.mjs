// Fill the Wugniu of Shanghainese content from Wiktionary and run the review checks: `node tools/fill-wu.mjs`.
//   - phrases (src/data/content/wu/*.json): `rom` from tools/lib/wuphrase.mjs; `why`/`review` from the checks below
//   - markdown anywhere in content: {{wu:侬好}} → {{wu:侬好|⁶non ⁵hau}}
// Checks, per word of a phrase (brief §10):
//   wiktionary  Wiktionary lists several spellings (literary/colloquial or variants), or has no reading
//   yahwe, qian the word (or its spelling) is missing from that word list, after converting it to Wugniu
//   lists       the two word lists spell the word differently from each other (often 文/白)
// The two word lists are read from tools/raw only and nothing from them is written out but the fact that a check
// failed (their licence is doubtful: CONTENT-LICENSE.md). Without tools/raw the list checks of the last run are kept.
// Writes tools/reports/wu-review.md for a native speaker: phrase | Wugniu | English | why flagged.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as OpenCC from 'opencc-js'
import { loadRime, qianToWugniu, wiktionaryToneless, yahweToWugniu } from './lib/wu.mjs'
import { loadWiktionaryCache, wiktionaryChecks, wuReading } from './lib/wuphrase.mjs'

const s2t = OpenCC.Converter({ from: 'cn', to: 't' })
const wk = loadWiktionaryCache()
const YAHWE = 'tools/raw/wu/yahwe_zaonhe.dict.yaml'
const QIAN = 'tools/raw/wu/qiannairong.dict.yaml'
const haveLists = existsSync(YAHWE) && existsSync(QIAN)
const yahwe = haveLists ? loadRime(YAHWE) : new Map()
const qian = haveLists ? loadRime(QIAN) : new Map()
const spellingsIn = (dict, conv, w) => [...new Set((dict.get(w) ?? dict.get(s2t(w)) ?? []).map(conv))]

const problems = []

/** The review notes for a phrase (list checks only when the lists are here; otherwise the old ones are kept). */
function checks(p, r) {
  const why = wiktionaryChecks(p, r)
  if (haveLists) {
    for (const { w, r: reading } of r.words) {
      const mine = wiktionaryToneless(reading)
      for (const [name, dict, conv, label] of [['yahwe', yahwe, yahweToWugniu, 'yahwe'], ['qian', qian, qianToWugniu, 'Qian Nairong']]) {
        const whole = spellingsIn(dict, conv, w)
        if (whole.length) {
          if (!whole.includes(mine)) why.push({ check: name, text: `${label} spells ${w} differently` })
          continue
        }
        // the lists hold Shanghainese vocabulary on top of a base dictionary: a common word may only be there
        // character by character ("the word or its segments", brief §10)
        const syl = mine.split(' ')
        ;[...w].forEach((c, i) => {
          const sp = spellingsIn(dict, conv, c)
          if (!sp.length) why.push({ check: name, text: `${c} isn't in the ${label} word list` })
          else if (!sp.includes(syl[i])) why.push({ check: name, text: `${label} has no reading of ${c} like this one` })
        })
      }
      const y = spellingsIn(yahwe, yahweToWugniu, w)
      const q = spellingsIn(qian, qianToWugniu, w)
      if (y.length && q.length && !y.some((s) => q.includes(s))) why.push({ check: 'lists', text: `the two word lists disagree on ${w} (literary vs colloquial?)` })
    }
  } else for (const x of p.why ?? []) if (['yahwe', 'qian', 'lists'].includes(x.check)) why.push(x)
  for (const x of p.why ?? []) if (x.check === 'author') why.push(x)
  return why
}

function* jsonFiles(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) yield* jsonFiles(p)
    else if (f.endsWith('.json')) yield p
  }
}

/** {{wu:X}} in markdown → {{wu:X|rom}} (any string anywhere in content). */
function fillMarkdown(v, where) {
  if (typeof v === 'string')
    return v.replace(/\{\{wu:([^|}]+)\}\}/g, (m, text) => {
      const r = wuReading(text, wk)
      if (r.missing.length) {
        problems.push(`${where}: {{wu:${text}}}: no Wiktionary reading for ${r.missing.join(' ')}`)
        return m
      }
      return `{{wu:${text}|${r.rom}}}`
    })
  if (Array.isArray(v)) return v.map((x) => fillMarkdown(x, where))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillMarkdown(x, where)]))
  return v
}

const report = []
const byWord = new Map()
let changed = 0
for (const file of jsonFiles('src/data/content')) {
  const before = readFileSync(file, 'utf8')
  let data = fillMarkdown(JSON.parse(before), file)
  if (file.includes('/content/wu/')) {
    data = {
      ...data,
      items: data.items.map((p) => {
        if (p.seg && p.seg.replaceAll('|', '') !== p.wu) problems.push(`${file} ${p.id}: seg ${p.seg} doesn't spell ${p.wu}`)
        const r = wuReading(p.wu, wk, p.pick, p.seg)
        for (const b of r.badPicks) problems.push(`${file} ${p.id}: ${b}`)
        if (r.missing.length) problems.push(`${file} ${p.id}: ${p.wu}: no Wiktionary reading for ${r.missing.join(' ')} (rephrase)`)
        const why = checks(p, r)
        const out = {}
        for (const [k, x] of Object.entries(p)) {
          if (k === 'rom' || k === 'review' || k === 'why') continue
          out[k] = x
          if (k === 'wu') out.rom = r.rom
        }
        if (why.length) {
          out.review = true
          out.why = why
          // a word with several Wiktionary readings is listed once (below), not in every phrase's row
          const own = why.filter((x) => !x.text.startsWith('Wiktionary has '))
          if (own.length) report.push(`| ${p.wu} | ${r.rom} | ${p.en.replace(/\|/g, '/')} | ${own.map((x) => x.text).join('; ')} |`)
          for (const c of r.choices) {
            const k = `${c.w}\t${c.chosen}`
            if (!byWord.has(k)) byWord.set(k, { ...c, phrases: [] })
            byWord.get(k).phrases.push(p.wu)
          }
        }
        return out
      }),
    }
  }
  // only files whose content changed are rewritten (a reformat of hand-laid-out JSON isn't a change)
  const after = JSON.stringify(data, null, 2) + '\n'
  if (JSON.stringify(data) !== JSON.stringify(JSON.parse(before))) {
    writeFileSync(file, after)
    changed++
  }
}

let flagged = 0
for (const f of jsonFiles('src/data/content/wu')) flagged += JSON.parse(readFileSync(f, 'utf8')).items.filter((x) => x.review).length
// ------------------------------------------------------------------ literary and colloquial readings
// Characters Wiktionary reads more than one way, each reading shown in familiar (HSK 1–4) words: the reading drill
// asks which one a word uses (人: zen in 人民, gnin in 上海人). Wikipedia's 文白 examples are always considered.
{
  const LIT = [...'家颜樱孝学物网凤肥日人鸟生']
  const hsk = ['L1', 'L2', 'L3', 'L4'].flatMap((l) => JSON.parse(readFileSync(`src/data/lexicon/${l}.json`, 'utf8')).words.map((w) => w.id))
  const phraseChars = new Set()
  for (const f of jsonFiles('src/data/content/wu')) for (const p of JSON.parse(readFileSync(f, 'utf8')).items) for (const c of p.wu) phraseChars.add(c)
  const chars = new Set([...LIT, ...phraseChars])
  const entries = []
  for (const c of chars) {
    const own = [...new Set((wk.get(c) ?? []).map(wiktionaryToneless))]
    if (own.length < 2) continue
    const by = new Map()
    for (const w of hsk) {
      if (w.length < 2 || w.length > 3 || !w.includes(c) || [...w].filter((x) => x === c).length > 1) continue
      const rs = (wk.get(w) ?? []).filter((r) => wiktionaryToneless(r).split(' ').length === w.length)
      const at = [...w].indexOf(c)
      const spell = [...new Set(rs.map((r) => wiktionaryToneless(r).split(' ')[at]))]
      if (rs.length !== 1 || spell.length !== 1 || !own.includes(spell[0])) continue
      if (!by.has(spell[0])) by.set(spell[0], [])
      if (by.get(spell[0]).length < 4) by.get(spell[0]).push({ w, rom: rs[0] })
    }
    if (by.size >= 2) entries.push({ c, readings: [...by].map(([s, words]) => ({ s, words })) })
  }
  const out = { $comment: 'Generated by tools/fill-wu.mjs from Wiktionary (CC BY-SA 4.0): characters with several Shanghainese readings, each in HSK words. Do not edit.', chars: entries }
  const file = 'src/data/wu-readings.json'
  const text = JSON.stringify(out, null, 1) + '\n'
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    writeFileSync(file, text)
    changed++
  }
  console.log(`fill-wu: ${entries.length} characters with literary/colloquial readings in HSK words`)
}

const total = [...jsonFiles('src/data/content/wu')].reduce((n, f) => n + JSON.parse(readFileSync(f, 'utf8')).items.length, 0)
writeFileSync(
  'tools/reports/wu-review.md',
  `# Shanghainese phrases to check\n\nGenerated by tools/fill-wu.mjs. ${flagged} of ${total} phrases are flagged${haveLists ? '' : ' (the word-list checks are from the last run with tools/raw)'}.\n` +
    'The Wugniu comes from Wiktionary, word by word. To correct one, change its characters or its `pick` in `src/data/content/wu/`, or note the right reading here; an author note can be cleared once checked.\n\n' +
    '## Words Wiktionary reads more than one way\n\nOne line per word and chosen reading: is the reading right in these phrases?\n\n' +
    '| Word | Wiktionary readings | Used here | In |\n|---|---|---|---|\n' +
    [...byWord.values()].map((c) => `| ${c.w} | ${c.all.join(', ')} | **${c.chosen}** | ${[...new Set(c.phrases)].slice(0, 8).join('、')}${c.phrases.length > 8 ? ' …' : ''} |`).join('\n') +
    '\n\n## Phrases\n\n| Phrase | Wugniu | English | Why flagged |\n|---|---|---|---|\n' +
    report.join('\n') +
    '\n',
)
console.log(`fill-wu: ${changed} files changed; ${flagged}/${total} phrases flagged; word lists ${haveLists ? 'checked' : 'not here (kept)'}; ${problems.length} problems`)
for (const p of problems) console.log(`problem: ${p}`)
process.exitCode = problems.length ? 1 : 0
