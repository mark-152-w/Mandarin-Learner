import { describe, expect, it } from 'vitest'
import { markToNum, normalizeU, numToMark, stripTones, toMarked, toneOf, toNumeric } from './pinyin'

describe('pinyin mechanics', () => {
  it('reads the tone from a mark or a digit; no mark is neutral', () => {
    expect(['mā', 'má', 'mǎ', 'mà', 'ma', 'ma3', 'ma0', 'ma5'].map(toneOf)).toEqual([1, 2, 3, 4, 5, 3, 5, 5])
    expect(toneOf('lǜ')).toBe(4)
    expect(toneOf('ma\u030c')).toBe(3) // decomposed input
  })
  it('marks ↔ numbers round-trip, with the mark on the right vowel', () => {
    for (const [m, n] of [['hǎo', 'hao3'], ['xiè', 'xie4'], ['duō', 'duo1'], ['liù', 'liu4'], ['guǐ', 'gui3'], ['lǜ', 'lü4'], ['nǚ', 'nü3'], ['de', 'de5'], ['ér', 'er2'], ['zhōu', 'zhou1']] as const) {
      expect(markToNum(m)).toBe(n)
      expect(numToMark(n)).toBe(m)
    }
    expect(toNumeric('nǐ hǎo')).toBe('ni3 hao3')
    expect(toMarked('ni3 hao3')).toBe('nǐ hǎo')
  })
  it('accepts v and u: for ü', () => {
    expect(normalizeU('lv4')).toBe('lü4')
    expect(normalizeU('nu:3')).toBe('nü3')
    expect(numToMark('lv4')).toBe('lǜ')
  })
  it('strips tones but keeps ü', () => {
    expect(stripTones('lǜ shī')).toBe('lü shi')
    expect(stripTones('ni3 hao3')).toBe('ni hao')
  })
})
