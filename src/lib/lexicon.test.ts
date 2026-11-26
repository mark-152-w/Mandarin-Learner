import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HSK_LEVELS, loadLevel, SYLLABLE_EXAMPLES, SYLLABLES } from './lexicon'
import { toMarked } from './pinyin'

describe('the HSK lexicon', () => {
  it('every word has pinyin, a gloss, a level and a stroke file for each character', async () => {
    const chars = new Map((JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars as { c: string; level: string }[]).map((c) => [c.c, c]))
    let n = 0
    for (const lv of HSK_LEVELS) {
      for (const w of await loadLevel(lv)) {
        n++
        expect(w.pinyin, w.id).toBeTruthy()
        expect(toMarked(w.num), w.id).toBe(w.pinyin)
        expect(w.gloss.length, w.id).toBeGreaterThan(0)
        expect(w.gloss.length, w.id).toBeLessThanOrEqual(40)
        expect(w.level).toBe(lv)
        for (const c of w.chars) {
          const ch = chars.get(c)
          expect(ch, `${w.id}: ${c}`).toBeTruthy()
          const dir = ['L1', 'L2', 'L3', 'L4'].includes(ch!.level) ? 'core' : 'ext'
          expect(existsSync(`public/strokes/${dir}/${c}.json`), `${w.id}: stroke file for ${c}`).toBe(true)
        }
      }
    }
    expect(n).toBe(10969)
  })
  it('band sizes match the HSK 3.0 list', async () => {
    const counts = await Promise.all(HSK_LEVELS.map(async (l) => (await loadLevel(l)).length))
    expect(counts).toEqual([506, 750, 953, 972, 1059, 1123, 5606])
  })
  it('the syllable inventory is complete enough to split typed pinyin, with speakable examples', () => {
    for (const s of ['zhi', 'chi', 'shi', 'ri', 'zi', 'ci', 'si', 'ju', 'qu', 'xu', 'lü', 'nü', 'er', 'zhuang', 'xiong']) expect(SYLLABLES.has(s), s).toBe(true)
    expect(SYLLABLE_EXAMPLES['ma1']).toBe('妈')
    expect(Object.keys(SYLLABLE_EXAMPLES).length).toBeGreaterThan(800)
  })
})
