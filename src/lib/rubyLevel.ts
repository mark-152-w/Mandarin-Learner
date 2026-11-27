// The learner's level for the 'auto' pinyin setting, kept in a module store (one live query for every <Zh>).
// HSK 1–2: pinyin over everything; HSK 3–4: only over words not yet known; HSK 5 and up: tap to reveal.
import { liveQuery } from 'dexie'
import { useSyncExternalStore } from 'react'
import { learnerLevel } from './learner'
import type { HskLevel } from './lexicon'

export type ResolvedRuby = 'always' | 'new' | 'tap'
export const rubyForLevel = (lv: HskLevel): ResolvedRuby => (lv === 'L1' || lv === 'L2' ? 'always' : lv === 'L3' || lv === 'L4' ? 'new' : 'tap')

let level: HskLevel = 'L1'
const listeners = new Set<() => void>()
let started = false
function start() {
  if (started || typeof indexedDB === 'undefined') return
  started = true
  liveQuery(() => learnerLevel()).subscribe({
    next: (lv) => {
      if (lv === level) return
      level = lv
      listeners.forEach((l) => l())
    },
    error: () => {},
  })
}
function subscribe(l: () => void) {
  start()
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useAutoRuby = (): ResolvedRuby => rubyForLevel(useSyncExternalStore(subscribe, () => level, () => level))
