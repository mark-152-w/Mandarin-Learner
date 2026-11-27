// Shanghainese phrases (content/wu/*.json) and their licensed recordings (public/wu/phrases/manifest.json).
import type { WuPhraseFile } from '../types/content.gen'

export type WuPhrase = WuPhraseFile['items'][number]

const files = import.meta.glob<{ default: WuPhraseFile }>('../data/content/wu/*.json')
let phrases: Promise<WuPhrase[]> | null = null
/** Every phrase, S1 before S2, in file order. */
export function loadWuPhrases(): Promise<WuPhrase[]> {
  phrases ??= Promise.all(Object.values(files).map((f) => f())).then((ms) => ms.flatMap((m) => m.default.items).sort((a, b) => a.level.localeCompare(b.level)))
  return phrases
}

export interface Recording {
  file: string
  speaker: string
  licence: string
  date?: string
}
let manifest: Promise<Record<string, Recording>> | null = null
/** Recorded phrases by id. Empty until a native speaker's recordings are added (Settings → Record Shanghainese). */
export function loadRecordings(): Promise<Record<string, Recording>> {
  manifest ??= fetch(`${import.meta.env.BASE_URL}wu/phrases/manifest.json`)
    .then((r) => (r.ok ? r.json() : { recordings: {} }))
    .then((m: { recordings?: Record<string, Recording> }) => m.recordings ?? {})
    .catch(() => ({}))
  return manifest
}
export const recordingUrl = (r: Recording) => `${import.meta.env.BASE_URL}wu/phrases/${r.file}`
