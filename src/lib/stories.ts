// Graded reader: the story index, lazy story files, reading progress, and the Tatoeba sentence sets.
import { useLiveQuery } from 'dexie-react-hooks'
import type { Sentence, Story } from '../types/content.gen'
import { db, getKV, setKV } from '../db/db'
import { bumpStatsExternal, progressQuestsExternal } from '../rewards/service'
import storyIndex from '../data/stories-index.json'
import { loadSentences } from './sentences'
import type { HskLevel } from './lexicon'
import { withRetry } from './retry'

export interface StoryMeta {
  id: string
  kind: Story['kind']
  level: string
  title: { zh: string; py: string; en: string }
  /** A literary text's author (English). */
  author?: string
  sentences: number
  words: number
  questions: number
}
export const STORY_INDEX = storyIndex.stories as StoryMeta[]

const files = import.meta.glob<{ default: Story }>('../data/content/stories/*.json')
export async function loadStory(id: string): Promise<Story | null> {
  const f = files[`../data/content/stories/${id}.json`]
  return f ? (await withRetry(f)).default : null
}

export type Token = Story['sentences'][number]['tokens'][number]
export const isWord = (t: Token) => !!t.py
export const sentenceText = (tokens: Token[]) => tokens.map((t) => t.t).join('')

// ------------------------------------------------------------------ progress
export interface ReadProgress {
  /** First finished (questions answered, or a sentence set read). */
  read?: number
  best: number
}
export type ReaderProgress = Record<string, ReadProgress>
export const getReaderProgress = () => getKV<ReaderProgress>('reader', {})
export const useReaderProgress = (): ReaderProgress => useLiveQuery(async () => ((await db.kv.get('reader'))?.value as ReaderProgress) ?? {}, [], {} as ReaderProgress)

/** Record a finished text: the first time it counts towards the story stats, quests and achievements. */
export async function recordRead(id: string, accuracy: number, now: number, kind: Story['kind'] | 'set') {
  const p = await getReaderProgress()
  const first = !p[id]?.read
  p[id] = { read: p[id]?.read ?? now, best: Math.max(p[id]?.best ?? 0, accuracy) }
  await setKV('reader', p)
  if (!first) return
  // stories and sentence sets both count as reading (the reading quest and achievements); dialogues have their own
  if (kind === 'dialogue') await bumpStatsExternal({ dialogues: 1 })
  else {
    await bumpStatsExternal({ stories: 1, ...(kind === 'set' ? { sentenceSets: 1 } : {}) })
    await progressQuestsExternal({ stories: 1 }, now)
  }
}

// ------------------------------------------------------------------ Tatoeba sentence sets
export const SET_SIZE = 10
/** A level's sentences in reading order (shortest first, then by id), cut into sets of ten. */
export async function sentenceSets(level: HskLevel): Promise<Sentence[][]> {
  const all = (await loadSentences(level)).toSorted((a, b) => [...a.zh].length - [...b.zh].length || a.id.localeCompare(b.id))
  const sets: Sentence[][] = []
  for (let i = 0; i + SET_SIZE <= all.length; i += SET_SIZE) sets.push(all.slice(i, i + SET_SIZE))
  return sets
}
export const setId = (level: string, n: number) => `set:${level}:${n}`
