// Grading typed pinyin. Pure. The expected answer always comes from the data (a word's reading, a sentence's
// pinyin); this module only parses what the learner typed and explains how it differs.
import { normalizeU, toneOf } from '../lib/pinyin.ts'

export interface Syl {
  /** Toneless, lowercase, ü kept. */
  s: string
  /** 1–4, 5 = neutral, null = no tone written. */
  t: 1 | 2 | 3 | 4 | 5 | null
}

const MARKS = /[̄́̌̀]/

/** Expected syllables from numeric or marked pinyin written with spaces ("ni3 hao3", "nǐ hǎo"). */
export function expectedSyllables(py: string): Syl[] {
  return py
    .trim()
    .split(/[\s']+/)
    .filter(Boolean)
    .map((x) => {
      const n = normalizeU(x.normalize('NFC').toLowerCase())
      return { s: stripAll(n), t: toneOf(n) }
    })
}

const stripAll = (x: string) => x.normalize('NFD').replace(/[̄́̌̀]/g, '').normalize('NFC').replace(/[0-5]/g, '')

interface Letter {
  ch: string
  /** A tone mark on this letter. */
  mark?: 1 | 2 | 3 | 4
  /** A tone digit right after this letter. */
  digit?: 1 | 2 | 3 | 4 | 5
}

/** Letters of a chunk, with any tone mark and following digit attached. */
function letters(chunk: string): Letter[] {
  const out: Letter[] = []
  for (const ch of chunk.normalize('NFD')) {
    if (/[0-5]/.test(ch)) {
      const last = out[out.length - 1]
      if (last) last.digit = ch === '0' ? 5 : (Number(ch) as 1 | 2 | 3 | 4 | 5)
    } else if (MARKS.test(ch)) {
      const last = out[out.length - 1]
      if (last) last.mark = ({ '̄': 1, '́': 2, '̌': 3, '̀': 4 } as const)[ch as '̄']
    } else if (ch === '̈') {
      const last = out[out.length - 1]
      if (last?.ch === 'u') last.ch = 'ü'
    } else if (/[a-zü]/.test(ch)) out.push({ ch })
  }
  return out
}

/**
 * Split what the learner typed into syllables. Spaces, apostrophes and hyphens split; inside a chunk, boundaries
 * fall after tone digits, and otherwise wherever the inventory allows, preferring the split that matches the
 * expected syllables (so "xian" grades against xī ān as xi + an when that's what was asked).
 */
export function parseAnswer(raw: string, inventory: ReadonlySet<string>, expected?: Syl[]): Syl[] | null {
  const text = normalizeU(raw.normalize('NFC').toLowerCase()).replace(/[·.,，。!?！？;:"“”]/g, ' ')
  const chunks = text.split(/[\s'’-]+/).filter(Boolean)
  const out: Syl[] = []
  let ei = 0
  for (const chunk of chunks) {
    const ls = letters(chunk)
    if (!ls.length) continue
    const base = ls.map((l) => l.ch).join('')
    // memoised search for a split into inventory syllables, with digits only at syllable ends
    const memo = new Map<string, Syl[] | null>()
    const go = (i: number, e: number): Syl[] | null => {
      if (i === ls.length) return []
      const key = `${i}:${e}`
      if (memo.has(key)) return memo.get(key)!
      let best: Syl[] | null = null
      const want = expected?.[e]?.s
      const lens = [...Array(Math.min(6, ls.length - i)).keys()].map((k) => k + 1).sort((a, b) => {
        // try the expected syllable's length first, then longest first
        const ma = want && base.slice(i, i + a) === want ? -1 : 0
        const mb = want && base.slice(i, i + b) === want ? -1 : 0
        return ma - mb || b - a
      })
      for (const k of lens) {
        const piece = ls.slice(i, i + k)
        const s = piece.map((l) => l.ch).join('')
        if (!inventory.has(s)) continue
        // a digit inside the piece (not at its end) means this split is wrong
        if (piece.slice(0, -1).some((l) => l.digit)) continue
        const rest = go(i + k, e + 1)
        if (!rest) continue
        const mark = piece.find((l) => l.mark)?.mark
        const digit = piece[piece.length - 1]!.digit
        best = [{ s, t: digit ?? mark ?? null }, ...rest]
        break
      }
      memo.set(key, best)
      return best
    }
    let syl = go(0, ei)
    // not real syllables: split where the learner put tone digits (or take the chunk whole), so the diagnosis can
    // still say which part is off ("zhon1" against zhōng is a wrong final)
    if (!syl) {
      syl = []
      let cur: Letter[] = []
      for (const l of ls) {
        cur.push(l)
        if (l.digit) {
          syl.push({ s: cur.map((x) => x.ch).join(''), t: l.digit })
          cur = []
        }
      }
      if (cur.length) syl.push({ s: cur.map((x) => x.ch).join(''), t: cur.find((x) => x.mark)?.mark ?? null })
    }
    out.push(...syl)
    ei += syl.length
  }
  return out
}

/**
 * Tones as spoken, by the standard sandhi rules, from citation tones and the characters:
 * 3-3 → 2-3 (a third tone before another third), 不 bù → bú before a fourth tone, 一 yī → yí before a fourth tone and
 * yì before the others (it keeps yī at the end, and after 第 or 十 as a number).
 * Returns, per syllable, the set of tones that may be written for it.
 */
export function allowedTones(syl: Syl[], chars: string[]): Set<number>[] {
  return syl.map((x, i) => {
    const ok = new Set<number>([x.t ?? 5])
    const next = syl[i + 1]
    if (x.t === 3 && next?.t === 3) ok.add(2)
    if (chars[i] === '不' && x.s === 'bu' && x.t === 4 && next?.t === 4) ok.add(2)
    if (chars[i] === '一' && x.s === 'yi' && x.t === 1 && next && chars[i - 1] !== '第' && chars[i - 1] !== '十') ok.add(next.t === 4 ? 2 : next.t && next.t <= 3 ? 4 : 1)
    // a neutral tone may be written with 5, 0 or nothing
    if (x.t === 5) ok.add(0)
    return ok
  })
}

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w']
export function splitSyllable(s: string): { initial: string; final: string } {
  const i = INITIALS.find((x) => s.startsWith(x)) ?? ''
  return { initial: i, final: s.slice(i.length) }
}

export interface PinyinDiagnosis {
  correct: boolean
  /** Accepted with the spoken (sandhi) tone written. */
  sandhi?: number[]
  errorType?: 'pinyin.wrong-tone' | 'pinyin.missing-tone' | 'pinyin.wrong-initial' | 'pinyin.wrong-final' | 'pinyin.wrong-syllable' | 'pinyin.sandhi'
  /** Index of the first syllable that's off. */
  at?: number
  tones: { expected: number; given?: number; ok: boolean }[]
  given: Syl[] | null
}

/** Compare the learner's syllables with the expected ones. `chars` (the hanzi) enable the 一/不 rules. */
export function diagnosePinyin(raw: string, expectedPy: string, inventory: ReadonlySet<string>, chars: string[] = []): PinyinDiagnosis {
  const exp = expectedSyllables(expectedPy)
  const given = parseAnswer(raw, inventory, exp)
  const tonesOf = (g: Syl[] | null) => exp.map((e, i) => ({ expected: e.t ?? 5, given: g?.[i]?.t ?? undefined, ok: false }))
  if (!given || given.length !== exp.length) {
    return { correct: false, errorType: 'pinyin.wrong-syllable', tones: tonesOf(given).map((t) => ({ ...t, given: undefined })), given }
  }
  const allowed = allowedTones(exp, chars)
  const tones = exp.map((e, i) => {
    const g = given[i]!
    const t = g.t ?? (e.t === 5 ? 5 : null)
    return { expected: e.t ?? 5, given: t ?? undefined, ok: g.s === e.s && t !== null && allowed[i]!.has(t) }
  })
  // the letters first: a wrong initial or final is a different syllable whatever the tone
  for (let i = 0; i < exp.length; i++) {
    const e = exp[i]!
    const g = given[i]!
    if (g.s === e.s) continue
    const a = splitSyllable(e.s)
    const b = splitSyllable(g.s)
    const errorType = a.final === b.final ? 'pinyin.wrong-initial' : a.initial === b.initial ? 'pinyin.wrong-final' : 'pinyin.wrong-syllable'
    return { correct: false, errorType, at: i, tones: tones.map((t, j) => (j === i ? { ...t, ok: false } : t)), given }
  }
  const missing = exp.findIndex((e, i) => given[i]!.t === null && e.t !== 5)
  if (missing >= 0) return { correct: false, errorType: 'pinyin.missing-tone', at: missing, tones, given }
  const bad = tones.findIndex((t) => !t.ok)
  if (bad >= 0) return { correct: false, errorType: 'pinyin.wrong-tone', at: bad, tones, given }
  const sandhi = exp.flatMap((e, i) => (given[i]!.t !== e.t && !(e.t === 5 && (given[i]!.t === 5 || given[i]!.t === null)) ? [i] : []))
  return { correct: true, sandhi: sandhi.length ? sandhi : undefined, errorType: sandhi.length ? 'pinyin.sandhi' : undefined, tones, given }
}

export const TONE_NAME = ['', 'first tone', 'second tone', 'third tone', 'fourth tone', 'neutral tone'] as const
export const ordinal = (i: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][i] ?? `${i + 1}th`
