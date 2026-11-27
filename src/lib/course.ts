// Course progress: lessons done, units passed (checkpoint ≥ PASS_MARK), in kv 'course'.
import type { Unit } from '../types/content.gen'
import { getKV, setKV } from '../db/db'
import { bumpStatsExternal } from '../rewards/service'

export const PASS_MARK = 0.8

export interface CourseProgress {
  lessons: Record<string, number>
  units: Record<string, number>
}

export const getProgress = () => getKV<CourseProgress>('course', { lessons: {}, units: {} })

export async function markLesson(id: string, now: number) {
  const p = await getProgress()
  if (!p.lessons[id]) p.lessons[id] = now
  await setKV('course', p)
}

/** A passed checkpoint completes the unit (once): counts for the unit achievements. */
export async function markUnit(u: Unit, now: number): Promise<boolean> {
  const p = await getProgress()
  if (p.units[u.id]) return false
  p.units[u.id] = now
  for (const l of u.lessons) p.lessons[l.id] ??= now
  await setKV('course', p)
  await bumpStatsExternal({ units: 1, [`units${u.level}`]: 1 })
  return true
}

const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']

/** A unit below the placed level that the learner hasn't started: its checkpoint can test them out of it. */
export const canTestOut = (u: Unit, p: CourseProgress, placed?: string) =>
  !!placed && !p.units[u.id] && LEVELS.indexOf(u.level) >= 0 && LEVELS.indexOf(u.level) < LEVELS.indexOf(placed) && !u.lessons.some((l) => p.lessons[l.id])

/**
 * The next unit to work on: the first not yet passed, in course order, skipping units below the placed level that
 * haven't been started (Unit 0 included: someone placed at HSK 3 knows the sounds).
 */
export function nextUnit(units: Unit[], p: CourseProgress, placed?: string): Unit | undefined {
  return units.find((u) => !p.units[u.id] && !canTestOut(u, p, placed)) ?? units.find((u) => !p.units[u.id])
}

/** The next lesson of a unit not done yet (or the checkpoint, as null, when all are done). */
export function nextLesson(u: Unit, p: CourseProgress) {
  return u.lessons.find((l) => !p.lessons[l.id]) ?? null
}
