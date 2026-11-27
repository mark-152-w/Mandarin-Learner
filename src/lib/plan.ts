// Today's plan on Home: due reviews, the next lesson, a short tone drill, and a weak spot. Each step ticks off once
// a session of its kind ran today. Pure planSteps() + a loader.
import type { Unit } from '../types/content.gen'
import { db, type Mastery } from '../db/db'
import { dayKey } from '../rewards/streak'
import { BACKLOG_PAUSE, BACKLOG_SLOW, countDue, knownLexemes, newWordsAddedToday } from '../srs/deck'
import { UNITS } from './content'
import { getProgress, nextLesson, nextUnit, type CourseProgress } from './course'
import { getPlacement } from './learner'
import { modeForTag } from './trainers'
import { recallScore } from './forgetting'
import { weakTags } from './statsData'
import tagsJson from '../data/tags.json'
import coverage from '../data/stats/coverage.json'

export interface PlanStep {
  id: 'review' | 'course' | 'tones' | 'weak'
  title: string
  detail: string
  to: string
  done: boolean
}

export interface PlanInput {
  due: number
  doneKinds: Set<string>
  next?: Unit
  progress: CourseProgress
  tagMastery: Mastery[]
  features: ReadonlySet<string>
  now?: number
  newToday?: number
}

const TAG_LABEL = new Map(tagsJson.items.map((t) => [t.id, t.label]))
export const tagLabel = (t: string) => TAG_LABEL.get(t) ?? t
const WEAK_BELOW = 0.75

export function planSteps(x: PlanInput): PlanStep[] {
  const steps: PlanStep[] = []
  const did = (k: string) => x.doneKinds.has(k)
  if (x.features.has('vocab')) {
    const slowed = x.due >= BACKLOG_PAUSE ? ' New words wait until the backlog is under 60.' : x.due >= BACKLOG_SLOW ? ' Fewer new words today while the backlog is big.' : ''
    steps.push({
      id: 'review',
      title: x.due ? `Review ${x.due} card${x.due === 1 ? '' : 's'}` : 'Learn new words',
      detail: (x.due ? 'Spaced repetition: the ones you’re about to forget.' : 'Today’s new words join your deck.') + slowed,
      to: '/review',
      done: did('review'),
    })
  }
  if (x.features.has('course') && x.next) {
    const l = nextLesson(x.next, x.progress)
    steps.push({
      id: 'course',
      title: l ? `Lesson: ${l.title}` : `Checkpoint: ${x.next.title}`,
      detail: l ? x.next.title : 'Pass it to complete the unit.',
      to: l ? `/lesson/${l.id}/read` : `/lesson/${x.next.id}/checkpoint`,
      done: did('lesson') || did('checkpoint'),
    })
  }
  if (x.features.has('trainers')) steps.push({ id: 'tones', title: 'Tone drill', detail: 'Two minutes of tone pairs: the four tones in real words.', to: '/trainer/tones/pairs', done: did('trainer-tones') })
  const weak = weakTags(x.tagMastery)
    .map((m) => ({ ...m, recall: x.now === undefined ? m.score : recallScore(m, x.now) }))
    .filter((m) => m.recall < WEAK_BELOW && (m.key.startsWith('tag:tones') || m.key.startsWith('tag:sandhi') || !!modeForTag(m.key.slice(4))))[0]
  if (weak) {
    const tag = weak.key.slice(4)
    const at = modeForTag(tag)
    const [to, kind] = at ? [`/trainer/${at.trainer.id}/${at.mode.id}`, `trainer-${at.trainer.id}`] : ['/trainer/tones/weak', 'trainer-tones']
    steps.push({ id: 'weak', title: `Weak spot: ${tagLabel(tag)}`, detail: `${Math.round(weak.score * 100)}% recently.`, to, done: did(kind) })
  }
  return steps
}

export async function loadPlan(now: number, features: ReadonlySet<string>): Promise<PlanStep[]> {
  const start = new Date(dayKey(now) + 'T00:00').getTime()
  const [due, sessions, progress, tagMastery, newToday] = await Promise.all([
    countDue(now),
    db.sessions.where('start').aboveOrEqual(start).toArray(),
    getProgress(),
    db.mastery.where('kind').equals('tag').toArray(),
    newWordsAddedToday(now),
  ])
  return planSteps({ due, doneKinds: new Set(sessions.map((s) => s.kind)), next: nextUnit(UNITS, progress, (await getPlacement())?.level), progress, tagMastery, features, now, newToday })
}

/** Share of word tokens in everyday example sentences that the N most frequent HSK words cover. */
export function coverageOf(n: number): number {
  const pts = coverage.points as [number, number][]
  if (n <= 0) return 0
  let prev: [number, number] = [0, 0]
  for (const p of pts) {
    if (p[0] >= n) return prev[1] + ((p[1] - prev[1]) * (n - prev[0])) / (p[0] - prev[0])
    prev = p
  }
  return pts[pts.length - 1]![1]
}

export const MILESTONES = [100, 250, 500, 1000, 2000, 3000, 5000, 8000, 11000]

export interface Vocabulary {
  known: number
  coverage: number
  milestone: number
  nextMilestone?: number
}

export async function loadVocabulary(): Promise<Vocabulary> {
  const known = (await knownLexemes()).size
  const milestone = [...MILESTONES].reverse().find((m) => known >= m) ?? 0
  return { known, coverage: coverageOf(known), milestone, nextMilestone: MILESTONES.find((m) => m > known) }
}
