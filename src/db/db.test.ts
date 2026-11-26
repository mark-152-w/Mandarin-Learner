import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { LongmenDB, TABLES, useDatabase } from './db'

describe('database', () => {
  it('opens as version 1 with every table, and attempts are searchable by word', async () => {
    const db = new LongmenDB('db-test')
    useDatabase(db)
    await db.open()
    expect(db.verno).toBe(1)
    expect(db.tables.map((t) => t.name).sort()).toEqual([...TABLES].sort())
    await db.attempts.bulkAdd([
      { ts: 1, item: 'gen:mean:你好', type: 'choice', level: 'L1', tags: [], lex: '你好', correct: true, ms: 1, xp: 1 },
      { ts: 2, item: 'gen:mean:你', type: 'choice', level: 'L1', tags: [], lex: '你', correct: true, ms: 1, xp: 1 },
    ])
    expect(await db.attempts.where('lex').equals('你').count()).toBe(1)
  })
})
