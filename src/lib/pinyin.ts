// Pinyin mechanics: tone marks ↔ numbers, ü spellings, tone of a syllable. No readings live here: every reading
// comes from the dictionary data. (The grader's syllable splitting uses the inventory built from the data.)

const COMBINING: Record<string, 1 | 2 | 3 | 4> = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 }
const MARK_FOR: Record<number, string> = { 1: '\u0304', 2: '\u0301', 3: '\u030c', 4: '\u0300' }

/** ü spellings learners type: v, u:, U: → ü (NFC). */
export const normalizeU = (s: string) => s.replace(/u:|U:/g, (m) => (m[0] === 'U' ? 'Ü' : 'ü')).replace(/v/g, 'ü').replace(/V/g, 'Ü')

/** A syllable's tone: 1–4 from its mark or digit, 5 = neutral (no mark, or 5/0). */
export function toneOf(syl: string): 1 | 2 | 3 | 4 | 5 {
  const d = /[0-5]$/.exec(syl)?.[0]
  if (d) return d === '0' ? 5 : (Number(d) as 1 | 2 | 3 | 4 | 5)
  for (const ch of syl.normalize('NFD')) if (COMBINING[ch]) return COMBINING[ch]!
  return 5
}

/** Strip tone marks and digits (keeps ü). */
export function stripTones(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0304\u0301\u030c\u0300]/g, '')
    .normalize('NFC')
    .replace(/[0-5](?=\s|$|')/g, '')
}

/** "nǐ" → "ni3", "lǜ" → "lü4", "ma" → "ma5". */
export function markToNum(syl: string): string {
  const t = toneOf(syl)
  return `${stripTones(syl)}${t}`
}

/**
 * Where the tone mark goes: on a or e if present; on the o of ou; otherwise on the last vowel. This is the
 * standard orthographic rule (it does not decide any reading).
 */
export function markVowelIndex(base: string): number {
  const lower = base.toLowerCase()
  for (const v of ['a', 'e']) {
    const i = lower.indexOf(v)
    if (i >= 0) return i
  }
  const ou = lower.indexOf('ou')
  if (ou >= 0) return ou
  for (let i = lower.length - 1; i >= 0; i--) if ('iouü'.includes(lower[i]!)) return i
  return -1
}

/** "ni3" → "nǐ", "lv4" → "lǜ", "ma5" → "ma". Leaves a syllable without a digit alone (apart from ü). */
export function numToMark(syl: string): string {
  const m = /^(.*?)([0-5])$/.exec(syl)
  if (!m) return normalizeU(syl)
  const base = normalizeU(m[1]!)
  const t = Number(m[2])
  if (t === 0 || t === 5) return base
  const i = markVowelIndex(base)
  if (i < 0) return base
  return (base.slice(0, i + 1) + MARK_FOR[t] + base.slice(i + 1)).normalize('NFC')
}

/** Numeric pinyin of a whole string, syllables separated by spaces ("nǐ hǎo" → "ni3 hao3"). */
export const toNumeric = (py: string) => py.trim().split(/\s+/).filter(Boolean).map(markToNum).join(' ')
/** Marked pinyin of numeric pinyin ("ni3 hao3" → "nǐ hǎo"). */
export const toMarked = (num: string) => num.trim().split(/\s+/).filter(Boolean).map(numToMark).join(' ')

/** The syllables of a pinyin string written with spaces (and apostrophes) between them. */
export const syllablesOf = (py: string) => py.trim().split(/[\s']+/).filter(Boolean)

/** One Han character (CJK unified ideographs incl. extensions, compatibility ideographs, 〇). */
export const isHan = (ch: string) => /\p{Script=Han}/u.test(ch)
