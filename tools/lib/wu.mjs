// Shanghainese romanisations → Wugniu (the scheme Wiktionary uses), toneless, for comparing the three sources.
// Rules are tested against Wiktionary on the words all sources share (tools/tests/wu.test.mjs, tools/reports/wu-sources.md).
import { existsSync, readFileSync } from 'node:fs'

/** Read a Rime dict.yaml: word → readings (syllables separated by spaces). */
export function loadRime(file) {
  const m = new Map()
  if (!existsSync(file)) return m
  let body = false
  for (const l of readFileSync(file, 'utf8').split('\n')) {
    if (l === '...') {
      body = true
      continue
    }
    if (!body || !l || l.startsWith('#')) continue
    const [w, r] = l.split('\t')
    if (!w || !r) continue
    const reading = r.replace(/\s+\d+%$/, '').trim()
    if (!m.has(w)) m.set(w, [])
    if (!m.get(w).includes(reading)) m.get(w).push(reading)
  }
  return m
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const SUB = '₀₁₂₃₄₅₆₇₈₉'

/**
 * A Wiktionary Wugniu reading ("⁶zaon-he₅", "⁶non ⁵hau") → syllables with their citation tones:
 * [{ s: 'zaon', t: 6 }, { s: 'he', t: 5 }]. A hyphen joins a sandhi domain; `domain` numbers them.
 */
export function parseWiktionaryWugniu(r) {
  const out = []
  let domain = 0
  for (const word of r.trim().split(/\s+/)) {
    for (const part of word.split('-')) {
      const sup = [...part].filter((c) => SUP.includes(c)).map((c) => SUP.indexOf(c))
      const sub = [...part].filter((c) => SUB.includes(c)).map((c) => SUB.indexOf(c))
      const s = [...part].filter((c) => !SUP.includes(c) && !SUB.includes(c)).join('')
      out.push({ s, t: sup[0] ?? sub[0] ?? null, domain })
    }
    domain++
  }
  return out
}

export const wiktionaryToneless = (r) => parseWiktionaryWugniu(r).map((x) => x.s).join(' ')

/**
 * Modern Shanghainese merged the dental sibilants before i into palatals (the 尖團 merger), which Wiktionary's
 * Wugniu writes c ch j sh zh: tsi → ci, tshin → chin, si → shi, zin → zhin.
 */
const palatalise = (s) => s.replace(/^tsh(?=i)/, 'ch').replace(/^ts(?=i)/, 'c').replace(/^s(?=i)/, 'sh').replace(/^z(?=i)/, 'zh')

/** One syllable of the Wu Chinese Society scheme (rime-yahwe_zaonhe) → Wugniu. */
export function yahweSyllable(x) {
  let s = x.replace(/^'/, '')
  s = s.replace(/^ny(?=i)/, 'gn').replace(/^ny/, 'gni')
  s = s.replace(/uin$/, 'un').replace(/uih$/, 'uq')
  s = s.replace(/aeh$/, 'aq').replace(/h$/, 'q')
  s = s.replace(/ae/g, 'e')
  s = s.replace(/^(ts|tsh|s|z)yu$/, '$1y')
  s = s.replace(/ie$/, 'i')
  return palatalise(s)
}
export const yahweToWugniu = (r) => r.trim().split(/\s+/).map(yahweSyllable).join(' ')

/** One syllable of Qian Nairong's scheme → Wugniu. Order matters: Qian's own finals first, then its ü spellings. */
export function qianSyllable(x) {
  let s = x
  // initials: Qian marks voicing with h (bh dh gh fh hh yh wh), aspiration plainly (p t k c q)
  const init = [
    ['bh', 'b'], ['dh', 'd'], ['gh', 'g'], ['fh', 'v'], ['hh', 'gh'], ['yh', 'y'], ['wh', 'w'],
    ['zh', 'z'], ['jh', 'j'], ['xh', 'zh'], ['sh', 'z'], ['ny', 'gn'], ['ni', 'gn'],
    ['b', 'p'], ['p', 'ph'], ['d', 't'], ['t', 'th'], ['g', 'k'], ['k', 'kh'],
    ['z', 'ts'], ['c', 'tsh'], ['j', 'c'], ['q', 'ch'], ['x', 'sh'],
    ['ng', 'ng'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['f', 'f'], ['h', 'h'], ['s', 's'], ['v', 'v'],
  ]
  let head = ''
  for (const [a, b] of init) {
    if (s.startsWith(a)) {
      head = b
      s = s.slice(a.length)
      if (a === 'ni') s = 'i' + s
      break
    }
  }
  // Qian's finals → Wugniu's
  s = s.replace(/k$/, 'q').replace(/iong$/, 'ion').replace(/ong$/, 'on').replace(/iang$/, 'ian').replace(/ang$/, 'aon').replace(/ao$/, 'au').replace(/ou$/, 'eu').replace(/iu$/, 'ieu')
  // ü finals: after palatals (and ly) Qian writes u, uoe, un, uiq; Wugniu iu, ioe, iun, iuq
  if (/^(c|ch|j|sh|zh|gn)$/.test(head) || (head === 'l' && s.startsWith('y'))) {
    s = s.replace(/^y/, '').replace(/^uoe$/, 'ioe').replace(/^uiq$/, 'iuq').replace(/^un$/, 'iun').replace(/^u$/, 'iu')
  }
  if (/^(k|kh|g|h)$/.test(head)) s = s.replace(/^un$/, 'uen')
  // the yin zero initial: Qian's w- and y- are written as the vowel in Wugniu (wu → u, we → ue, yuoe → ioe)
  if (head === '' && s.startsWith('w')) s = s.replace(/^wu$/, 'u').replace(/^w(?=[eoa])/, 'u')
  if (head === '' && s.startsWith('yuoe')) s = 'ioe'
  if (head === '' && s.startsWith('y')) s = s.replace(/^y(?=i)/, '')
  if (head === 'y') s = s.replace(/^uoe$/, 'oe').replace(/^uin$/, 'un').replace(/^uiq$/, 'uq')
  return palatalise(head + s)
}
export const qianToWugniu = (r) => r.trim().split(/\s+/).map(qianSyllable).join(' ')
