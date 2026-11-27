// The learner's level: the placement result if there is one (Phase 4), else HSK 1.
import { getKV } from '../db/db'
import type { HskLevel } from './lexicon'

export interface Placement {
  level: HskLevel
  ts: number
}

export const getPlacement = () => getKV<Placement | null>('placement', null)

export async function learnerLevel(): Promise<HskLevel> {
  return (await getPlacement())?.level ?? 'L1'
}
