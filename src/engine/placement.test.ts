import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Word } from '../types/content.gen'
import { loadHandwritten } from '../lib/content'
import { loadLevel, SYLLABLES, type HanChar } from '../lib/lexicon'
import { loadSentences } from '../lib/sentences'
import { mulberry32 } from '../lib/rng'
import { grade } from './grader'
import { initPlacement, nextSkill, PL_LEVELS, placementItem, placementResult, recordAnswer, SKILLS, type PlacementBank } from './placement'
import { rightAnswer } from './answer.test-helper'

describe('placement', () => {
  it('a learner who knows everything up to a level is placed at that level', () => {
    for (let k = 0; k < PL_LEVELS.length; k++) {
      let st = initPlacement()
      for (let s = nextSkill(st); s; s = nextSkill(st)) st = recordAnswer(st, s, st[s].level <= k)
      expect(placementResult(st).level, `knows up to ${PL_LEVELS[k]}`).toBe(PL_LEVELS[k])
    }
  })

  it('one strong skill does not lift the result (the median, rounded down)', () => {
    let st = initPlacement()
    for (let s = nextSkill(st); s; s = nextSkill(st)) st = recordAnswer(st, s, s === 'vocab' || st[s].level === 0)
    expect(placementResult(st).level).toBe('L1')
    expect(placementResult(st).skills.vocab).toBe('L7')
  })

  it('has a gradable item for every skill at every level', async () => {
    const file = JSON.parse(readFileSync('public/data/chars.json', 'utf8')) as { chars: HanChar[] }
    const words = await Promise.all(PL_LEVELS.map((l) => loadLevel(l)))
    const bank: PlacementBank = {
      words: Object.fromEntries(PL_LEVELS.map((l, i) => [l, words[i]!])) as PlacementBank['words'],
      sentences: Object.fromEntries(await Promise.all(PL_LEVELS.map(async (l) => [l, await loadSentences(l)] as const))) as PlacementBank['sentences'],
      chars: new Map(file.chars.map((c) => [c.c, c])),
      handwritten: [...(await loadHandwritten()).values()],
    }
    const byId = new Map<string, Word>(words.flat().map((w) => [w.id, w]))
    const rng = mulberry32(3)
    for (const skill of SKILLS)
      for (const level of PL_LEVELS) {
        const used = new Set<string>()
        // a whole test's worth at one level: six items, none repeated
        for (let n = 0; n < 6; n++) {
          const it = placementItem(skill, level, bank, rng, used)
          expect(it, `${skill} ${level} #${n}`).toBeTruthy()
          expect(used.has(it!.id)).toBe(false)
          used.add(it!.id)
          expect(grade(it!, rightAnswer(it!), { syllables: SYLLABLES, words: byId }).correct, `${skill} ${level} ${it!.id}`).toBe(true)
        }
      }
  }, 60_000)
})
