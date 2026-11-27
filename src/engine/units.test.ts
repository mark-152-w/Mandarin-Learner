import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ExerciseItem, Word } from '../types/content.gen'
import { loadHandwritten, UNITS } from '../lib/content'
import { HSK_LEVELS, SYLLABLE_EXAMPLES, SYLLABLES, wordsUpTo, type HanChar, type HskLevel, type Radical } from '../lib/lexicon'
import { sentencesUpTo } from '../lib/sentences'
import { mulberry32 } from '../lib/rng'
import { grade, type Response } from './grader'
import { GENERATORS, itemsForDrills, type DrillContext } from './drills'

const file = JSON.parse(readFileSync('public/data/chars.json', 'utf8')) as { chars: HanChar[]; radicals: Radical[] }

/** The right response for any item. */
export function rightAnswer(it: ExerciseItem): Response {
  if (it.type === 'tone') return { kind: 'tones', tones: it.syllables!.map((s) => s.t) }
  if (it.type === 'write') return { kind: 'write', mistakes: 0, shown: false }
  if (it.type === 'pinyin') return { kind: 'text', text: it.accept![0]! }
  if (it.type === 'match') return { kind: 'match', mistakes: 0 }
  if (it.type === 'tiles') return { kind: 'tiles', tiles: it.tiles!.join('') === it.accept![0] ? it.tiles! : [it.accept![0]!] }
  if (it.type === 'dictation') return { kind: 'text', text: it.accept![0]! }
  if (it.type === 'self-graded') return { kind: 'self', ok: true }
  if (it.type === 'find-error') return { kind: 'index', index: it.errorIndex! }
  if (it.choices) return { kind: 'choice', value: it.choices[it.answerIndex!]! }
  return { kind: 'choice', value: it.accept![0]! }
}

async function ctxFor(level: string, audio: boolean): Promise<DrillContext> {
  const lv = (HSK_LEVELS.includes(level as HskLevel) ? level : 'L2') as HskLevel
  const words = await wordsUpTo(lv)
  return {
    rng: mulberry32(7), words: new Map<string, Word>(words.map((w) => [w.id, w])), chars: new Map(file.chars.map((c) => [c.c, c])), radicals: file.radicals,
    sentences: await sentencesUpTo(lv), examples: SYLLABLE_EXAMPLES, audio, handwritten: await loadHandwritten(), lessonWords: [],
  }
}

describe('course units', () => {
  it('every unit, in course order, yields gradable items from every drill', async () => {
    expect(UNITS[0]!.id).toBe('l1-00')
    for (const u of UNITS) {
      const ctx = await ctxFor(u.level, true)
      const all = u.lessons.flatMap((l) => l.words ?? [])
      for (const [name, drills, ids] of [...u.lessons.map((l) => [l.id, l.drills, l.words ?? []] as const), [`${u.id} checkpoint`, u.checkpoint ?? [], all] as const]) {
        const lessonWords = ids.map((id) => ctx.words.get(id)!)
        expect(lessonWords.every(Boolean), `${name}: every word is in the lexicon up to ${u.level}`).toBe(true)
        for (const d of drills) {
          if (d.generator) expect(GENERATORS[d.generator], `${name}: unknown generator ${d.generator}`).toBeTruthy()
          const items = itemsForDrills([d], { ...ctx, lessonWords })
          expect(items.length, `${name}: ${d.generator ?? d.items}`).toBeGreaterThan(0)
          for (const it of items) expect(grade(it, rightAnswer(it), { syllables: SYLLABLES, words: ctx.words }).correct, `${name} ${it.id}`).toBe(true)
        }
      }
    }
  }, 60_000)
  it('teaches every HSK 1–3 word in exactly one lesson of its own band', async () => {
    const seen = new Map<string, string>()
    for (const u of UNITS) for (const l of u.lessons) for (const id of l.words ?? []) {
      expect(seen.get(id), `${id} in ${l.id} and ${seen.get(id)}`).toBeUndefined()
      seen.set(id, l.id)
    }
    for (const lv of ['L1', 'L2', 'L3'] as const) {
      const band = (await wordsUpTo(lv)).filter((w) => w.level === lv)
      for (const w of band) expect(seen.get(w.id)?.startsWith(lv.toLowerCase()), `${w.id} (${lv})`).toBe(true)
    }
  })
  it('without a voice, Unit 0 still has something to practise in every lesson', async () => {
    const ctx = await ctxFor('L1', false)
    for (const l of UNITS[0]!.lessons) expect(itemsForDrills(l.drills, ctx).length, l.id).toBeGreaterThan(0)
  })
})
