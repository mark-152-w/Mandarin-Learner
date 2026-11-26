// The diagnostic grader. Pure: (item, response, context) → verdict. No I/O.
// Phase 1 holds the verdict shape and the language-neutral graders; the pinyin, tone and hanzi rules arrive with the
// syllable inventory in Phase 3.

export type Response =
  | { kind: 'text'; text: string }
  | { kind: 'choice'; value: string }
  | { kind: 'tiles'; tiles: string[] }
  | { kind: 'tones'; tones: number[] }
  | { kind: 'index'; index: number }
  | { kind: 'match'; mistakes: number }
  | { kind: 'write'; mistakes: number; shown: boolean }
  | { kind: 'self'; ok: boolean }

export interface DiffToken {
  text: string
  status: 'ok' | 'wrong' | 'missing' | 'extra'
  expected?: string
}

/** One syllable of a tone answer: the tone asked for, the one given, and whether it counts. */
export interface ToneResult {
  expected: number
  given?: number
  ok: boolean
}

export interface Verdict {
  correct: boolean
  /** Canonical correct answer. */
  expected: string
  /** The learner's answer as shown back. */
  given?: string
  /** Error taxonomy id (src/data/errors.json) when wrong. */
  errorType?: string
  /** Markdown-lite diagnostic. */
  message?: string
  /** Accepted, but worth a remark: a typo, the surface tone of a sandhi, or another valid word order. */
  note?: 'typo' | 'sandhi' | 'order'
  noteText?: string
  diff?: DiffToken[]
  /** choice-reason: the one-line reason, shown either way. */
  reason?: string
  /** Tone items and pinyin answers: per-syllable tone results (feeds the tone stats and confusion matrix). */
  tones?: ToneResult[]
  /** Handwriting: stroke mistakes, and whether the learner asked to be shown. */
  strokes?: { mistakes: number; shown: boolean }
}
