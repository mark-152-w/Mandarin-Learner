// The specialist trainers besides tones: each mode is a list of drills from the registry (src/engine/drills.ts),
// built at the learner's level (at least HSK 1, at most HSK 3 for the hand-written grammar). Session kind:
// `trainer-<id>`.
import type { Drill } from '../engine/drills'

export interface TrainerMode {
  id: string
  title: string
  detail: string
  drills: Drill[]
  /** Tags this mode practises: the plan's weak-spot step links here for them. */
  tags?: string[]
}
export interface Trainer {
  id: string
  title: string
  /** One character for the hub's seal. */
  seal: string
  detail: string
  modes: TrainerMode[]
}

const tagged = (tags: string[], count: number): Drill => ({ generator: 'tagged', params: { tags }, count })

export const TRAINERS: Trainer[] = [
  {
    id: 'mw',
    title: 'Measure words',
    seal: '量',
    detail: 'Which measure word goes with which noun: 一本书, 一张纸, 一条路.',
    modes: [
      { id: 'nouns', title: 'Nouns and their measure words', detail: 'One noun at a time, from the words of your level.', drills: [{ generator: 'mw', count: 16 }], tags: ['mw'] },
      { id: 'sentences', title: 'In sentences', detail: 'Measure words and numbers in whole sentences.', drills: [tagged(['mw'], 4), { generator: 'mw', count: 10 }] },
    ],
  },
  {
    id: 'particles',
    title: 'Particles and grammar',
    seal: '了',
    detail: 'The little words: 的 地 得, 了 过 着, the complements, 把 and 被.',
    modes: [
      { id: 'de', title: '的, 地 or 得', detail: 'Real sentences with the de taken out.', drills: [{ generator: 'de-cloze', count: 12 }, tagged(['g.de'], 4)], tags: ['g.de'] },
      { id: 'aspect', title: '了, 过 and 着', detail: 'Finished, experienced, ongoing.', drills: [tagged(['g.le', 'g.guo', 'g.zhe'], 12)], tags: ['g.le', 'g.guo', 'g.zhe'] },
      { id: 'complements', title: 'Complements', detail: 'Results, directions and 听得懂 / 听不懂.', drills: [tagged(['g.result', 'g.direction', 'g.potential'], 12)], tags: ['g.result', 'g.direction', 'g.potential'] },
      { id: 'sentences', title: 'Sentence patterns', detail: '是 / 有 / 在, questions, word order, 比, 是…的, 把 and 被, conjunctions.', drills: [tagged(['g.shi', 'g.questions', 'g.order', 'g.compare', 'g.shi-de', 'g.patterns', 'g.ba', 'g.bei', 'g.conj'], 14)], tags: ['g.shi', 'g.questions', 'g.order', 'g.compare', 'g.shi-de', 'g.patterns', 'g.ba', 'g.bei', 'g.conj'] },
      { id: 'linked', title: 'Linked clauses (HSK 4–5)', detail: '除了, 连…都, 即使…也, 不是…而是, 反而, 之所以, 以…为, 无论…都.', drills: [tagged(['g.chu', 'g.lian', 'g.jishi', 'g.bushi', 'g.fan', 'g.zhisuo', 'g.yiwei', 'g.wulun'], 14)], tags: ['g.chu', 'g.lian', 'g.jishi', 'g.bushi', 'g.fan', 'g.zhisuo', 'g.yiwei', 'g.wulun'] },
      { id: 'written', title: 'Choices and written style (HSK 6)', detail: '与其…不如, 宁可…也, 非…不可, and 之 / 其 / 于 / 以.', drills: [tagged(['g.yuqi', 'g.ningke', 'g.fei', 'g.shumian'], 12)], tags: ['g.yuqi', 'g.ningke', 'g.fei', 'g.shumian'] },
    ],
  },
  {
    id: 'chars',
    title: 'Characters',
    seal: '字',
    detail: 'Look-alikes, sound families, radicals, the meaning part, and writing.',
    modes: [
      { id: 'look-alike', title: 'Look-alikes', detail: '己 已, 人 入, 未 末: pick the right one.', drills: [{ generator: 'look-alike', count: 12 }], tags: ['chars.lookalike'] },
      { id: 'families', title: 'Sound families', detail: 'Characters that share a sound part: 青 清 情 晴.', drills: [{ generator: 'family', count: 10 }], tags: ['chars.phonetic'] },
      { id: 'radicals', title: 'Radicals and meaning parts', detail: 'What 氵, 口 and 木 mean, and which part of a character carries its meaning.', drills: [{ generator: 'radicals', params: { top: 60 }, count: 8 }, { generator: 'meaning-part', params: { levels: ['L1', 'L2', 'L3'] }, count: 6 }], tags: ['radicals'] },
      { id: 'write', title: 'Writing', detail: 'Write characters from your level, stroke by stroke.', drills: [{ generator: 'write', count: 6 }], tags: ['write', 'strokes'] },
    ],
  },
]

export const trainerById = (id: string) => TRAINERS.find((t) => t.id === id)

/** The trainer mode for a weak tag, if one practises it. */
export function modeForTag(tag: string): { trainer: Trainer; mode: TrainerMode } | undefined {
  for (const trainer of TRAINERS) for (const mode of trainer.modes) if (mode.tags?.includes(tag)) return { trainer, mode }
  return undefined
}
