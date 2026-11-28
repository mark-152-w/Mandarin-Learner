import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Attempt } from '../db/db'
import type { ExerciseItem, Word } from '../types/content.gen'
import { UNITS } from '../lib/content'
import { CARD_SETS } from '../lib/cards'
import { wordsUpTo, SYLLABLES, type HanChar } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { grade } from './grader'
import { rightAnswer } from './answer.test-helper'
import { bossHit, bossItems, bossOf, HEARTS, recentErrorWords, startBoss } from './boss'
import { FEATURES_GARDEN, gardenRank, gardenState, MAX_LEVEL } from './garden'

const chars = new Map((JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars as HanChar[]).map((c) => [c.c, c]))

describe('bosses', () => {
  it('hits, critical hits after three in a row, and hearts', () => {
    let s = startBoss(5)
    s = bossHit(s, true, 1).state
    expect(s.hp).toBe(4)
    const crit = bossHit(s, true, 3)
    expect(crit.crit).toBe(true)
    expect(crit.state.hp).toBe(2)
    let h = bossHit(crit.state, false, 0)
    for (let i = 1; i < HEARTS; i++) h = bossHit(h.state, false, 0)
    expect(h.outcome).toBe('lost')
    expect(bossHit(startBoss(1), true, 1).outcome).toBe('won')
  })

  it('every unit has a guardian, tougher later on, with a portrait id', () => {
    const hps = UNITS.map((u, i) => bossOf(u, i))
    expect(new Set(hps.map((b) => b.art)).size).toBe(UNITS.length)
    expect(hps[UNITS.findIndex((u) => u.id === 'l3-05')]!.hp).toBeGreaterThan(hps[UNITS.findIndex((u) => u.id === 'l1-01')]!.hp)
  })

  it('mixes revenge items for recent mistakes into the battle, all gradable', async () => {
    const pool = await wordsUpTo('L2')
    const words = new Map<string, Word>(pool.map((w) => [w.id, w]))
    const now = Date.now()
    const att = (lex: string, correct: boolean, ago: number): Attempt => ({ ts: now - ago, item: 'x', type: 'choice', level: 'L1', tags: [], lex, correct, ms: 1, xp: 0 })
    const errors = recentErrorWords([att('书', false, 1000), att('书', false, 2000), att('猫', false, 3000), att('狗', true, 10), att('鱼', false, 30 * 86400000)], now)
    expect(errors).toEqual(['书', '猫'])
    const unit: ExerciseItem[] = [{ id: 'u1', type: 'choice', level: 'L1', tags: ['vocab'], source: 'generated', prompt: {}, choices: ['a', 'b'], answerIndex: 0 }]
    const items = bossItems(unit, errors, words, chars, mulberry32(1), 10)
    expect(items.some((x) => x.id.startsWith('boss:'))).toBe(true)
    for (const it of items) expect(grade(it, rightAnswer(it), { syllables: SYLLABLES, words }).correct, it.id).toBe(true)
  })
})

describe('the garden', () => {
  it('grows each feature through five levels from its stat', () => {
    expect(gardenState({}).every((x) => x.level === 0)).toBe(true)
    const full = Object.fromEntries(FEATURES_GARDEN.map((f) => [f.metric, f.levels[4]]))
    const s = gardenState(full)
    expect(s.every((x) => x.level === MAX_LEVEL && x.next === undefined)).toBe(true)
    expect(gardenRank(0).zh).toBe('空地')
    expect(gardenRank(FEATURES_GARDEN.length * MAX_LEVEL).zh).toBe('名园')
    // every feature's thresholds rise
    for (const f of FEATURES_GARDEN) expect([...f.levels].sort((a, b) => a - b)).toEqual(f.levels)
  })
})

describe('cards', () => {
  it('five sets with their art data, every rarity used, ids unique', () => {
    expect(CARD_SETS.map((s) => s.id)).toEqual(['zodiac', 'terms', 'novels', 'shanghai', 'idioms'])
    const ids = CARD_SETS.flatMap((s) => s.cards.map((c) => c.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(CARD_SETS.flatMap((s) => s.cards.map((c) => c.rarity)))).toEqual(new Set(['common', 'rare', 'epic', 'legendary']))
    const terms = CARD_SETS.find((s) => s.id === 'terms')!
    expect(terms.cards).toHaveLength(24)
    // the sun moves 15° a term, 立春 at 315°
    terms.cards.forEach((c, i) => expect(c.art.deg).toBe((315 + 15 * i) % 360))
    expect(CARD_SETS.find((s) => s.id === 'zodiac')!.cards).toHaveLength(12)
    for (const s of CARD_SETS) for (const c of s.cards) expect(c.name.py, c.id).toBeTruthy()
  })
})
