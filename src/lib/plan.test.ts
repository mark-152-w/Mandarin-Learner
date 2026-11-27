import { describe, expect, it } from 'vitest'
import { UNITS } from './content'
import { coverageOf, planSteps } from './plan'

const base = { due: 0, doneKinds: new Set<string>(), progress: { lessons: {}, units: {} }, tagMastery: [], features: new Set(['vocab', 'course', 'trainers']) }

describe('the daily plan', () => {
  it('reviews, then the next lesson, then a tone drill; steps tick off by session kind', () => {
    const steps = planSteps({ ...base, due: 12, next: UNITS[0] })
    expect(steps.map((s) => s.id)).toEqual(['review', 'course', 'tones'])
    expect(steps[1]!.to).toBe('/lesson/l1-00-1/read')
    const later = planSteps({ ...base, due: 12, next: UNITS[0], doneKinds: new Set(['review', 'lesson']) })
    expect(later.filter((s) => s.done).map((s) => s.id)).toEqual(['review', 'course'])
  })
  it('names the checkpoint once every lesson is done', () => {
    const u = UNITS[0]!
    const lessons = Object.fromEntries(u.lessons.map((l) => [l.id, 1]))
    expect(planSteps({ ...base, next: u, progress: { lessons, units: {} } }).find((s) => s.id === 'course')!.to).toBe(`/lesson/${u.id}/checkpoint`)
  })
  it('coverage grows with the words known', () => {
    expect(coverageOf(0)).toBe(0)
    expect(coverageOf(1000)).toBeGreaterThan(coverageOf(500))
    expect(coverageOf(1000)).toBeGreaterThan(0.7)
    expect(coverageOf(1e6)).toBeLessThanOrEqual(1)
  })
})
