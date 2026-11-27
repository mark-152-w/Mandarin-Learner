// Spaced repetition on top of ts-fsrs. Cards are stored with epoch-ms dates (JSON-safe for export).
import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade, type FSRS } from 'ts-fsrs'

export { Rating, State }

export type SrsKind = 'vocab' | 'wu' | 'pair'
/**
 * Card directions. A word starts with zh-en and audio; en-zh, py, tone and write unlock as stability grows.
 * `wu` cards belong to Shanghainese phrases; `pair` cards to two words that keep being mixed up.
 */
export type SrsDir = 'zh-en' | 'en-zh' | 'audio' | 'py' | 'tone' | 'write' | 'wu' | 'pair'

export interface SrsCard {
  id: string // e.g. "vocab:书:zh-en", "wu:wu-s1-greet-01:wu", "pair:己|已"
  kind: SrsKind
  dir: SrsDir
  /** Word id (or a Shanghainese phrase id for wu cards). */
  lex: string
  /** Pair cards: the word `lex` keeps getting mixed up with. */
  other?: string
  added: number
  /** Introduced by a lesson (its first card isn't a guess). */
  taught?: boolean
  suspended?: boolean
  due: number
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: State
  last_review?: number
}

export interface SrsReviewLog {
  card: string
  ts: number
  rating: Rating
  state: State
  scheduled_days: number
  ms?: number
}

let fuzz = true
let requested = 0.9
let scheduler: FSRS = fsrs(generatorParameters({ enable_fuzz: fuzz, request_retention: requested }))

/** Tests use a fuzz-free scheduler for exact intervals. */
export function setScheduler(opts: { fuzz: boolean; retention?: number }) {
  fuzz = opts.fuzz
  requested = opts.retention ?? 0.9
  scheduler = fsrs(generatorParameters({ enable_fuzz: fuzz, request_retention: requested }))
}

/** The retention FSRS aims at (the learner's target, corrected by their fitted memory strength). */
export function setRetention(r: number) {
  if (Math.abs(r - requested) < 1e-9) return
  requested = r
  scheduler = fsrs(generatorParameters({ enable_fuzz: fuzz, request_retention: requested }))
}

function toCard(c: SrsCard): Card {
  return {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review !== undefined ? new Date(c.last_review) : undefined,
  }
}

function fromCard(meta: SrsCard, c: Card): SrsCard {
  return {
    ...meta,
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review?.getTime(),
  }
}

export function newCard(meta: { id: string; kind: SrsKind; dir: SrsDir; lex: string; other?: string }, now: number): SrsCard {
  const c = createEmptyCard(new Date(now))
  return fromCard({ ...meta, added: now } as SrsCard, c)
}

export function reviewCard(card: SrsCard, rating: Grade, now: number, ms?: number): { card: SrsCard; log: SrsReviewLog } {
  const r = scheduler.next(toCard(card), new Date(now), rating)
  return {
    card: fromCard(card, r.card),
    log: { card: card.id, ts: now, rating, state: card.state, scheduled_days: r.card.scheduled_days, ms },
  }
}

/** Probability of recall right now (0 for a card never reviewed). */
export function retrievability(card: SrsCard, now: number): number {
  if (card.state === State.New) return 0
  return scheduler.get_retrievability(toCard(card), new Date(now), false)
}

export const isDue = (card: SrsCard, now: number) => !card.suspended && card.due <= now

/** A word counts as "known" once it has survived a review with ≥ 7 days stability. */
export const isKnown = (card: SrsCard) => card.state === State.Review && card.stability >= 7

/**
 * Map a graded answer to an FSRS rating. Wrong → Again. Accepted with a typo or slowly → Hard.
 * Quick and clean on a mature card → Easy. Otherwise Good. Past DISTRACTED_MS the time says nothing about recall
 * (the learner looked away), so it's rated as if the time weren't known.
 */
export const DISTRACTED_MS = 60000

export function ratingFor(v: { correct: boolean; note?: string }, ms: number, typed: boolean, card?: SrsCard): Grade {
  if (!v.correct) return Rating.Again
  const slow = typed ? 20000 : 10000
  const fast = typed ? 5000 : 2500
  if (v.note === 'typo' || (ms > slow && ms <= DISTRACTED_MS)) return Rating.Hard
  if (ms < fast && card?.state === State.Review) return Rating.Easy
  return Rating.Good
}

/**
 * Handwriting (hanzi-writer quiz) → FSRS rating: no stroke mistakes is Good (Easy on a mature card written quickly),
 * one or two is Hard, more, or asking to be shown, is Again.
 */
export function writeRating(mistakes: number, shown: boolean, ms: number, card?: SrsCard): Grade {
  if (shown || mistakes > 2) return Rating.Again
  if (mistakes > 0) return Rating.Hard
  if (card?.state === State.Review && ms < 8000 && ms > 0) return Rating.Easy
  return Rating.Good
}
