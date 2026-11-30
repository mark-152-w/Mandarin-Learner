// Collectible cards: the index (names, rarities, art) is small and always loaded; card texts load per set.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Tier } from '../rewards/chest'
import index from '../data/cards-index.json'
import { withRetry } from './retry'

export interface CardMeta {
  id: string
  name: { zh: string; py: string; en: string }
  rarity: Tier
  art: { icon: string; hue: number; n?: number; deg?: number; shape?: string }
  level: string
}
export interface SetMeta {
  id: string
  title: { zh: string; py: string; en: string }
  bonusXp: number
  kind: string
  file: string
  cards: CardMeta[]
}

export const CARD_SETS = index as SetMeta[]
const BY_ID = new Map(CARD_SETS.flatMap((s) => s.cards.map((c) => [c.id, { card: c, set: s }] as const)))
export const cardById = (id: string) => BY_ID.get(id)
export const CARD_COUNT = BY_ID.size

export const useOwnedCards = (): Set<string> =>
  useLiveQuery(async () => new Set(((await db.kv.get('profile'))?.value as { cards?: string[] } | undefined)?.cards ?? []), [], new Set<string>())

export interface CardText {
  id: string
  blurb: string
  review?: boolean
}
const setFiles = import.meta.glob<{ default: { cards: CardText[] } }>('../data/content/cards/*.json')
/** A set's card texts (the blurbs), loaded when a card is opened. */
export async function loadCardTexts(file: string): Promise<Map<string, CardText>> {
  const f = setFiles[`../data/content/cards/${file}.json`]
  return new Map(f ? (await withRetry(f)).default.cards.map((c) => [c.id, c] as const) : [])
}
