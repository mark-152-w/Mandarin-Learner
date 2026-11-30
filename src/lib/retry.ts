// Downloads that fail are retried, and a failure that sticks is shown, never a page left on "Loading…" for good.
// Data files (word lists, sentences, stories…) are fetched on first use; before the offline copy is complete (the
// first day, or after iOS clears a site's storage) a patchy connection drops some of them.
import { noteLoadFailure } from './loadFailure'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Run `load`, retrying after each delay while it fails; a final failure is reported (the app shows a banner)
 *  unless `report` is false (a page chunk: its ErrorBoundary says so instead). */
export async function withRetry<T>(load: () => Promise<T>, delays: readonly number[] = [400, 1500], report = true): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await load()
    } catch (err) {
      if (i >= delays.length) {
        if (report) noteLoadFailure(err)
        throw err
      }
      await wait(delays[i]!)
    }
  }
}

/** A memoised download that forgets a failure, so the next call tries again. */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null
  return () => {
    p ??= withRetry(load)
    p.catch(() => (p = null))
    return p
  }
}
