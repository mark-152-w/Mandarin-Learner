// Achievements, some hidden. Feature-gated ones stay invisible until that feature ships.
// Titles are Chinese (zh + py, checked by tools/validate.mjs) with an English gloss; a Shanghainese title has `wu`
// instead of `py` (its romanisation comes from the Wu data, not from here).

import { UNITS } from '../lib/content'

export type Stats = Record<string, number>

/** Units per level, for the "complete HSK n" achievements (Unit 0 counts towards HSK 1). */
const COURSE_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] as const
const UNIT_COUNT = Object.fromEntries(COURSE_LEVELS.map((l) => [l, UNITS.filter((u) => u.level === l).length])) as Record<(typeof COURSE_LEVELS)[number], number>

export interface AchievementDef {
  id: string
  zh: string
  py?: string
  /** The title is Shanghainese: shown without pinyin. */
  wu?: boolean
  en: string
  desc: string
  xp: number
  hidden?: boolean
  feature?: string
  /** [current, target] for progress display. */
  progress: (s: Stats) => [number, number]
}

const v = (s: Stats, k: string) => s[k] ?? 0
const count = (key: string, target: number) => (s: Stats) => [Math.min(v(s, key), target), target] as [number, number]
const def = (
  id: string, zh: string, py: string, en: string, desc: string, key: string, target: number,
  extra: Partial<Pick<AchievementDef, 'hidden' | 'feature' | 'xp' | 'wu'>> = {},
): AchievementDef => ({ id, zh, py: py || undefined, en, desc, xp: extra.xp ?? (target >= 100 ? 100 : 50), progress: count(key, target), ...extra })

export const ACHIEVEMENTS: AchievementDef[] = [
  def('first-step', '第一步', 'dì yī bù', 'First step', 'Answer your first item correctly.', 'correct', 1, { xp: 20 }),
  def('correct-100', '一百', 'yī bǎi', 'A hundred', '100 correct answers.', 'correct', 100),
  def('correct-1000', '一千', 'yī qiān', 'A thousand', '1,000 correct answers.', 'correct', 1000),
  def('correct-5000', '五千', 'wǔ qiān', 'Five thousand', '5,000 correct answers.', 'correct', 5000, { xp: 250 }),
  def('correct-20000', '锲而不舍', 'qiè ér bù shě', 'Chipping away', '20,000 correct answers.', 'correct', 20000, { xp: 500 }),
  def('combo-10', '势如破竹', 'shì rú pò zhú', 'Splitting bamboo', '10 correct in a row.', 'bestCombo', 10, { xp: 30 }),
  def('combo-25', '百发百中', 'bǎi fā bǎi zhòng', 'Never missing', '25 correct in a row.', 'bestCombo', 25),
  def('combo-50', '百步穿杨', 'bǎi bù chuān yáng', 'Sharpshooter', '50 correct in a row.', 'bestCombo', 50),
  def('combo-100', '一气呵成', 'yī qì hē chéng', 'In one breath', '100 correct in a row.', 'bestCombo', 100, { hidden: true, xp: 250 }),
  def('session-1', '开始', 'kāi shǐ', 'Off we go', 'Finish your first session.', 'sessions', 1, { xp: 20 }),
  def('sessions-10', '习惯', 'xí guàn', 'A habit', 'Finish 10 sessions.', 'sessions', 10),
  def('sessions-100', '老手', 'lǎo shǒu', 'Old hand', 'Finish 100 sessions.', 'sessions', 100, { xp: 250 }),
  def('perfect-1', '完美', 'wán měi', 'Flawless', 'Finish a session of 8+ items without a mistake.', 'perfectSessions', 1),
  def('perfect-10', '精益求精', 'jīng yì qiú jīng', 'Perfectionist', 'Finish 10 flawless sessions.', 'perfectSessions', 10, { xp: 150 }),
  def('streak-3', '三天', 'sān tiān', 'Three in a row', 'A 3-day streak.', 'longestStreak', 3, { xp: 30 }),
  def('streak-7', '一周', 'yī zhōu', 'One week', 'A 7-day streak.', 'longestStreak', 7),
  def('streak-30', '满月', 'mǎn yuè', 'Full moon', 'A 30-day streak.', 'longestStreak', 30, { xp: 200 }),
  def('streak-100', '百日', 'bǎi rì', 'A hundred days', 'A 100-day streak.', 'longestStreak', 100, { xp: 500 }),
  def('streak-365', '一年', 'yī nián', 'A whole year', 'A 365-day streak.', 'longestStreak', 365, { xp: 1000 }),
  def('freeze-used', '雪中送炭', 'xuě zhōng sòng tàn', 'Charcoal in the snow', 'A streak freeze saved your streak.', 'freezesUsed', 1, { hidden: true }),
  def('rank-xiucai', '秀才', 'xiù cai', 'Licentiate', 'Reach the rank of 秀才 (level 4).', 'level', 4),
  def('rank-juren', '举人', 'jǔ rén', 'Provincial graduate', 'Reach the rank of 举人 (level 8).', 'level', 8, { xp: 150 }),
  def('rank-jinshi', '进士', 'jìn shì', 'Palace graduate', 'Reach the rank of 进士 (level 19).', 'level', 19, { xp: 300 }),
  def('rank-zhuangyuan', '鲤鱼跳龙门', 'lǐ yú tiào lóng mén', 'The carp leaps the gate', 'Reach the rank of 状元 (level 46).', 'level', 46, { xp: 1000 }),
  def('xp-10000', '一万', 'yī wàn', 'Ten thousand', 'Earn 10,000 XP.', 'xp', 10000, { xp: 150 }),
  def('golden-1', '金鱼', 'jīn yú', 'Goldfish', 'Answer a golden question.', 'golden', 1, { xp: 30 }),
  def('golden-25', '淘金', 'táo jīn', 'Panning for gold', 'Answer 25 golden questions.', 'golden', 25),
  def('golden-x5', '锦上添花', 'jǐn shàng tiān huā', 'Flowers on brocade', 'Answer a golden question during a ×5 combo.', 'goldenAtX5', 1, { hidden: true, xp: 150 }),
  def('chest-10', '寻宝', 'xún bǎo', 'Treasure hunter', 'Open 10 red envelopes or boxes.', 'chests', 10),
  def('chest-epic', '美玉', 'měi yù', 'Fine jade', 'Open a jade box.', 'chest_epic', 1),
  def('chest-legendary', '金玉满堂', 'jīn yù mǎn táng', 'A hall full of gold and jade', 'Open a gold box.', 'chest_legendary', 1, { hidden: true, xp: 150 }),
  def('skins-3', '品味', 'pǐn wèi', 'Taste', 'Own 3 themes.', 'skins', 3),
  def('happy-hour', '良辰', 'liáng chén', 'A fine hour', 'Finish a session during a happy hour.', 'happyHourSessions', 1),
  def('night-owl', '夜猫子', 'yè māo zi', 'Night owl', 'Finish a session between 23:00 and 04:00.', 'nightSessions', 1, { hidden: true }),
  def('zi-shi', '子时', 'zǐ shí', 'The hour of the rat', 'Answer correctly between 23:00 and 01:00.', 'ziShi', 1, { hidden: true }),
  def('early-bird', '闻鸡起舞', 'wén jī qǐ wǔ', 'Up with the rooster', 'Finish a session between 05:00 and 07:00.', 'earlySessions', 1, { hidden: true }),
  def('weekend', '周末', 'zhōu mò', 'No days off', 'Practise on both days of a weekend.', 'weekendWarrior', 1),
  def('comeback', '东山再起', 'dōng shān zài qǐ', 'Second wind', 'Get 5 right in a row straight after 3 mistakes.', 'comebacks', 1, { hidden: true }),
  def('speed', '闪电', 'shǎn diàn', 'Lightning', '20 correct answers in under 3 seconds each.', 'fastCorrect', 20),
  def('typed-500', '打字', 'dǎ zì', 'Typist', 'Type 500 correct answers.', 'typedCorrect', 500, { xp: 150 }),
  def('minutes-600', '功夫', 'gōng fu', 'Time and effort', 'Practise for 10 hours in total.', 'minutes', 600, { xp: 250 }),
  def('exported', '有备无患', 'yǒu bèi wú huàn', 'Better safe than sorry', 'Export a backup of your progress.', 'exported', 1, { hidden: true, xp: 20 }),
  def('typo-forgiven', '笔误', 'bǐ wù', 'Slip of the pen', 'Have a typo forgiven.', 'typos', 1, { hidden: true, xp: 10 }),
  // tones
  def('tones-500', '声调', 'shēng diào', 'Tones', 'Get 500 tones right.', 'toneCorrect', 500),
  {
    id: 'four-tones', zh: '四声', py: 'sì shēng', en: 'All four tones', desc: 'Hear each of the four tones correctly 100 times.', xp: 200,
    progress: (s) => {
      const c = [1, 2, 3, 4].map((t) => Math.min(v(s, `tone_${t}`), 100))
      return [c.reduce((a, b) => a + b, 0), 400]
    },
  },
  def('tone-round', '字正腔圆', 'zì zhèng qiāng yuán', 'Perfect diction', 'Get 20 or more tones right in one session without a miss.', 'perfectToneRound', 1, { xp: 150 }),
  {
    id: 'sandhi', zh: '变调', py: 'biàn diào', en: 'Tone sandhi', desc: 'Get the tone changes of 一 and 不 right 25 times each.', xp: 150,
    progress: (s) => [Math.min(v(s, 'sandhiYi'), 25) + Math.min(v(s, 'sandhiBu'), 25), 50],
  },
  // characters
  def('chars-100', '提笔', 'tí bǐ', 'Pen in hand', 'Write 100 different characters from memory.', 'charsWritten', 100, { feature: 'write' }),
  def('chars-500', '妙笔生花', 'miào bǐ shēng huā', 'A brush that blooms', 'Write 500 different characters from memory.', 'charsWritten', 500, { feature: 'write', xp: 300 }),
  def('chars-1000', '入木三分', 'rù mù sān fēn', 'Three fen into the wood', 'Write 1,000 different characters from memory.', 'charsWritten', 1000, { feature: 'write', xp: 600 }),
  def('chars-3000', '学富五车', 'xué fù wǔ chē', 'Five carts of learning', 'Write 3,000 different characters from memory.', 'charsWritten', 3000, { feature: 'write', xp: 1500 }),
  def('measure-25', '量词', 'liàng cí', 'Measure words', 'Get 25 different measure words right.', 'measureWords', 25, { feature: 'trainers', xp: 150 }),
  // vocabulary and reading
  def('words-100', '一百个词', '', 'First hundred words', 'Know 100 words in your deck.', 'knownWords', 100, { feature: 'vocab' }),
  def('words-1000', '一千个词', '', 'A thousand words', 'Know 1,000 words.', 'knownWords', 1000, { feature: 'vocab', xp: 300 }),
  def('words-5000', '五千个词', '', 'Five thousand words', 'Know 5,000 words.', 'knownWords', 5000, { feature: 'vocab', xp: 1000 }),
  def('reviews-1000', '温故知新', 'wēn gù zhī xīn', 'Review the old, learn the new', 'Do 1,000 reviews.', 'reviews', 1000, { feature: 'vocab', xp: 200 }),
  def('story-1', '读书', 'dú shū', 'Reader', 'Read your first story or sentence set.', 'stories', 1, { feature: 'reader' }),
  def('stories-10', '书虫', 'shū chóng', 'Bookworm', 'Read 10 stories or sentence sets.', 'stories', 10, { feature: 'reader', xp: 150 }),
  def('stories-40', '博览群书', 'bó lǎn qún shū', 'Widely read', 'Read 40 stories or sentence sets.', 'stories', 40, { feature: 'reader', xp: 400 }),
  def('dictation-10', '顺风耳', 'shùn fēng ěr', 'Keen ear', '10 perfect dictations.', 'dictationPerfect', 10, { feature: 'listening' }),
  def('unit-1', '第一课', 'dì yī kè', 'First lesson', 'Complete a course unit.', 'units', 1, { feature: 'course' }),
  def('hsk-1', '入门', 'rù mén', 'Through the door', 'Complete every HSK 1 unit.', 'unitsL1', UNIT_COUNT.L1, { feature: 'course', xp: 300 }),
  def('hsk-2', '进步', 'jìn bù', 'Progress', 'Complete every HSK 2 unit.', 'unitsL2', UNIT_COUNT.L2, { feature: 'course', xp: 500 }),
  def('hsk-3', '登堂入室', 'dēng táng rù shì', 'Into the inner hall', 'Complete every HSK 3 unit.', 'unitsL3', UNIT_COUNT.L3, { feature: 'course', xp: 800 }),
  def('hsk-4', '更上一层楼', 'gèng shàng yī céng lóu', 'One storey higher', 'Complete every HSK 4 unit.', 'unitsL4', UNIT_COUNT.L4, { feature: 'course', xp: 1000 }),
  def('hsk-5', '渐入佳境', 'jiàn rù jiā jìng', 'Getting better and better', 'Complete every HSK 5 unit.', 'unitsL5', UNIT_COUNT.L5, { feature: 'course', xp: 1200 }),
  def('hsk-6', '融会贯通', 'róng huì guàn tōng', 'It all clicks', 'Complete every HSK 6 unit.', 'unitsL6', UNIT_COUNT.L6, { feature: 'course', xp: 1500 }),
  def('hsk-7-9', '炉火纯青', 'lú huǒ chún qīng', 'Mastery', 'Complete every HSK 7–9 unit.', 'unitsL7', UNIT_COUNT.L7, { feature: 'course', xp: 2000 }),
  def('idiom-1', '成语', 'chéng yǔ', 'First idiom', 'Get your first 成语 right.', 'idiomsCorrect', 1, { feature: 'idioms', xp: 30 }),
  def('idioms-50', '出口成章', 'chū kǒu chéng zhāng', 'A way with words', 'Get 50 idiom meanings right.', 'idiomsCorrect', 50, { feature: 'idioms', xp: 150 }),
  // practice
  def('trainer-1', '练习', 'liàn xí', 'Warm-up', 'Finish a trainer session.', 'trainerSessions', 1, { feature: 'trainers' }),
  def('trainer-50', '勤学苦练', 'qín xué kǔ liàn', 'Hard worker', 'Finish 50 trainer sessions.', 'trainerSessions', 50, { feature: 'trainers', xp: 300 }),
  def('trainers-all', '多面手', 'duō miàn shǒu', 'All-rounder', 'Try all four trainers.', 'trainersTried', 4, { feature: 'trainers', xp: 150 }),
  def('boss-1', '首胜', 'shǒu shèng', 'First victory', 'Defeat a unit boss.', 'bosses', 1, { feature: 'bosses' }),
  def('boss-10', '英雄', 'yīng xióng', 'Hero', 'Defeat 10 bosses.', 'bosses', 10, { feature: 'bosses', xp: 200 }),
  def('crossword-10', '猜谜', 'cāi mí', 'Puzzle solver', 'Solve 10 component puzzles.', 'crosswords', 10, { feature: 'crossword', xp: 150 }),
  def('arcade-500', '眼疾手快', 'yǎn jí shǒu kuài', 'Quick eye, quick hand', 'Score 500 in the character arcade.', 'arcadeBest', 500, { feature: 'arcade', xp: 100 }),
  def('speed-25', '快马加鞭', 'kuài mǎ jiā biān', 'Whip the fast horse', 'Match 25 pairs in one speed round.', 'speedBest', 25, { feature: 'speed', xp: 100 }),
  def('set-complete', '收藏家', 'shōu cáng jiā', 'Collector', 'Complete a card set.', 'cardSets', 1, { feature: 'cards', xp: 200 }),
  def('garden-25', '园丁', 'yuán dīng', 'Gardener', 'Reach 25 feature levels in your garden.', 'gardenLevels', 25, { feature: 'garden', xp: 300 }),
  // Shanghainese
  def('wu-first', '侬好', '', 'Hello!', 'Answer your first Shanghainese question.', 'wuCorrect', 1, { feature: 'wu', wu: true, xp: 30 }),
  def('wu-unit', '开口', 'kāi kǒu', 'First words of Shanghainese', 'Pass your first Shanghainese unit.', 'unitsS1', 1, { feature: 'wu', xp: 100 }),
  def('wu-100', '上海话', 'shàng hǎi huà', 'Shanghainese', 'Answer 100 Shanghainese questions correctly.', 'wuCorrect', 100, { feature: 'wu', xp: 200 }),
  def('wu-dialogue', '闲话', 'xián huà', 'First conversation', 'Finish a Shanghainese dialogue.', 'wuDialogues', 1, { feature: 'wu-dialogues', xp: 100 }),
]

export const isUnlocked = (a: AchievementDef, s: Stats) => {
  const [cur, target] = a.progress(s)
  return cur >= target
}

export function visibleAchievements(features: Set<string>): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !a.feature || features.has(a.feature))
}

/** Achievements whose condition holds now but that aren't recorded as unlocked yet. */
export function newlyUnlocked(s: Stats, unlocked: Set<string>, features: Set<string>): AchievementDef[] {
  return visibleAchievements(features).filter((a) => !unlocked.has(a.id) && isUnlocked(a, s))
}
