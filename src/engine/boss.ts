// Boss battles: one gate (关) per course unit, guarded by a boss. The boss has HP; every right answer hits it, a run
// of three or more hits twice as hard, and every mistake costs one of your three hearts. The questions are the unit's
// checkpoint drills plus "revenge" items for words you've recently got wrong anywhere in the app.
import type { ExerciseItem, Unit, Word } from '../types/content.gen'
import type { Attempt } from '../db/db'
import type { HanChar } from '../lib/lexicon'
import type { Rng } from '../lib/rng'
import { enZhItem, meaningItem } from './generators'

export const HEARTS = 3
export const CRIT_COMBO = 3
/** Recent mistakes count for this long. */
export const ERROR_WINDOW_MS = 14 * 86400000
const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'S1', 'S2', 'S3']

export interface BossState {
  hp: number
  maxHp: number
  hearts: number
}

export interface Hit {
  state: BossState
  damage: number
  crit: boolean
  outcome: 'won' | 'lost' | null
}

/** A unit's boss: its portrait id and HP (tougher bosses guard later gates). */
export function bossOf(u: Unit, index: number): { art: string; hp: number } {
  const lv = LEVELS.indexOf(u.level) % 7
  return { art: u.boss ?? `boss-${String(index + 1).padStart(2, '0')}`, hp: 8 + 2 * Math.max(0, lv) + Math.min(u.number, 4) }
}

export const startBoss = (hp: number): BossState => ({ hp, maxHp: hp, hearts: HEARTS })

/** Apply one answer. `combo` is the run of right answers including this one. */
export function bossHit(s: BossState, correct: boolean, combo: number): Hit {
  if (!correct) {
    const hearts = s.hearts - 1
    return { state: { ...s, hearts }, damage: 0, crit: false, outcome: hearts <= 0 ? 'lost' : null }
  }
  const crit = combo >= CRIT_COMBO
  const damage = crit ? 2 : 1
  const hp = Math.max(0, s.hp - damage)
  return { state: { ...s, hp }, damage, crit, outcome: hp === 0 ? 'won' : null }
}

/** Distinct words missed recently, newest first. */
export function recentErrorWords(attempts: Attempt[], now: number, max = 6): string[] {
  const out: string[] = []
  for (const a of [...attempts].sort((x, y) => y.ts - x.ts)) {
    if (a.correct || !a.lex || a.ts < now - ERROR_WINDOW_MS || out.includes(a.lex)) continue
    out.push(a.lex)
    if (out.length >= max) break
  }
  return out
}

/** The battle's items: the unit's drills with revenge items mixed in (two unit items, then one revenge), enough to win. */
export function bossItems(unitItems: ExerciseItem[], errors: string[], words: Map<string, Word>, chars: Map<string, HanChar>, rng: Rng, hp: number): ExerciseItem[] {
  const pool = [...words.values()]
  const revenge = errors
    .flatMap((id) => {
      const w = words.get(id)
      if (!w) return []
      const it = enZhItem(w, pool, chars, rng) ?? meaningItem(w, pool, rng)
      return it ? [{ ...it, id: `boss:${it.id}`, prompt: { ...it.prompt, instruction: `Revenge: ${it.prompt.instruction ?? ''}`.trim() } }] : []
    })
  const byId = new Map<string, ExerciseItem>()
  const rest = [...unitItems]
  while (revenge.length || rest.length) {
    for (const it of rest.splice(0, 2)) byId.set(it.id, it)
    const r = revenge.shift()
    if (r) byId.set(r.id, r)
  }
  return [...byId.values()].slice(0, hp + HEARTS + 6)
}

export interface BossRecord {
  wins: number
  firstWin?: number
  /** Most hearts left in a win. */
  bestHearts?: number
}
export type BossRecords = Record<string, BossRecord>
