// "Part of the app didn't download": a module store the shell's banner reads (App.tsx, LoadFailureBanner). Fed by
// withRetry's final failures, and by any unhandled failed download (a page chunk, a data file a page loads itself).
import { useSyncExternalStore } from 'react'

let failed = false
const listeners = new Set<() => void>()

/** Messages browsers give a module or chunk that couldn't be fetched (Chrome, Safari, Firefox, Vite's preloader). */
const DOWNLOAD_ERROR = /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS|Failed to fetch|NetworkError|Load failed/i

export const isDownloadError = (err: unknown) => DOWNLOAD_ERROR.test(err instanceof Error ? `${err.name} ${err.message}` : String(err))

export function noteLoadFailure(err?: unknown) {
  if (err !== undefined && !isDownloadError(err)) return
  if (failed) return
  failed = true
  listeners.forEach((l) => l())
}

export function clearLoadFailure() {
  failed = false
  listeners.forEach((l) => l())
}

export const useLoadFailure = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => failed,
    () => false,
  )

/** Catch the failures nobody handled (a page's own `void load().then(set)`), so they show instead of hanging. Not
 *  Vite's `vite:preloadError`: it fires on the first failure, before withRetry has tried again. */
export function listenForLoadFailures() {
  window.addEventListener('unhandledrejection', (e) => noteLoadFailure(e.reason))
}
