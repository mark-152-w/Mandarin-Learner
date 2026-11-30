// Refits the forgetting curve off the main thread. A year's review log is tens of thousands of rows: reading them
// (structured-clone deserialisation) and replaying them through FSRS took seconds of a phone's UI thread at the end
// of every review session. The worker reads IndexedDB itself (plain API, no Dexie) and posts back two small objects;
// the page stores them (memory.ts: refitMemory).
import { State, type SrsReviewLog } from './fsrs'
import { analyseMemory } from './memoryModel'

export interface RefitRequest {
  db: string
  now: number
}

const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((res, rej) => {
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })

self.onmessage = async (e: MessageEvent<RefitRequest>) => {
  try {
    const open = indexedDB.open(e.data.db)
    const idb = await request(open)
    const tx = idb.transaction(['reviews', 'srs'], 'readonly')
    const [logs, cards] = await Promise.all([
      request(tx.objectStore('reviews').getAll() as IDBRequest<SrsReviewLog[]>),
      request(tx.objectStore('srs').index('state').getAll(State.Review) as IDBRequest<{ stability: number }[]>),
    ])
    idb.close()
    self.postMessage({ ok: true, ...analyseMemory(logs, cards.map((c) => c.stability), e.data.now) })
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) })
  }
}
