import { describe, expect, it } from 'vitest'
import type { Day, Mastery } from '../db/db'
import { calendar, toneAccuracy, toneConfusions, topErrors, totals, weakTags, weeklyXp } from './statsData'

const d = (day: string, answers: number, xp = answers * 10): Day => ({ day, answers, correct: Math.round(answers * 0.8), seconds: answers * 20, xp, sessions: 1 })
const days = [d('2026-10-26', 40), d('2026-10-20', 10), d('2026-09-01', 5)]

describe('stats', () => {
  it('lays out a Monday-first calendar ending this week, with quartile levels', () => {
    const cols = calendar(days, '2026-10-26', 18)
    expect(cols).toHaveLength(18)
    expect(cols.every((c) => c.length === 7)).toBe(true)
    const last = cols[17]!
    expect(last[0]!.day).toBe('2026-10-26') // a Monday
    expect(last[0]!.level).toBe(4)
    expect(last[1]!.future).toBe(true)
    expect(cols.flat().find((c) => c.day === '2026-10-20')!.level).toBe(1)
  })
  it('sums XP by week', () => {
    const w = weeklyXp(days, '2026-10-26', 3)
    expect(w.map((x) => x.xp)).toEqual([0, 100, 400])
    expect(w[2]!.week).toBe('2026-10-26')
  })
  it('totals, accuracy by tone and the commonest mistakes', () => {
    expect(totals(days)).toMatchObject({ answers: 55, activeDays: 3 })
    const m = (key: string, attempts: number, correct: number, score = 0): Mastery => ({ key, kind: key.split(':')[0] as Mastery['kind'], attempts, correct, score, last: 0 })
    const rows = [m('tone:3', 10, 4), m('tone:2', 5, 5), m('err:pinyin.wrong-tone', 7, 0), m('err:hanzi.homophone', 2, 0)]
    expect(toneAccuracy(rows).find((c) => c.tone === 3)).toMatchObject({ attempts: 10, correct: 4 })
    expect(toneAccuracy(rows).find((c) => c.tone === 4)).toMatchObject({ attempts: 0 })
    expect(topErrors(rows)[0]).toEqual({ id: 'pinyin.wrong-tone', count: 7 })
    expect(weakTags([m('tag:mw', 8, 4, 0.5), m('tag:vocab', 9, 1, 0.1), m('tag:mw.本', 9, 1, 0.1), m('tag:tones', 3, 0, 0)]).map((x) => x.key)).toEqual(['tag:mw'])
  })
  it('ranks tone confusions (2 heard as 3 is the classic)', () => {
    expect(toneConfusions({ tconf_2_3: 9, tconf_3_2: 4, tconf_1_4: 1, correct: 50 })).toEqual([
      { expected: 2, given: 3, count: 9 },
      { expected: 3, given: 2, count: 4 },
      { expected: 1, given: 4, count: 1 },
    ])
  })
})
