// Dictionary search over the index rows: by hanzi, by pinyin with or without tones (marks or numbers, spaces
// optional, v for ü), or by English. Pure.
import type { IndexRow } from './lexicon'
import { normalizeU } from './pinyin'

const HAN = /\p{Script=Han}/u
const MARK = { '̄': 1, '́': 2, '̌': 3, '̀': 4 } as Record<string, number>

/** "nǐhǎo" / "ni3hao3" / "ni hao" → { toned: "ni3hao3" or null, bare: "nihao" }. */
export function pinyinKey(q: string): { toned: string | null; bare: string } {
  let out = ''
  let tones = false
  const d = normalizeU(q.toLowerCase()).normalize('NFD')
  let pendingMark = 0
  for (const ch of d) {
    if (MARK[ch]) {
      pendingMark = MARK[ch]!
      tones = true
    } else if (/[1-5]/.test(ch)) {
      out += ch
      tones = true
      pendingMark = 0
    } else if (ch === '̈') out = out.replace(/u$/, 'ü')
    else if (/[a-zü]/.test(ch)) {
      // a mark sits on a vowel inside the syllable; place its number at the syllable end when the next one starts
      out += ch
    } else if (/[\s']/.test(ch)) {
      if (pendingMark) out += String(pendingMark)
      pendingMark = 0
    }
  }
  if (pendingMark) out += String(pendingMark)
  const bare = out.replace(/[1-5]/g, '')
  return { toned: tones ? out : null, bare }
}

const rowToned = (num: string) => num.toLowerCase().replace(/\s+/g, '')
const rowBare = (num: string) => rowToned(num).replace(/[1-5]/g, '')

export function search(rows: IndexRow[], query: string, limit = 50): IndexRow[] {
  const q = query.trim()
  if (!q) return []
  const scored: { r: IndexRow; s: number }[] = []
  if (HAN.test(q)) {
    for (const r of rows) {
      const s = r[0] === q ? 0 : r[0].startsWith(q) ? 1 : r[0].includes(q) ? 2 : -1
      if (s >= 0) scored.push({ r, s })
    }
  } else {
    const { toned, bare } = pinyinKey(q)
    const en = q.toLowerCase()
    const enRe = new RegExp(`\\b${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    for (const r of rows) {
      let s = -1
      // marked pinyin can't put a tone number on a syllable whose mark is mid-word, so compare toned only for numbers
      if (toned && /[1-5]/.test(q)) {
        const t = rowToned(r[1])
        s = t === toned ? 0 : t.startsWith(toned) ? 1 : -1
      }
      if (s < 0 && bare) {
        const b = rowBare(r[1])
        if (b === bare) s = toned ? 2 : 1
        else if (b.startsWith(bare) && bare.length >= 2) s = 3
      }
      if (s < 0 && en.length >= 2 && enRe.test(r[2].toLowerCase())) s = r[2].toLowerCase() === en || r[2].toLowerCase() === `to ${en}` ? 1 : 4
      if (s >= 0) scored.push({ r, s })
    }
  }
  return scored.sort((a, b) => a.s - b.s || a.r[3].localeCompare(b.r[3]) || a.r[4] - b.r[4]).slice(0, limit).map((x) => x.r)
}
