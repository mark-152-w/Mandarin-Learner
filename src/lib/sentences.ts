// Tatoeba example sentences by level (src/data/sentences/L*.json, built by tools/sentences.mjs), loaded lazily.
import type { Sentence } from '../types/content.gen'
import { HSK_LEVELS, type HskLevel } from './lexicon'
import { withRetry } from './retry'

const loaders = import.meta.glob<{ default: { sentences: Sentence[] } }>('../data/sentences/L[1-7].json')
const cache = new Map<string, Promise<Sentence[]>>()

export function loadSentences(lv: HskLevel): Promise<Sentence[]> {
  let p = cache.get(lv)
  if (!p) {
    const loader = loaders[`../data/sentences/${lv}.json`]
    if (!loader) return Promise.reject(new Error(`unknown level ${lv}`))
    p = withRetry(loader).then((m) => m.default.sentences)
    cache.set(lv, p)
    p.catch(() => cache.delete(lv))
  }
  return p
}

export async function sentencesUpTo(lv: HskLevel): Promise<Sentence[]> {
  return (await Promise.all(HSK_LEVELS.slice(0, HSK_LEVELS.indexOf(lv) + 1).map(loadSentences))).flat()
}

/** Example sentences containing a word, shortest first. */
export function examplesFor(wordId: string, sentences: Sentence[], n = 5): Sentence[] {
  return sentences.filter((s) => s.w.some((x) => x[2] === wordId)).sort((a, b) => a.zh.length - b.zh.length).slice(0, n)
}
