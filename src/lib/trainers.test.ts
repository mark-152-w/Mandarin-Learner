import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Word } from '../types/content.gen'
import { loadHandwritten } from './content'
import { SYLLABLE_EXAMPLES, SYLLABLES, wordsUpTo, type HanChar, type HskLevel, type Radical } from './lexicon'
import { sentencesUpTo } from './sentences'
import { mulberry32 } from './rng'
import { TRAINERS } from './trainers'
import { grade } from '../engine/grader'
import { itemsForDrills, type DrillContext } from '../engine/drills'
import { rightAnswer } from '../engine/answer.test-helper'

const file = JSON.parse(readFileSync('public/data/chars.json', 'utf8')) as { chars: HanChar[]; radicals: Radical[] }

describe('trainers', () => {
  it('every mode has gradable items for a beginner and for HSK 6', async () => {
    for (const level of ['L1', 'L6'] as HskLevel[]) {
      const words = await wordsUpTo(level)
      const map = new Map<string, Word>(words.map((w) => [w.id, w]))
      const ctx: DrillContext = {
        rng: mulberry32(11), words: map, chars: new Map(file.chars.map((c) => [c.c, c])), radicals: file.radicals, sentences: await sentencesUpTo(level),
        examples: SYLLABLE_EXAMPLES, audio: true, handwritten: await loadHandwritten(), lessonWords: words.filter((w) => w.level === level),
      }
      for (const t of TRAINERS)
        for (const m of t.modes) {
          const items = itemsForDrills(m.drills, ctx)
          expect(items.length, `${t.id}/${m.id} at ${level}`).toBeGreaterThanOrEqual(6)
          for (const it of items) expect(grade(it, rightAnswer(it), { syllables: SYLLABLES, words: map }).correct, `${t.id}/${m.id} ${it.id}`).toBe(true)
        }
    }
  }, 60_000)
})
