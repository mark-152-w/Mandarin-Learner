// Measure words (量词), from CC-CEDICT's classifier notes on each noun. 个 is never offered as a wrong answer: it's
// acceptable with many nouns in speech even where a dictionary lists another.
import type { ExerciseItem, Word } from '../types/content.gen'
import { shuffle, type Rng } from '../lib/rng'

/** Measure words common enough to offer as options. */
export const COMMON_MW = ['本', '张', '条', '只', '件', '辆', '杯', '双', '支', '把', '位', '家', '台', '块', '节', '部', '座', '棵', '头', '封', '首', '篇', '份', '场', '间', '套', '口', '片', '层', '门', '道', '颗', '朵', '匹', '架', '所', '幅', '面', '枝', '根']

/** Nouns with a measure word the learner can be asked about (one of the common ones). */
export const measurable = (w: Word) => (w.classifiers ?? []).some((c) => COMMON_MW.includes(c) || c === '个')

export function measureItem(w: Word, rng: Rng, mwWords?: Map<string, Word>): ExerciseItem | null {
  const own = w.classifiers ?? []
  const answer = own.find((c) => COMMON_MW.includes(c)) ?? (own.includes('个') ? '个' : undefined)
  if (!answer) return null
  const wrong = shuffle(rng, COMMON_MW.filter((c) => !own.includes(c))).slice(0, 3)
  const gloss = (c: string) => (mwWords?.get(c) ? ` (${mwWords.get(c)!.pinyin})` : '')
  return {
    id: `gen:mw:${w.id}`, type: 'measure-word', level: w.level as ExerciseItem['level'], tags: ['mw'], vocab: [w.id], target: { lex: w.id }, source: 'generated',
    prompt: { zh: `一___${w.hanzi}`, py: `yī ___ ${w.pinyin}`, en: `one ${w.gloss.replace(/^(a|an|the) /, '')}`, instruction: 'Which measure word?' },
    accept: [answer, ...own.filter((c) => c !== answer)],
    distractors: wrong.map((c) => ({ zh: c, error: 'grammar.measure-word', why: `${w.hanzi} takes **${answer}**${gloss(answer)}${own.length > 1 ? ` (also ${own.filter((x) => x !== answer).join(', ')})` : ''}.` })),
    reason: `**一${answer}${w.hanzi}**: ${w.hanzi} takes ${answer}${gloss(answer)}.`,
  }
}

export function measureItems(words: Word[], rng: Rng, count: number, mwWords?: Map<string, Word>): ExerciseItem[] {
  const out: ExerciseItem[] = []
  for (const w of shuffle(rng, words.filter(measurable))) {
    if (out.length >= count) break
    const it = measureItem(w, rng, mwWords)
    if (it) out.push(it)
  }
  return out
}
