// Wugniu, the romanisation of Shanghainese, in the notation Wiktionary uses (⁶zaon-he₅ ⁵hau): a superscript before a
// sandhi domain's first syllable is the tone the domain is said with, subscripts are later syllables' own tones,
// a hyphen joins a left-prominent domain and a space separates domains. No readings live here: they come from the
// data (tools/fill-wu.mjs). The tone values are Xu Baohua & Tang Zhenzhu, 上海市区方言志 (1988), pp. 15–25, as
// tabulated in Wikipedia's "Shanghainese" article (tone section, read 2026-11).

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const SUB = '₀₁₂₃₄₅₆₇₈₉'

export interface WuSyllable {
  /** Toneless Wugniu. */
  s: string
  /** Its own (citation) tone, when the notation gives it. */
  t: number | null
}
export interface WuDomain {
  /** The tone the whole domain is said with: its first syllable's (0 = no tone of its own, e.g. the particle ⁰va). */
  tone: number | null
  syllables: WuSyllable[]
}

/** "⁶zaon-he₅ ⁵hau" → two domains. */
export function parseWugniu(rom: string): WuDomain[] {
  return rom
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const syllables = word.split('-').map((part) => {
        const chars = [...part]
        const sup = chars.find((c) => SUP.includes(c))
        const sub = chars.find((c) => SUB.includes(c))
        return { s: chars.filter((c) => !SUP.includes(c) && !SUB.includes(c)).join(''), t: sup !== undefined ? SUP.indexOf(sup) : sub !== undefined ? SUB.indexOf(sub) : null }
      })
      return { tone: syllables[0]?.t ?? null, syllables }
    })
}

/** The syllables, toneless, space-separated ("zaon he hau"): what a typed answer is compared with. */
export const toneless = (rom: string) =>
  parseWugniu(rom)
    .flatMap((d) => d.syllables.map((x) => x.s))
    .join(' ')

/** Plain display: "zaon-he hau" (domains hyphenated, no tone numbers). */
export const plainWugniu = (rom: string) =>
  parseWugniu(rom)
    .map((d) => d.syllables.map((x) => x.s).join('-'))
    .join(' ')

export const WU_TONES = [1, 5, 6, 7, 8] as const
/** Citation tone values (Chao numbers); 7 and 8 are checked: short, ending in a glottal stop (-q). */
export const CITATION: Record<number, string> = { 1: '53', 5: '334', 6: '113', 7: '55', 8: '12' }
export const TONE_NAME: Record<number, string> = {
  1: 'dark level (high falling)',
  5: 'dark rising-departing (mid rising)',
  6: 'light (low rising)',
  7: 'dark checked (short high)',
  8: 'light checked (short low rising)',
}
/** Dark tones go with voiceless initials, light tones with voiced ones. */
export const isLight = (t: number) => t === 6 || t === 8
export const isChecked = (t: number) => t === 7 || t === 8

/**
 * Left-prominent (word) sandhi: the first syllable's tone decides the contour of the whole domain; the other
 * syllables' own tones don't matter (Xu & Tang 1988, p. 24). Tone 8 shifts in 2–3 syllables; a 4-syllable tone-8
 * domain can also take the 22 55 33 21 pattern (both are given there).
 */
const LEFT: Record<number, string[][]> = {
  1: [['53'], ['55', '21'], ['55', '33', '21'], ['55', '33', '33', '21'], ['55', '33', '33', '33', '21']],
  5: [['334'], ['33', '44'], ['33', '55', '21'], ['33', '55', '33', '21'], ['33', '55', '33', '33', '21']],
  6: [['113'], ['22', '44'], ['22', '55', '21'], ['22', '55', '33', '21'], ['22', '55', '33', '33', '21']],
  7: [['55'], ['33', '44'], ['33', '55', '21'], ['33', '55', '33', '21'], ['33', '55', '33', '33', '21']],
  8: [['12'], ['11', '23'], ['11', '22', '23'], ['11', '22', '22', '23'], ['22', '55', '33', '33', '21']],
}

/** The pitch of each syllable of a domain said together (null for a toneless particle). */
export function sandhiContour(tone: number | null, n: number): string[] | null {
  if (tone === null || !LEFT[tone] || n < 1) return null
  const rows = LEFT[tone]!
  if (n <= rows.length) return rows[n - 1]!
  // longer domains: the middle stretches at 33 (the tables stop at five syllables)
  const five = rows[4]!
  return [...five.slice(0, 2), ...Array(n - 4).fill('33'), ...five.slice(-2)]
}

/**
 * Right-prominent (phrasal) sandhi, as in a verb + object: the last syllable keeps its tone and the one before is
 * levelled by register (Xu & Tang 1988, p. 25; Zhu 2006, pp. 46–47).
 */
export const RIGHT_LEFT_SYLLABLE: Record<number, string> = { 1: '44', 5: '44', 6: '33', 7: '44', 8: '22' }

/** A typed answer, normalised: case, tone numbers and marks, hyphens and apostrophes don't count. */
export function normaliseTyped(text: string): string {
  return [...text.normalize('NFC').toLowerCase()]
    .filter((c) => !SUP.includes(c) && !SUB.includes(c) && !/[0-9'’]/.test(c))
    .join('')
    .replace(/[-–—,.!?，。！？]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const VOICED = /^(b|d|g|v|z|zh|j|gh|m|n|l|gn|ng)/
const voicedOf = (s: string) => VOICED.exec(s)?.[1]
const devoice: Record<string, string> = { b: 'p', d: 't', g: 'k', v: 'f', z: 's', zh: 'sh', j: 'c' }

/** What differs between a typed syllable and the right one, in words (or null if nothing specific). */
export function syllableDiagnosis(given: string, want: string): string | null {
  if (want.endsWith('q') && !given.endsWith('q') && want.slice(0, -1) === given) return `**${want}** ends in a glottal stop, written -q.`
  if (given.endsWith('q') && !want.endsWith('q') && given.slice(0, -1) === want) return `**${want}** has no glottal stop (-q).`
  const v = voicedOf(want)
  if (v && devoice[v] && given === devoice[v] + want.slice(v.length)) return `**${want}** starts with a voiced **${v}**, not ${devoice[v]}.`
  const gv = voicedOf(given)
  if (gv && devoice[gv] && want === devoice[gv] + given.slice(gv.length)) return `**${want}** starts with a voiceless **${devoice[gv]}**, not ${gv}.`
  if (want.replace(/^(p|t|k|ts|c)h/, '$1') === given && /^(p|t|k|ts|c)h/.test(want)) return `**${want}** is aspirated (the h after ${want[0]}).`
  return null
}
