// Everything a unit's drills need, loaded once per lesson.
import type { Unit, Word } from '../types/content.gen'
import { mandarinVoices } from '../audio/tts'
import { HSK_LEVELS, loadChars, loadRadicals, SYLLABLE_EXAMPLES, wordsUpTo, type HskLevel } from './lexicon'
import { loadHandwritten } from './content'
import { sentencesUpTo } from './sentences'
import { mulberry32 } from './rng'
import type { DrillContext } from '../engine/drills'

export async function drillContext(unit: Unit, lessonWords: string[] = [], seed = Date.now()): Promise<DrillContext> {
  const lv = (HSK_LEVELS.includes(unit.level as HskLevel) ? unit.level : 'L2') as HskLevel
  const [words, chars, radicals, sentences, handwritten] = await Promise.all([wordsUpTo(lv), loadChars(), loadRadicals(), sentencesUpTo(lv), loadHandwritten()])
  const map = new Map<string, Word>(words.map((w) => [w.id, w]))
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
  }
}
