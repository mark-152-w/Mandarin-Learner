// Shanghainese drills, all built from the phrase data (content/wu) and Wiktionary's readings: meaning, Mandarin →
// Shanghainese, typing Wugniu, which reading a character has in a word, which tone a syllable has, and how a word's
// tones join (left-prominent sandhi).
import type { ExerciseItem } from '../types/content.gen'
import { pick, shuffle, type Rng } from '../lib/rng'
import type { WuPhrase } from '../lib/wu'
import { CITATION, isChecked, isLight, parseWugniu, sandhiContour, TONE_NAME, toneless, WU_TONES } from '../lib/wugniu'

export interface WuReadingChar {
  c: string
  readings: { s: string; words: { w: string; rom: string }[] }[]
}

const level = (p: WuPhrase) => p.level as ExerciseItem['level']
const base = (p: WuPhrase, kind: string): Pick<ExerciseItem, 'id' | 'level' | 'tags' | 'source'> => ({ id: `wu:${kind}:${p.id}`, level: level(p), tags: p.tags, source: 'generated' })
const prompt = (p: WuPhrase, instruction: string, recorded?: boolean) => ({ wu: p.wu, wuRom: p.rom, wuAudio: recorded ? p.id : undefined, instruction })
const unique = <T,>(xs: T[], key: (x: T) => string) => xs.filter((x, i) => xs.findIndex((y) => key(y) === key(x)) === i)

/** Others of the same kind, the same tag first, with a different meaning and text. */
function others(p: WuPhrase, pool: WuPhrase[], rng: Rng, n = 3): WuPhrase[] {
  const cand = unique(pool.filter((x) => x.id !== p.id && x.wu !== p.wu && x.en !== p.en && (x.kind === 'word') === (p.kind === 'word')), (x) => x.en)
  const same = shuffle(rng, cand.filter((x) => x.tags.some((t) => p.tags.includes(t))))
  const rest = shuffle(rng, cand.filter((x) => !same.includes(x)))
  return unique([...same, ...rest], (x) => x.wu).slice(0, n)
}

/** Shanghainese (characters, Wugniu, contour) → its meaning. */
export function wuMeaningItem(p: WuPhrase, pool: WuPhrase[], rng: Rng, recorded?: boolean): ExerciseItem | null {
  const o = others(p, pool, rng)
  if (o.length < 3) return null
  const choices = shuffle(rng, [p.en, ...o.map((x) => x.en)])
  return { ...base(p, 'meaning'), type: 'choice', prompt: prompt(p, 'What does it mean?', recorded), choices, answerIndex: choices.indexOf(p.en), reason: p.note }
}

/** The Mandarin (and English) → which Shanghainese says it. */
export function wuFromMandarinItem(p: WuPhrase, pool: WuPhrase[], rng: Rng): ExerciseItem | null {
  if (!p.mandarin) return null
  const o = others(p, pool, rng)
  if (o.length < 3) return null
  const choices = shuffle(rng, [p.wu, ...o.map((x) => x.wu)])
  return {
    ...base(p, 'from-zh'),
    type: 'choice',
    prompt: { zh: p.mandarin.zh, py: p.mandarin.py, en: p.en, instruction: 'How do you say it in Shanghainese?' },
    choices,
    answerIndex: choices.indexOf(p.wu),
    reason: `**${p.wu}** ${toneless(p.rom ?? '')}${p.note ? `. ${p.note}` : ''}`,
  }
}

/** Shanghainese characters and meaning → type the Wugniu (graded without tones). Short phrases only. */
export function wuTypeItem(p: WuPhrase): ExerciseItem | null {
  if (!p.rom) return null
  const syl = toneless(p.rom)
  if (syl.split(' ').length > 4) return null
  return {
    ...base(p, 'type'),
    type: 'wugniu',
    prompt: { wu: p.wu, wuRom: p.rom, en: p.en, instruction: 'Type it in Wugniu (tone numbers optional)' },
    accept: [syl],
    reason: p.note,
  }
}

/** Which reading a character has in a word: 人 in 病人, gnin or zen? */
export function wuReadingItem(ch: WuReadingChar, rng: Rng): ExerciseItem | null {
  if (ch.readings.length < 2) return null
  const r = pick(rng, ch.readings)
  const w = pick(rng, r.words)
  const others = ch.readings.filter((x) => x !== r).map((x) => `${x.words[0]!.w} ${x.s}`)
  const choices = shuffle(rng, ch.readings.map((x) => x.s))
  return {
    id: `wu:reading:${ch.c}:${w.w}`,
    type: 'choice',
    level: 'S1',
    tags: ['wu.reading'],
    source: 'generated',
    prompt: { wu: w.w, instruction: `How is ${ch.c} read in this word?` },
    choices,
    answerIndex: choices.indexOf(r.s),
    reason: `${ch.c} is **${r.s}** in ${r.words.map((x) => x.w).join(', ')}; compare ${others.join(', ')}.`,
  }
}

/** One syllable said alone: which of the five tones? The initial tells the register, -q the checked tones. */
export function wuToneItem(p: WuPhrase): ExerciseItem | null {
  const doms = parseWugniu(p.rom ?? '')
  if (doms.length !== 1 || doms[0]!.syllables.length !== 1) return null
  const t = doms[0]!.tone
  if (t === null || !WU_TONES.includes(t as (typeof WU_TONES)[number])) return null
  const s = doms[0]!.syllables[0]!.s
  const choices = WU_TONES.map((x) => `${x}: ${CITATION[x]}`)
  return {
    ...base(p, 'tone'),
    type: 'choice',
    prompt: { wu: p.wu, en: `${s} · ${p.en}`, instruction: 'Which tone does it have said alone?' },
    choices,
    answerIndex: choices.indexOf(`${t}: ${CITATION[t]}`),
    reason: `**${s}** is tone ${t}, ${TONE_NAME[t]}. ${isChecked(t) ? 'It ends in -q, so it is a checked tone (7 or 8)' : 'It has no -q, so it is not a checked tone'}, and ${isLight(t) ? 'its voiced initial puts it in the light (low) register' : 'its voiceless initial puts it in the dark (high) register'}.`,
  }
}

const contourLabel = (c: string[]) => c.join(' ')

/** A word said together: which contour? (The first syllable's tone decides it.) */
export function wuSandhiItem(p: WuPhrase, rng: Rng): ExerciseItem | null {
  const doms = parseWugniu(p.rom ?? '').filter((d) => d.syllables.length >= 2 && d.syllables.length <= 4 && d.tone !== null && WU_TONES.includes(d.tone as 1))
  if (!doms.length) return null
  const d = pick(rng, doms)
  const n = d.syllables.length
  const right = contourLabel(sandhiContour(d.tone, n)!)
  const choices = shuffle(rng, [...new Set(WU_TONES.map((t) => contourLabel(sandhiContour(t, n)!)))])
  const word = d.syllables.map((x) => x.s).join('-')
  return {
    ...base(p, `sandhi-${word}`),
    type: 'choice',
    prompt: { wu: p.wu, en: `${word}: the first syllable is tone ${d.tone} (${CITATION[d.tone!]})`, instruction: `How is ${word} said?` },
    choices,
    answerIndex: choices.indexOf(right),
    reason: `In a word said together the first syllable decides the whole contour: tone ${d.tone} over ${n} syllables is **${right}**, whatever the other syllables' own tones.`,
  }
}
