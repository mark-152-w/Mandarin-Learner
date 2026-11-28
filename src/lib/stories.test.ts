import { describe, expect, it } from 'vitest'
import { HSK_LEVELS } from './lexicon'
import { loadStory, sentenceSets, sentenceText, SET_SIZE, STORY_INDEX } from './stories'
import { grade } from '../engine/grader'
import { rightAnswer } from '../engine/answer.test-helper'
import { SYLLABLES } from './lexicon'

describe('reader', () => {
  it('has original stories and dialogues for HSK 1–4, at least two of each kind', () => {
    for (const lv of ['L1', 'L2', 'L3', 'L4']) {
      const here = STORY_INDEX.filter((s) => s.level === lv)
      expect(here.length, lv).toBeGreaterThanOrEqual(3)
    }
    expect(STORY_INDEX.filter((s) => s.kind === 'dialogue').length).toBeGreaterThanOrEqual(2)
    expect(STORY_INDEX.filter((s) => s.kind === 'story').length).toBeGreaterThanOrEqual(2)
  })

  it('every story loads, every word token has pinyin, and every question grades', async () => {
    for (const meta of STORY_INDEX) {
      const st = await loadStory(meta.id)
      expect(st, meta.id).toBeTruthy()
      expect(st!.sentences.length).toBe(meta.sentences)
      for (const s of st!.sentences) {
        expect(sentenceText(s.tokens).length, meta.id).toBeGreaterThan(0)
        for (const t of s.tokens) if (/\p{Script=Han}/u.test(t.t)) expect(t.py, `${meta.id} ${t.t}`).toBeTruthy()
      }
      expect(st!.questions.length).toBeGreaterThanOrEqual(2)
      for (const q of st!.questions) expect(grade(q, rightAnswer(q), { syllables: SYLLABLES }).correct, q.id).toBe(true)
    }
  })

  it('cuts every band’s sentences into sets of ten', async () => {
    for (const lv of HSK_LEVELS.slice(0, 6)) {
      const sets = await sentenceSets(lv)
      expect(sets.length, lv).toBeGreaterThan(20)
      expect(sets.every((s) => s.length === SET_SIZE)).toBe(true)
      // stable order: the same sets every time (reading progress is stored by set number)
      expect((await sentenceSets(lv))[0]!.map((s) => s.id)).toEqual(sets[0]!.map((s) => s.id))
    }
  })
})
