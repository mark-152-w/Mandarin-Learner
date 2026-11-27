// Reading Chinese text with the dictionary: segmentation into dictionary words whose readings agree with pinyin-pro
// in context (no veto on grammar characters), grammar words by their neighbours, and CC-CEDICT compounds over
// pinyin-pro's guesses. Shared by tools/sentences.mjs (Tatoeba) and tools/fill-pinyin.mjs (hand-written examples).
import { isJunkMeaning } from './cedict.mjs'

/**
 * `byId`: the words a text may be made of (HSK words, plus any extra dictionary words), each {id, num, readings?, pos?};
 * `cedict`: the parsed CC-CEDICT map; `names`: name → {num}.
 */
export function makeReader({ byId, cedict, names = new Map() }) {
  const NAMES = names
  const PUNCT = /^[，。！？、；：“”‘’（）《》…—·「」『』,.!?;:'"()\s]$/
  const MAXW = Math.max(...[...byId.keys()].map((id) => [...id].length))

  // CC-CEDICT's "also pr. [shui2]" notes: a reading pinyin-pro may use where the dictionary gives another
  const alsoPr = new Map()
  for (const [simp, list] of cedict)
    for (const e of list)
      for (const d of e.defs) for (const m of d.matchAll(/also pr\. \[([^\]]+)\]/g)) alsoPr.set(`${simp}|${e.num.toLowerCase()}`, [...(alsoPr.get(`${simp}|${e.num.toLowerCase()}`) ?? []), m[1].toLowerCase().replace(/u:/g, 'ü')])

  /** Does pinyin-pro's context reading `got` agree with a dictionary reading of `piece`? Returns that reading. */
  function agree(piece, readings, got) {
    const g = got.toLowerCase().split(' ')
    for (const r of readings) {
      const d = r.toLowerCase().split(' ')
      if (d.length !== g.length) continue
      const alts = alsoPr.get(`${piece}|${r.toLowerCase()}`) ?? []
      if (alts.some((a) => a === got.toLowerCase())) return r
      const pc = [...piece]
      const ok = d.every((x, i) => {
        const y = g[i]
        if (x === y) return true
        // pinyin-pro misreads the grammar characters (努力地 as dì, 还是 as huán shì): no veto there
        // (only for their usual reading: 到了 dào liǎo "at last" mustn't swallow the 了 of 找到了)
      if (GRAMMAR_WORDS.has(pc[i]) && byId.get(pc[i])?.num.toLowerCase() === x) return true
        // a neutral tone either side defers to the dictionary
        if (x.slice(0, -1) === y.slice(0, -1) && (x.endsWith('5') || y.endsWith('5'))) return true
        // erhua: pinyin-pro reads 儿 as er2/er5, the dictionary writes r5
        return x === 'r5' && /^er[25]$/.test(y)
      })
      if (ok) return r
    }
    return null
  }

  /**
   * Fewest-pieces segmentation into HSK words and names in which every piece's dictionary reading agrees with
   * pinyin-pro's reading in context (so 都会 "metropolis" can't swallow 都 + 会). Returns the pieces with the
   * dictionary reading each one takes, or null.
   */
  // A unigram model: the split with the most probable words, P(word) ∝ 1 / frequency rank (Zipf). Common words are
  // cheap, rare ones dear, so 有 + 时间 beats 有时 + 间 and 没有 + 人 beats 没 + 有人. Words without an HSK rank (names,
  // dictionary-only words) count as rare.
  const wordCost = (id) => Math.log((byId.get(id)?.freq ?? (byId.get(id)?.level ? 30000 : 60000)) + 50)
  const cost = (seg) => seg.reduce((n, t) => n + wordCost(t[2]), 0)

  function segment(chars, pp) {
    const n = chars.length
    const best = Array.from({ length: n + 1 }, () => null)
    best[0] = []
    for (let i = 0; i < n; i++) {
      if (!best[i]) continue
      if (PUNCT.test(chars[i])) {
        if (!best[i + 1] || best[i + 1].length > best[i].length) best[i + 1] = best[i]
        continue
      }
      for (let k = Math.min(MAXW, n - i); k >= 1; k--) {
        const piece = chars.slice(i, i + k).join('')
        const w = byId.get(piece)
        if (!w && !NAMES.has(piece)) continue
        const readings = w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : [NAMES.get(piece).num]
        const r = agree(piece, readings, pp.slice(i, i + k).join(' '))
        if (!r) continue
        const cand = [...best[i], [i, i + k, piece, r]]
        // fewest pieces; on a tie, more HSK words (中国 + 人, not 中 + 国人)
        if (!best[i + k] || cost(best[i + k]) > cost(cand)) best[i + k] = cand
      }
    }
    return best[n]
  }

  /**
   * Dictionary compounds beat pinyin-pro: where consecutive words together make a CC-CEDICT word with a single
   * reading (教 + 书 = 教书 jiāo shū), each word takes its share of that reading, provided it is one of the word's own
   * readings. Returns how many words changed reading. Mutates `seg`.
   */
  // grammar words keep their everyday reading: a compound like 到了 dào liǎo "at last" or 穿着 chuān zhuó "attire"
  // mustn't turn the 了 of 春天到了 or the 着 of 她穿着 into liǎo or zhuó
  const GRAMMAR_WORDS = new Set(['了', '着', '得', '过', '都', '的', '地', '会', '还'])

  /** A grammar character's dictionary readings (numeric, lowercase). */
  const charReadingsCache = new Map()
  function charReadings(c) {
    if (!charReadingsCache.has(c)) {
      const w = byId.get(c)
      charReadingsCache.set(c, new Set([...(w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : []), ...(cedict.get(c) ?? []).map((e) => e.num)].map((x) => x.toLowerCase())))
    }
    return charReadingsCache.get(c)
  }

  const AFTER_ZHAO = new Set(['睡', '找', '猜', '见', '买', '够', '点', '打'])
  const HUAN_BEFORE = new Set(['钱', '书', '债', '清', '款', '账'])
  const DI_AFTER = new Set(['一', '这', '那', '块', '片', '种'])
  const pos0 = (id) => byId.get(id)?.pos?.[0] ?? ''

  /**
   * The reading of a grammar word standing on its own, by its neighbours (pinyin-pro is unreliable on these).
   * Always one of the word's own dictionary readings.
   */
  function grammarReading(id, prev, prev2, next) {
    const has = (n) => charReadings(id).has(n)
    switch (id) {
      case '的':
        return 'de5'
      case '都':
        return 'dou1'
      case '会':
        return 'hui4'
      case '过':
        return 'guo4'
      case '地':
        return prev && DI_AFTER.has(prev) && has('di4') ? 'di4' : 'de5'
      case '还':
        // 还给 is hái gěi "also gave" or huán gěi "give back": undecidable here, so the sentence goes
        if (next === '给') return 'drop'
        return next && HUAN_BEFORE.has(next) && has('huan2') ? 'huan2' : 'hai2'
      case '了':
        // a potential complement: 到不了, 说明不了
        return (prev === '不' || prev === '得') && prev2 && /^[va]/.test(pos0(prev2)) && has('liao3') ? 'liao3' : 'le5'
      case '着':
        if ((next === '凉' || next === '急') && has('zhao2')) return 'zhao2'
        if ((prev && AFTER_ZHAO.has(prev)) || ((prev === '不' || prev === '得') && prev2 && (AFTER_ZHAO.has(prev2) || prev2 === '用'))) return 'zhao2'
        return 'zhe5'
      case '得': {
        // must: after a pronoun (or an adverb) and before a verb: 我得走了
        if (next && pos0(next).startsWith('v') && (!prev || pos0(prev) === 'r' || ['就', '还', '也', '都', '又', '可', '总', '必须'].includes(prev))) return 'dei3'
        // to get, at the end of a clause after something that isn't a verb: 先到先得
        if (!next && prev && !/^[va]/.test(pos0(prev)) && has('de2')) return 'de2'
        return 'de5'
      }
    }
    return null
  }

  function preferCompounds(chars, seg) {
    let changed = 0
    for (let a = 0; a < seg.length; a++) {
      for (let b = a + 1; b < Math.min(seg.length, a + 4); b++) {
        const [s] = seg[a]
        const e = seg[b][1]
        if (seg.slice(a, b + 1).some((t, i, xs) => i && xs[i - 1][1] !== t[0])) break // punctuation in between
        const compound = chars.slice(s, e).join('')
        const lines = (cedict.get(compound) ?? []).filter((x) => x.num === x.num.toLowerCase() && !x.defs.every(isJunkMeaning))
        const nums = [...new Set(lines.map((x) => x.num.toLowerCase()))]
        if (nums.length !== 1) continue
        const parts = nums[0].split(' ')
        let k = 0
        const next = []
        let ok = true
        for (const t of seg.slice(a, b + 1)) {
          const n = t[1] - t[0]
          const share = parts.slice(k, k + n).join(' ')
          k += n
          const w = byId.get(t[2])
          const own = w ? [w.num, ...(w.readings ?? []).map((r) => r.num)] : []
          const hit = own.find((r) => r.toLowerCase() === share)
          if (!hit || (GRAMMAR_WORDS.has(t[2]) && hit !== t[3])) {
            ok = false
            break
          }
          next.push(hit)
        }
        if (!ok || k !== parts.length) continue
        seg.slice(a, b + 1).forEach((t, i) => {
          if (t[3] !== next[i]) {
            t[3] = next[i]
            changed++
          }
        })
      }
    }
    return changed
  }

  /** Why a sentence has no segmentation: no HSK cover at all, or only covers whose readings disagree. */
  function coverable(chars) {
    const n = chars.length
    const reach = Array.from({ length: n + 1 }, () => false)
    reach[0] = true
    for (let i = 0; i < n; i++) {
      if (!reach[i]) continue
      if (PUNCT.test(chars[i])) reach[i + 1] = true
      for (let k = 1; k <= Math.min(MAXW, n - i); k++) {
        const piece = chars.slice(i, i + k).join('')
        if (byId.has(piece) || NAMES.has(piece)) reach[i + k] = true
      }
    }
    return reach[n]
  }


  /** Grammar words standing alone take their reading from their neighbours. Returns {changed, undecided}. */
  function applyGrammar(seg) {
    let undecided = false
    let changed = 0
    seg.forEach((t, i) => {
      if (!GRAMMAR_WORDS.has(t[2])) return
      // neighbours across punctuation don't count: a clause boundary ends the context
      const near = (j) => (seg[j] && (j < i ? seg[j][1] === seg[j + 1][0] : seg[j - 1][1] === seg[j][0]) ? seg[j][2] : undefined)
      const prev = near(i - 1)
      const r = grammarReading(t[2], prev, prev && near(i - 2), near(i + 1))
      if (r === 'drop') undecided = true
      const w = byId.get(t[2])
      const own = w ? [w.num, ...(w.readings ?? []).map((x) => x.num)] : []
      const hit = r && own.find((x) => x.toLowerCase() === r)
      if (hit && hit !== t[3]) {
        t[3] = hit
        changed++
      }
    })
    return { changed, undecided }
  }

  return { PUNCT, GRAMMAR_WORDS, segment, coverable, grammarReading, applyGrammar, preferCompounds, agree }
}
