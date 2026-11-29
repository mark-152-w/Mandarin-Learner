// "Download for offline": fetches the runtime-cached stroke data (HSK 5–9 characters) through the service worker,
// whose CacheFirst route for /strokes/ext/ stores every response in the `strokes-ext` cache. Everything else the
// course needs is precached. The download is a module store, so it keeps going while the learner leaves Settings.
import { useSyncExternalStore } from 'react'
import { getKV, setKV } from '../db/db'
import { requestPersistence } from './pwa'

export const STROKES_CACHE = 'strokes-ext'
const KV_KEY = 'offline:strokes'
const CONCURRENCY = 6

export interface DownloadState {
  status: 'idle' | 'running' | 'done' | 'cancelled' | 'error'
  done: number
  total: number
  message?: string
}
/** What is remembered once a download finished. */
export interface DownloadRecord {
  ts: number
  count: number
}

let state: DownloadState = { status: 'idle', done: 0, total: 0 }
let abort: AbortController | null = null
const listeners = new Set<() => void>()
const set = (s: DownloadState) => {
  state = s
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l))
export const useDownload = (): DownloadState => useSyncExternalStore(subscribe, () => state)

const base = () => import.meta.env.BASE_URL

/** The characters whose strokes are not precached (public/data/strokes-ext.json, written at build time). */
export async function extChars(): Promise<string[]> {
  const r = await fetch(`${base()}data/strokes-ext.json`)
  if (!r.ok) throw new Error('character list unavailable')
  return Array.from(((await r.json()) as { chars: string }).chars)
}

let extSet: Promise<Set<string>> | null = null
/** The same list as a set (cached): which characters' strokes are in ext/ rather than core/. */
export function extCharSet(): Promise<Set<string>> {
  extSet ??= extChars().then((c) => new Set(c))
  extSet.catch(() => (extSet = null))
  return extSet
}

export const loadRecord = () => getKV<DownloadRecord | null>(KV_KEY, null)

/** How many stroke files the cache holds right now. */
export async function cachedCount(): Promise<number> {
  if (typeof caches === 'undefined') return 0
  try {
    return (await (await caches.open(STROKES_CACHE)).keys()).length
  } catch {
    return 0
  }
}

/** Storage used and available to this origin, if the browser says. */
export async function storageEstimate(): Promise<{ usage: number; quota: number; persisted: boolean | null } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null
  try {
    const e = await navigator.storage.estimate()
    const persisted = (await navigator.storage.persisted?.()) ?? null
    return { usage: e.usage ?? 0, quota: e.quota ?? 0, persisted }
  } catch {
    return null
  }
}

export const formatBytes = (n: number): string => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

/** True when a service worker controls this page: only then do fetches land in its caches. */
export const workerActive = () => typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller

export function cancelDownload(): void {
  abort?.abort()
}

export async function startDownload(): Promise<void> {
  if (state.status === 'running') return
  if (!workerActive()) return set({ status: 'error', done: 0, total: 0, message: 'The offline service is not active yet. Reload the app once, then try again.' })
  requestPersistence() // a user action: now is the moment to ask the browser to keep this data
  abort = new AbortController()
  const { signal } = abort
  try {
    const chars = await extChars()
    set({ status: 'running', done: 0, total: chars.length })
    let next = 0
    let failed = 0
    let done = 0
    const worker = async () => {
      while (!signal.aborted) {
        const c = chars[next++]
        if (c === undefined) return
        try {
          const r = await fetch(`${base()}strokes/ext/${c}.json`, { signal })
          if (!r.ok) failed++
          else await r.arrayBuffer() // the worker caches the response once it has been read
        } catch (e) {
          if (signal.aborted) return
          failed++
          if (failed > 20 && !navigator.onLine) throw e
        }
        done++
        if (done % 10 === 0 || done === chars.length) set({ status: 'running', done, total: chars.length })
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker))
    if (signal.aborted) return set({ status: 'cancelled', done, total: chars.length })
    // the worker stores a response just after handing it over: give the last writes a moment to land
    let count = await cachedCount()
    for (let i = 0; i < 10 && count < chars.length; i++) {
      await new Promise((r) => setTimeout(r, 300))
      count = await cachedCount()
    }
    if (failed || count < chars.length) {
      return set({ status: 'error', done, total: chars.length, message: `${count} of ${chars.length} characters saved. Go online and try again to fetch the rest.` })
    }
    await setKV<DownloadRecord>(KV_KEY, { ts: Date.now(), count })
    set({ status: 'done', done, total: chars.length })
  } catch (e) {
    set({ status: 'error', done: state.done, total: state.total, message: navigator.onLine ? `The download stopped: ${(e as Error).message}` : 'You are offline. Connect and try again.' })
  }
}
