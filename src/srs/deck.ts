// The vocabulary deck: which words are being learned, which cards are due, and how a card becomes an item.
// Ported from the Russian deck: directions unlock in turn, one card per word a day, a backlog throttles new words.
import type { ExerciseItem, Sentence, Word } from '../types/content.gen'
import { db, getKV, setKV } from '../db/db'
import { dayKey } from '../rewards/streak'
import { bumpStatsExternal, progressQuestsExternal } from '../rewards/service'
import { examplesFor } from '../lib/sentences'
import type { HanChar } from '../lib/lexicon'
import type { Rng } from '../lib/rng'
import { wuFromMandarinItem, wuMeaningItem, wuTypeItem } from '../engine/wu'
import type { WuPhrase } from '../lib/wu'
import { audioPickItem, enZhItem, guessItem, listenItem, meaningItem, pairItem, pinyinItem, toneItem, writeItem } from '../engine/generators'
import type { Verdict } from '../engine/grader'
import { isDue, isKnown, newCard, ratingFor, retrievability, reviewCard, setRetention, State, writeRating, type SrsCard, type SrsDir } from './fsrs'
import { effectiveRetention } from './memory'

const DAY = 86400000

/**
 * A word's directions, in tiers. Tier 0 (meaning, and listening where a voice exists) starts at once; each later
 * tier's first review waits until every earlier tier is settled (`isWaiting`), so a new word costs one or two cards,
 * not six, while it's fresh.
 */
export const VOCAB_DIRS: { dir: SrsDir; tier: number; delayDays: number; needsVoice?: boolean }[] = [
  { dir: 'zh-en', tier: 0, delayDays: 0 },
  { dir: 'audio', tier: 0, delayDays: 0, needsVoice: true },
  { dir: 'en-zh', tier: 1, delayDays: 1 },
  { dir: 'py', tier: 2, delayDays: 2 },
  { dir: 'tone', tier: 3, delayDays: 3, needsVoice: true },
  { dir: 'write', tier: 4, delayDays: 4 },
]
const TIER = new Map(VOCAB_DIRS.map((d) => [d.dir, d.tier]))

/** A direction is settled once it has survived a review into an interval of this many days. */
export const UNLOCK_STABILITY = 5
/** Due reviews above this slow new words to half the daily number; at BACKLOG_PAUSE they stop until it's cleared. */
export const BACKLOG_SLOW = 30
export const BACKLOG_PAUSE = 60

const startOfDay = (now: number) => new Date(dayKey(now) + 'T00:00').getTime()

/** A vocabulary direction not yet seen whose earlier tiers (of the same word) aren't settled yet. */
export function isWaiting(card: SrsCard, siblings: readonly SrsCard[]): boolean {
  if (card.kind !== 'vocab' || card.reps > 0) return false
  const t = TIER.get(card.dir) ?? 0
  if (t === 0) return false
  return siblings.some((s) => s.kind === 'vocab' && (TIER.get(s.dir) ?? 0) < t && !s.suspended && !(s.state === State.Review && s.stability >= UNLOCK_STABILITY))
}

/** Another card of the same word was reviewed today, and this one wasn't: it waits until tomorrow. */
export function isBuried(card: SrsCard, siblings: readonly SrsCard[], dayStart: number): boolean {
  if ((card.last_review ?? 0) >= dayStart) return false
  return siblings.some((s) => s.id !== card.id && (s.last_review ?? 0) >= dayStart)
}

/** The cards to review now: due, unlocked, not buried, one per word; cards being learned before new ones. */
export function pickDue(all: readonly SrsCard[], now: number, limit = Infinity): SrsCard[] {
  const byLex = new Map<string, SrsCard[]>()
  for (const c of all) {
    const list = byLex.get(c.lex)
    if (list) list.push(c)
    else byLex.set(c.lex, [c])
  }
  const dayStart = startOfDay(now)
  const due = all
    .filter((c) => isDue(c, now) && !isWaiting(c, byLex.get(c.lex)!) && !isBuried(c, byLex.get(c.lex)!, dayStart))
    .sort((a, b) => Number(a.reps === 0) - Number(b.reps === 0) || a.due - b.due || (TIER.get(a.dir) ?? 0) - (TIER.get(b.dir) ?? 0) || (a.dir === 'zh-en' ? -1 : b.dir === 'zh-en' ? 1 : 0))
  const seen = new Set<string>()
  const out: SrsCard[] = []
  for (const c of due) {
    if (seen.has(c.lex)) continue
    seen.add(c.lex)
    out.push(c)
    if (out.length >= limit) break
  }
  return out
}

export const backlogOf = (all: readonly SrsCard[], now: number) => pickDue(all, now).filter((c) => c.reps > 0).length

export function newWordRoom(limit: number, addedToday: number, backlog: number): number {
  const cap = backlog >= BACKLOG_PAUSE ? 0 : backlog >= BACKLOG_SLOW ? Math.ceil(limit / 2) : limit
  return Math.max(0, cap - addedToday)
}

export const cardId = (lex: string, dir: SrsDir) => `vocab:${lex}:${dir}`

/** Whether a review item (`srs:<card id>`) is about this word: exact, so 学 doesn't claim 学生's cards. */
export function isCardOf(item: string, lex: string): boolean {
  if (!item.startsWith('srs:')) return false
  const id = item.slice(4)
  if (id.startsWith('pair:')) return id.slice(5).split('|').includes(lex)
  if (!id.startsWith(`vocab:${lex}:`)) return false
  const rest = id.slice(`vocab:${lex}:`.length)
  return !!rest && !/^\d/.test(rest)
}

export async function attemptsOf(lex: string) {
  // the word's own cards and the (few) pair cards, by index range: never every review attempt ever made
  const [direct, cards, pairs] = await Promise.all([
    db.attempts.where('lex').equals(lex).toArray(),
    db.attempts.where('item').startsWith(`srs:vocab:${lex}:`).toArray(),
    db.attempts.where('item').startsWith('srs:pair:').toArray(),
  ])
  const seen = new Set(direct.map((a) => a.id))
  const reviews = [...cards, ...pairs].filter((a) => isCardOf(a.item, lex) && !seen.has(a.id))
  return [...direct, ...reviews].sort((a, b) => a.ts - b.ts)
}

export async function inDeck(lex: string): Promise<boolean> {
  return (await db.srs.where('lex').equals(lex).count()) > 0
}

/** Put a word's cards in the deck. `taught`: a lesson has introduced it, so its first card isn't a guess. */
export async function addWord(lex: string, now: number, hasVoice: boolean, taught = false): Promise<boolean> {
  if (await inDeck(lex)) return false
  const cards = VOCAB_DIRS.filter((d) => hasVoice || !d.needsVoice).map((d) => ({ ...newCard({ id: cardId(lex, d.dir), kind: 'vocab', dir: d.dir, lex }, now), due: now + d.delayDays * DAY, ...(taught ? { taught } : {}) }))
  await db.srs.bulkPut(cards)
  return true
}

/** A Shanghainese phrase's card (kind and direction 'wu'; `lex` holds the phrase id). */
export const wuCardId = (phrase: string) => `wu:${phrase}:wu`
export async function addWuPhrase(phrase: string, now: number): Promise<boolean> {
  const id = wuCardId(phrase)
  if (await db.srs.get(id)) return false
  await db.srs.put({ ...newCard({ id, kind: 'wu', dir: 'wu', lex: phrase }, now), due: now + DAY, taught: true })
  return true
}

const isFirstCard = (c: SrsCard) => c.dir === 'zh-en'

// Whole-deck reads use toArray() (one getAll), never filter()/each(): a cursor is an event-loop round trip per
// card, which on a deck of thousands of cards takes seconds on a phone.

/** The words whose cards were added today, oldest first, from a snapshot of the deck. */
export function addedToday(all: readonly SrsCard[], now: number): string[] {
  const start = startOfDay(now)
  return all.filter((c) => isFirstCard(c) && c.added >= start).sort((a, b) => a.added - b.added).map((c) => c.lex)
}

export async function wordsAddedToday(now: number): Promise<string[]> {
  return addedToday(await db.srs.toArray(), now)
}

export async function newWordsAddedToday(now: number): Promise<number> {
  return addedToday(await db.srs.toArray(), now).length
}

/** Words queued for learning ahead of plain frequency order (e.g. the current lesson's words). */
export const getQueue = () => getKV<string[]>('deck:queue', [])
export async function queueWords(lexes: string[]) {
  const q = await getQueue()
  await setKV('deck:queue', [...new Set([...lexes, ...q])])
}

/** Particles and other grammar words are learned through the grammar, not as flashcards. */
export function isCardWorthy(w: Word): boolean {
  if (/^[A-Z]/.test(w.num)) return false // proper nouns
  // the primary part of speech decides: 的 is "u, n" (a particle first), 了 "y, u, v"
  return !['u', 'y', 'e', 'o', 'w', 'x'].includes(w.pos?.[0] ?? '')
}

/** Introduce today's new words: queued first, then the most frequent words of the learner's bands. */
export function introduceNewWords(pool: Word[], limit: number, now: number, hasVoice: boolean): Promise<string[]> {
  return db.transaction('rw', db.srs, db.kv, async () => {
    const all = await db.srs.toArray()
    const room = newWordRoom(limit, addedToday(all, now).length, backlogOf(all, now))
    if (!room) return []
    const deck = new Set(all.map((c) => c.lex))
    const byId = new Map(pool.map((x) => [x.id, x]))
    const queue = (await getQueue()).filter((id) => !deck.has(id))
    const fresh = pool
      .filter((x) => !deck.has(x.id) && isCardWorthy(x))
      .sort((a, b) => a.level.localeCompare(b.level) || (a.freq ?? 1e9) - (b.freq ?? 1e9))
      .map((x) => x.id)
    const added: string[] = []
    for (const id of [...queue, ...fresh]) {
      if (added.length >= room) break
      if (!byId.has(id) && !queue.includes(id)) continue
      if (await addWord(id, now, hasVoice)) added.push(id)
    }
    await setKV('deck:queue', (await getQueue()).filter((id) => !added.includes(id)))
    return added
  })
}

export async function dueCards(now: number, limit = 200): Promise<SrsCard[]> {
  return pickDue(await db.srs.toArray(), now, limit)
}

export async function countDue(now: number): Promise<number> {
  return pickDue(await db.srs.toArray(), now).length
}

let inFlight: Promise<SrsCard[]> | null = null
/** The whole deck, one read shared by callers that ask at the same moment (Home's plan and vocabulary cards);
 *  nothing is kept once it resolves. Not for use inside a transaction. */
export function deckSnapshot(): Promise<SrsCard[]> {
  inFlight ??= db.srs.toArray().finally(() => (inFlight = null))
  return inFlight
}

/** Due cards and today's new words from one read of the deck (the daily plan needs both). */
export async function deckToday(now: number): Promise<{ due: number; newToday: number }> {
  const all = await deckSnapshot()
  return { due: pickDue(all, now).length, newToday: addedToday(all, now).length }
}

export async function newWordsHeldBack(now: number): Promise<{ backlog: number; paused: boolean; slowed: boolean }> {
  const backlog = backlogOf(await db.srs.toArray(), now)
  return { backlog, paused: backlog >= BACKLOG_PAUSE, slowed: backlog >= BACKLOG_SLOW && backlog < BACKLOG_PAUSE }
}

export type DeckItem = ExerciseItem & { card: string }

// cached per map: callers finish filling a word map before turning cards into items
const lists = new WeakMap<Map<string, Word>, Word[]>()
const listOf = (m: Map<string, Word>): Word[] => {
  let l = lists.get(m)
  if (!l) lists.set(m, (l = [...m.values()]))
  return l
}

/**
 * Turn a card into an exercise, falling back to a simpler direction when the ideal one isn't possible. A new
 * word's first card is a guess from a sentence, when one exists.
 */
export function cardToItem(card: SrsCard, words: Map<string, Word>, chars: Map<string, HanChar>, sentences: Sentence[], rng: Rng, hasVoice: boolean, wu?: Map<string, WuPhrase>): DeckItem | null {
  if (card.kind === 'wu') {
    // a Shanghainese phrase: meaning, then Mandarin → Shanghainese, then (for words) typing its Wugniu, in turn
    const p = wu?.get(card.lex)
    if (!p) return null
    const pool = [...wu!.values()]
    const turn = card.reps % 3
    const it = (turn === 2 && p.kind === 'word' ? wuTypeItem(p) : null) ?? (turn === 1 ? wuFromMandarinItem(p, pool, rng) : null) ?? wuMeaningItem(p, pool, rng)
    return it ? { ...it, id: `srs:${card.id}`, card: card.id } : null
  }
  const w = words.get(card.lex)
  if (!w) return null
  const pool = listOf(words)
  let item: ExerciseItem | null = null
  if (card.dir === 'pair') {
    const other = words.get(card.other ?? '')
    item = other ? pairItem(w, other, card.reps, rng) : null
  } else if (card.dir === 'zh-en') {
    if (card.state === State.New && card.reps === 0 && !card.taught) item = guessItem(w, pool, rng, examplesFor(w.id, sentences, 1)[0])
    item ??= meaningItem(w, pool, rng)
  } else if (card.dir === 'audio') item = hasVoice ? (card.reps % 2 ? audioPickItem(w, pool, chars, rng) : listenItem(w, pool, rng)) : null
  else if (card.dir === 'en-zh') item = enZhItem(w, pool, chars, rng)
  else if (card.dir === 'py') item = pinyinItem(w)
  else if (card.dir === 'tone') item = toneItem(w, { audioOnly: hasVoice && card.reps % 2 === 1 })
  else if (card.dir === 'write') item = writeItem(w, card.reps)
  item ??= meaningItem(w, pool, rng) ?? pinyinItem(w)
  return { ...item, id: `srs:${card.id}`, card: card.id }
}

const TYPED_DIRS = new Set<SrsDir>(['py', 'write'])

/** Record a graded review: FSRS update, review log, stats and quest progress. */
export async function recordReview(cardIdValue: string, v: Pick<Verdict, 'correct' | 'note' | 'strokes'>, ms: number, now: number): Promise<SrsCard | null> {
  const card = await db.srs.get(cardIdValue)
  if (!card) return null
  setRetention(await effectiveRetention())
  const rating = v.strokes ? writeRating(v.strokes.mistakes, v.strokes.shown, ms, card) : ratingFor(v, ms, TYPED_DIRS.has(card.dir), card)
  const { card: next, log } = reviewCard(card, rating, now, ms)
  await db.srs.put(next)
  await db.reviews.add(log)
  // knownWords is a high-water mark: it can only rise when this card just became known and its word wasn't already
  const newlyKnown = card.kind === 'vocab' && !isKnown(card) && isKnown(next) && !(await db.srs.where('lex').equals(card.lex).filter((c) => c.id !== card.id && c.kind === 'vocab' && isKnown(c)).count())
  await bumpStatsExternal({ reviews: 1 }, newlyKnown ? { knownWords: await countKnownWords() } : undefined)
  await progressQuestsExternal({ reviews: 1 }, now)
  return next
}

/** Words with a mature vocabulary card. */
export async function knownLexemes(): Promise<Set<string>> {
  // a known card is in the Review state: read those through the index in one go
  return knownIn(await db.srs.where('state').equals(State.Review).toArray())
}

/** Words with a mature vocabulary card among these cards. */
export function knownIn(cards: readonly SrsCard[]): Set<string> {
  const lexes = new Set<string>()
  for (const c of cards) if (c.kind === 'vocab' && isKnown(c)) lexes.add(c.lex)
  return lexes
}

export const countKnownWords = async () => (await knownLexemes()).size

export async function retrievabilityOf(cardIdValue: string, now: number): Promise<number | null> {
  const c = await db.srs.get(cardIdValue)
  return c ? retrievability(c, now) : null
}

export interface WordState {
  cards: SrsCard[]
  known: boolean
  learning: boolean
}

export async function wordState(lex: string): Promise<WordState> {
  const cards = (await db.srs.where('lex').equals(lex).toArray()).filter((c) => c.kind !== 'pair')
  return { cards, known: cards.some(isKnown), learning: cards.some((c) => c.state !== State.New) }
}
