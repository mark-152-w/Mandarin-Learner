// The character arcade: a meaning appears and four words in characters race against a draining clock; pick the one
// that means it, among homophones and look-alikes (the same distractors as the deck's English → characters cards).
// Waves of eight, each faster; three lives. Points for speed and for runs.
import type { ExerciseItem, Word } from '../types/content.gen'
import type { HanChar } from '../lib/lexicon'
import { shuffle, type Rng } from '../lib/rng'
import { enZhItem } from './generators'

export const WAVE = 8
export const LIVES = 3
/** Seconds per target in wave 1; each wave takes one off, down to the floor. */
export const START_SECONDS = 8
export const MIN_SECONDS = 3

export const secondsFor = (wave: number) => Math.max(MIN_SECONDS, START_SECONDS - (wave - 1))

/** Targets for one wave: words with at least three good wrong options. */
export function waveItems(pool: Word[], chars: Map<string, HanChar>, rng: Rng, used: Set<string>, n = WAVE): ExerciseItem[] {
  const out: ExerciseItem[] = []
  for (const w of shuffle(rng, pool)) {
    if (out.length >= n) break
    if (used.has(w.id) || /^[A-Z]/.test(w.num)) continue
    const it = enZhItem(w, pool, chars, rng)
    if (!it || (it.distractors?.length ?? 0) < 3) continue
    used.add(w.id)
    out.push({ ...it, id: `arcade:${w.id}`, prompt: { ...it.prompt, instruction: 'Quick: which one?' } })
  }
  return out
}

/** Points for a hit: 10, a speed bonus of up to 10 for the time left, and 5 per hit in the current run (capped). */
export function hitPoints(fractionLeft: number, run: number): number {
  return 10 + Math.round(10 * Math.max(0, Math.min(1, fractionLeft))) + 5 * Math.min(run, 8)
}
