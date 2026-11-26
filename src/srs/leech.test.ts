import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, LongmenDB, useDatabase } from '../db/db'
import { newCard } from './fsrs'
import { getHook, LEECH_AGAIN, LEECH_LAPSES, leechesToRescue, markRescued, needsRescue, setHook } from './leech'

const T0 = new Date(2026, 3, 1, 10).getTime()
let n = 0
beforeEach(() => useDatabase(new LongmenDB(`leech-${++n}`)))

const card = (lex: string, dir: 'zh-en' | 'audio', lapses: number) => ({ ...newCard({ id: `vocab:${lex}:${dir}`, kind: 'vocab', dir, lex }, T0), lapses })

describe('leeches', () => {
  it('are rescued at the threshold, then only after more lapses', () => {
    expect(needsRescue(LEECH_LAPSES - 1)).toBe(false)
    expect(needsRescue(LEECH_LAPSES)).toBe(true)
    expect(needsRescue(LEECH_LAPSES + 1, LEECH_LAPSES)).toBe(false)
    expect(needsRescue(LEECH_LAPSES + LEECH_AGAIN, LEECH_LAPSES)).toBe(true)
  })
  it('are found among due cards by lapses across the word’s cards', async () => {
    await db.srs.bulkPut([card('书', 'zh-en', 3), card('书', 'audio', 3), card('学校', 'zh-en', 1), card('学校', 'audio', 1)])
    const due = await db.srs.toArray()
    expect(await leechesToRescue(due)).toEqual([{ lex: '书', lapses: 6 }])
    await markRescued('书', 6)
    expect(await leechesToRescue(due)).toEqual([])
  })
  it('keep the learner’s hook, and an empty hook removes it', async () => {
    await setHook('书', '  a book bound with a hook  ')
    expect(await getHook('书')).toBe('a book bound with a hook')
    await setHook('书', ' ')
    expect(await getHook('书')).toBe('')
  })
})
