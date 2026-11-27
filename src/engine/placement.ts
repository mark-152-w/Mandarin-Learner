// Adaptive placement: one staircase per skill. Right → one level up, wrong → one level down. A skill's level is the
// highest level the learner answered correctly at least as often as not. The result is the median skill level.
import type { ExerciseItem, Sentence, Word } from '../types/content.gen'
import { pick, shuffle, type Rng } from '../lib/rng'
import type { HanChar } from '../lib/lexicon'
import { enZhItem, meaningItem } from './generators'
import { particleClozeItems } from './sentenceGen'

export type Skill = 'vocab' | 'chars' | 'reading' | 'grammar'
export const SKILLS: Skill[] = ['vocab', 'chars', 'reading', 'grammar']
export const PL_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] as const
export type PlLevel = (typeof PL_LEVELS)[number]
/** Six steps from HSK 2 reach HSK 7–9. */
export const ITEMS_PER_SKILL = 6
const START = 1

export interface SkillState {
  level: number
  history: { level: number; correct: boolean }[]
}
export type PlacementState = Record<Skill, SkillState>

export function initPlacement(): PlacementState {
  return Object.fromEntries(SKILLS.map((s) => [s, { level: START, history: [] }])) as unknown as PlacementState
}

/** Round-robin over skills that still need items; null when the test is over. */
export function nextSkill(st: PlacementState): Skill | null {
  const open = SKILLS.filter((s) => st[s].history.length < ITEMS_PER_SKILL)
  if (!open.length) return null
  return open.reduce((a, b) => (st[b].history.length < st[a].history.length ? b : a))
}

export function recordAnswer(st: PlacementState, skill: Skill, correct: boolean): PlacementState {
  const s = st[skill]
  const level = Math.max(0, Math.min(PL_LEVELS.length - 1, s.level + (correct ? 1 : -1)))
  return { ...st, [skill]: { level, history: [...s.history, { level: s.level, correct }] } }
}

export function skillLevel(s: SkillState): number {
  let best = 0
  for (let l = 0; l < PL_LEVELS.length; l++) {
    const at = s.history.filter((h) => h.level === l)
    const right = at.filter((h) => h.correct).length
    if (right >= 1 && right >= at.length - right) best = l
  }
  return best
}

export interface PlacementResult {
  level: PlLevel
  skills: Record<Skill, PlLevel>
}

export function placementResult(st: PlacementState): PlacementResult {
  const levels = SKILLS.map((s) => skillLevel(st[s]))
  // the median, rounded down: placing a little low is cheaper than placing too high
  const sorted = [...levels].sort((a, b) => a - b)
  const median = sorted[Math.floor((sorted.length - 1) / 2)]!
  return { level: PL_LEVELS[median]!, skills: Object.fromEntries(SKILLS.map((s, i) => [s, PL_LEVELS[levels[i]!]!])) as Record<Skill, PlLevel> }
}

// ------------------------------------------------------------------ item bank
export interface PlacementBank {
  words: Record<PlLevel, Word[]>
  sentences: Record<PlLevel, Sentence[]>
  chars: Map<string, HanChar>
  handwritten: ExerciseItem[]
}

export function placementItem(skill: Skill, level: PlLevel, bank: PlacementBank, rng: Rng, used: Set<string>): ExerciseItem | null {
  const pool = bank.words[level]
  const all = Object.values(bank.words).flat()
  if (skill === 'vocab') {
    for (let i = 0; i < 30; i++) {
      const it = meaningItem(pick(rng, pool), pool, rng)
      if (it && !used.has(it.id)) return { ...it, prompt: { ...it.prompt, py: undefined } }
    }
  }
  if (skill === 'chars') {
    for (let i = 0; i < 30; i++) {
      const it = enZhItem(pick(rng, pool), all, bank.chars, rng)
      if (it && !used.has(it.id)) return it
    }
  }
  if (skill === 'reading') {
    const ss = bank.sentences[level].filter((s) => s.w.length >= 3)
    for (let i = 0; i < 30; i++) {
      const s = pick(rng, ss)
      const id = `pl:read:${s.id}`
      if (used.has(id)) continue
      const others = shuffle(rng, ss.filter((x) => x.id !== s.id && Math.abs(x.w.length - s.w.length) <= 2))
        .map((x) => x.en[0]!)
        .filter((e, j, a) => e !== s.en[0] && a.indexOf(e) === j)
        .slice(0, 3)
      if (others.length < 3) continue
      const choices = shuffle(rng, [s.en[0]!, ...others])
      return { id, type: 'choice', level, tags: ['reading'], source: 'generated', prompt: { zh: s.zh, instruction: 'What does this mean?' }, choices, answerIndex: choices.indexOf(s.en[0]!) }
    }
  }
  if (skill === 'grammar') {
    // hand-written grammar items at this level first, then the nearest; generated particle gaps beyond them
    const order = [level, ...PL_LEVELS.filter((l) => l !== level).sort((a, b) => Math.abs(PL_LEVELS.indexOf(a) - PL_LEVELS.indexOf(level)) - Math.abs(PL_LEVELS.indexOf(b) - PL_LEVELS.indexOf(level)))]
    const hw = bank.handwritten.filter((h) => !h.pretest && (h.type === 'choice-reason' || h.type === 'cloze' || h.type === 'choice') && h.tags.some((t) => t.startsWith('g.')))
    const atLevel = hw.filter((h) => h.level === level && !used.has(h.id))
    if (atLevel.length) return pick(rng, atLevel)
    for (const s of shuffle(rng, bank.sentences[level]).slice(0, 200)) {
      const c = particleClozeItems(s, rng).filter((x) => !used.has(x.id))
      if (c.length) return { ...pick(rng, c), level }
    }
    for (const l of order) {
      const c = hw.filter((h) => h.level === l && !used.has(h.id))
      if (c.length) return pick(rng, c)
    }
  }
  return null
}
