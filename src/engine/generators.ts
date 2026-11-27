// Drill generators: exercises built straight from the word data. Every reading, gloss and character comes from the
// lexicon (CC-CEDICT readings and senses); nothing here invents Chinese.
import type { ExerciseItem, Sentence, Word } from '../types/content.gen'
import { stripTones } from '../lib/pinyin'
import { hashString, shuffle, type Rng } from '../lib/rng'
import type { HanChar } from '../lib/lexicon'

type Level = Word['level']
type Distractor = NonNullable<ExerciseItem['distractors']>[number]

const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'or', 'and', 'in', 'on', 'for', 'sth', 'sb', 'be', 'is', 'as', 'with', 'one', "one's", 'etc', 'used'])
const contentWords = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z']+/).filter((w) => w.length > 1 && !STOP.has(w))

/** The drill gloss, from the data. */
export const gloss = (w: Word) => w.gloss

/** A fuller gloss for recall prompts: up to three senses, so the learner can tell which word is meant. */
export function senses(w: Word, max = 3): string {
  const out = w.meanings.slice(0, max).join('; ')
  return out.length > 70 ? w.gloss : out
}

/** Two glosses that share a content word can't be told apart (to like / to like doing). */
const overlaps = (a: string, b: string) => {
  const x = new Set(contentWords(a))
  return contentWords(b).some((w) => x.has(w)) || a.toLowerCase() === b.toLowerCase()
}

/** Four meanings, one right: wrong ones never share a word with any sense of the word asked. */
export function glossChoices(w: Word, pool: Word[], rng: Rng): { choices: string[]; answerIndex: number } | null {
  const answer = gloss(w)
  const own = new Set(w.meanings.flatMap(contentWords))
  const seen = new Set([answer.toLowerCase()])
  const others: string[] = []
  const consider = (x: Word) => {
    if (x.id === w.id || x.hanzi === w.hanzi) return
    const g = gloss(x)
    if (seen.has(g.toLowerCase()) || contentWords(g).some((c) => own.has(c)) || overlaps(g, answer)) return
    if (x.meanings.flatMap(contentWords).some((c) => contentWords(answer).includes(c))) return
    seen.add(g.toLowerCase())
    others.push(g)
  }
  for (let tries = 0; tries < 80 && others.length < 3 && pool.length; tries++) consider(pool[Math.floor(rng() * pool.length)]!)
  if (others.length < 3) for (const x of shuffle(rng, pool)) if (others.length < 3) consider(x)
  if (others.length < 3) return null
  const choices = shuffle(rng, [answer, ...others])
  return { choices, answerIndex: choices.indexOf(answer) }
}

const base = (w: Word, kind: string, type: ExerciseItem['type'], tags: [string, ...string[]] = ['vocab']): ExerciseItem => ({
  id: `gen:${kind}:${w.id}`,
  type,
  level: w.level as Level,
  tags,
  vocab: [w.id],
  target: { lex: w.id },
  prompt: {},
  source: 'generated',
})

/** See the word (with its pinyin, per the ruby setting): choose the meaning. */
export function meaningItem(w: Word, pool: Word[], rng: Rng): ExerciseItem | null {
  const gc = glossChoices(w, pool, rng)
  if (!gc) return null
  return { ...base(w, 'mean', 'choice'), prompt: { zh: w.hanzi, py: w.pinyin, instruction: 'Choose the meaning' }, acceptEn: [gc.choices[gc.answerIndex]!], ...gc }
}

/** Hear the word: choose the meaning. */
export function listenItem(w: Word, pool: Word[], rng: Rng): ExerciseItem | null {
  const gc = glossChoices(w, pool, rng)
  if (!gc) return null
  return {
    ...base(w, 'listen', 'listen-choose', ['vocab', 'listening']),
    prompt: { audio: w.hanzi, instruction: 'What does this word mean?' },
    acceptEn: [gc.choices[gc.answerIndex]!],
    ...gc,
    reason: `**${w.hanzi}** ${w.pinyin}: *${gloss(w)}*`,
  }
}

// ------------------------------------------------------------------ look-alikes, homophones and neighbours

/** Components of a character from its decomposition (IDS operators and unknowns dropped). */
export const componentsOf = (c?: HanChar) => [...(c?.decomp ?? '')].filter((x) => !/[⿰-⿻？]/u.test(x))

/**
 * Do two single characters look alike? They share a component and are within two strokes of each other, or one is
 * the other plus or minus a stroke or two with the same outline (己/已, 未/末, 人/入 share their decompositions'
 * parts or are bare). Based on the character data, not on memory.
 */
export function lookAlike(a: HanChar | undefined, b: HanChar | undefined): boolean {
  if (!a || !b || a.c === b.c) return false
  if (Math.abs(a.strokes - b.strokes) > 2) return false
  const ca = componentsOf(a)
  const cb = componentsOf(b)
  if (ca.length && cb.length && ca.some((x) => cb.includes(x) && x !== a.c && x !== b.c)) return a.decomp[0] === b.decomp[0]
  // the same radical and almost the same strokes (己/已, 休/体), in characters small enough to be confused at a glance
  return a.radical === b.radical && Math.abs(a.strokes - b.strokes) <= 1 && a.strokes <= 8 && b.strokes <= 8
}

const toneless = (w: Word) => stripTones(w.pinyin).toLowerCase().replace(/\s+/g, '')

/**
 * Wrong options for "which characters are this word?": homophones first (Chinese tells them apart by writing),
 * then look-alikes and words sharing a radical, then a word of related meaning. Each carries its diagnosis.
 */
export function hanziDistractors(w: Word, pool: Word[], chars: Map<string, HanChar>, rng: Rng, n = 3): Distractor[] {
  const len = [...w.hanzi].length
  const same = pool.filter((x) => x.id !== w.id && [...x.hanzi].length === len && x.hanzi !== w.hanzi)
  const out: Distractor[] = []
  const used = new Set<string>([w.hanzi])
  const add = (x: Word, error: string, why: string) => {
    if (out.length >= n || used.has(x.hanzi)) return
    used.add(x.hanzi)
    out.push({ zh: x.hanzi, error, why })
  }
  const homophones = shuffle(rng, same.filter((x) => toneless(x) === toneless(w)))
  for (const x of homophones.slice(0, 1)) add(x, 'hanzi.homophone', `**${x.hanzi}** sounds the same (${x.pinyin}) but means *${gloss(x)}*.`)
  if (len === 1) {
    const me = chars.get(w.hanzi)
    for (const x of shuffle(rng, same.filter((x) => lookAlike(me, chars.get(x.hanzi))))) add(x, 'hanzi.look-alike', `**${x.hanzi}** looks similar but is ${x.pinyin}, *${gloss(x)}*.`)
    for (const x of shuffle(rng, same.filter((x) => me?.radical && chars.get(x.hanzi)?.radical === me.radical))) add(x, 'hanzi.same-radical', `**${x.hanzi}** shares the radical ${me!.radical} but is ${x.pinyin}, *${gloss(x)}*.`)
  } else {
    // a word sharing one of the characters, in the same place
    for (const x of shuffle(rng, same.filter((x) => [...x.hanzi].some((c, i) => c === [...w.hanzi][i])))) add(x, 'hanzi.look-alike', `**${x.hanzi}** shares a character but is ${x.pinyin}, *${gloss(x)}*.`)
  }
  for (const x of shuffle(rng, same.filter((x) => x.level === w.level && !overlaps(gloss(x), gloss(w))))) add(x, 'vocab.wrong-word', `**${x.hanzi}** is ${x.pinyin}, *${gloss(x)}*.`)
  return out
}

/** Meaning → pick the characters among homophones and look-alikes. */
export function enZhItem(w: Word, pool: Word[], chars: Map<string, HanChar>, rng: Rng): ExerciseItem | null {
  const ds = hanziDistractors(w, pool, chars, rng)
  if (ds.length < 2) return null
  return {
    ...base(w, 'enzh', 'hanzi-pick', ['vocab', 'chars.lookalike']),
    prompt: { en: senses(w), instruction: 'Which characters mean this?' },
    accept: [w.hanzi],
    distractors: ds,
    reason: `**${w.hanzi}** ${w.pinyin}: *${gloss(w)}*`,
  }
}

/** Hear it: pick the characters (homophones and look-alikes as the wrong options). */
export function audioPickItem(w: Word, pool: Word[], chars: Map<string, HanChar>, rng: Rng): ExerciseItem | null {
  const ds = hanziDistractors(w, pool, chars, rng)
  if (ds.length < 2) return null
  return {
    ...base(w, 'hear', 'listen-choose', ['vocab', 'listening']),
    prompt: { audio: w.hanzi, instruction: 'Which word do you hear?' },
    accept: [w.hanzi],
    distractors: ds,
    reason: `**${w.hanzi}** ${w.pinyin}: *${gloss(w)}*`,
  }
}

/** See the characters: type the pinyin with tones. */
export function pinyinItem(w: Word): ExerciseItem {
  return {
    ...base(w, 'py', 'pinyin', ['vocab', 'pinyin']),
    prompt: { zh: w.hanzi, en: gloss(w), instruction: 'Type the pinyin, with tones' },
    accept: [w.pinyin],
  }
}

/** The syllables of a word for a tone item: toneless syllable, citation tone and character. */
export function syllablesOf(w: Word): NonNullable<ExerciseItem['syllables']> {
  const chars = [...w.hanzi]
  return w.num.split(' ').map((s, i) => ({ s: s.replace(/[1-5]$/, '').toLowerCase(), t: Number(/[1-5]$/.exec(s)?.[0] ?? 5) as 1 | 2 | 3 | 4 | 5, hz: chars[i] }))
}

/** Hear (and see) the word: choose the tone of each syllable. */
export function toneItem(w: Word, opts: { audioOnly?: boolean } = {}): ExerciseItem | null {
  const syl = syllablesOf(w)
  if (syl.length !== [...w.hanzi].length || syl.length > 4) return null
  return {
    ...base(w, opts.audioOnly ? 'tone-hear' : 'tone', 'tone', ['tones', ...(syl.length === 2 ? ['tones.pairs'] : [])] as [string, ...string[]]),
    prompt: { ...(opts.audioOnly ? {} : { zh: w.hanzi }), audio: w.hanzi, en: gloss(w), instruction: opts.audioOnly ? 'Which tones do you hear?' : 'Choose the tones' },
    syllables: syl,
  }
}

/** Meaning and pinyin: write the character (one character of the word, rotating with the reviews). */
export function writeItem(w: Word, reps = 0): ExerciseItem | null {
  const chars = w.chars
  if (!chars.length) return null
  const char = chars[reps % chars.length]!
  const pos = chars.length > 1 ? ` (character ${(reps % chars.length) + 1} of ${chars.length}: ${chars.map((c) => (c === char ? '＿' : c)).join('')})` : ''
  return {
    ...base(w, `write:${char}`, 'write', ['write']),
    target: { lex: w.id, char },
    prompt: { en: gloss(w), py: w.pinyin, instruction: `Write it from memory${pos}` },
  }
}

/**
 * A new word's first appearance, as a guess (the pretesting effect): its meaning from a sentence it's used in.
 * A wrong guess costs nothing and the feedback teaches it. Null without a sentence: a guess from nothing teaches
 * nothing.
 */
export function guessItem(w: Word, pool: Word[], rng: Rng, s?: Sentence): ExerciseItem | null {
  const gc = glossChoices(w, pool, rng)
  if (!gc || !s || !s.w.some((x) => x[2] === w.id)) return null
  return {
    ...base(w, 'guess', 'choice'),
    pretest: true,
    prompt: { zh: s.zh, py: s.py, instruction: `New word: guess what ${w.hanzi} means` },
    acceptEn: [gc.choices[gc.answerIndex]!],
    ...gc,
    reason: `**${w.hanzi}** ${w.pinyin}: *${gloss(w)}*. The sentence: *${s.en[0]}*`,
  }
}

/** Two words the learner keeps mixing up, side by side, alternating which is asked and the direction. */
export function pairItem(a: Word, b: Word, reps: number, rng: Rng): ExerciseItem | null {
  if (a.hanzi === b.hanzi || overlaps(gloss(a), gloss(b))) return null
  const [ask, other] = reps % 2 ? [b, a] : [a, b]
  const shared: Omit<ExerciseItem, 'prompt'> = {
    id: `gen:pair:${a.id}|${b.id}`, type: 'choice', level: ask.level as Level, tags: ['vocab'], vocab: [ask.id], target: { lex: ask.id }, source: 'generated',
    reason: `**${a.hanzi}** ${a.pinyin} means *${gloss(a)}*; **${b.hanzi}** ${b.pinyin} means *${gloss(b)}*.`,
  }
  if (Math.floor(reps / 2) % 2) {
    const choices = shuffle(rng, [gloss(ask), gloss(other)])
    return { ...shared, prompt: { zh: ask.hanzi, py: ask.pinyin, instruction: 'Which meaning?' }, choices, answerIndex: choices.indexOf(gloss(ask)), acceptEn: [gloss(ask)] }
  }
  const choices = shuffle(rng, [ask.hanzi, other.hanzi])
  return { ...shared, prompt: { en: gloss(ask), instruction: 'Which word means this?' }, choices, answerIndex: choices.indexOf(ask.hanzi) }
}

/** Match characters with meanings. */
export function matchItem(ws: Word[]): ExerciseItem | null {
  const seen = new Set<string>()
  const pairs: [string, string][] = []
  const ids: string[] = []
  for (const w of ws) {
    const g = gloss(w)
    if ([...seen].some((x) => overlaps(x, g))) continue
    seen.add(g)
    pairs.push([w.hanzi, g])
    ids.push(w.id)
    if (pairs.length === 5) break
  }
  if (pairs.length < 4) return null
  return {
    id: `gen:match:${hashString(ids.join(',')).toString(36)}`, type: 'match', level: ws[0]!.level as Level, tags: ['vocab'],
    vocab: ids, source: 'generated', prompt: { instruction: 'Match the pairs' }, pairs,
  }
}

/** Hear a sentence, type it (characters through any IME, or pinyin). */
export function dictationItem(s: Sentence): ExerciseItem {
  return {
    id: `gen:dict:${s.id}`, type: 'dictation', level: s.lv as Level, tags: ['listening'], vocab: [...new Set(s.w.map((x) => x[2]))].slice(0, 6),
    source: 'generated', prompt: { audio: s.zh, py: s.py, en: s.en[0], instruction: 'Type what you hear: characters or pinyin' }, accept: [s.zh],
  }
}

/** Words an item needs in memory for grading (its target and vocabulary). */
export function itemWordIds(items: ExerciseItem[]): string[] {
  return [...new Set(items.flatMap((i) => [...(i.target ? [i.target.lex] : []), ...(i.vocab ?? [])]))]
}
