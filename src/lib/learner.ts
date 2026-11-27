// The learner's level: the placement result if there is one (Phase 4), else HSK 1.
import { getKV } from '../db/db'
import type { HskLevel } from './lexicon'

export interface Placement {
  level: HskLevel
  ts: number
}

export const getPlacement = () => getKV<Placement | null>('placement', null)

const LEVELS: HskLevel[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']

/** The placement level, or the level of the furthest course unit passed if that's higher; HSK 1 to start. */
export async function learnerLevel(): Promise<HskLevel> {
  const [placed, course] = await Promise.all([getPlacement(), getKV<{ units: Record<string, number> }>('course', { units: {} })])
  // a unit id starts with its level: l2-05 → L2
  let reached = 0
  for (const id of Object.keys(course.units ?? {})) {
    const lv = LEVELS.indexOf(id.slice(0, 2).toUpperCase() as HskLevel)
    if (lv > reached) reached = lv
  }
  return LEVELS[Math.max(reached, LEVELS.indexOf(placed?.level ?? 'L1'))]!
}
