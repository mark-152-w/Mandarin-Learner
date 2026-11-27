import { describe, expect, it } from 'vitest'
import { normaliseTyped, parseWugniu, plainWugniu, sandhiContour, syllableDiagnosis, toneless } from './wugniu'
import { grade } from '../engine/grader'
import type { ExerciseItem } from '../types/content.gen'

describe('Wugniu', () => {
  it('reads Wiktionary notation: domains, their tone, later syllables’ own tones', () => {
    const d = parseWugniu('⁶zaon-he₅-gnin₆ ⁰va')
    expect(d).toHaveLength(2)
    expect(d[0]!.tone).toBe(6)
    expect(d[0]!.syllables.map((s) => [s.s, s.t])).toEqual([['zaon', 6], ['he', 5], ['gnin', 6]])
    expect(d[1]!.tone).toBe(0)
    expect(toneless('⁶zaon-he₅-gnin₆ ⁰va')).toBe('zaon he gnin va')
    expect(plainWugniu('⁶zaon-he₅ ⁵hau')).toBe('zaon-he hau')
  })

  it('applies left-prominent sandhi from the first syllable (Xu & Tang 1988)', () => {
    expect(sandhiContour(1, 2)).toEqual(['55', '21']) // 中国
    expect(sandhiContour(8, 3)).toEqual(['11', '22', '23']) // 十三点
    expect(sandhiContour(6, 3)).toEqual(['22', '55', '21']) // 上海人
    expect(sandhiContour(5, 1)).toEqual(['334'])
    expect(sandhiContour(1, 6)).toEqual(['55', '33', '33', '33', '33', '21'])
    expect(sandhiContour(0, 2)).toBeNull()
  })

  it('normalises typed answers', () => {
    expect(normaliseTyped('Zaon-he5 Hau')).toBe('zaon he hau')
    expect(normaliseTyped('  non   hau  ')).toBe('non hau')
  })

  it('names voicing, glottal-stop and aspiration slips', () => {
    expect(syllableDiagnosis('pu', 'bu')).toMatch(/voiced/)
    expect(syllableDiagnosis('chi', 'chiq')).toMatch(/glottal/)
    expect(syllableDiagnosis('pa', 'pha')).toMatch(/aspirated/)
    expect(syllableDiagnosis('xx', 'bu')).toBeNull()
  })

  it('grades typed Wugniu without tones', () => {
    const it: ExerciseItem = { id: 't', type: 'wugniu', level: 'S1', tags: ['wu'], prompt: { wu: '上海' }, accept: ['zaon he'] }
    expect(grade(it, { kind: 'text', text: 'zaon-he' }).correct).toBe(true)
    expect(grade(it, { kind: 'text', text: 'zaon6 he5' }).correct).toBe(true)
    const wrong = grade(it, { kind: 'text', text: 'saon he' })
    expect(wrong.correct).toBe(false)
    expect(wrong.errorType).toBe('wu.voicing')
  })
})
