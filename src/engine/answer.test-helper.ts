// Test helper (not a test file): the right response for any exercise item.
import type { ExerciseItem } from '../types/content.gen'
import type { Response } from './grader'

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
