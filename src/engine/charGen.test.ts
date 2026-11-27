import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { wordsUpTo, type HanChar } from '../lib/lexicon'
import { loadSentences } from '../lib/sentences'
import { mulberry32 } from '../lib/rng'
import { grade } from './grader'
import { familyItems, lookAlikeItems, phoneticFamilies } from './charGen'
import { measureItems } from './measure'
import { particleClozeItems } from './sentenceGen'

const chars = new Map((JSON.parse(readFileSync('public/data/chars.json', 'utf8')).chars as HanChar[]).map((c) => [c.c, c]))
const ok = (it: Parameters<typeof grade>[0]) => grade(it, { kind: 'choice', value: it.accept![0]! }).correct

describe('character, measure-word and particle items', () => {
  it('phonetic families come from the data (青 gives 清 晴 请 情…)', async () => {
    const fams = phoneticFamilies(chars)
    expect(fams.length).toBeGreaterThan(10)
    const qing = fams.find((f) => f.phonetic === '青')
    expect(qing?.members.map((m) => m.c)).toEqual(expect.arrayContaining(['清', '晴', '请', '情']))
    const items = familyItems(chars, mulberry32(1), 10)
    expect(items.length).toBe(10)
    for (const it of items) expect(ok(it)).toBe(true)
  })
  it('look-alike picks grade, with their diagnosis', async () => {
    const items = lookAlikeItems(await wordsUpTo('L3'), chars, mulberry32(2), 10)
    expect(items.length).toBe(10)
    for (const it of items) {
      expect(ok(it)).toBe(true)
      expect(grade(it, { kind: 'choice', value: it.distractors![0]!.zh }).errorType).toBe('hanzi.look-alike')
    }
  })
  it('measure words: the noun’s own classifiers are right, 个 is never a wrong option', async () => {
    const words = await wordsUpTo('L3')
    const items = measureItems(words, mulberry32(3), 30)
    expect(items.length).toBe(30)
    for (const it of items) {
      expect(ok(it)).toBe(true)
      expect(it.distractors!.some((d) => d.zh === '个')).toBe(false)
    }
    const book = measureItems(words.filter((w) => w.id === '书'), mulberry32(1), 1)[0]!
    expect(book.accept![0]).toBe('本')
  })
  it('的/地/得 gaps only where standard writing decides them', async () => {
    const words = new Map((await wordsUpTo('L3')).map((w) => [w.id, w]))
    const items = (await loadSentences('L2')).flatMap((s) => particleClozeItems(s, mulberry32(4), words))
    expect(items.length).toBeGreaterThan(50)
    expect(new Set(items.map((i) => i.accept![0]))).toEqual(new Set(['的', '地', '得']))
    // structural 地 is read de (pinyin-pro misreads it as dì): dì only after 一, 这, 那 or a measure word
    for (const s of await loadSentences('L2')) {
      const syl = s.py.split(' ')
      s.w.forEach(([a, , id], i) => {
        if (id !== '地') return
        const before = Array.from(s.zh.slice(0, a)).filter((c) => /\p{Script=Han}/u.test(c)).length
        if (syl[before] === 'dì') expect(['一', '这', '那', '块', '片', '种']).toContain(s.w[i - 1]?.[2])
      })
    }
    for (const it of items.slice(0, 100)) expect(ok(it)).toBe(true)
  })
})
