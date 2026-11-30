// Typed, lazy access to the generated word data (src/data/lexicon/L*.json, built by tools/ingest.mjs), the search
// index, the syllable inventory and the character data (public/data/chars.json, a separate LGPL data file).
import type { Word } from '../types/content.gen'
import syllablesJson from '../data/syllables.json'
import { withRetry } from './retry'

export type Level = Word['level']
export const HSK_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] as const
export type HskLevel = (typeof HSK_LEVELS)[number]
/** "L7" is HSK bands 7–9. */
export const levelLabel = (lv: string) => (lv === 'L7' ? 'HSK 7–9' : lv.startsWith('L') ? `HSK ${lv.slice(1)}` : `Shanghainese ${lv.slice(1)}`)

/** Toneless pinyin syllables (from CC-CEDICT) and a speakable one-character word per syllable+tone ("ma3" → "马"). */
export const SYLLABLES = new Set(syllablesJson.syllables)
export const SYLLABLE_EXAMPLES = syllablesJson.examples as Record<string, string>

const loaders = import.meta.glob<{ default: { words: Word[] } }>('../data/lexicon/L[1-7].json')
const cache = new Map<string, Promise<Word[]>>()

/** One band's words. A failed load (offline, chunk not cached yet) is retried next time, not remembered. */
export function loadLevel(lv: HskLevel): Promise<Word[]> {
  let p = cache.get(lv)
  if (!p) {
    const loader = loaders[`../data/lexicon/${lv}.json`]
    if (!loader) return Promise.reject(new Error(`unknown level ${lv}`))
    p = withRetry(loader).then((m) => m.default.words)
    cache.set(lv, p)
    p.catch(() => cache.delete(lv))
  }
  return p
}

/** Words of every band up to and including `lv`. */
export async function wordsUpTo(lv: HskLevel): Promise<Word[]> {
  const i = HSK_LEVELS.indexOf(lv)
  return (await Promise.all(HSK_LEVELS.slice(0, i + 1).map(loadLevel))).flat()
}

/** Search rows: [id, numeric pinyin, gloss, level, frequency]. */
export type IndexRow = [string, string, string, string, number]
let indexP: Promise<IndexRow[]> | null = null
export function loadIndex(): Promise<IndexRow[]> {
  indexP ??= withRetry(() => import('../data/lexicon/index.json')).then((m) => m.default as IndexRow[])
  indexP.catch(() => (indexP = null))
  return indexP
}

export interface HanChar {
  c: string
  level: string
  pinyin: string[]
  def: string
  decomp: string
  radical: string
  etym?: { type: string; hint?: string; semantic?: string; phonetic?: string }
  strokes: number
  wu?: { r: string; note?: string }[]
  inWords: string[]
}
export interface Radical {
  r: string
  def: string
  pinyin: string[]
  count: number
  examples: string[]
}
let fileP: Promise<{ chars: HanChar[]; radicals: Radical[] }> | null = null
const charFile = () => {
  fileP ??= withRetry(() => fetch(`${import.meta.env.BASE_URL}data/chars.json`).then((r) => {
    if (!r.ok) throw new Error(`Failed to fetch chars.json: ${r.status}`)
    return r.json() as Promise<{ chars: HanChar[]; radicals: Radical[] }>
  }))
  fileP.catch(() => (fileP = null))
  return fileP
}
let charsP: Promise<Map<string, HanChar>> | null = null
/** Character data, fetched as a separate file (Make Me a Hanzi is LGPL: it stays replaceable). */
export function loadChars(): Promise<Map<string, HanChar>> {
  charsP ??= charFile().then((d) => new Map(d.chars.map((c) => [c.c, c])))
  charsP.catch(() => (charsP = null))
  return charsP
}
/** The radicals HSK characters use most, with their meanings. */
export const loadRadicals = (): Promise<Radical[]> => charFile().then((d) => d.radicals)

/** Where a character's stroke data lives (HSK 1–4 precached in core/, the rest cached on first use). */
export const strokeUrl = (c: string, level: string) =>
  `${import.meta.env.BASE_URL}strokes/${['L1', 'L2', 'L3', 'L4'].includes(level) ? 'core' : 'ext'}/${c}.json`

/** The idiom trainer's words (src/data/lexicon/idioms.json): the dictionary's idioms in full, and the other words of four
 *  or more characters as bare ids (enough to keep a wrong option from spelling a real word). */
export async function loadIdiomWords(): Promise<(Pick<Word, 'id' | 'hanzi' | 'pinyin' | 'level'> & { meanings: readonly string[] })[]> {
  const { idioms, long } = (await withRetry(() => import('../data/lexicon/idioms.json'))).default as { idioms: [string, string, string, string[]][]; long: string[] }
  const full = idioms.map(([id, pinyin, level, meanings]) => ({ id, hanzi: id, pinyin, level: level as Word['level'], meanings }))
  const have = new Set(idioms.map((r) => r[0]))
  return [...full, ...long.filter((id) => !have.has(id)).map((id) => ({ id, hanzi: id, pinyin: '', level: 'L7' as Word['level'], meanings: [] }))]
}
