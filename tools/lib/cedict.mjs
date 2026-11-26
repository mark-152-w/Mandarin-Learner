// CC-CEDICT: "trad simp [pin1 yin1] /def/def/" → Map simplified → entries with normalised numeric pinyin.
import { readFileSync } from 'node:fs'

/** CEDICT numeric pinyin → ours: lowercase kept as written, u: → ü, syllables separated by single spaces. */
export const normNum = (p) => p.replace(/u:/g, 'ü').replace(/U:/g, 'Ü').replace(/\s+/g, ' ').trim()

export function loadCedict(file = 'tools/raw/cedict/cedict.txt') {
  const map = new Map()
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue
    const m = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/.exec(line)
    if (!m) continue
    const [, trad, simp, py, defs] = m
    const e = { trad, simp, num: normNum(py), defs: defs.split('/').filter(Boolean) }
    if (!map.has(simp)) map.set(simp, [])
    map.get(simp).push(e)
  }
  return map
}

/** Meanings that don't make a reading worth teaching on their own. */
export const isJunkMeaning = (m) =>
  /^(surname |(old |archaic |erhua |Japanese |euphemistic |ancient |obscure )?variant of |\(old\)|old variant|abbr\. for |also written |Taiwan pr\.|also pr\.|used in |see [^\s]+\[|\(Tw\))/i.test(m.trim())
