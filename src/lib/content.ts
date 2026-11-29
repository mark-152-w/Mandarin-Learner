// Hand-written content (articles, units, exercises), loaded through import.meta.glob.
import type { Article, ExerciseFile, ExerciseItem, IdiomFile, Unit } from '../types/content.gen'

const articleFiles = import.meta.glob<{ default: Article }>('../data/content/articles/*.json')
const unitFiles = import.meta.glob<{ default: Unit }>('../data/content/units/*.json', { eager: true })
const exerciseFiles = import.meta.glob<{ default: ExerciseFile }>('../data/content/exercises/*.json')

const LEVEL_ORDER = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'S1', 'S2', 'S3']

/** All units, by level then number. */
export const UNITS: Unit[] = Object.values(unitFiles)
  .map((m) => m.default)
  .sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) || a.number - b.number)

export const unitById = (id: string) => UNITS.find((u) => u.id === id)
export const lessonById = (id: string) => {
  for (const u of UNITS) {
    const l = u.lessons.find((x) => x.id === id)
    if (l) return { unit: u, lesson: l }
  }
  return undefined
}

export async function loadArticle(id: string): Promise<Article | undefined> {
  return (await articleFiles[`../data/content/articles/${id}.json`]?.())?.default
}

let handwritten: Promise<Map<string, ExerciseItem>> | null = null
/** Every hand-written exercise item by id. */
export function loadHandwritten(): Promise<Map<string, ExerciseItem>> {
  handwritten ??= Promise.all(Object.values(exerciseFiles).map((f) => f())).then((ms) => new Map(ms.flatMap((m) => m.default.items.map((i) => [i.id, i] as const))))
  return handwritten
}

const idiomFiles = import.meta.glob<{ default: IdiomFile }>('../data/content/idioms/*.json')
export type Idiom = IdiomFile['items'][number]
let idioms: Promise<Idiom[]> | null = null
/** The hand-written idioms (成语 with their stories, sayings, 歇后语). */
export function loadIdioms(): Promise<Idiom[]> {
  return (idioms ??= Promise.all(Object.values(idiomFiles).map((f) => f())).then((ms) => ms.flatMap((m) => m.default.items)))
}
