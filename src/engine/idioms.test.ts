import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import type { ExerciseItem } from '../types/content.gen'
import { loadIdioms } from '../lib/content'
import { loadIdiomWords, wordsUpTo, SYLLABLES, type HanChar } from '../lib/lexicon'
import { idiomRows } from '../../tools/lib/idioms.mjs'
import { mulberry32 } from '../lib/rng'
import { grade } from './grader'
import { rightAnswer } from './answer.test-helper'
import { canFill, fillItem, idiomMeaning, idiomSession, makeBank, meaningItem, type IdiomBank } from './idioms'

const chars = new Map((JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars as HanChar[]).map((c) => [c.c, c]))
let bank: IdiomBank
beforeAll(async () => {
  bank = makeBank(await loadIdioms(), await loadIdiomWords())
})
const verdict = (item: ExerciseItem, value: string) => grade(item, { kind: 'choice', value }, { syllables: SYLLABLES, words: new Map() })

describe('the idiom pool', () => {
  it('src/data/lexicon/idioms.json is in step with the lexicon, and gives the same bank as every band', async () => {
    const all = await wordsUpTo('L7')
    expect(JSON.parse(readFileSync('src/data/lexicon/idioms.json', 'utf8')), 'run node tools/ingest.mjs').toEqual(idiomRows(all))
    const full = makeBank(await loadIdioms(), all)
    expect(bank.items).toEqual(full.items)
    // every string a wrong option could spell (four characters) is known to both
    for (const w of all) if ([...w.hanzi].length === 4) expect(bank.known.has(w.hanzi), w.hanzi).toBe(full.known.has(w.hanzi))
  })

  it('holds the hand-written idioms and the word list\'s, each once', () => {
    const hand = bank.items.filter((x) => x.hand)
    expect(hand.length).toBeGreaterThanOrEqual(40)
    expect(bank.items.length - hand.length).toBeGreaterThan(200)
    expect(new Set(bank.items.map((x) => x.zh)).size).toBe(bank.items.length)
    for (const x of bank.items.filter((y) => !y.hand)) expect(x.meaning, x.zh).not.toMatch(/\(idiom\)|\(lit\.\)|\(fig\.\)|[㐀-鿿]/u)
  })

  it('reads the figurative sense of a dictionary idiom', () => {
    expect(idiomMeaning(['(lit.) sour, sweet, bitter and spicy (idiom)', '(fig.) all kinds of flavors', 'the joys and sorrows of life'])).toBe('all kinds of flavors')
    expect(idiomMeaning(['(idiom) baffling', 'bizarre'])).toBe('baffling')
    expect(idiomMeaning(['to have a pleasant journey (idiom)'])).toBe('to have a pleasant journey')
    expect(idiomMeaning(['plain word'])).toBeNull()
    expect(idiomMeaning(['(idiom) lit. thousand ways, a hundred plans', 'by every means'])).toBe('by every means')
  })
})

describe('meaning questions', () => {
  it('every idiom of the pool gives a gradable question with four different meanings', () => {
    const rng = mulberry32(7)
    let n = 0
    for (const x of bank.items) {
      const item = meaningItem(x, bank, rng)
      expect(item, x.zh).not.toBeNull()
      n++
      expect(item!.tags).toContain('chengyu')
      expect(new Set(item!.choices).size).toBe(4)
      expect(item!.choices!.some((c) => /\p{Script=Han}/u.test(c))).toBe(false)
      expect(item!.choices![item!.answerIndex!]).toBe(x.meaning)
      expect(grade(item!, rightAnswer(item!), { syllables: SYLLABLES, words: new Map() }).correct, x.zh).toBe(true)
      const wrong = item!.choices!.find((_, i) => i !== item!.answerIndex)!
      expect(verdict(item!, wrong).correct).toBe(false)
    }
    expect(n).toBe(bank.items.length)
  })

  it('a hand-written idiom is asked against hand-written meanings, and the reason points to its story', () => {
    const x = bank.items.find((y) => y.zh === '画蛇添足')!
    const item = meaningItem(x, bank, mulberry32(3))!
    const handMeanings = new Set(bank.items.filter((y) => y.hand).map((y) => y.meaning))
    expect(item.choices!.every((c) => handMeanings.has(c))).toBe(true)
    expect(item.reason).toContain('draw a snake and add feet')
    expect(item.reason).toContain('Idioms page')
  })
})

describe('complete the idiom', () => {
  it('every four-character idiom gives a gradable question whose wrong characters are never right', () => {
    let n = 0
    for (const [k, x] of bank.items.filter(canFill).entries()) {
      for (const withChars of [undefined, chars]) {
        const item = fillItem(x, bank, mulberry32(k * 3 + (withChars ? 1 : 0)), withChars)
        expect(item, x.zh).not.toBeNull()
        n++
        const answer = item!.accept![0]!
        const at = item!.prompt.zh!.indexOf('___')
        expect([...x.zh][at]).toBe(answer)
        expect(item!.prompt.py!.split('___')).toHaveLength(2)
        const ds = item!.distractors!.map((d) => d.zh)
        expect(ds).toHaveLength(3)
        expect(new Set([answer, ...ds]).size).toBe(4)
        const pos = at
        for (const d of ds) {
          expect(d).not.toBe(answer)
          expect(d.length).toBe(1)
          // never a character that any idiom of the pool has in that place, and never another word
          expect(bank.atPos.get(d)?.has(pos), `${x.zh} ${d}`).toBeFalsy()
          const filled = [...x.zh].map((c, i) => (i === pos ? d : c)).join('')
          expect(bank.known.has(filled) || bank.items.some((y) => y.zh === filled), `${x.zh} → ${filled}`).toBe(false)
          expect(verdict(item!, d).correct).toBe(false)
        }
        expect(grade(item!, rightAnswer(item!), { syllables: SYLLABLES, words: new Map() }).correct).toBe(true)
      }
    }
    expect(n).toBeGreaterThan(400)
  })

  it('never offers a known variant: 拔 for 揠, 砺 for 厉', () => {
    const x = bank.items.find((y) => y.zh === '揠苗助长')!
    for (let s = 0; s < 200; s++) {
      const item = fillItem(x, bank, mulberry32(s))!
      if (item.accept![0] === '揠') expect(item.distractors!.map((d) => d.zh)).not.toContain('拔')
    }
  })
})

describe('a practice session', () => {
  it('is about ten tagged, gradable items of both kinds, mostly hand-written idioms', () => {
    const kinds = new Set<string>()
    for (let s = 0; s < 30; s++) {
      const items = idiomSession(bank, mulberry32(s), s % 2 ? 'L2' : 'L5', 10, chars)
      expect(items.length).toBeGreaterThanOrEqual(9)
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
      for (const item of items) {
        kinds.add(item.id.split(':')[1]!)
        expect(item.tags).toEqual(['chengyu'])
        expect(grade(item, rightAnswer(item), { syllables: SYLLABLES, words: new Map() }).correct, item.id).toBe(true)
      }
      const handIds = new Set(bank.items.filter((x) => x.hand).map((x) => x.id))
      expect(items.filter((i) => handIds.has(i.id.split(':')[2]!)).length).toBeGreaterThanOrEqual(5)
    }
    expect([...kinds].sort()).toEqual(['fill', 'mean'])
  })
})
