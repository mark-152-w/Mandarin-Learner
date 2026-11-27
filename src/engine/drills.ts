// The drill registry: units declare drills as data ({generator, params, count}) and this turns them into items.
// Every generator builds from the data (words, syllables, characters); hand-written items come by id.
import type { ExerciseItem, Sentence, Word } from '../types/content.gen'
import { numToMark } from '../lib/pinyin'
import { pick, shuffle, type Rng } from '../lib/rng'
import type { HanChar } from '../lib/lexicon'
import { componentsOf, enZhItem, guessItem, listenItem, matchItem, meaningItem, pinyinItem, toneItem, writeItem } from './generators'
import { measurable, measureItems } from './measure'
import { particleClozeItems, wordClozeItem } from './sentenceGen'
import { familyItems, lookAlikeItems } from './charGen'
import { wuFromMandarinItem, wuMeaningItem, wuReadingItem, wuSandhiItem, wuToneItem, wuTypeItem, type WuReadingChar } from './wu'
import type { WuPhrase } from '../lib/wu'
import { pairItems, sandhiItems, singleSyllableItems } from './tones'

import type { Radical } from '../lib/lexicon'
export type { Radical }

export interface DrillContext {
  rng: Rng
  /** Words by id (the bands the unit needs). */
  words: Map<string, Word>
  chars: Map<string, HanChar>
  radicals: Radical[]
  sentences: Sentence[]
  /** syllable+tone → a one-character HSK word that says it. */
  examples: Record<string, string>
  /** A Mandarin voice is installed: listening items can be made. */
  audio: boolean
  /** Hand-written items by id. */
  handwritten: Map<string, ExerciseItem>
  /** Shanghainese phrases (loaded for S units and the Shanghainese trainer). */
  wu?: WuPhrase[]
  /** The current lesson's phrase ids. */
  lessonWu?: string[]
  wuReadings?: WuReadingChar[]
  /** Phrase ids with a licensed recording. */
  recorded?: Set<string>
  /** The lesson's or unit's own words. */
  lessonWords: Word[]
}

type Params = Record<string, unknown>
type Gen = (ctx: DrillContext, p: Params, count: number) => ExerciseItem[]

/**
 * Sound contrasts beginners hear as one: each maps a syllable to its partner. Pairs are kept only when both
 * syllables, with the same tone, are said by an HSK one-character word (so the audio is a real word).
 */
export const CONTRASTS: Record<string, { label: string; why: string; partner: (s: string) => string | null }> = {
  'zh-z': { label: 'zh or z', why: 'zh is said with the tongue curled back; z with it flat behind the teeth.', partner: (s) => (s.startsWith('zh') ? `z${s.slice(2)}` : null) },
  'ch-c': { label: 'ch or c', why: 'ch is a curled-back "ch"; c is "ts", as in *cats*.', partner: (s) => (s.startsWith('ch') ? `c${s.slice(2)}` : null) },
  'sh-s': { label: 'sh or s', why: 'sh is curled back; s is a plain hiss.', partner: (s) => (s.startsWith('sh') ? `s${s.slice(2)}` : null) },
  'zh-j': { label: 'zh or j', why: 'zh is curled back; j is said with the tongue flat against the front of the palate, before i or ü.', partner: (s) => (/^zh[i]$/.test(s) ? 'ji' : null) },
  'ch-q': { label: 'ch or q', why: 'q is not "kw": it is a soft "ch" said at the front of the mouth, before i or ü.', partner: (s) => (/^ch[i]$/.test(s) ? 'qi' : null) },
  'sh-x': { label: 'sh or x', why: 'x is a soft "sh" at the front of the mouth, before i or ü.', partner: (s) => (/^sh[i]$/.test(s) ? 'xi' : null) },
  'r-l': { label: 'r or l', why: 'Mandarin r is close to the s in *pleasure*, with the tongue curled back; l is an English l.', partner: (s) => (s.startsWith('r') ? `l${s.slice(1)}` : null) },
  'n-ng': { label: '-n or -ng', why: '-n ends with the tongue on the ridge behind the teeth; -ng at the back, as in *sing*.', partner: (s) => (/(?<!g)n$/.test(s) && !s.endsWith('ng') ? `${s}g` : null) },
  'u-ü': { label: 'u or ü', why: 'ü is "ee" with rounded lips. After j, q, x and y it is written u but still said ü.', partner: (s) => (/^[nl]ü/.test(s) ? s.replace('ü', 'u') : null) },
}

/** Hear one of a minimal pair, choose its spelling. */
export function contrastItems(examples: Record<string, string>, which: string[], rng: Rng, count: number): ExerciseItem[] {
  const pairs: { a: string; b: string; key: string }[] = []
  for (const key of which) {
    const c = CONTRASTS[key]
    if (!c) continue
    for (const num of Object.keys(examples)) {
      const s = num.slice(0, -1)
      const p = c.partner(s)
      if (p && examples[`${p}${num.slice(-1)}`]) pairs.push({ a: num, b: `${p}${num.slice(-1)}`, key })
    }
  }
  const out: ExerciseItem[] = []
  for (const { a, b, key } of shuffle(rng, pairs)) {
    if (out.length >= count) break
    const [heard, other] = rng() < 0.5 ? [a, b] : [b, a]
    const choices = shuffle(rng, [numToMark(heard), numToMark(other)])
    out.push({
      id: `sound:${key}:${heard}`, type: 'listen-choose', level: 'L1', tags: ['pinyin', key.startsWith('n') || key.startsWith('u') ? 'pinyin.finals' : 'pinyin.initials'], source: 'generated',
      prompt: { audio: examples[heard]!, instruction: `Which do you hear: ${CONTRASTS[key]!.label}?` },
      choices, answerIndex: choices.indexOf(numToMark(heard)),
      reason: `**${examples[heard]}** is ${numToMark(heard)}; **${examples[other]}** is ${numToMark(other)}. ${CONTRASTS[key]!.why}`,
    })
  }
  return out
}

/** A character's meaning part and sound part: which part carries the meaning? (From the etymology data.) */
export function meaningPartItems(chars: Map<string, HanChar>, rng: Rng, count: number, levels = ['L1', 'L2']): ExerciseItem[] {
  const cands = [...chars.values()].filter((c) => levels.includes(c.level) && c.etym?.type === 'pictophonetic' && c.etym.semantic && c.etym.phonetic && c.etym.semantic !== c.etym.phonetic)
  return shuffle(rng, cands)
    .slice(0, count)
    .map((c) => {
      const sem = c.etym!.semantic!
      const pho = c.etym!.phonetic!
      const semDef = chars.get(sem)?.def.split(/[;,]/)[0]
      const choices = shuffle(rng, [sem, pho])
      return {
        id: `radical:part:${c.c}`, type: 'choice-reason' as const, level: c.level as ExerciseItem['level'], tags: ['radicals'] as [string], source: 'generated' as const,
        prompt: { zh: c.c, en: c.def.split(';')[0], instruction: 'Which part carries the meaning?' },
        choices, answerIndex: choices.indexOf(sem), accept: [sem],
        distractors: [{ zh: pho, error: 'hanzi.same-radical' }],
        reason: `**${c.c}** (${c.pinyin.join(', ')}): **${sem}**${semDef ? ` (${semDef})` : ''} gives the meaning, **${pho}** (${chars.get(pho)?.pinyin.join(', ') || 'its sound'}) the sound.`,
      }
    })
}

/** A radical's meaning, from the radical list. */
export function radicalItems(radicals: Radical[], rng: Rng, count: number, top = 30): ExerciseItem[] {
  const list = radicals.slice(0, top)
  const sense = (r: Radical) => r.def.split(/[;,]/)[0]!.trim()
  return shuffle(rng, list)
    .slice(0, count)
    .flatMap((r) => {
      const others = shuffle(rng, list.filter((x) => x.r !== r.r && sense(x) !== sense(r))).slice(0, 3).map(sense)
      if (others.length < 3) return []
      const choices = shuffle(rng, [sense(r), ...others])
      return [{
        id: `radical:mean:${r.r}`, type: 'choice' as const, level: 'L1' as const, tags: ['radicals'] as [string], source: 'generated' as const,
        prompt: { zh: r.r, instruction: 'What does this radical mean?' },
        choices, answerIndex: choices.indexOf(sense(r)),
        reason: `**${r.r}** means *${r.def}*: ${r.examples.slice(0, 4).join(' ')}`,
      }]
    })
}

/** Read a tone mark: a syllable from the data with its mark → which contour? (Works without a voice.) */
export function toneMarkItems(examples: Record<string, string>, rng: Rng, count: number): ExerciseItem[] {
  const keys = shuffle(rng, Object.keys(examples).filter((k) => /[1-4]$/.test(k)))
  return keys.slice(0, count).map((k) => ({
    id: `tone:mark:${k}`, type: 'tone' as const, level: 'L1' as const, tags: ['tones'] as [string], source: 'generated' as const,
    prompt: { en: numToMark(k), instruction: 'Which tone does this mark show?' },
    syllables: [{ s: k.slice(0, -1), t: Number(k.slice(-1)) as 1 | 2 | 3 | 4 }],
  }))
}

/** Typing practice: the pinyin is shown, type it any way (marks, numbers, v for ü). */
export function typePinyinItem(w: Word): ExerciseItem {
  return {
    id: `gen:type:${w.id}`, type: 'pinyin', level: w.level as ExerciseItem['level'], tags: ['pinyin'], vocab: [w.id], target: { lex: w.id }, source: 'generated',
    prompt: { zh: w.hanzi, en: `${w.pinyin} · ${w.gloss}`, instruction: 'Type this pinyin: tone numbers or marks' },
    accept: [w.pinyin],
  }
}

const wordsFrom = (ctx: DrillContext, p: Params): Word[] => {
  if (Array.isArray(p.words)) return (p.words as string[]).flatMap((id) => (ctx.words.get(id) ? [ctx.words.get(id)!] : []))
  if (typeof p.level === 'string') return [...ctx.words.values()].filter((w) => w.level === p.level)
  return ctx.lessonWords
}
const pool = (ctx: DrillContext) => [...ctx.words.values()]
const take = <T,>(rng: Rng, xs: T[], n: number) => shuffle(rng, xs).slice(0, n)
const nonNull = <T,>(xs: (T | null)[]) => xs.filter((x): x is T => !!x)

export const GENERATORS: Record<string, Gen> = {
  'tone-marks': (ctx, _p, n) => toneMarkItems(ctx.examples, ctx.rng, n),
  'type-pinyin': (ctx, p, n) => take(ctx.rng, wordsFrom(ctx, p), n).map(typePinyinItem),
  'tone-single': (ctx, p, n) => singleSyllableItems(ctx.examples, ctx.rng, n, ctx.audio, p.tones as number[] | undefined),
  'tone-pairs': (ctx, p, n) => pairItems(wordsFrom(ctx, p).length ? wordsFrom(ctx, p) : pool(ctx), ctx.rng, n, ctx.audio),
  'tone-words': (ctx, p, n) => nonNull(take(ctx.rng, wordsFrom(ctx, p), n * 2).map((w) => toneItem(w))).slice(0, n),
  sandhi: (ctx, p, n) => sandhiItems(wordsFrom(ctx, p).length ? wordsFrom(ctx, p) : pool(ctx), ctx.rng, n),
  contrasts: (ctx, p, n) => (ctx.audio ? contrastItems(ctx.examples, (p.contrasts as string[]) ?? Object.keys(CONTRASTS), ctx.rng, n) : []),
  'meaning-part': (ctx, p, n) => meaningPartItems(ctx.chars, ctx.rng, n, (p.levels as string[]) ?? ['L1', 'L2']),
  radicals: (ctx, p, n) => radicalItems(ctx.radicals, ctx.rng, n, (p.top as number) ?? 30),
  write: (ctx, p, n) => nonNull(take(ctx.rng, wordsFrom(ctx, p), n).map((w) => writeItem(w))),
  pinyin: (ctx, p, n) => take(ctx.rng, wordsFrom(ctx, p), n).map(pinyinItem),
  meaning: (ctx, p, n) => nonNull(take(ctx.rng, wordsFrom(ctx, p), n).map((w) => meaningItem(w, pool(ctx), ctx.rng))),
  listen: (ctx, p, n) => (ctx.audio ? nonNull(take(ctx.rng, wordsFrom(ctx, p), n).map((w) => listenItem(w, pool(ctx), ctx.rng))) : []),
  'en-zh': (ctx, p, n) => nonNull(take(ctx.rng, wordsFrom(ctx, p), n).map((w) => enZhItem(w, pool(ctx), ctx.chars, ctx.rng))),
  match: (ctx, p) => nonNull([matchItem(shuffle(ctx.rng, wordsFrom(ctx, p)))]),
  // a guess at each new word from a sentence it's in, before it's taught (pretest)
  guess: (ctx, p, n) => nonNull(take(ctx.rng, wordsFrom(ctx, p), n).map((w) => guessItem(w, pool(ctx), ctx.rng, sentenceWith(ctx, w.id)))),
  'word-cloze': (ctx, p, n) => nonNull(take(ctx.rng, wordsFrom(ctx, p), n * 2).map((w) => { const s = sentenceWith(ctx, w.id); return s ? wordClozeItem(s, w, pool(ctx), ctx.rng) : null })).slice(0, n),
  mw: (ctx, p, n) => measureItems((wordsFrom(ctx, p).filter(measurable).length >= n ? wordsFrom(ctx, p) : pool(ctx)).filter(measurable), ctx.rng, n, ctx.words),
  'de-cloze': (ctx, _p, n) => take(ctx.rng, ctx.sentences.filter((s) => /[的地得]/.test(s.zh)), n * 4).flatMap((s) => particleClozeItems(s, ctx.rng, ctx.words)).slice(0, n),
  'look-alike': (ctx, p, n) => lookAlikeItems(wordsFrom(ctx, p).length ? wordsFrom(ctx, p) : pool(ctx), ctx.chars, ctx.rng, n),
  family: (ctx, p, n) => familyItems(ctx.chars, ctx.rng, n, p.levels as string[] | undefined),
  // Shanghainese: from the phrases named (`phrases`), else those with the drill's `tags`, else the lesson's
  'wu-meaning': (ctx, p, n) => nonNull(take(ctx.rng, wuFrom(ctx, p), n).map((x) => wuMeaningItem(x, ctx.wu ?? [], ctx.rng, ctx.recorded?.has(x.id)))),
  'wu-from-zh': (ctx, p, n) => nonNull(take(ctx.rng, wuFrom(ctx, p), n).map((x) => wuFromMandarinItem(x, ctx.wu ?? [], ctx.rng))),
  'wu-type': (ctx, p, n) => nonNull(take(ctx.rng, wuFrom(ctx, p).filter((x) => x.kind === 'word'), n).map(wuTypeItem)),
  // tone and sandhi items need single syllables / multi-syllable words: if the selection has none, any phrase will do
  'wu-tone': (ctx, p, n) => orAll(ctx, p, (xs) => nonNull(shuffle(ctx.rng, xs).map(wuToneItem)).slice(0, n)),
  'wu-sandhi': (ctx, p, n) => orAll(ctx, p, (xs) => nonNull(shuffle(ctx.rng, xs).map((x) => wuSandhiItem(x, ctx.rng))).slice(0, n)),
  'wu-reading': (ctx, _p, n) => nonNull(take(ctx.rng, ctx.wuReadings ?? [], n).map((c) => wuReadingItem(c, ctx.rng))),
  // hand-written items by tag (the particle and grammar trainers)
  tagged: (ctx, p, n) => take(ctx.rng, [...ctx.handwritten.values()].filter((x) => x.tags.some((t) => (p.tags as string[]).includes(t)) && (!p.level || levelRank(x.level) <= levelRank(p.level as string))), n),
}

/** The phrases a Shanghainese drill uses. */
function wuFrom(ctx: DrillContext, p: Params): WuPhrase[] {
  const all = ctx.wu ?? []
  const ids = p.phrases as string[] | undefined
  const tags = p.tags as string[] | undefined
  const sel = ids ? all.filter((x) => ids.includes(x.id)) : tags ? all.filter((x) => x.tags.some((t) => tags.includes(t))) : all.filter((x) => ctx.lessonWu?.includes(x.id))
  return sel
}

function orAll(ctx: DrillContext, p: Params, make: (xs: WuPhrase[]) => ExerciseItem[]): ExerciseItem[] {
  const got = make(wuFrom(ctx, p))
  return got.length ? got : make(ctx.wu ?? [])
}

const levelRank = (l: string) => ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'].indexOf(l)
/** The shortest sentence that has the word in it (by its spans), or undefined. */
function sentenceWith(ctx: DrillContext, id: string): Sentence | undefined {
  let best: Sentence | undefined
  for (const s of ctx.sentences) if (s.w.some((x) => x[2] === id) && (!best || s.zh.length < best.zh.length)) best = s
  return best
}

export interface Drill {
  generator?: string
  params?: Params
  count?: number
  items?: string[]
}

/** Items for a list of drills, in order, with no item twice. */
export function itemsForDrills(drills: Drill[], ctx: DrillContext): ExerciseItem[] {
  const out: ExerciseItem[] = []
  const seen = new Set<string>()
  for (const d of drills) {
    const items = d.items ? d.items.flatMap((id) => (ctx.handwritten.get(id) ? [ctx.handwritten.get(id)!] : [])) : (GENERATORS[d.generator ?? '']?.(ctx, d.params ?? {}, d.count ?? 5) ?? [])
    for (const it of items) {
      if (seen.has(it.id)) continue
      seen.add(it.id)
      out.push(it)
    }
  }
  return out
}

/** Interleave drills so a lesson doesn't run all of one kind in a row (but keeps hand-written items in place). */
export function interleave(items: ExerciseItem[], rng: Rng): ExerciseItem[] {
  // guesses come first: they only work before the word is taught
  return [...items.filter((x) => x.pretest), ...shuffle(rng, items.filter((x) => !x.pretest))]
}

export { componentsOf, pick }
