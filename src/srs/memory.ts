// A forgetting curve fitted to the learner. FSRS's default parameters describe an average learner. This finds one
// number, the learner's memory strength k: how much longer (k > 1) or shorter (k < 1) their memories last than FSRS
// predicts. It's a maximum-likelihood fit over their own reviews, with a prior that keeps k near 1 until the
// evidence says otherwise. The scheduler then aims at the requested retention that makes the learner's *actual*
// retention match the target they chose.
import { db, getKV } from '../db/db'
import { loadSettings } from '../db/settings'
import { State } from './fsrs'
import { analyseMemory, retentionFor, usableK, type CurveReport, type MemoryFit } from './memoryModel'

export * from './memoryModel'

export const getFit = () => getKV<MemoryFit | null>('memory:fit', null)

export const getMemoryReport = () => getKV<CurveReport | null>('memory:report', null)

type Analysis = ReturnType<typeof analyseMemory>

/** The fit and the /stats curve, in a Web Worker where there is one (tests and old browsers compute it here). */
function analyse(now: number): Promise<Analysis> {
  const here = async () => {
    const [logs, cards] = await Promise.all([db.reviews.toArray(), db.srs.where('state').equals(State.Review).toArray()])
    return analyseMemory(logs, cards.map((c) => c.stability), now)
  }
  if (typeof Worker === 'undefined') return here()
  return new Promise<Analysis>((resolve) => {
    let w: Worker
    try {
      w = new Worker(new URL('./memory.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      return resolve(here())
    }
    w.onmessage = (e: MessageEvent<({ ok: true } & Analysis) | { ok: false; error: string }>) => {
      w.terminate()
      resolve(e.data.ok ? { fit: e.data.fit, report: e.data.report } : here())
    }
    w.onerror = (e) => {
      e.preventDefault()
      w.terminate()
      resolve(here())
    }
    w.postMessage({ db: db.name, now })
  })
}

/** Refit from the whole review log and store the fit and the /stats curve (after a review session). */
export async function refitMemory(now: number): Promise<MemoryFit> {
  const { fit, report } = await analyse(now)
  await db.kv.bulkPut([
    { key: 'memory:fit', value: fit },
    { key: 'memory:report', value: report },
  ])
  return fit
}

/** The retention the scheduler should request now: the learner's target, corrected by their fitted strength. */
export async function effectiveRetention(): Promise<number> {
  const [settings, fit] = await Promise.all([loadSettings(), getFit()])
  return retentionFor(settings.retention, usableK(fit))
}
