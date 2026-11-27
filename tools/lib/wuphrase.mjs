// Shanghainese phrases → Wugniu from Wiktionary (tools/cache/wiktionary-wu.json), shared by tools/fill-wu.mjs and
// tools/validate.mjs. A phrase is split into the fewest Wiktionary words that cover it; each word keeps Wiktionary's
// reading (its sandhi domains and tones). Nothing is invented: a character with no Wiktionary reading is a problem.
import { readFileSync } from 'node:fs'
import { parseWiktionaryWugniu, wiktionaryToneless } from './wu.mjs'

export const WU_PUNCT = /[，。！？、；：,.!?;:"“”‘’（）()…—\s]/u
const MAXW = 6

export function loadWiktionaryCache(file = 'tools/cache/wiktionary-wu.json') {
  return new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8'))))
}

/**
 * The fewest Wiktionary words covering `text` (punctuation skipped), each with its readings whose syllable count
 * matches its characters. Returns { segs: [{ w, readings }], missing: [characters with no reading] }.
 */
export function segmentWu(text, wk) {
  const chars = [...text]
  const n = chars.length
  const usable = (w) => (wk.get(w) ?? []).filter((r) => parseWiktionaryWugniu(r).length === [...w].length)
  const best = Array.from({ length: n + 1 }, () => null)
  best[0] = []
  const missing = []
  for (let i = 0; i < n; i++) {
    if (!best[i]) continue
    if (WU_PUNCT.test(chars[i])) {
      if (!best[i + 1] || best[i + 1].length > best[i].length) best[i + 1] = best[i]
      continue
    }
    let any = false
    for (let k = Math.min(MAXW, n - i); k >= 1; k--) {
      const piece = chars.slice(i, i + k)
      if (piece.some((c) => WU_PUNCT.test(c))) continue
      const w = piece.join('')
      const rs = usable(w)
      if (!rs.length) continue
      any = true
      const cand = [...best[i], { w, readings: rs }]
      if (!best[i + k] || best[i + k].length > cand.length) best[i + k] = cand
    }
    if (!any && !best[i + 1]) {
      missing.push(chars[i])
      best[i + 1] = [...best[i], { w: chars[i], readings: [] }]
    }
  }
  return { segs: best[n] ?? [], missing }
}

/**
 * The phrase's Wugniu: each word's reading (the one `pick` names by its toneless spelling, else Wiktionary's first),
 * joined by spaces. `choices` lists words where Wiktionary has more than one spelling (literary/colloquial or
 * variants): those need a native speaker's eye.
 */
export function wuReading(text, wk, pick = {}, seg) {
  // `seg` ("几|个|人") forces word boundaries: each piece is split on its own
  const pieces = seg ? seg.split('|') : [text]
  const parts0 = pieces.map((x) => segmentWu(x, wk))
  const segs = parts0.flatMap((x) => x.segs)
  const missing = parts0.flatMap((x) => x.missing)
  const parts = []
  const choices = []
  const badPicks = []
  for (const { w, readings } of segs) {
    if (!readings.length) continue
    const spellings = [...new Set(readings.map(wiktionaryToneless))]
    let r = readings[0]
    if (pick[w]) {
      const hit = readings.find((x) => wiktionaryToneless(x) === pick[w])
      if (hit) r = hit
      else badPicks.push(`${w}: ${pick[w]} isn't one of Wiktionary's readings (${spellings.join(', ')})`)
    }
    if (spellings.length > 1) choices.push({ w, chosen: wiktionaryToneless(r), all: spellings })
    parts.push(r)
  }
  return { rom: parts.join(' '), words: segs.filter((x) => x.readings.length).map((x, i) => ({ w: x.w, r: parts[i] })), missing, choices, badPicks }
}

/** The review notes Wiktionary alone raises for a phrase (validate.mjs recomputes these in CI). */
export function wiktionaryChecks(p, r) {
  const why = []
  for (const c of r.missing) why.push({ check: 'wiktionary', text: `no Wiktionary reading for ${c}` })
  for (const c of r.choices) why.push({ check: 'wiktionary', text: `Wiktionary has ${c.all.length} readings for ${c.w} (${c.all.join(', ')}); this uses ${c.chosen}` })
  // tones Wiktionary didn't give as a word: a word item split up, or a run of 3+ single characters in a phrase
  const singles = r.words.map((x) => [...x.w].length === 1)
  if (p.kind === 'word' && r.words.length > 1) why.push({ check: 'wiktionary', text: `Wiktionary doesn't have ${p.wu} as one word: its tones and sandhi are per character` })
  else
    for (let i = 0; i < singles.length; i++) {
      let j = i
      while (j < singles.length && singles[j]) j++
      if (j - i >= 3) why.push({ check: 'wiktionary', text: `${r.words.slice(i, j).map((x) => x.w).join('')}: tones are per character (Wiktionary has no word for it)` })
      i = j
    }
  return why
}

/** Whether `rom` reads `text` with one of Wiktionary's readings for each word (for {{wu:X|rom}} in markdown). */
export function isWiktionaryReading(text, rom, wk) {
  const { segs, missing } = segmentWu(text, wk)
  if (missing.length) return false
  const go = (i, rest) => {
    if (i === segs.length) return rest.trim() === ''
    return segs[i].readings.some((r) => rest.startsWith(r) && go(i + 1, rest.slice(r.length).trimStart()))
  }
  return go(0, rom.trim())
}
