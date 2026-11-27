// Character trainer items, from the character data: look-alikes, and phonetic families (characters sharing a sound
// part: 青 → 清 晴 请 情), told apart by their meaning parts.
import type { ExerciseItem, Word } from '../types/content.gen'
import type { HanChar } from '../lib/lexicon'
import { shuffle, type Rng } from '../lib/rng'
import { lookAlike } from './generators'

/** One-character HSK words, for character-level items. */
export const oneCharWords = (words: Word[]) => words.filter((w) => [...w.hanzi].length === 1 && w.num === w.num.toLowerCase())

/** Meaning + pinyin → pick the character among its look-alikes. */
export function lookAlikeItems(words: Word[], chars: Map<string, HanChar>, rng: Rng, count: number): ExerciseItem[] {
  const ones = oneCharWords(words)
  const out: ExerciseItem[] = []
  for (const w of shuffle(rng, ones)) {
    if (out.length >= count) break
    const me = chars.get(w.hanzi)
    const alikes = shuffle(rng, ones.filter((x) => x.id !== w.id && lookAlike(me, chars.get(x.hanzi)))).slice(0, 3)
    if (alikes.length < 2) continue
    out.push({
      id: `char:alike:${w.id}`, type: 'hanzi-pick', level: w.level as ExerciseItem['level'], tags: ['chars.lookalike'], vocab: [w.id], target: { lex: w.id }, source: 'generated',
      prompt: { en: `${w.pinyin} · ${w.gloss}`, instruction: 'Which character is it?' },
      accept: [w.hanzi],
      distractors: alikes.map((x) => ({ zh: x.hanzi, error: 'hanzi.look-alike', why: `**${x.hanzi}** is ${x.pinyin}, *${x.gloss}*.` })),
      reason: `**${w.hanzi}** ${w.pinyin}: *${w.gloss}*. Look-alikes: ${alikes.map((x) => `${x.hanzi} ${x.pinyin}`).join(', ')}.`,
    })
  }
  return out
}

export interface Family {
  phonetic: string
  members: HanChar[]
}

const charGloss = (c: HanChar) => c.def.split(/[;,]/)[0]!.trim()

/**
 * Sound-part families among HSK characters up to `levels`: three or more sharing a phonetic component (青 → 清 晴 请
 * 情), with distinct meanings.
 */
export function phoneticFamilies(chars: Map<string, HanChar>, levels: string[] = ['L1', 'L2', 'L3', 'L4']): Family[] {
  const by = new Map<string, HanChar[]>()
  for (const c of chars.values()) {
    if (!levels.includes(c.level) || !c.def || !c.pinyin.length) continue
    const p = c.etym?.type === 'pictophonetic' ? c.etym.phonetic : undefined
    if (!p || p === c.c) continue
    by.set(p, [...(by.get(p) ?? []), c])
  }
  return [...by].filter(([, m]) => new Set(m.map(charGloss)).size >= 3).map(([phonetic, members]) => ({ phonetic, members })).sort((a, b) => b.members.length - a.members.length)
}

/** "These share the sound part 青. Which one means sunny?" The meaning part decides. */
export function familyItems(chars: Map<string, HanChar>, rng: Rng, count: number, levels?: string[]): ExerciseItem[] {
  const out: ExerciseItem[] = []
  for (const f of shuffle(rng, phoneticFamilies(chars, levels))) {
    if (out.length >= count) break
    const seen = new Set<string>()
    const members = shuffle(rng, f.members).filter((m) => !seen.has(charGloss(m)) && seen.add(charGloss(m))).slice(0, 4)
    if (members.length < 3) continue
    const ask = members[0]!
    const sem = ask.etym?.semantic
    const semDef = sem ? chars.get(sem)?.def.split(/[;,]/)[0] : undefined
    out.push({
      id: `char:family:${ask.c}`, type: 'hanzi-pick', level: ask.level as ExerciseItem['level'], tags: ['chars.phonetic'], source: 'generated',
      prompt: { en: charGloss(ask), instruction: `These share the sound part ${f.phonetic}. Which one means this?` },
      accept: [ask.c],
      distractors: members.slice(1).map((m) => ({ zh: m.c, error: 'hanzi.same-radical', why: `**${m.c}** ${m.pinyin.join(', ')} is *${charGloss(m)}*${m.etym?.semantic ? ` (meaning part ${m.etym.semantic})` : ''}.` })),
      reason: `**${ask.c}** ${ask.pinyin.join(', ')}: *${charGloss(ask)}*${sem ? `, with the meaning part **${sem}**${semDef ? ` (${semDef})` : ''}` : ''}. The family: ${f.members.map((m) => `${m.c} ${m.pinyin[0]}`).join(', ')}.`,
    })
  }
  return out
}
