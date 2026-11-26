import { describe, expect, it } from 'vitest'
import { alignRuby } from '../components/Zh'

describe('ruby alignment', () => {
  it('pairs each character with its syllable and leaves punctuation bare', () => {
    expect(alignRuby('你好！', 'nǐ hǎo!')).toEqual([{ ch: '你', py: 'nǐ' }, { ch: '好', py: 'hǎo' }, { ch: '！' }])
  })
  it('gives up when the counts differ', () => {
    expect(alignRuby('你好', 'nǐ')).toBeNull()
  })
})
