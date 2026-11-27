// The tone trainer's items, all from the data: single syllables spoken through an HSK one-character word, the 20
// two-syllable tone pairs from HSK words, sandhi in context, and the learner's weakest tones.
import type { ExerciseItem, Word } from '../types/content.gen'
import { numToMark, toMarked } from '../lib/pinyin'
import { pick, shuffle, type Rng } from '../lib/rng'
import { allowedTones, expectedSyllables } from './pinyinGrade'
import { syllablesOf, toneItem } from './generators'

/** The 20 pairs: every combination of the four tones, plus each tone before a neutral one. */
export const TONE_PAIRS: [number, number][] = [
  ...[1, 2, 3, 4].flatMap((a) => [1, 2, 3, 4].map((b) => [a, b] as [number, number])),
  [1, 5], [2, 5], [3, 5], [4, 5],
]

/** A single syllable, heard: the TTS speaks a one-character HSK word with that reading. */
export function syllableItem(num: string, char: string, audio: boolean): ExerciseItem {
  const s = num.replace(/[1-5]$/, '')
  const t = Number(num.slice(-1)) as 1 | 2 | 3 | 4 | 5
  return {
    id: `tone:syl:${num}`, type: 'tone', level: 'L1', tags: ['tones'], vocab: [char], source: 'generated',
    prompt: audio ? { audio: char, instruction: 'Which tone do you hear?' } : { zh: char, instruction: 'Which tone does this character have?' },
    syllables: [{ s, t, hz: char }],
    reason: `**${char}** ${numToMark(num)}`,
  }
}

export function singleSyllableItems(examples: Record<string, string>, rng: Rng, count: number, audio: boolean, tones?: number[]): ExerciseItem[] {
  const keys = Object.keys(examples).filter((k) => /[1-4]$/.test(k) && (!tones || tones.includes(Number(k.slice(-1)))))
  // spread the tones evenly: pick a tone first, then a syllable with it
  const byTone = new Map<number, string[]>()
  for (const k of keys) byTone.set(Number(k.slice(-1)), [...(byTone.get(Number(k.slice(-1))) ?? []), k])
  const out: ExerciseItem[] = []
  const used = new Set<string>()
  for (let i = 0; out.length < count && i < count * 10; i++) {
    const tone = pick(rng, [...byTone.keys()])
    const k = pick(rng, byTone.get(tone)!)
    if (used.has(k)) continue
    used.add(k)
    out.push(syllableItem(k, examples[k]!, audio))
  }
  return out
}

const pairOf = (w: Word) => {
  const syl = w.num.split(' ')
  return syl.length === 2 && w.hanzi.length === 2 && w.num === w.num.toLowerCase() ? syl.map((s) => Number(s.slice(-1))) : null
}

/** HSK two-syllable words for each tone pair, easiest bands first. */
export function wordsByPair(words: Word[]): Map<string, Word[]> {
  const m = new Map<string, Word[]>()
  for (const w of words) {
    const p = pairOf(w)
    if (!p) continue
    m.set(p.join('-'), [...(m.get(p.join('-')) ?? []), w])
  }
  return m
}

export function pairItems(words: Word[], rng: Rng, count: number, audio: boolean, only?: string[]): ExerciseItem[] {
  const by = wordsByPair(words)
  const pairs = shuffle(rng, TONE_PAIRS.map((p) => p.join('-')).filter((p) => by.has(p) && (!only || only.includes(p))))
  const out: ExerciseItem[] = []
  for (let i = 0; out.length < count && i < count * 4; i++) {
    const p = pairs[i % pairs.length]!
    const w = pick(rng, by.get(p)!.slice(0, 12))
    const it = toneItem(w, { audioOnly: audio })
    if (it && !out.some((x) => x.id === it.id)) out.push({ ...it, tags: ['tones', 'tones.pairs'] })
  }
  return out
}

/** The spoken form of a reading by the sandhi rules (dictionary tones in, surface tones out), as pinyin. */
export function surfacePinyin(w: Word): string | null {
  const syl = expectedSyllables(w.num)
  const allowed = allowedTones(syl, [...w.hanzi])
  let changed = false
  const out = syl.map((x, i) => {
    const alt = [...allowed[i]!].find((t) => t !== x.t && t !== 0)
    if (alt) changed = true
    return numToMark(`${x.s}${alt ?? x.t}`)
  })
  return changed ? out.join(' ') : null
}

const SANDHI_WHY = (w: Word) =>
  w.hanzi.includes('不')
    ? '**不** bù is said **bú** before a fourth tone.'
    : w.hanzi.includes('一')
      ? '**一** yī is said **yí** before a fourth tone and **yì** before the other tones (but yī when counting or at the end).'
      : 'A **third tone before another third tone** is said as a second tone.'

/**
 * Sandhi in context: how is this word said? Right answer: the surface tones; wrong ones: the dictionary tones (the
 * classic slip) and a near miss. Tagged by rule so the 一/不 achievements can count them.
 */
export function sandhiItems(words: Word[], rng: Rng, count: number): ExerciseItem[] {
  const cands = words.filter((w) => w.num === w.num.toLowerCase() && surfacePinyin(w))
  const out: ExerciseItem[] = []
  for (const w of shuffle(rng, cands)) {
    if (out.length >= count) break
    const said = surfacePinyin(w)!
    const written = toMarked(w.num)
    // a near miss: the changed syllable with yet another tone
    const syl = said.split(' ')
    const near = syl
      .map((s, i) => (s !== written.split(' ')[i] ? numToMark(`${expectedSyllables(s)[0]!.s}${[4, 1, 3, 2][(expectedSyllables(s)[0]!.t ?? 1) - 1]}`) : s))
      .join(' ')
    const choices = shuffle(rng, [...new Set([said, written, near])])
    const rule = w.hanzi.includes('不') ? 'sandhi.bu' : w.hanzi.includes('一') ? 'sandhi.yi' : 'sandhi.33'
    out.push({
      id: `tone:sandhi:${w.id}`, type: 'choice-reason', level: w.level as ExerciseItem['level'], tags: ['tones', rule], vocab: [w.id], target: { lex: w.id }, source: 'generated',
      prompt: { zh: w.hanzi, audio: w.hanzi, en: w.gloss, instruction: 'How is it said?' },
      choices, answerIndex: choices.indexOf(said),
      accept: [said],
      distractors: choices.filter((c) => c !== said).map((c) => ({ zh: c, error: 'pinyin.sandhi', why: c === written ? 'That is how dictionaries write it, but not how it is said.' : undefined })),
      reason: `${SANDHI_WHY(w)} Written **${written}**, said **${said}**.`,
    })
  }
  return out
}

/** The tones the learner mishears most, from the stats' confusion counts (tconf_<expected>_<given>). */
export function weakTones(stats: Record<string, number>): number[] {
  const miss = new Map<number, number>()
  for (const [k, v] of Object.entries(stats)) {
    const m = /^tconf_(\d)_(\d)$/.exec(k)
    if (m) miss.set(Number(m[1]), (miss.get(Number(m[1])) ?? 0) + v)
  }
  return [...miss].sort((a, b) => b[1] - a[1]).map(([t]) => t).filter((t) => t >= 1 && t <= 4).slice(0, 2)
}

/** Pairs containing one of these tones, for the weak-spot drill. */
export const pairsWithTones = (tones: number[]) => TONE_PAIRS.filter(([a, b]) => tones.includes(a) || tones.includes(b)).map((p) => p.join('-'))

export { syllablesOf }
