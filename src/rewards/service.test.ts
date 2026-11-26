import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ExerciseItem } from '../types/content.gen'
import { db, LongmenDB, useDatabase } from '../db/db'
import { exportProgress, importProgress, parseBackup, BackupError, resetProgress } from '../db/backup'
import { loadSettings, updateSettings } from '../db/settings'
import { getProfile, getStats, masteryKeys, onAppOpen, RewardSession, saveProfile, updateMastery, DEFAULT_PROFILE } from './service'
import { comboMultiplier } from './xp'

let n = 0
beforeEach(async () => {
  useDatabase(new LongmenDB(`test-${++n}`))
  await onAppOpen(T0, () => 0.99)
})

const T0 = new Date(2026, 2, 10, 12).getTime() // a Tuesday, local noon
const item = (i: number, type: ExerciseItem['type'] = 'pinyin'): ExerciseItem => ({
  id: `t:${i}`, type, level: 'L2', tags: ['vocab'], vocab: ['书'], prompt: {}, accept: ['shū'],
})
const ok = { correct: true, expected: 'shū' }
const bad = { correct: false, expected: 'shū', errorType: 'pinyin.wrong-tone' }

async function play(s: RewardSession, results: boolean[], start = T0, typeOf: (i: number) => ExerciseItem['type'] = () => 'pinyin') {
  let t = start
  const effects = []
  for (let i = 0; i < results.length; i++) {
    t += 5000
    effects.push(await s.answer({ item: item(i, typeOf(i)), verdict: results[i] ? ok : bad, ms: 4000, golden: false, now: t }))
  }
  return { effects, t }
}

describe('reward session', () => {
  it('a session finishes once; one the learner walked away from keeps its streak day but deals no chest', async () => {
    const s = new RewardSession('practice', T0)
    const { t } = await play(s, Array<boolean>(10).fill(true))
    const end = await s.finish(t, { chest: false })
    expect(end!.chest).toBeNull()
    expect(end!.streak.current).toBe(1)
    expect(await s.finish(t + 1000)).toBeNull()
    expect(await db.sessions.count()).toBe(1)
    expect((await getStats()).chests ?? 0).toBe(0)
  })

  it('combos build and reset; XP accrues to the profile and the day', async () => {
    const s = new RewardSession('practice', T0)
    const { effects } = await play(s, [true, true, true, true, true, false, true])
    expect(effects.map((e) => e.combo)).toEqual([1, 2, 3, 4, 5, 0, 1])
    expect(effects[4]!.comboUp).toBe(true)
    expect(effects[4]!.multiplier).toBe(comboMultiplier(5))
    expect(effects[5]!.xp).toBe(0)
    const p = await getProfile()
    expect(p.xp).toBeGreaterThanOrEqual(s.xp)
    const day = (await db.days.toArray())[0]!
    expect(day.answers).toBe(7)
    expect(day.correct).toBe(6)
  })

  it('a wrong guess before the answer was taught costs nothing; a right one pays', async () => {
    const s = new RewardSession('review', T0)
    await play(s, [true, true])
    const guess = { ...item(9, 'choice'), pretest: true }
    const miss = await s.answer({ item: guess, verdict: bad, ms: 4000, golden: false, now: T0 + 20_000 })
    expect(miss).toMatchObject({ xp: 0, combo: 2 })
    expect(await db.attempts.count()).toBe(2)
    expect(await db.mastery.get('err:pinyin.wrong-tone')).toBeUndefined()
    const hit = await s.answer({ item: { ...guess, id: 't:10' }, verdict: ok, ms: 4000, golden: false, now: T0 + 30_000 })
    expect(hit.combo).toBe(3)
    expect(hit.xp).toBeGreaterThan(0)
  })

  it('no XP for repeating the same item inside the window', async () => {
    const s = new RewardSession('practice', T0)
    const a = await s.answer({ item: item(1), verdict: ok, ms: 3000, golden: false, now: T0 + 1000 })
    const b = await s.answer({ item: item(1), verdict: ok, ms: 3000, golden: false, now: T0 + 60000 })
    const c = await s.answer({ item: item(1), verdict: ok, ms: 3000, golden: false, now: T0 + 11 * 60000 })
    expect(a.xp).toBeGreaterThan(0)
    expect(b.repeat).toBe(true)
    expect(b.xp).toBe(0)
    expect(c.xp).toBeGreaterThan(0)
  })

  it('updates the learner model: tags, words, error types', async () => {
    const s = new RewardSession('practice', T0)
    await play(s, [true, false, true])
    expect((await db.mastery.get('tag:vocab'))!.attempts).toBe(3)
    expect((await db.mastery.get('lex:书'))!.correct).toBe(2)
    expect((await db.mastery.get('err:pinyin.wrong-tone'))!.attempts).toBe(1)
    expect(await db.attempts.count()).toBe(3)
  })

  it('finishing a good session extends the streak, opens a chest, unlocks achievements', async () => {
    const s = new RewardSession('practice', T0)
    const { t } = await play(s, Array(10).fill(true))
    const end = (await s.finish(t))!
    expect(end.answered).toBe(10)
    expect(end.accuracy).toBe(1)
    expect(end.chest).not.toBeNull()
    expect(end.streak.current).toBe(1)
    const ids = end.achievements.map((a) => a.id)
    expect(ids).toContain('first-step')
    expect(ids).toContain('session-1')
    expect(ids).toContain('perfect-1')
    expect(ids).toContain('combo-10')
    const stats = await getStats()
    expect(stats.sessions).toBe(1)
    expect(stats.perfectSessions).toBe(1)
    expect(stats.bestCombo).toBe(10)
  })

  it('short sessions get no chest and do not count for the streak', async () => {
    const s = new RewardSession('practice', T0)
    const { t } = await play(s, [true, true, true])
    const end = (await s.finish(t))!
    expect(end.chest).toBeNull()
    expect(end.streak.extended).toBe(false)
  })

  it('quests progress and pay out', async () => {
    const quests = await db.quests.toArray()
    expect(quests).toHaveLength(4)
    const s = new RewardSession('practice', T0)
    await play(s, Array(30).fill(true))
    const after = await db.quests.toArray()
    expect(after.some((q) => q.progress > 0)).toBe(true)
  })
})

describe('learner model helpers', () => {
  it('EWMA mastery moves towards recent results', () => {
    let m = updateMastery(undefined, 'tag:x', 'tag', true, 0)
    expect(m.score).toBe(1)
    m = updateMastery(m, 'tag:x', 'tag', false, 1)
    expect(m.score).toBe(0.75)
    expect(m.attempts).toBe(2)
  })
  it('a write item tracks its character', () => {
    const keys = masteryKeys({ ...item(1, 'write'), target: { lex: '书', char: '书' } })
    expect(keys.map((k) => k.key)).toEqual(['tag:vocab', 'lex:书', 'char:书'])
  })
})

describe('tones and characters', () => {
  const tone = (i: number): ExerciseItem => ({ id: `tone:${i}`, type: 'tone', level: 'L1', tags: ['tones'], prompt: {}, syllables: [{ s: 'ma', t: 3 }] })
  it('counts tones per tone, a confusion matrix, and a perfect tone round', async () => {
    const s = new RewardSession('trainer-tones', T0)
    let t = T0
    for (let i = 0; i < 20; i++) {
      t += 4000
      await s.answer({ item: tone(i), verdict: { correct: true, expected: 'mǎ', tones: [{ expected: 3, ok: true }] }, ms: 3000, golden: false, now: t })
    }
    await s.finish(t + 1000)
    const st = await getStats()
    expect(st.toneCorrect).toBe(20)
    expect(st.tone_3).toBe(20)
    expect(st.perfectToneRound).toBe(1)
    expect((await db.mastery.get('tone:3'))!.attempts).toBe(20)
    const s2 = new RewardSession('trainer-tones', t + 5000)
    await s2.answer({ item: tone(99), verdict: { correct: false, expected: 'mǎ', tones: [{ expected: 3, given: 2, ok: false }] }, ms: 3000, golden: false, now: t + 9000 })
    expect((await getStats()).tconf_3_2).toBe(1)
  })
  it('a character counts as written from memory once, however often it is written', async () => {
    const w: ExerciseItem = { id: 'write:书', type: 'write', level: 'L1', tags: ['write'], prompt: {}, target: { lex: '书', char: '书' } }
    const s = new RewardSession('practice', T0)
    await s.answer({ item: w, verdict: ok, ms: 3000, golden: false, now: T0 + 1000 })
    await s.answer({ item: { ...w, id: 'write:书:2' }, verdict: ok, ms: 3000, golden: false, now: T0 + 20 * 60000 })
    expect((await getStats()).charsWritten).toBe(1)
  })
  it('Shanghainese items count for the Wu quests and achievements', async () => {
    const s = new RewardSession('wu', T0)
    await s.answer({ item: { ...item(1, 'choice'), level: 'S1' }, verdict: ok, ms: 3000, golden: false, now: T0 + 1000 })
    expect((await getStats()).wuCorrect).toBe(1)
  })
})

describe('settings and backup', () => {
  it('settings merge with defaults', async () => {
    await updateSettings({ ruby: 'never' })
    const s = await loadSettings()
    expect(s.ruby).toBe('never')
    expect(s.toneColors).toBe(true)
    expect(s.dailyGoalMinutes).toBe(20)
  })

  it('export → reset → import round-trips everything', async () => {
    const s = new RewardSession('practice', T0)
    const { t } = await play(s, Array(9).fill(true))
    await s.finish(t)
    await saveProfile({ ...(await getProfile()), skin: 'porcelain' })
    const backup = await exportProgress()
    const text = JSON.stringify(backup)
    await resetProgress()
    expect(await db.attempts.count()).toBe(0)
    expect((await getProfile()).xp).toBe(DEFAULT_PROFILE.xp)
    await importProgress(parseBackup(text))
    expect(await db.attempts.count()).toBe(9)
    expect((await getProfile()).skin).toBe('porcelain')
    expect(JSON.parse(JSON.stringify(await exportProgress())).tables).toEqual(JSON.parse(text).tables)
  })

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"other"}')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"longmen","version":99,"tables":{}}')).toThrow(/newer version/)
    expect(() => parseBackup('{"app":"longmen","version":1,"tables":{"evil":[]}}')).toThrow(/Unknown table/)
    expect(() => parseBackup('{"app":"longmen","version":1,"tables":{"srs":[null]}}')).toThrow(/row 1 is malformed/)
    expect(() => parseBackup('{"app":"longmen","version":1,"tables":{"kv":[{"value":1}]}}')).toThrow(/missing "key"/)
  })
})
