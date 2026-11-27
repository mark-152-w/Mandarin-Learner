// The diagnostic grader. Pure: (item, response, context) → verdict. No I/O.
// Pinyin rules live in pinyinGrade.ts; hanzi answers compare characters exactly (after removing spaces and
// punctuation); a wrong hanzi pick carries its distractor's diagnosis (look-alike, homophone…) for confusion cards.
import type { ExerciseItem, Word } from '../types/content.gen'
import { isHan, numToMark, toMarked } from '../lib/pinyin'
import { diagnosePinyin, ordinal, TONE_NAME } from './pinyinGrade'
import { normaliseTyped, syllableDiagnosis } from '../lib/wugniu'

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

export interface GradeContext {
  /** The toneless pinyin syllable inventory (lib/lexicon SYLLABLES). */
  syllables: ReadonlySet<string>
  words?: Map<string, Word>
}

/** Stroke mistakes beyond this (or "show me") make a handwriting answer wrong. */
export const WRITE_MAX_MISTAKES = 2

/** Hanzi answers: characters only, so spaces, punctuation and full/half-width forms don't matter. */
export const normalizeHanzi = (s: string) => [...s.normalize('NFKC')].filter((c) => isHan(c) || /[a-z0-9]/i.test(c)).join('')

const charsOf = (item: ExerciseItem, ctx?: GradeContext): string[] => {
  const zh = item.target?.lex ? (ctx?.words?.get(item.target.lex)?.hanzi ?? item.target.lex.split(':')[0]!) : (item.prompt.audio ?? item.prompt.zh ?? '')
  return [...zh].filter(isHan)
}

export function fallbackError(item: ExerciseItem): string | undefined {
  if (item.distractors?.[0]?.error) return item.distractors[0].error
  const tags = item.tags ?? []
  if (tags.includes('mw')) return 'grammar.measure-word'
  if (tags.some((t) => t.startsWith('tones') || t.startsWith('sandhi'))) return 'tone.wrong'
  if (item.vocab?.length || tags.includes('vocab')) return 'vocab.wrong-word'
  return undefined
}

function wrong(item: ExerciseItem, given: string, errorType: string | undefined, message?: string): Verdict {
  return { correct: false, expected: item.accept?.[0] ?? '', given, errorType, message }
}

/** Typed pinyin: tone marks or numbers, ü as v or u:, spaces and apostrophes optional. */
function gradePinyin(item: ExerciseItem, raw: string, ctx?: GradeContext): Verdict {
  const accepts = item.accept ?? []
  const given = raw.trim()
  if (!given) return wrong(item, given, undefined, 'No answer given.')
  const chars = charsOf(item, ctx)
  const inv = ctx?.syllables ?? new Set<string>()
  let first: ReturnType<typeof diagnosePinyin> | null = null
  for (const a of accepts) {
    const d = diagnosePinyin(given, a, inv, chars)
    first ??= d
    if (d.correct) {
      const v: Verdict = { correct: true, expected: a, given, tones: d.tones }
      if (d.sandhi) {
        v.note = 'sandhi'
        v.noteText = sandhiNote(a, d.sandhi, chars)
      }
      return v
    }
  }
  const d = first!
  const expected = accepts[0] ?? ''
  const v: Verdict = { correct: false, expected, given, errorType: d.errorType, tones: d.tones }
  const exp = expected.split(' ')
  if (d.at !== undefined && exp[d.at]) {
    const g = d.given?.[d.at]
    const n = exp.length > 1 ? `The ${ordinal(d.at)} syllable is **${exp[d.at]}**` : `It's **${exp[d.at]}**`
    if (d.errorType === 'pinyin.wrong-tone' && g?.t) v.message = `${n} (${TONE_NAME[d.tones[d.at]!.expected]}); you wrote the ${TONE_NAME[g.t]}.`
    else if (d.errorType === 'pinyin.missing-tone') v.message = `${n}: it needs its tone (${TONE_NAME[d.tones[d.at]!.expected]}). Type a mark or a number, e.g. ${exp[d.at]!.normalize('NFD').replace(/[̄́̌̀]/g, '')}${d.tones[d.at]!.expected}.`
    else if (d.errorType === 'pinyin.wrong-initial' && g) v.message = `${n}: it starts with **${initialOf(exp[d.at]!)}**, not ${initialOf(g.s) || 'a vowel'}.`
    else if (d.errorType === 'pinyin.wrong-final' && g) v.message = `${n}: the ending is **${finalOf(exp[d.at]!)}**, not ${finalOf(g.s)}.`
  } else if (d.errorType === 'pinyin.wrong-syllable') v.message = `That isn't ${exp.length === 1 ? 'the syllable' : `${exp.length} syllables`} of **${expected}**.`
  // the same characters read another way: right word, other reading
  const w = item.target?.lex ? ctx?.words?.get(item.target.lex) : undefined
  const other = w?.readings?.find((r) => diagnosePinyin(given, r.pinyin, inv, chars).correct)
  if (other) {
    v.errorType = 'pinyin.other-reading'
    v.message = `**${other.pinyin}** is another reading of ${w!.hanzi} (${other.meanings[0]}). Here it's **${expected}**.`
  }
  return v
}

const initialOf = (s: string) => /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(s.normalize('NFD').replace(/[̄́̌̀]/g, ''))?.[0] ?? ''
const finalOf = (s: string) => {
  const b = s.normalize('NFD').replace(/[̄́̌̀]/g, '').normalize('NFC')
  return b.slice(initialOf(b).length)
}

/** Explains an accepted sandhi answer: what was written, the dictionary tone, and the rule. */
function sandhiNote(expected: string, at: number[], chars: string[]): string {
  const exp = expected.split(' ')
  const i = at[0]!
  const rule =
    chars[i] === '不'
      ? '不 is said bú before a fourth tone'
      : chars[i] === '一'
        ? '一 is said yí before a fourth tone and yì before the other tones'
        : 'a third tone before another third tone is said as a second tone'
  return `Accepted: that's how it's said, because ${rule}. Dictionaries write the original tone: **${exp.join(' ')}**.`
}

/** Typed hanzi (cloze, dictation in characters): characters must match exactly. */
function gradeHanzi(item: ExerciseItem, raw: string): Verdict {
  const accepts = item.accept ?? []
  const resp = normalizeHanzi(raw)
  if (!resp) return wrong(item, raw.trim(), undefined, 'No answer given.')
  const hit = accepts.find((a) => normalizeHanzi(a) === resp)
  if (hit) return { correct: true, expected: hit, given: raw.trim() }
  const d = item.distractors?.find((x) => normalizeHanzi(x.zh) === resp)
  if (d) return wrong(item, raw.trim(), d.error, d.why)
  return wrong(item, raw.trim(), fallbackError(item))
}

function gradeChoice(item: ExerciseItem, value: string): Verdict {
  const reason = item.reason
  if (item.choices && item.answerIndex !== undefined) {
    const answer = item.choices[item.answerIndex]!
    const ok = value === answer
    const d = ok ? undefined : item.distractors?.find((x) => x.zh === value)
    return { correct: ok, expected: answer, given: value, reason, errorType: ok ? undefined : (d?.error ?? fallbackError(item)), message: d?.why }
  }
  const hit = (item.accept ?? []).find((a) => normalizeHanzi(a) === normalizeHanzi(value) || a === value)
  if (hit) return { correct: true, expected: hit, given: value, reason }
  const d = item.distractors?.find((x) => x.zh === value)
  return { correct: false, expected: item.accept?.[0] ?? '', given: value, reason, errorType: d?.error ?? fallbackError(item), message: d?.why }
}

/** Tone buttons: one tone per syllable; the citation tone, or the spoken one where sandhi applies. */
function gradeTones(item: ExerciseItem, given: number[]): Verdict {
  const syl = item.syllables ?? []
  const chars = syl.map((x) => x.hz ?? '')
  const py = syl.map((x) => `${x.s}${x.t}`).join(' ')
  const answer = syl.map((x, i) => `${x.s}${given[i] ?? ''}`).join(' ')
  const d = diagnosePinyin(answer, py, new Set(syl.map((x) => x.s)), chars)
  const tones = syl.map((x, i) => {
    const sur = x.surface
    const g = given[i]
    return { expected: x.t, given: g, ok: g === x.t || (sur !== undefined && g === sur) || (d.tones[i]?.ok ?? false) }
  })
  const ok = tones.every((t) => t.ok)
  const expected = toMarked(py)
  const v: Verdict = { correct: ok, expected, given: syl.map((x, i) => (given[i] ? numToMark(`${x.s}${given[i]}`) : x.s)).join(' '), tones }
  if (!ok) {
    v.errorType = 'tone.wrong'
    const i = tones.findIndex((t) => !t.ok)
    v.message = syl.length > 1 ? `The ${ordinal(i)} syllable is **${numToMark(`${syl[i]!.s}${syl[i]!.t}`)}**, the ${TONE_NAME[syl[i]!.t]}.` : `It's the ${TONE_NAME[syl[0]!.t]}: **${expected}**.`
  } else if (d.sandhi || tones.some((t, i) => t.given !== syl[i]!.t)) {
    v.note = 'sandhi'
    v.noteText = `Right: that's the tone you hear. Dictionaries write **${expected}**.`
  }
  return v
}

/** Word-level LCS alignment for dictation. */
export function diffTokens(expected: string[], got: string[], norm: (s: string) => string = (s) => s): DiffToken[] {
  const E = expected.map(norm)
  const G = got.map(norm)
  const n = E.length
  const m = G.length
  const L: number[][] = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => 0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = E[i] === G[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!)
  const raw: DiffToken[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && E[i] === G[j]) {
      raw.push({ text: expected[i]!, status: 'ok' })
      i++
      j++
    } else if (j < m && (i >= n || L[i]![j + 1]! >= L[i + 1]![j]!)) raw.push({ text: got[j++]!, status: 'extra' })
    else raw.push({ text: expected[i++]!, status: 'missing' })
  }
  const out: DiffToken[] = []
  for (let k = 0; k < raw.length; k++) {
    const a = raw[k]!
    const c = raw[k + 1]
    if (c && ((a.status === 'extra' && c.status === 'missing') || (a.status === 'missing' && c.status === 'extra'))) {
      const typed = a.status === 'extra' ? a : c
      const exp = a.status === 'missing' ? a : c
      out.push({ text: typed.text, status: 'wrong', expected: exp.text })
      k++
    } else out.push(a)
  }
  return out
}

/** Dictation: type the characters (any IME) or the pinyin. Characters are compared one by one. */
function gradeDictation(item: ExerciseItem, raw: string, ctx?: GradeContext): Verdict {
  const expected = item.accept?.[0] ?? ''
  const given = raw.trim()
  if (/\p{Script=Han}/u.test(given)) {
    const e = [...normalizeHanzi(expected)]
    const g = [...normalizeHanzi(given)]
    const diff = diffTokens(e, g)
    const ok = diff.every((t) => t.status === 'ok')
    return { correct: ok, expected, given, diff, errorType: ok ? undefined : 'listening.misheard', message: ok ? undefined : `${diff.filter((t) => t.status !== 'ok').length} character(s) to fix.` }
  }
  // pinyin: the sentence's pinyin is in prompt.py
  const py = item.prompt.py ?? ''
  const d = diagnosePinyin(given, py, ctx?.syllables ?? new Set(), [...expected].filter(isHan))
  return { correct: d.correct, expected: `${expected} (${py})`, given, tones: d.tones, errorType: d.correct ? undefined : 'listening.misheard', note: d.sandhi ? 'sandhi' : undefined }
}

/** Word order: the tiles joined must make one of the accepted sentences. */
function gradeTiles(item: ExerciseItem, tiles: string[]): Verdict {
  const sentence = tiles.join('')
  const accepts = item.accept ?? []
  const hit = accepts.find((a) => normalizeHanzi(a) === normalizeHanzi(sentence))
  if (hit) return { correct: true, expected: hit, given: sentence }
  for (const t of tiles) {
    const d = item.distractors?.find((x) => x.zh === t)
    if (d) return wrong(item, sentence, d.error, d.why ?? `**${t}** doesn't belong here.`)
  }
  return wrong(item, sentence, 'grammar.word-order', `The sentence is **${accepts[0] ?? ''}**. Chinese word order carries the grammar.`)
}

function gradeFindError(item: ExerciseItem, index: number): Verdict {
  const ok = index === item.errorIndex
  const expected = item.accept?.[0] ?? ''
  return ok
    ? { correct: true, expected, message: item.explanation }
    : { correct: false, expected, errorType: fallbackError(item), message: `The mistake was elsewhere. Correct: **${expected}**.${item.explanation ? ' ' + item.explanation : ''}` }
}

/**
 * Typed Wugniu: compared toneless (tone numbers may be typed or left out; hyphens and case don't count). A wrong
 * syllable says what differs: voicing, the glottal stop, aspiration.
 */
function gradeWugniu(item: ExerciseItem, text: string): Verdict {
  const accept = (item.accept ?? []).map(normaliseTyped)
  const expected = item.accept?.[0] ?? ''
  const given = normaliseTyped(text)
  if (accept.includes(given)) return { correct: true, expected, given: text }
  const want = accept[0]!.split(' ')
  const got = given.split(' ')
  const diff: DiffToken[] = want.map((w, i) => (got[i] === w ? { text: w, status: 'ok' } : got[i] ? { text: got[i]!, status: 'wrong', expected: w } : { text: w, status: 'missing' }))
  for (const extra of got.slice(want.length)) diff.push({ text: extra, status: 'extra' })
  const notes = want.flatMap((w, i) => (got[i] && got[i] !== w ? [syllableDiagnosis(got[i]!, w)] : [])).filter((x): x is string => !!x)
  const errorType = notes.some((n) => n.includes('glottal')) ? 'wu.checked' : notes.some((n) => n.includes('voice')) ? 'wu.voicing' : notes.some((n) => n.includes('aspirated')) ? 'wu.aspiration' : 'wu.romanisation'
  return { correct: false, expected, given: text, diff, errorType, message: notes.length ? notes.join(' ') : `It's **${expected}**.` }
}

export function grade(item: ExerciseItem, response: Response, ctx?: GradeContext): Verdict {
  const v = gradeAny(item, response, ctx)
  if (item.reason && !v.reason) v.reason = item.reason
  return v
}

function gradeAny(item: ExerciseItem, response: Response, ctx?: GradeContext): Verdict {
  switch (response.kind) {
    case 'text':
      if (item.type === 'dictation') return gradeDictation(item, response.text, ctx)
      if (item.type === 'pinyin') return gradePinyin(item, response.text, ctx)
      if (item.type === 'wugniu') return gradeWugniu(item, response.text)
      return gradeHanzi(item, response.text)
    case 'choice':
      return gradeChoice(item, response.value)
    case 'tiles':
      return gradeTiles(item, response.tiles)
    case 'tones':
      return gradeTones(item, response.tones)
    case 'index':
      return gradeFindError(item, response.index)
    case 'match':
      return response.mistakes === 0
        ? { correct: true, expected: '' }
        : { correct: false, expected: '', errorType: 'vocab.wrong-word', message: `${response.mistakes} mismatched pair${response.mistakes === 1 ? '' : 's'}.` }
    case 'write': {
      const ok = !response.shown && response.mistakes <= WRITE_MAX_MISTAKES
      const ch = item.target?.char ?? ''
      return {
        correct: ok,
        expected: ch,
        strokes: { mistakes: response.mistakes, shown: response.shown },
        errorType: ok ? undefined : 'write.strokes',
        message: response.shown ? `Watch it once more, then write **${ch}** from memory next time.` : response.mistakes > WRITE_MAX_MISTAKES ? `${response.mistakes} stroke mistakes: try **${ch}** again slowly.` : response.mistakes ? `${response.mistakes} small stroke slip${response.mistakes === 1 ? '' : 's'}.` : undefined,
      }
    }
    case 'self':
      return { correct: response.ok, expected: item.model ?? '' }
  }
}

/** Options for a choice item (correct answer + distractors), in a stable shuffled order. */
export function choiceOptions(item: ExerciseItem, rng: () => number): string[] {
  if (item.choices) return item.choices
  const opts = [...new Set([item.accept?.[0] ?? '', ...(item.distractors ?? []).map((d) => d.zh)])]
  for (let i = opts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[opts[i], opts[j]] = [opts[j]!, opts[i]!]
  }
  return opts
}
