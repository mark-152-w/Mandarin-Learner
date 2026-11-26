import { readFileSync } from 'node:fs'
import * as OpenCC from 'opencc-js'
import { describe, expect, it } from 'vitest'
import { HSK_LEVELS, loadLevel } from './lexicon'
import { examplesFor, loadSentences } from './sentences'
import { isHan, toNumeric } from './pinyin'

describe('shipped sentences', () => {
  it('are simplified, fully segmented into known words, read as those words are, and credited', async () => {
    const t2s = OpenCC.Converter({ from: 't', to: 'cn' })
    const words = new Map((await Promise.all(HSK_LEVELS.map(loadLevel))).flat().map((w) => [w.id, w]))
    const names = JSON.parse(readFileSync('src/data/names.json', 'utf8')).names as Record<string, { pinyin: string }>
    const credited = new Set(readFileSync('public/credits/tatoeba.txt', 'utf8').split('\n').map((l: string) => /^(\d+)\t/.exec(l)?.[1]))
    let n = 0
    for (const lv of HSK_LEVELS) {
      for (const s of await loadSentences(lv)) {
        n++
        expect(t2s(s.zh), s.id).toBe(s.zh)
        expect(credited.has(s.id.slice(2)), `${s.id} credited`).toBe(true)
        const syl = s.py.split(' ')
        let k = 0
        let covered = 0
        for (const [a, b, id] of s.w) {
          const piece = s.zh.slice(a, b)
          expect(piece, s.id).toBe(id)
          const w = words.get(id)
          const readings = w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : [toNumeric(names[id]!.pinyin)]
          const len = [...piece].filter(isHan).length
          expect(readings.map((r) => r.toLowerCase()), `${s.id} ${id}`).toContain(toNumeric(syl.slice(k, k + len).join(' ')).toLowerCase())
          k += len
          covered += len
        }
        expect(covered, s.id).toBe([...s.zh].filter(isHan).length)
        // a sentence's level is its hardest word's band
        const top = Math.max(...s.w.filter((x) => words.has(x[2])).map((x) => HSK_LEVELS.indexOf(words.get(x[2])!.level as never)))
        expect(s.lv).toBe(HSK_LEVELS[top])
      }
    }
    expect(n).toBeGreaterThan(15000)
  }, 60_000)
  it('find examples for a word, shortest first', async () => {
    const ex = examplesFor('书', await loadSentences('L1'), 3)
    expect(ex.length).toBe(3)
    expect(ex[0]!.zh.length).toBeLessThanOrEqual(ex[2]!.zh.length)
  })
})
