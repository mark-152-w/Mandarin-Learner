// Everything a unit's drills need, loaded once per lesson.
import type { Unit, Word } from '../types/content.gen'
import { mandarinVoices } from '../audio/tts'
import { HSK_LEVELS, loadChars, loadRadicals, SYLLABLE_EXAMPLES, wordsUpTo, type HskLevel } from './lexicon'
import { loadHandwritten } from './content'
import { sentencesUpTo } from './sentences'
import { mulberry32 } from './rng'
import type { DrillContext } from '../engine/drills'
import { loadRecordings, loadWuPhrases } from './wu'
import { withRetry } from './retry'

export async function drillContext(unit: Unit, lessonWords: string[] = [], seed = Date.now(), lessonWu: string[] = []): Promise<DrillContext> {
  const lv = (HSK_LEVELS.includes(unit.level as HskLevel) ? unit.level : 'L2') as HskLevel
  const [words, chars, radicals, sentences, handwritten] = await Promise.all([wordsUpTo(lv), loadChars(), loadRadicals(), sentencesUpTo(lv), loadHandwritten()])
  const map = new Map<string, Word>(words.map((w) => [w.id, w]))
  const isWu = unit.level.startsWith('S')
  const [wu, wuReadings, recordings] = isWu ? await Promise.all([loadWuPhrases(), withRetry(() => import('../data/wu-readings.json')).then((m) => m.default.chars), loadRecordings()]) : [undefined, undefined, undefined]
  return {
    rng: mulberry32(seed),
    words: map,
    chars,
    radicals,
    sentences,
    examples: SYLLABLE_EXAMPLES,
    audio: mandarinVoices().length > 0,
    handwritten,
    lessonWords: lessonWords.flatMap((id) => (map.get(id) ? [map.get(id)!] : [])),
    wu,
    lessonWu,
    wuReadings,
    recorded: recordings ? new Set(Object.keys(recordings)) : undefined,
  }
}
