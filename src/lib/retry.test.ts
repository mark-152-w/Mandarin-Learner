import { describe, expect, it } from 'vitest'
import { once, withRetry } from './retry'
import { clearLoadFailure, isDownloadError, noteLoadFailure } from './loadFailure'

const dropped = () => new TypeError('Failed to fetch dynamically imported module: https://x/assets/lex/L1-abc.js')

describe('downloads', () => {
  it('a dropped download is retried and succeeds', async () => {
    let n = 0
    const v = await withRetry(async () => (n++ < 2 ? Promise.reject(dropped()) : 'ok'), [1, 1])
    expect([v, n]).toEqual(['ok', 3])
  })
  it('a failure that sticks is thrown after the retries', async () => {
    let n = 0
    await expect(withRetry(async () => Promise.reject((n++, dropped())), [1, 1])).rejects.toThrow('Failed to fetch')
    expect(n).toBe(3)
  })
  it('a memoised download forgets a failure, so the next call tries again', async () => {
    let n = 0
    const load = once(async () => {
      n++
      if (n <= 3) throw dropped()
      return 'ok'
    })
    await expect(load()).rejects.toThrow()
    expect(await load()).toBe('ok')
    expect(await load()).toBe('ok')
    expect(n).toBe(4)
  })
  it('only download errors count as a failed download', () => {
    expect(isDownloadError(dropped())).toBe(true)
    expect(isDownloadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isDownloadError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false)
    clearLoadFailure()
    noteLoadFailure(new Error('a bug, not a download'))
  })
})
