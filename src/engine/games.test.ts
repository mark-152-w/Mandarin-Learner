import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Word } from '../types/content.gen'
import { SYLLABLES, wordsUpTo, type HanChar } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { grade } from './grader'
import { rightAnswer } from './answer.test-helper'
import { answerOf, BOARD, deal, pairItem, refill, speedWords } from './speed'
import { hitPoints, secondsFor, waveItems, WAVE } from './arcade'
import { daySeed, PER_PUZZLE, puzzleItems } from './puzzle'

const chars = new Map((JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars as HanChar[]).map((c) => [c.c, c]))

describe('speed match', () => {
  it('deals distinct answers and grades a matched pair right, in both modes', async () => {
    const pool = await wordsUpTo('L2')
    for (const mode of ['meaning', 'pinyin'] as const) {
      const rng = mulberry32(1)
      const q = speedWords(pool, rng, mode)
      expect(q.length).toBeGreaterThanOrEqual(60)
      expect(new Set(q.map((w) => answerOf(w, mode).toLowerCase())).size).toBe(q.length)
      let b = deal(q, rng)
      for (let k = 0; k < 30; k++) {
        const li = k % BOARD
        const w = b.left[li]!
        const ri = b.right.findIndex((x) => x?.id === w.id)
        const it = pairItem(w, b, mode)
        expect(grade(it, { kind: 'choice', value: answerOf(w, mode) }, { syllables: SYLLABLES }).correct).toBe(true)
        b = refill(b, li, ri, q, rng)
        const ids = b.left.filter(Boolean).map((x) => x!.id)
        expect(new Set(ids).size, 'no word twice on the board').toBe(ids.length)
        expect([...b.right].map((x) => x?.id).sort()).toEqual([...b.left].map((x) => x?.id).sort())
      }
    }
  })
})

describe('character arcade', () => {
  it('builds waves of gradable look-alike picks that get faster', async () => {
    const pool = await wordsUpTo('L2')
    const used = new Set<string>()
    const rng = mulberry32(2)
    for (let wave = 1; wave <= 3; wave++) {
      const items = waveItems(pool, chars, rng, used)
      expect(items).toHaveLength(WAVE)
      for (const it of items) {
        expect(it.distractors!.length).toBeGreaterThanOrEqual(3)
        expect(grade(it, rightAnswer(it), { syllables: SYLLABLES, words: new Map<string, Word>(pool.map((w) => [w.id, w])) }).correct).toBe(true)
      }
    }
    expect(used.size).toBe(3 * WAVE)
    expect(secondsFor(1)).toBeGreaterThan(secondsFor(4))
    expect(secondsFor(99)).toBe(3)
    expect(hitPoints(1, 0)).toBeGreaterThan(hitPoints(0, 0))
  })
})

describe('component puzzle', () => {
  it('the daily puzzle is the same all day, and every item is solvable in either order', () => {
    const now = new Date('2026-11-28T09:00').getTime()
    const a = puzzleItems(chars, daySeed(now))
    const b = puzzleItems(chars, daySeed(now + 3600_000 * 10))
    expect(a).toHaveLength(PER_PUZZLE)
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id))
    for (const it of a) {
      expect(it.tiles).toHaveLength(6)
      const [x, y] = [it.accept![0]![0]!, [...it.accept![0]!][1]!]
      expect(grade(it, { kind: 'tiles', tiles: [x, y] }).correct).toBe(true)
      expect(grade(it, { kind: 'tiles', tiles: [y, x] }).correct).toBe(true)
      const decoy = it.tiles!.find((t) => t !== x && t !== y)!
      expect(grade(it, { kind: 'tiles', tiles: [x, decoy] }).correct).toBe(false)
    }
  })
})
