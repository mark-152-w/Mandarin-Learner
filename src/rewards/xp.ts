// XP and combos. Rewards track genuine learning: harder items and weaker recall pay more,
// items known cold pay little, and the same item repeated within REPEAT_WINDOW_MS pays nothing.
import type { ExerciseItem } from '../types/content.gen'

export type ItemType = ExerciseItem['type']
export type Level = ExerciseItem['level']

export const REPEAT_WINDOW_MS = 10 * 60 * 1000

export const BASE_XP: Record<ItemType, number> = {
  choice: 4,
  'listen-choose': 4,
  'hanzi-pick': 4,
  tone: 4,
  'measure-word': 5,
  match: 6,
  'find-error': 6,
  'choice-reason': 6,
  'self-graded': 6,
  cloze: 7,
  pinyin: 8,
  wugniu: 8,
  tiles: 10,
  write: 10,
  dictation: 10,
}

export const LEVEL_FACTOR: Record<Level, number> = {
  L1: 0.8, L2: 1, L3: 1.15, L4: 1.3, L5: 1.5, L6: 1.75, L7: 2,
  // Shanghainese is taught relative to Mandarin, so it starts above HSK 1
  S1: 1, S2: 1.25, S3: 1.5,
}

/** Combo = consecutive correct answers including this one. */
export function comboMultiplier(combo: number): 1 | 2 | 3 | 5 {
  if (combo >= 20) return 5
  if (combo >= 10) return 3
  if (combo >= 5) return 2
  return 1
}

/** Answers until the next multiplier step (0 at ×5). */
export function comboToNext(combo: number): number {
  for (const step of [5, 10, 20]) if (combo < step) return step - combo
  return 0
}

export interface XpInput {
  type: ItemType
  level: Level
  correct: boolean
  /** FSRS retrievability before this review (SRS items); null for non-SRS items. */
  recall?: number | null
  /** Learner's mastery (0..1) of the item's main grammar tag, for non-SRS items. */
  mastery?: number
  combo: number
  golden: boolean
  happyHour: boolean
  /** Active chest boost multiplier (1 = none). */
  boost: number
  /** Same item already rewarded within REPEAT_WINDOW_MS. */
  repeat: boolean
}

export interface XpResult {
  xp: number
  multiplier: number
  freshness: number
}

export function answerXp(i: XpInput): XpResult {
  const multiplier = comboMultiplier(i.combo) * (i.golden ? 5 : 1) * (i.happyHour ? 2 : 1) * i.boost
  if (!i.correct || i.repeat) return { xp: 0, multiplier, freshness: 0 }
  // How much this answer says about learning: low recall / low mastery = real work.
  const freshness =
    i.recall !== null && i.recall !== undefined ? 0.15 + 0.85 * (1 - i.recall) : 0.3 + 0.7 * (1 - (i.mastery ?? 0))
  const raw = BASE_XP[i.type] * LEVEL_FACTOR[i.level] * freshness
  return { xp: Math.max(1, Math.round(raw * multiplier)), multiplier, freshness }
}
