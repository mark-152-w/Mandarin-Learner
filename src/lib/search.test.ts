import { describe, expect, it } from 'vitest'
import { loadIndex } from './lexicon'
import { pinyinKey, search } from './search'

describe('dictionary search', () => {
  it('normalises pinyin queries', () => {
    expect(pinyinKey('ni3 hao3')).toEqual({ toned: 'ni3hao3', bare: 'nihao' })
    expect(pinyinKey('lv4')).toEqual({ toned: 'lü4', bare: 'lü' })
    expect(pinyinKey('xue sheng').bare).toBe('xuesheng')
  })
  it('finds by hanzi, pinyin with or without tones, and English', async () => {
    const rows = await loadIndex()
    expect(search(rows, '学生')[0]![0]).toBe('学生')
    expect(search(rows, '学').some((r) => r[0] === '学习')).toBe(true)
    expect(search(rows, 'xue2 sheng5').map((r) => r[0])).toContain('学生')
    expect(search(rows, 'xuesheng')[0]![0]).toBe('学生')
    expect(search(rows, 'shu1')[0]![1]).toBe('shu1')
    expect(search(rows, 'book').some((r) => r[0] === '书')).toBe(true)
    expect(search(rows, 'mǎi').map((r) => r[0])).toContain('买')
  })
})
