// The 园林 garden: a Suzhou-style garden with one feature per part of your learning. Each grows through five levels
// as that part grows, so the garden is a picture of what you've done (and of what you haven't tried yet).
export interface Feature {
  id: string
  zh: string
  py: string
  en: string
  /** The skill area it stands for. */
  area: string
  /** Stats key and the value needed for levels 1–5. */
  metric: string
  label: string
  levels: [number, number, number, number, number]
  to: string
}

export const FEATURES_GARDEN: Feature[] = [
  { id: 'pavilion', zh: '亭子', py: 'tíng zi', en: 'Pavilion', area: 'the course', metric: 'units', label: 'course units passed', levels: [1, 5, 12, 20, 31], to: '/course' },
  { id: 'rockery', zh: '假山', py: 'jiǎ shān', en: 'Rockery', area: 'characters', metric: 'charsWritten', label: 'characters written from memory', levels: [1, 25, 100, 300, 1000], to: '/trainer/chars' },
  { id: 'pond', zh: '池塘', py: 'chí táng', en: 'Pond', area: 'vocabulary', metric: 'knownWords', label: 'words known', levels: [10, 100, 300, 800, 2000], to: '/review' },
  { id: 'koi', zh: '锦鲤', py: 'jǐn lǐ', en: 'Koi', area: 'tones', metric: 'toneCorrect', label: 'tones heard right', levels: [10, 100, 400, 1000, 3000], to: '/trainer/tones' },
  { id: 'bamboo', zh: '竹子', py: 'zhú zi', en: 'Bamboo', area: 'grammar', metric: 'trainerSessions', label: 'trainer sessions', levels: [1, 5, 15, 40, 100], to: '/trainers' },
  { id: 'plum', zh: '梅花', py: 'méi huā', en: 'Plum blossom', area: 'reading', metric: 'stories', label: 'stories and sentence sets read', levels: [1, 5, 12, 25, 40], to: '/reader' },
  { id: 'moongate', zh: '月门', py: 'yuè mén', en: 'Moon gate', area: 'Shanghainese', metric: 'wuCorrect', label: 'Shanghainese answers', levels: [1, 25, 100, 300, 800], to: '/course' },
  { id: 'bridge', zh: '小桥', py: 'xiǎo qiáo', en: 'Zigzag bridge', area: 'reviews', metric: 'reviews', label: 'reviews', levels: [10, 100, 400, 1000, 3000], to: '/review' },
  { id: 'lanterns', zh: '灯笼', py: 'dēng lóng', en: 'Lanterns', area: 'your streak', metric: 'longestStreak', label: 'longest streak (days)', levels: [1, 3, 7, 30, 100], to: '/' },
  { id: 'boat', zh: '石船', py: 'shí chuán', en: 'Stone boat', area: 'games and bosses', metric: 'bosses', label: 'guardians defeated', levels: [1, 3, 8, 15, 25], to: '/games' },
]

export const MAX_LEVEL = 5

export interface FeatureState {
  feature: Feature
  value: number
  level: number
  /** Value needed for the next level, if any. */
  next?: number
}

export const levelFor = (f: Feature, value: number) => f.levels.filter((t) => value >= t).length

export function gardenState(metrics: Record<string, number>): FeatureState[] {
  return FEATURES_GARDEN.map((f) => {
    const value = metrics[f.metric] ?? 0
    const level = levelFor(f, value)
    return { feature: f, value, level, next: f.levels[level] }
  })
}

/** The garden's name by the sum of feature levels (0–50). */
export const GARDEN_RANKS: { min: number; zh: string; py: string; en: string }[] = [
  { min: 0, zh: '空地', py: 'kòng dì', en: 'An empty plot' },
  { min: 5, zh: '小院', py: 'xiǎo yuàn', en: 'A little courtyard' },
  { min: 15, zh: '花园', py: 'huā yuán', en: 'A garden' },
  { min: 25, zh: '园林', py: 'yuán lín', en: 'A classical garden' },
  { min: 40, zh: '名园', py: 'míng yuán', en: 'A famous garden' },
]
export const gardenRank = (total: number) => [...GARDEN_RANKS].reverse().find((r) => total >= r.min)!
