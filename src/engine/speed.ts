// Speed match: five words, five answers, one minute. Match characters to their meaning or to their pinyin. Each
// matched pair is replaced by a new one (its answer swapped into a random slot, so the newcomer isn't given away).
// A wrong pair costs three seconds. Every attempt is a graded item through the reward service.
import type { ExerciseItem, Word } from '../types/content.gen'
import { shuffle, type Rng } from '../lib/rng'
import { gloss } from './generators'

export const ROUND_SECONDS = 60
export const BOARD = 5
export const PENALTY_SECONDS = 3
export type SpeedMode = 'meaning' | 'pinyin'

/** The right-hand label of a word in this mode. */
export const answerOf = (w: Word, mode: SpeedMode) => (mode === 'pinyin' ? w.pinyin : gloss(w))

/** A queue of words whose answers are short and all different (no two words with the same meaning or pinyin). */
export function speedWords(pool: Word[], rng: Rng, mode: SpeedMode, n = 80): Word[] {
  const seen = new Set<string>()
  const out: Word[] = []
  for (const w of shuffle(rng, pool)) {
    const a = answerOf(w, mode).toLowerCase()
    // proper nouns and particles make poor pairs; long glosses don't fit a tile
    if (a.length > 22 || seen.has(a) || /^[A-Z]/.test(w.num) || ['u', 'y', 'e', 'o'].includes(w.pos?.[0] ?? '')) continue
    seen.add(a)
    out.push(w)
    if (out.length >= n) break
  }
  return out
}

export interface Board {
  left: (Word | null)[]
  right: (Word | null)[]
  /** Next word to deal. */
  next: number
}

export function deal(queue: Word[], rng: Rng): Board {
  const first = queue.slice(0, BOARD)
  return { left: [...first], right: shuffle(rng, [...first]), next: first.length }
}

/** Remove a matched pair and deal the next word into the two free slots, mixing its answer in. */
export function refill(b: Board, li: number, ri: number, queue: Word[], rng: Rng): Board {
  const left = [...b.left]
  const right = [...b.right]
  // never deal a word that's still on the board (the queue wraps in very long rounds)
  const onBoard = new Set(left.filter((x, i) => x && i !== li).map((x) => x!.id))
  let next = b.next
  let word: Word | null = null
  for (let tries = 0; tries < queue.length && !word; tries++, next++) {
    const w = queue[next % queue.length]!
    if (!onBoard.has(w.id)) word = w
  }
  left[li] = word
  right[ri] = word
  if (word) {
    const k = Math.floor(rng() * BOARD)
    ;[right[ri], right[k]] = [right[k]!, right[ri]!]
  }
  return { left, right, next }
}

/** The graded item behind one attempted pair: the characters against the answers on the board. */
export function pairItem(w: Word, board: Board, mode: SpeedMode): ExerciseItem {
  const choices = [...new Set(board.right.filter((x): x is Word => !!x).map((x) => answerOf(x, mode)))]
  return {
    id: `speed:${mode}:${w.id}`, type: 'choice', level: w.level as ExerciseItem['level'], tags: mode === 'pinyin' ? ['vocab', 'pinyin'] : ['vocab'],
    vocab: [w.id], target: { lex: w.id }, source: 'generated',
    prompt: { zh: w.hanzi, instruction: mode === 'pinyin' ? 'Match the pinyin' : 'Match the meaning' },
    choices, answerIndex: choices.indexOf(answerOf(w, mode)),
  }
}

/** Points for a match: 10, plus 2 for each pair already in the current run (capped). */
export const matchPoints = (run: number) => 10 + 2 * Math.min(run, 10)
