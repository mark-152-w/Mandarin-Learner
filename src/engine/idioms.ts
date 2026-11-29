// Idiom practice: what does a 成语 mean, and which character completes it? The pool is the hand-written idioms
// (content/idioms, with stories) plus the dictionary idioms the HSK word list marks "(idiom)". Meanings and readings
// come from the data; nothing here invents Chinese. Every item carries the 'chengyu' tag, which feeds the
// `idiomsCorrect` stat (rewards/service.ts) behind the idiom achievements.
import type { ExerciseItem, Word } from '../types/content.gen'
import type { Idiom } from '../lib/content'
import { isHan, stripTones } from '../lib/pinyin'
import { shuffle, weighted, type Rng } from '../lib/rng'
import { lookAlike } from './generators'
import type { HanChar } from '../lib/lexicon'

type Level = Word['level']
type Distractor = NonNullable<ExerciseItem['distractors']>[number]
const LEVELS: Level[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']

/** One idiom in the practice pool. */
export interface PoolIdiom {
  id: string
  kind: Idiom['kind']
  level: Level
  zh: string
  py: string
  meaning: string
  literal?: string
  source?: string
  story?: string
  /** Hand-written (has a story) or taken from the word list. */
  hand: boolean
  /** The word-list entry this is, for the learner model. */
  vocab?: string
}

export interface IdiomBank {
  items: PoolIdiom[]
  /** Every word-list headword: a filled idiom that is also one of these would be a valid answer. */
  known: Set<string>
  /** The positions (0–3) each character takes in the four-character idioms of the pool. */
  atPos: Map<string, Set<number>>
  /** Toneless syllables each character is read as in the pool. */
  syllables: Map<string, Set<string>>
}

const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'or', 'and', 'in', 'on', 'for', 'sth', 'sb', 'be', 'is', 'as', 'with', 'one', "one's", 'etc', 'used', 'oneself', 'it'])
const contentWords = (s: string) => s.toLowerCase().split(/[^a-z']+/).filter((w) => w.length > 2 && !STOP.has(w))

/** Characters that may stand for each other in known variants (再接再厉/再接再砺, 揠苗/拔苗助长): never offered as the wrong one. */
const INTERCHANGEABLE: [string, string][] = [['厉', '砺'], ['揠', '拔'], ['做', '作'], ['像', '象'], ['峰', '峯'], ['周', '週']]
const sameChar = (a: string, b: string) => a === b || INTERCHANGEABLE.some(([x, y]) => (a === x && b === y) || (a === y && b === x))

/** The dictionary meaning of an "(idiom)" entry, without the tags: the first figurative sense, else the first. */
export function idiomMeaning(meanings: readonly string[]): string | null {
  const clean = (m: string) =>
    m
      .replace(/\((?:idiom|fig\.|lit\.)\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s;,]+|[\s;,]+$/g, '')
  const idiomAt = meanings.findIndex((m) => m.includes('(idiom)'))
  if (idiomAt < 0) return null
  // a literal sense ("lit. thousand ways…") is no answer to "what does it mean", and a very long one is a poor choice
  const options = meanings
    .map((m, i) => ({ m: clean(m), literal: m.startsWith('(lit.)') || clean(m).startsWith('lit.'), i }))
    .filter((x) => x.m.length > 2 && x.m.length <= 70 && !isHan(x.m) && !x.m.startsWith('lit.'))
  const pickOne = options.find((x) => x.i === idiomAt && !x.literal) ?? options.find((x) => !x.literal) ?? options[0]
  return pickOne && !/[㐀-鿿]/u.test(pickOne.m) ? pickOne.m : null
}

/** The pool: hand-written idioms first, then every word-list idiom the hand-written ones don't already cover. */
/** What the bank needs of a word: src/data/lexicon/idioms.json gives it for the idioms and the words of 4+ characters. */
export type BankWord = Pick<Word, 'id' | 'hanzi' | 'pinyin' | 'level'> & { meanings: readonly string[] }

export function makeBank(hand: readonly Idiom[], words: readonly BankWord[]): IdiomBank {
  const ids = new Set(words.map((w) => w.id))
  const items: PoolIdiom[] = hand.map((h) => ({
    id: h.id, kind: h.kind, level: h.level, zh: h.zh, py: h.py, meaning: h.meaning, literal: h.literal, source: h.source, story: h.story, hand: true,
    vocab: ids.has(h.zh) ? h.zh : undefined,
  }))
  const have = new Set(hand.map((h) => h.zh))
  for (const w of words) {
    if (have.has(w.hanzi) || w.id !== w.hanzi) continue
    const meaning = idiomMeaning(w.meanings)
    if (!meaning) continue
    items.push({ id: w.id, kind: 'chengyu', level: w.level, zh: w.hanzi, py: w.pinyin, meaning, hand: false, vocab: w.id })
  }
  const atPos = new Map<string, Set<number>>()
  const syllables = new Map<string, Set<string>>()
  for (const it of items) {
    const cs = [...it.zh]
    const ss = it.py.split(/\s+/)
    if (cs.length !== 4 || !cs.every(isHan) || ss.length !== 4) continue
    cs.forEach((c, i) => {
      if (!atPos.has(c)) atPos.set(c, new Set())
      atPos.get(c)!.add(i)
      if (!syllables.has(c)) syllables.set(c, new Set())
      syllables.get(c)!.add(stripTones(ss[i]!).toLowerCase())
    })
  }
  return { items, known: new Set(words.map((w) => w.hanzi)), atPos, syllables }
}

const gloss = (it: PoolIdiom) => it.meaning
/** First sentence of a story, as the one-line pointer shown after an answer. */
const firstSentence = (story: string) => /^.*?[.!?](?=\s|$)/s.exec(story)?.[0] ?? story

const base = (it: PoolIdiom, kind: string): ExerciseItem => ({
  id: `idm:${kind}:${it.id}`,
  type: 'choice',
  level: it.level,
  tags: ['chengyu'],
  ...(it.vocab ? { vocab: [it.vocab] } : {}),
  source: 'generated',
  prompt: {},
})

/** What is said after an answer: the word-for-word sense and where to read the story. */
function reasonFor(it: PoolIdiom): string {
  const head = `{{zh:${it.zh}|${it.py}}}`
  if (!it.hand) return `${head}: *${gloss(it)}*`
  const pointer = it.story ? firstSentence(it.story) : ''
  return [
    `${head}${it.literal ? `, literally *${it.literal}*` : ''}${it.source ? `, from ${it.source}` : ''}.`,
    pointer && pointer.length <= 190 ? pointer : '',
    'The full story is on the Idioms page.',
  ].filter(Boolean).join(' ')
}

/** See the idiom: choose its meaning. The wrong meanings are those of other idioms, in the same style and kind first. */
export function meaningItem(it: PoolIdiom, bank: IdiomBank, rng: Rng): ExerciseItem | null {
  const own = new Set(contentWords(it.meaning))
  const seen = new Set([it.meaning.toLowerCase()])
  const tiers = [
    (x: PoolIdiom) => x.hand === it.hand && x.kind === it.kind,
    (x: PoolIdiom) => x.hand === it.hand,
    (x: PoolIdiom) => x.kind === it.kind,
    () => true,
  ]
  const wrong: string[] = []
  for (const tier of tiers) {
    for (const x of shuffle(rng, bank.items.filter((y) => y.id !== it.id && tier(y)))) {
      if (wrong.length >= 3) break
      const m = x.meaning
      if (seen.has(m.toLowerCase()) || contentWords(m).some((w) => own.has(w))) continue
      seen.add(m.toLowerCase())
      wrong.push(m)
    }
  }
  if (wrong.length < 3) return null
  const choices = shuffle(rng, [it.meaning, ...wrong])
  return {
    ...base(it, 'mean'),
    prompt: { zh: it.zh, py: it.py, instruction: 'What does it mean?' },
    choices,
    answerIndex: choices.indexOf(it.meaning),
    reason: reasonFor(it),
  }
}

/** Can one character of this idiom be blanked? Four hanzi, four syllables. */
export const canFill = (it: PoolIdiom) => [...it.zh].length === 4 && [...it.zh].every(isHan) && it.py.split(/\s+/).length === 4

/**
 * Complete the idiom: one character is blanked, four to choose from. A wrong character never occurs at that position in
 * any idiom of the pool, never turns the idiom into another word-list word, and is never a known variant of the right
 * one. Homophones come first, then look-alikes (when the character data is given), then other characters of the pool.
 */
export function fillItem(it: PoolIdiom, bank: IdiomBank, rng: Rng, chars?: Map<string, HanChar>): ExerciseItem | null {
  if (!canFill(it)) return null
  const cs = [...it.zh]
  const syl = it.py.split(/\s+/)
  const at = Math.floor(rng() * 4)
  const answer = cs[at]!
  const fits = (c: string) => {
    if (sameChar(c, answer) || bank.atPos.get(c)?.has(at)) return false
    const filled = cs.map((x, i) => (i === at ? c : x)).join('')
    return !bank.known.has(filled) && !bank.items.some((x) => x.zh === filled)
  }
  const pool = [...bank.atPos.keys()].sort()
  const mine = stripTones(syl[at]!).toLowerCase()
  const out: Distractor[] = []
  const used = new Set<string>([answer])
  const add = (c: string, error: string, why: string) => {
    if (out.length >= 3 || used.has(c) || !fits(c)) return
    used.add(c)
    out.push({ zh: c, error, why })
  }
  const note = (c: string) => `**${c}** doesn't fit here: the idiom is **${it.zh}**.`
  for (const c of shuffle(rng, pool.filter((c) => bank.syllables.get(c)?.has(mine)))) add(c, 'hanzi.homophone', `${note(c)} It sounds the same as **${answer}**, but is a different character.`)
  const me = chars?.get(answer)
  if (chars) for (const c of shuffle(rng, pool.filter((c) => lookAlike(me, chars.get(c))))) add(c, 'hanzi.look-alike', `${note(c)} It looks like **${answer}**, but is a different character.`)
  for (const c of shuffle(rng, pool)) add(c, 'vocab.wrong-word', note(c))
  if (out.length < 3) return null
  const pyParts = syl.map((s, i) => (i === at ? '___' : s))
  return {
    ...base(it, 'fill'),
    type: 'hanzi-pick',
    prompt: { zh: cs.map((c, i) => (i === at ? '___' : c)).join(''), py: pyParts.join(' '), en: it.meaning, instruction: 'Which character completes the idiom?' },
    accept: [answer],
    distractors: out,
    reason: reasonFor(it),
  }
}

/** A learner's level makes an idiom likelier when it is at or just above it. */
const levelWeight = (lv: Level, learner: Level) => 1 / (1 + Math.max(0, LEVELS.indexOf(lv) - LEVELS.indexOf(learner)))

/** Pick `n` distinct idioms, without replacement, by weight. */
function pickWeighted<T>(rng: Rng, xs: readonly T[], weight: (x: T) => number, n: number): T[] {
  const left = [...xs]
  const out: T[] = []
  while (out.length < n && left.length) {
    const i = weighted(rng, left.map(weight))
    out.push(left.splice(i, 1)[0]!)
  }
  return out
}

/**
 * A practice session: mostly the hand-written idioms (their stories are on the page), the rest from the word list,
 * each as a meaning question or, for four-character idioms, sometimes a completion question. Word-list idioms
 * lean towards the learner's level.
 */
export function idiomSession(bank: IdiomBank, rng: Rng, learner: Level = 'L1', n = 10, chars?: Map<string, HanChar>): ExerciseItem[] {
  const hand = bank.items.filter((x) => x.hand)
  const dict = bank.items.filter((x) => !x.hand)
  const nHand = hand.length ? Math.min(hand.length, Math.round(n * 0.6)) : 0
  const picks = [
    ...pickWeighted(rng, hand, (x) => levelWeight(x.level, learner), nHand),
    ...pickWeighted(rng, dict, (x) => levelWeight(x.level, learner), n - nHand),
  ]
  const items: ExerciseItem[] = []
  for (const it of shuffle(rng, picks)) {
    const item = (canFill(it) && rng() < 0.4 ? fillItem(it, bank, rng, chars) : null) ?? meaningItem(it, bank, rng)
    if (item) items.push(item)
  }
  return items
}
