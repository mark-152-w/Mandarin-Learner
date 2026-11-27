import { describe, expect, it } from 'vitest'
import type { ExerciseItem, Word } from '../types/content.gen'
import { SYLLABLES } from '../lib/lexicon'
import { grade, normalizeHanzi } from './grader'
import { allowedTones, parseAnswer } from './pinyinGrade'

const ctx = { syllables: SYLLABLES, words: new Map<string, Word>() }
const py = (accept: string, zh: string, extra: Partial<ExerciseItem> = {}): ExerciseItem => ({
  id: `t:${zh}`, type: 'pinyin', level: 'L1', tags: ['pinyin'], prompt: { zh }, accept: [accept], ...extra,
})
const g = (item: ExerciseItem, text: string) => grade(item, { kind: 'text', text }, ctx)

describe('pinyin answers', () => {
  it('tone numbers ≡ tone marks, with or without spaces, any case', () => {
    const it = py('nǐ hǎo', '你好')
    for (const a of ['nǐ hǎo', 'nǐhǎo', 'ni3 hao3', 'ni3hao3', 'NI3 HAO3', "ni3'hao3"]) expect(g(it, a).correct, a).toBe(true)
  })
  it('ü may be typed as v or u:', () => {
    const it = py('lǜ sè', '绿色')
    for (const a of ['lǜ sè', 'lv4 se4', 'lu:4 se4', 'lü4se4']) expect(g(it, a).correct, a).toBe(true)
    expect(g(py('nǚ ér', '女儿'), 'nv3 er2').correct).toBe(true)
  })
  it('a neutral tone may be written 5, 0 or not at all', () => {
    const it = py('mā ma', '妈妈')
    for (const a of ['ma1 ma5', 'ma1 ma0', 'ma1 ma', 'māma']) expect(g(it, a).correct, a).toBe(true)
    expect(g(it, 'ma1 ma1').correct).toBe(false)
  })
  it('the spoken tone of a sandhi is accepted, with the rule explained', () => {
    const v = g(py('nǐ hǎo', '你好'), 'ni2 hao3')
    expect(v.correct).toBe(true)
    expect(v.note).toBe('sandhi')
    expect(v.noteText).toMatch(/third tone/)
    const bu = g(py('bù yào', '不要'), 'bu2 yao4')
    expect(bu.correct && bu.note === 'sandhi' && /不/.test(bu.noteText!)).toBe(true)
    expect(g(py('yī gòng', '一共'), 'yi2 gong4').correct).toBe(true)
    expect(g(py('yī tiān', '一天'), 'yi4 tian1').correct).toBe(true)
    // no sandhi where the rule doesn't apply
    expect(g(py('bù hǎo', '不好'), 'bu2 hao3').correct).toBe(false)
    expect(g(py('dì yī', '第一'), 'di4 yi4').correct).toBe(false)
  })
  it('says which syllable has the wrong tone, and which tone was given', () => {
    const v = g(py('nǐ hǎo', '你好'), 'ni3 hao4')
    expect(v.errorType).toBe('pinyin.wrong-tone')
    expect(v.message).toMatch(/second syllable is \*\*hǎo\*\* \(third tone\); you wrote the fourth tone/)
    expect(v.tones).toEqual([{ expected: 3, given: 3, ok: true }, { expected: 3, given: 4, ok: false }])
  })
  it('a tone left out is a missing tone', () => {
    const v = g(py('xiè xie', '谢谢'), 'xie xie')
    expect(v.errorType).toBe('pinyin.missing-tone')
  })
  it('zh/z, ch/q and the like are a wrong initial; -n/-ng and ü/u a wrong final', () => {
    expect(g(py('zhī dào', '知道'), 'zi1 dao4').errorType).toBe('pinyin.wrong-initial')
    expect(g(py('chī', '吃'), 'qi1').errorType).toBe('pinyin.wrong-initial')
    expect(g(py('zhōng guó', '中国'), 'zhon1 guo2').errorType).toBe('pinyin.wrong-final')
    expect(g(py('lǜ sè', '绿色'), 'lu4 se4').errorType).toBe('pinyin.wrong-final')
    expect(g(py('nǐ hǎo', '你好'), 'wo3 men5').errorType).toBe('pinyin.wrong-syllable')
  })
  it('splits ambiguous input the way the expected answer is split', () => {
    expect(parseAnswer('xian1', SYLLABLES, [{ s: 'xi', t: 1 }, { s: 'an', t: 1 }])?.map((x) => x.s)).toEqual(['xi', 'an'])
    expect(parseAnswer('xian1', SYLLABLES, [{ s: 'xian', t: 1 }])?.map((x) => x.s)).toEqual(['xian'])
    expect(parseAnswer('xi1an1', SYLLABLES)?.map((x) => x.s)).toEqual(['xi', 'an'])
  })
  it('a polyphone is graded by the word’s own reading; the other reading is named', () => {
    const chang: Word = { id: '长', hanzi: '长', pinyin: 'cháng', num: 'chang2', level: 'L1', pos: [], gloss: 'long', meanings: ['long'], chars: ['长'], readings: [{ pinyin: 'zhǎng', num: 'zhang3', meanings: ['to grow'] }] }
    const v = grade(py('cháng', '长', { target: { lex: '长' } }), { kind: 'text', text: 'zhang3' }, { syllables: SYLLABLES, words: new Map([['长', chang]]) })
    expect(v.correct).toBe(false)
    expect(v.errorType).toBe('pinyin.other-reading')
    expect(v.message).toMatch(/zhǎng/)
  })
  it('3-3 sandhi runs and 一 before each tone', () => {
    expect([...allowedTones([{ s: 'wo', t: 3 }, { s: 'hen', t: 3 }, { s: 'hao', t: 3 }], ['我', '很', '好'])[1]!]).toContain(2)
    expect([...allowedTones([{ s: 'yi', t: 1 }, { s: 'bai', t: 3 }], ['一', '百'])[0]!]).toContain(4)
  })
})

describe('other item types', () => {
  it('tone buttons accept the citation tone or the one you hear', () => {
    const it: ExerciseItem = { id: 't:tone', type: 'tone', level: 'L1', tags: ['tones'], prompt: { audio: '你好' }, syllables: [{ s: 'ni', t: 3, hz: '你' }, { s: 'hao', t: 3, hz: '好' }] }
    expect(grade(it, { kind: 'tones', tones: [3, 3] }).correct).toBe(true)
    const heard = grade(it, { kind: 'tones', tones: [2, 3] })
    expect(heard.correct).toBe(true)
    expect(heard.note).toBe('sandhi')
    const bad = grade(it, { kind: 'tones', tones: [1, 3] })
    expect(bad.correct).toBe(false)
    expect(bad.tones![0]).toEqual({ expected: 3, given: 1, ok: false })
  })
  it('a hanzi pick carries its distractor’s diagnosis', () => {
    const it: ExerciseItem = { id: 't:pick', type: 'hanzi-pick', level: 'L1', tags: ['chars.lookalike'], prompt: { en: 'already' }, accept: ['已'], distractors: [{ zh: '己', error: 'hanzi.look-alike' }, { zh: '以', error: 'hanzi.homophone' }] }
    expect(grade(it, { kind: 'choice', value: '已' }).correct).toBe(true)
    expect(grade(it, { kind: 'choice', value: '己' }).errorType).toBe('hanzi.look-alike')
    expect(grade(it, { kind: 'choice', value: '以' }).errorType).toBe('hanzi.homophone')
  })
  it('handwriting: up to two stroke slips pass; more, or asking to be shown, fail', () => {
    const it: ExerciseItem = { id: 't:w', type: 'write', level: 'L1', tags: ['write'], prompt: {}, target: { lex: '书', char: '书' } }
    expect(grade(it, { kind: 'write', mistakes: 0, shown: false }).correct).toBe(true)
    expect(grade(it, { kind: 'write', mistakes: 2, shown: false }).correct).toBe(true)
    expect(grade(it, { kind: 'write', mistakes: 3, shown: false }).errorType).toBe('write.strokes')
    expect(grade(it, { kind: 'write', mistakes: 0, shown: true }).correct).toBe(false)
  })
  it('hanzi answers ignore spaces, punctuation and width; tiles must make the sentence', () => {
    expect(normalizeHanzi('我 爱 你！')).toBe('我爱你')
    const it: ExerciseItem = { id: 't:tiles', type: 'tiles', level: 'L1', tags: ['vocab'], prompt: {}, accept: ['我爱你'], tiles: ['我', '爱', '你'] }
    expect(grade(it, { kind: 'tiles', tiles: ['我', '爱', '你'] }).correct).toBe(true)
    expect(grade(it, { kind: 'tiles', tiles: ['你', '爱', '我'] }).errorType).toBe('grammar.word-order')
  })
  it('dictation in characters is marked character by character', () => {
    const it: ExerciseItem = { id: 't:d', type: 'dictation', level: 'L1', tags: ['vocab'], prompt: { audio: '我爱你', py: 'wǒ ài nǐ' }, accept: ['我爱你。'] }
    expect(grade(it, { kind: 'text', text: '我爱你' }, ctx).correct).toBe(true)
    const v = grade(it, { kind: 'text', text: '我哎你' }, ctx)
    expect(v.correct).toBe(false)
    expect(v.diff?.find((t) => t.status === 'wrong')).toMatchObject({ text: '哎', expected: '爱' })
    expect(grade(it, { kind: 'text', text: 'wo3 ai4 ni3' }, ctx).correct).toBe(true)
  })
})
