import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Sentence, Word } from '../types/content.gen'
import { db, LongmenDB, useDatabase } from '../db/db'
import { loadLevel, SYLLABLES, type HanChar } from '../lib/lexicon'
import { loadSentences } from '../lib/sentences'
import { mulberry32 } from '../lib/rng'
import { grade, choiceOptions, type Response } from '../engine/grader'
import { enZhItem, hanziDistractors, lookAlike, meaningItem, pairItem, toneItem, writeItem } from '../engine/generators'
import { confusedWith, noteConfusion } from './confusion'
import { newCard, setScheduler, State, type SrsCard } from './fsrs'
import { addWord, attemptsOf, BACKLOG_PAUSE, BACKLOG_SLOW, cardToItem, countDue, countKnownWords, deckToday, introduceNewWords, isCardOf, isWaiting, newWordRoom, pickDue, queueWords, recordReview, UNLOCK_STABILITY } from './deck'

const T0 = new Date(2026, 3, 1, 10).getTime()
const DAY = 86400000
let words: Map<string, Word>
let pool: Word[]
let chars: Map<string, HanChar>
let sents: Sentence[]
let n = 0

beforeAll(async () => {
  setScheduler({ fuzz: false })
  pool = [...(await loadLevel('L1')), ...(await loadLevel('L2'))]
  words = new Map(pool.map((x) => [x.id, x]))
  chars = new Map((JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars as HanChar[]).map((c) => [c.c, c]))
  sents = [...(await loadSentences('L1')), ...(await loadSentences('L2'))]
})
beforeEach(() => useDatabase(new LongmenDB(`deck-${++n}`)))

/** The right response for any generated item (for "every item grades" checks). */
function rightAnswer(it: ReturnType<typeof meaningItem> & object): Response {
  if (it.type === 'tone') return { kind: 'tones', tones: it.syllables!.map((s) => s.t) }
  if (it.type === 'write') return { kind: 'write', mistakes: 0, shown: false }
  if (it.type === 'pinyin') return { kind: 'text', text: it.accept![0]! }
  if (it.choices) return { kind: 'choice', value: it.choices[it.answerIndex!]! }
  return { kind: 'choice', value: it.accept![0]! }
}

describe('deck', () => {
  it('a new word starts with its meaning (and audio with a voice); the rest wait', async () => {
    await addWord('书', T0, true)
    const cards = await db.srs.toArray()
    expect(cards.map((c) => c.dir).sort()).toEqual(['audio', 'en-zh', 'py', 'tone', 'write', 'zh-en'])
    expect(await countDue(T0)).toBe(1) // one card per word a day
    const due = pickDue(cards, T0 + 10 * DAY)
    expect(due.map((c) => c.dir)).toEqual(['zh-en'])
    await addWord('学', T0, false)
    expect((await db.srs.where('lex').equals('学').toArray()).map((c) => c.dir).sort()).toEqual(['en-zh', 'py', 'write', 'zh-en'])
  })
  it('a later tier unlocks once every earlier tier has settled', async () => {
    await addWord('书', T0, true)
    const all = await db.srs.toArray()
    const en = all.find((c) => c.dir === 'en-zh')!
    expect(isWaiting(en, all)).toBe(true)
    expect(isWaiting(all.find((c) => c.dir === 'audio')!, all)).toBe(false)
    const settled = all.map((c) => (c.dir === 'zh-en' || c.dir === 'audio' ? { ...c, reps: 3, state: State.Review, stability: UNLOCK_STABILITY } : c))
    expect(isWaiting(en, settled)).toBe(false)
    expect(isWaiting(settled.find((c) => c.dir === 'py')!, settled)).toBe(true)
  })
  it('the backlog slows, then pauses, new words', () => {
    expect(newWordRoom(10, 0, 0)).toBe(10)
    expect(newWordRoom(10, 0, BACKLOG_SLOW)).toBe(5)
    expect(newWordRoom(10, 0, BACKLOG_PAUSE)).toBe(0)
    expect(newWordRoom(10, 7, 0)).toBe(3)
  })
  it('introduces queued words first, then the most frequent, skipping particles', async () => {
    await queueWords(['学生'])
    const added = await introduceNewWords(pool, 5, T0, false)
    expect(added[0]).toBe('学生')
    expect(added).toHaveLength(5)
    expect(added).not.toContain('的')
    expect(added).not.toContain('了')
  })
  it('a review card belongs to exactly one word', () => {
    expect(isCardOf('srs:vocab:学:zh-en', '学')).toBe(true)
    expect(isCardOf('srs:vocab:学生:zh-en', '学')).toBe(false)
    expect(isCardOf('srs:pair:己|已', '已')).toBe(true)
  })
  it("a word's history: its own attempts, its cards' reviews and its pair cards, never another word's", async () => {
    const a = (item: string, ts: number, lex?: string) => ({ ts, item, type: 'choice', level: 'L1', tags: [], correct: true, ms: 1, xp: 1, ...(lex ? { lex } : {}) })
    await db.attempts.bulkAdd([
      a('gen:meaning:书', 1, '书'),
      a('srs:vocab:书:zh-en', 2),
      a('srs:vocab:书:py', 3, '书'),
      a('srs:pair:书|本', 4),
      a('srs:vocab:书:2:zh-en', 5),
      a('srs:vocab:书包:zh-en', 6),
      a('srs:pair:本|笔', 7),
    ])
    expect((await attemptsOf('书')).map((x) => x.ts)).toEqual([1, 2, 3, 4])
  })
  it('counts known words from Review-state vocabulary cards only', async () => {
    const card = (lex: string, dir: SrsCard['dir'], state: State, stability: number, kind: SrsCard['kind'] = 'vocab') => ({ ...newCard({ id: `${kind}:${lex}:${dir}`, kind, dir, lex }, T0), state, stability })
    await db.srs.bulkPut([card('书', 'zh-en', State.Review, 30), card('书', 'py', State.Review, 9), card('本', 'zh-en', State.Review, 3), card('笔', 'zh-en', State.Relearning, 30), card('笔|书', 'pair', State.Review, 30, 'pair')])
    expect(await countKnownWords()).toBe(1)
  })
  it("the plan's due count and today's new words come from one read and match the separate counts", async () => {
    await addWord('书', T0, false)
    await addWord('本', T0 - DAY, false)
    expect(await deckToday(T0)).toEqual({ due: await countDue(T0), newToday: 1 })
  })
  it('every direction of an HSK 1 word becomes an item that grades its own right answer', async () => {
    const rng = mulberry32(3)
    const ctx = { syllables: SYLLABLES, words }
    for (const id of ['书', '朋友', '谢谢', '学生', '电脑', '不客气', '长', '还']) {
      for (const dir of ['zh-en', 'audio', 'en-zh', 'py', 'tone', 'write'] as const) {
        const card: SrsCard = { ...newCard({ id: `vocab:${id}:${dir}`, kind: 'vocab', dir, lex: id }, T0), reps: 1, state: State.Review }
        const item = cardToItem(card, words, chars, sents, rng, true)
        expect(item, `${id} ${dir}`).toBeTruthy()
        expect(grade(item!, rightAnswer(item!), ctx).correct, `${id} ${dir} ${item!.type}`).toBe(true)
      }
    }
  })
  it('a new word’s first card is a guess from a sentence', () => {
    const card = newCard({ id: 'vocab:书:zh-en', kind: 'vocab', dir: 'zh-en', lex: '书' }, T0)
    const item = cardToItem(card, words, chars, sents, mulberry32(1), false)!
    expect(item.pretest).toBe(true)
    expect(item.prompt.zh).toContain('书')
  })
  it('a written character rates the card by its stroke mistakes', async () => {
    await addWord('书', T0, false)
    const id = 'vocab:书:write'
    const a = await recordReview(id, { correct: true, strokes: { mistakes: 0, shown: false } }, 9000, T0)
    await db.srs.put({ ...(await db.srs.get(id))!, due: T0 })
    const b = await recordReview('vocab:书:py', { correct: true }, 4000, T0)
    expect(a!.reps).toBe(1)
    expect(b!.reps).toBe(1)
    const shown = await recordReview(id, { correct: false, strokes: { mistakes: 0, shown: true } }, 9000, T0 + DAY)
    expect(shown!.lapses + (shown!.state === State.Relearning || shown!.state === State.Learning ? 1 : 0)).toBeGreaterThan(0)
  })
})

describe('Chinese distractors', () => {
  it('homophones and look-alikes, each with its diagnosis', () => {
    const ds = hanziDistractors(words.get('是')!, pool, chars, mulberry32(4))
    expect(ds.length).toBeGreaterThanOrEqual(2)
    expect(ds.map((d) => d.error)).toContain('hanzi.homophone')
    expect(lookAlike(chars.get('己'), chars.get('已'))).toBe(true)
    expect(lookAlike(chars.get('人'), chars.get('书'))).toBe(false)
  })
  it('meaning → characters items offer the word and its confusables', () => {
    const it = enZhItem(words.get('买')!, pool, chars, mulberry32(5))!
    expect(choiceOptions(it, mulberry32(1))).toContain('买')
    const sell = it.distractors!.find((d) => d.zh === '卖')
    if (sell) expect(sell.error).toMatch(/hanzi\./)
  })
  it('tone and write items take their syllables and characters from the data', () => {
    const t = toneItem(words.get('朋友')!)!
    expect(t.syllables).toEqual([{ s: 'peng', t: 2, hz: '朋' }, { s: 'you', t: 5, hz: '友' }])
    expect(writeItem(words.get('朋友')!, 1)!.target!.char).toBe('友')
  })
  it('a mix-up with another deck word is counted; a pair card follows on the second occasion', async () => {
    const it = enZhItem(words.get('买')!, pool, chars, mulberry32(5))!
    const deck = new Set(['买', '卖'])
    expect(confusedWith(it, '卖', words, deck)).toEqual(['卖'])
    expect(confusedWith(it, '买', words, deck)).toEqual([])
    await addWord('买', T0, false)
    await addWord('卖', T0, false)
    await noteConfusion(it, '卖', words, T0)
    await noteConfusion(it, '卖', words, T0 + 2 * 3600_000)
    expect(await db.srs.get('pair:买|卖')).toBeTruthy()
    // a word outside the deck is a guess, not a mix-up
    const it2 = enZhItem(words.get('书')!, pool, chars, mulberry32(5))!
    await addWord('书', T0, false)
    await noteConfusion(it2, '本', words, T0)
    expect(await db.kv.where('key').startsWith('confuse:').keys()).toEqual(['confuse:买|卖'])
    await addWord('本', T0, false)
    await noteConfusion(it2, '本', words, T0)
    expect(await db.kv.where('key').startsWith('confuse:').keys()).toEqual(['confuse:买|卖', 'confuse:书|本'].sort())
    expect(pairItem(words.get('买')!, words.get('卖')!, 0, mulberry32(1))).toBeTruthy()
  })
})
