// Grammar items generated from real (Tatoeba) sentences. Only gaps whose answer is unambiguous in standard writing.
import type { ExerciseItem, Sentence, Word } from '../types/content.gen'
import { isHan } from '../lib/pinyin'
import { shuffle, type Rng } from '../lib/rng'

const DE_WHY: Record<string, string> = {
  的: '**的** links a describing word or phrase to a **noun**: 我的书, 漂亮的衣服.',
  地: '**地** turns a word into an adverb before a **verb**: 慢慢地走, 认真地学习.',
  得: '**得** comes after a **verb or adjective** and introduces how or how much: 说得很好, 跑得快.',
}

/** The pinyin syllables of each span. */
export function spanPinyin(s: Sentence): string[] {
  const syl = s.py.split(' ')
  let k = 0
  return s.w.map(([a, b]) => {
    const n = Array.from(s.zh.slice(a, b)).filter(isHan).length
    const p = syl.slice(k, k + n).join(' ')
    k += n
    return p
  })
}

/** The sentence's pinyin with span i blanked (prompt.py of a cloze item). */
export function gapPinyin(s: Sentence, i: number, py = spanPinyin(s)): string {
  return [...py.slice(0, i), '___', ...py.slice(i + 1)].filter(Boolean).join(' ')
}

/**
 * 的/地/得 gaps. Tatoeba writers sometimes put 的 where the standard is 地, so a 的 gap is only made when a noun or
 * pronoun follows it; 地 and 得 gaps always are (writing them is a deliberate choice).
 */
export function particleClozeItems(s: Sentence, rng: Rng, words?: Map<string, Word>): ExerciseItem[] {
  const py = spanPinyin(s)
  const out: ExerciseItem[] = []
  s.w.forEach(([a, b, id], i) => {
    if (!(id === '的' || id === '地' || id === '得') || py[i] !== 'de') return
    if (id === '的') {
      const next = s.w[i + 1]
      const pos = next && words?.get(next[2])?.pos?.[0]
      if (!next || next[0] !== b || !pos || !/^[nr]/.test(pos)) return
    }
    const choices = shuffle(rng, ['的', '地', '得'])
    out.push({
      id: `gen:de:${s.id}:${i}`, type: 'cloze', level: s.lv as ExerciseItem['level'], tags: ['g.de'], source: 'generated',
      prompt: { zh: `${s.zh.slice(0, a)}___${s.zh.slice(b)}`, py: gapPinyin(s, i, py), en: s.en[0], instruction: '的, 地 or 得?' },
      accept: [id],
      distractors: choices.filter((c) => c !== id).map((c) => ({ zh: c, error: 'grammar.particle', why: DE_WHY[id] })),
      reason: DE_WHY[id],
    })
  })
  return out
}

/** A sentence with one word missing, chosen among words of the same kind (for the reader and cloze cards). */
export function wordClozeItem(s: Sentence, w: Word, pool: Word[], rng: Rng): ExerciseItem | null {
  const at = s.w.findIndex((x) => x[2] === w.id)
  const span = s.w[at]
  if (!span) return null
  const pos = w.pos?.[0]
  const others = shuffle(rng, pool.filter((x) => x.id !== w.id && x.pos?.[0] === pos && x.level <= w.level && [...x.hanzi].length === [...w.hanzi].length && !s.zh.includes(x.hanzi))).slice(0, 3)
  if (others.length < 3) return null
  return {
    id: `gen:cloze:${s.id}:${w.id}`, type: 'cloze', level: s.lv as ExerciseItem['level'], tags: ['vocab'], vocab: [w.id], target: { lex: w.id }, source: 'generated',
    prompt: { zh: `${s.zh.slice(0, span[0])}___${s.zh.slice(span[1])}`, py: gapPinyin(s, at), en: s.en[0], instruction: 'Fill the gap' },
    accept: [w.hanzi],
    distractors: others.map((x) => ({ zh: x.hanzi, error: 'vocab.wrong-word', why: `**${x.hanzi}** ${x.pinyin} is *${x.gloss}*.` })),
    reason: `**${w.hanzi}** ${w.pinyin}: *${w.gloss}*`,
  }
}
