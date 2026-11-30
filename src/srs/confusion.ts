// Confusion pairs (interference): words that get in each other's way. A wrong answer counts as a confusion when it
// is another word the learner is also learning: its characters picked (a look-alike or a homophone), or its meaning
// picked. Words outside the deck don't count: picking one of those is a guess rather than interference. After two
// confusions between the same two words, a pair card puts them side by side.
import type { ExerciseItem, Word } from '../types/content.gen'
import { db, getKV, setKV } from '../db/db'
import { gloss, pairItem } from '../engine/generators'
import { normalizeHanzi } from '../engine/grader'
import { mulberry32 } from '../lib/rng'
import { newCard } from './fsrs'

export const PAIR_AFTER = 2
/** Mix-ups closer together than this are one occasion (a relearning retry repeats the same slip). */
export const SAME_OCCASION_MS = 3600_000

export interface Confusion {
  n: number
  last: number
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
export const pairCardId = (a: string, b: string) => `pair:${pairKey(a, b)}`

/** The word an item tests, if it tests exactly one. */
export function itemLexeme(item: ExerciseItem): string | undefined {
  return item.target?.lex ?? (item.vocab?.length === 1 ? item.vocab[0] : undefined)
}

const HAN = /\p{Script=Han}/u

/** Deck words a wrong answer points to: their characters were given, or their meaning was picked. */
export function confusedWith(item: ExerciseItem, given: string, words: Map<string, Word>, deck: ReadonlySet<string>): string[] {
  const target = words.get(itemLexeme(item) ?? '')
  if (!target || !given || item.id.startsWith('gen:pair:') || item.id.startsWith('srs:pair:')) return []
  const typed = HAN.test(given) ? normalizeHanzi(given) : null
  if (typed === target.hanzi) return []
  const out: string[] = []
  for (const id of deck) {
    const w = id === target.id ? undefined : words.get(id)
    if (w && (typed ? w.hanzi === typed : gloss(w) === given)) out.push(id)
  }
  return out
}

/** Record a confusion; the second occasion for the same two words adds their pair card. */
export async function recordConfusion(a: Word, b: Word, now: number): Promise<Confusion> {
  const key = `confuse:${pairKey(a.id, b.id)}`
  const c = await getKV<Confusion>(key, { n: 0, last: 0 })
  if (c.n && now - c.last < SAME_OCCASION_MS) return c
  const next = { n: c.n + 1, last: now }
  await setKV(key, next)
  const id = pairCardId(a.id, b.id)
  if (next.n >= PAIR_AFTER && !(await db.srs.get(id)) && pairItem(a, b, 0, mulberry32(0))) {
    const [lex, other] = a.id < b.id ? [a.id, b.id] : [b.id, a.id]
    await db.srs.put(newCard({ id, kind: 'pair', dir: 'pair', lex, other }, now))
  }
  return next
}

/** After a wrong answer anywhere: record any confusion with another deck word. */
export async function noteConfusion(item: ExerciseItem, given: string, words: Map<string, Word>, now: number): Promise<void> {
  const target = words.get(itemLexeme(item) ?? '')
  if (!target) return
  if (!(await db.srs.where('lex').equals(target.id).count())) return
  // the words the answer points to, then which of those are in the deck (not every deck word's key)
  const candidates = confusedWith(item, given, words, new Set(words.keys()))
  if (!candidates.length) return
  const deck = new Set((await db.srs.where('lex').anyOf(candidates).keys()) as string[])
  for (const id of candidates.filter((c) => deck.has(c)).sort()) await recordConfusion(target, words.get(id)!, now)
}

/** Words this one has been confused with, most often first. */
export async function confusionsOf(lex: string): Promise<{ lex: string; n: number }[]> {
  const rows = await db.kv.where('key').startsWith('confuse:').toArray()
  return rows
    .map((r) => ({ ids: r.key.slice(8).split('|'), n: (r.value as Confusion).n }))
    .filter((r) => r.ids.includes(lex))
    .map((r) => ({ lex: r.ids[0] === lex ? r.ids[1]! : r.ids[0]!, n: r.n }))
    .sort((x, y) => y.n - x.n)
}
