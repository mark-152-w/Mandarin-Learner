// The component puzzle: a character's meaning and pinyin are shown with six parts; pick the two it is built from
// (Make Me a Hanzi's decomposition). Wrong parts come from characters that look alike or share a part, so the
// puzzle teaches what each component contributes. A daily puzzle (the same eight for everyone that day) and a
// free one.
import type { ExerciseItem } from '../types/content.gen'
import type { HanChar } from '../lib/lexicon'
import { mulberry32, shuffle, type Rng } from '../lib/rng'
import { componentsOf } from './generators'

export const PER_PUZZLE = 8
export const OPTIONS = 6

/** Characters a puzzle can ask: two parts side by side or stacked, built for a reason (meaning or sound). */
export function puzzleChars(chars: Map<string, HanChar>, levels = ['L1', 'L2', 'L3', 'L4']): HanChar[] {
  return [...chars.values()].filter((c) => {
    if (!levels.includes(c.level) || !/^[⿰⿱]/.test(c.decomp)) return false
    const parts = componentsOf(c)
    return parts.length === 2 && parts[0] !== parts[1] && (c.etym?.type === 'pictophonetic' || c.etym?.type === 'ideographic') && !!c.pinyin.length
  })
}

/** One puzzle item: the right two parts and four decoys, as tiles. */
export function puzzleItem(c: HanChar, pool: HanChar[], rng: Rng): ExerciseItem | null {
  const [a, b] = componentsOf(c) as [string, string]
  // decoys: parts of characters sharing a part with this one (the hardest), then any other parts
  const near = pool.filter((x) => x.c !== c.c && componentsOf(x).some((p) => p === a || p === b)).flatMap(componentsOf)
  const far = shuffle(rng, pool).slice(0, 40).flatMap(componentsOf)
  const decoys = [...new Set([...shuffle(rng, near), ...far])].filter((p) => p !== a && p !== b).slice(0, OPTIONS - 2)
  if (decoys.length < OPTIONS - 2) return null
  const tiles = shuffle(rng, [a, b, ...decoys])
  const role = c.etym?.type === 'pictophonetic' && c.etym.semantic && c.etym.phonetic ? ` ${c.etym.semantic} gives the meaning and ${c.etym.phonetic} the sound.` : c.etym?.hint ? ` ${c.etym.hint}.` : ''
  return {
    id: `puzzle:${c.c}`, type: 'tiles', level: c.level as ExerciseItem['level'], tags: ['radicals'], source: 'generated',
    prompt: { en: `${c.pinyin[0]} · ${c.def.split(/[;,]/)[0]!.trim()}`, instruction: 'Pick the two parts of this character' },
    tiles, accept: [`${a}${b}`, `${b}${a}`],
    distractors: decoys.map((d) => ({ zh: d, error: 'hanzi.look-alike', why: `**${c.c}** is ${a} + ${b}, not ${d}.` })),
    explanation: `**${c.c}** = ${a} + ${b}.${role}`,
  }
}

/** The day's seed (YYYYMMDD in local time): the daily puzzle is the same all day. */
export const daySeed = (now: number) => {
  const d = new Date(now)
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

/** A puzzle of eight characters: the daily one from the day's seed, or a fresh one. */
export function puzzleItems(chars: Map<string, HanChar>, seed: number, levels?: string[]): ExerciseItem[] {
  const rng = mulberry32(seed)
  const pool = puzzleChars(chars, levels)
  const out: ExerciseItem[] = []
  for (const c of shuffle(rng, pool)) {
    if (out.length >= PER_PUZZLE) break
    const it = puzzleItem(c, pool, rng)
    if (it) out.push(it)
  }
  return out
}
