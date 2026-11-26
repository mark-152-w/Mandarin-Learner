// Levels from XP, and ranks from the imperial examination ladder (科举).

export interface Rank {
  minLevel: number
  zh: string
  py: string
  en: string
}

export const RANKS: Rank[] = [
  { minLevel: 1, zh: '童生', py: 'tóng shēng', en: 'Candidate' },
  { minLevel: 4, zh: '秀才', py: 'xiù cai', en: 'Licentiate' },
  { minLevel: 8, zh: '举人', py: 'jǔ rén', en: 'Provincial graduate' },
  { minLevel: 13, zh: '贡士', py: 'gòng shì', en: 'Tribute scholar' },
  { minLevel: 19, zh: '进士', py: 'jìn shì', en: 'Palace graduate' },
  { minLevel: 27, zh: '探花', py: 'tàn huā', en: 'Third in the palace exam' },
  { minLevel: 36, zh: '榜眼', py: 'bǎng yǎn', en: 'Second in the palace exam' },
  { minLevel: 46, zh: '状元', py: 'zhuàng yuan', en: 'First in the palace exam' },
]

/** The top rank: reaching it plays the carp-to-dragon animation. */
export const TOP_RANK = RANKS[RANKS.length - 1]!

/** Cumulative XP needed to reach `level` (level 1 = 0 XP). */
export const xpForLevel = (level: number) => (level <= 1 ? 0 : Math.round(150 * (level - 1) ** 1.8))

export function rankFor(level: number): Rank {
  let r = RANKS[0]!
  for (const x of RANKS) if (level >= x.minLevel) r = x
  return r
}

export interface LevelInfo {
  level: number
  rank: Rank
  nextRank?: Rank
  /** XP earned inside the current level, and needed for the next. */
  into: number
  needed: number
  progress: number
}

export function levelInfo(xp: number): LevelInfo {
  let level = 1
  while (xpForLevel(level + 1) <= xp) level++
  const lo = xpForLevel(level)
  const hi = xpForLevel(level + 1)
  const rank = rankFor(level)
  return {
    level,
    rank,
    nextRank: RANKS.find((r) => r.minLevel > level),
    into: xp - lo,
    needed: hi - lo,
    progress: (xp - lo) / (hi - lo),
  }
}
