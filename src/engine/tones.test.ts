import { describe, expect, it } from 'vitest'
import { loadLevel, SYLLABLE_EXAMPLES, SYLLABLES } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { grade } from './grader'
import { pairItems, sandhiItems, singleSyllableItems, surfacePinyin, TONE_PAIRS, weakTones, wordsByPair } from './tones'

describe('the tone trainer', () => {
  it('covers all 20 pairs with HSK 1–3 words', async () => {
    const words = [...(await loadLevel('L1')), ...(await loadLevel('L2')), ...(await loadLevel('L3'))]
    const by = wordsByPair(words)
    expect(TONE_PAIRS).toHaveLength(20)
    for (const p of TONE_PAIRS) expect(by.get(p.join('-'))?.length, p.join('-')).toBeGreaterThan(0)
    const items = pairItems(words, mulberry32(1), 20, true)
    expect(items).toHaveLength(20)
    for (const it of items) expect(grade(it, { kind: 'tones', tones: it.syllables!.map((s) => s.t) }).correct).toBe(true)
  })
  it('speaks single syllables through real one-character words, tones spread evenly', () => {
    const items = singleSyllableItems(SYLLABLE_EXAMPLES, mulberry32(2), 40, true)
    expect(items).toHaveLength(40)
    const tones = new Set(items.map((i) => i.syllables![0]!.t))
    expect(tones).toEqual(new Set([1, 2, 3, 4]))
    for (const it of items) expect(SYLLABLE_EXAMPLES[`${it.syllables![0]!.s}${it.syllables![0]!.t}`]).toBe(it.prompt.audio)
  })
  it('derives the spoken tones of sandhi words by rule', async () => {
    const words = await loadLevel('L1')
    const w = (id: string) => words.find((x) => x.id === id)!
    expect(surfacePinyin(w('不客气'))).toBe('bú kè qi')
    expect(surfacePinyin(w('一起'))).toBe('yì qǐ')
    expect(surfacePinyin(w('书'))).toBeNull()
    const items = sandhiItems(words, mulberry32(3), 10)
    expect(items.length).toBe(10)
    for (const it of items) {
      expect(grade(it, { kind: 'choice', value: it.choices![it.answerIndex!]! }, { syllables: SYLLABLES }).correct).toBe(true)
      expect(it.tags.some((t) => t.startsWith('sandhi.'))).toBe(true)
    }
  })
  it('finds the weakest tones from the confusion counts', () => {
    expect(weakTones({ tconf_2_3: 9, tconf_3_2: 4, tconf_1_4: 1 })).toEqual([2, 3])
  })
})
