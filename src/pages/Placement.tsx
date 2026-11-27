// Adaptive placement test: ~24 quick questions across four skills, HSK 1 to HSK 7–9; no XP, no pressure.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ExerciseItem, Word } from '../types/content.gen'
import { setKV } from '../db/db'
import { grade, type Response } from '../engine/grader'
import {
  ITEMS_PER_SKILL, initPlacement, nextSkill, PL_LEVELS, placementItem, placementResult, recordAnswer, SKILLS,
  type PlacementBank, type PlacementResult, type PlacementState, type Skill,
} from '../engine/placement'
import { loadHandwritten } from '../lib/content'
import { levelLabel, loadChars, loadLevel, SYLLABLES } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { loadSentences } from '../lib/sentences'
import { ExerciseView } from '../components/exercises'
import { Bar, Button, Card, Seal } from '../components/ui'

const SKILL_NAME: Record<Skill, string> = {
  vocab: 'Vocabulary (reading words)',
  chars: 'Characters (finding the word)',
  reading: 'Reading sentences',
  grammar: 'Grammar',
}

async function loadBank(): Promise<{ bank: PlacementBank; words: Map<string, Word> }> {
  const words = await Promise.all(PL_LEVELS.map((l) => loadLevel(l)))
  const sents = await Promise.all(PL_LEVELS.map((l) => loadSentences(l)))
  return {
    bank: {
      words: Object.fromEntries(PL_LEVELS.map((l, i) => [l, words[i]!])) as PlacementBank['words'],
      sentences: Object.fromEntries(PL_LEVELS.map((l, i) => [l, sents[i]!])) as PlacementBank['sentences'],
      chars: await loadChars(),
      handwritten: [...(await loadHandwritten()).values()],
    },
    words: new Map(words.flat().map((w) => [w.id, w])),
  }
}

export default function Placement() {
  const [phase, setPhase] = useState<'intro' | 'loading' | 'test' | 'done'>('intro')
  const [data, setData] = useState<{ bank: PlacementBank; words: Map<string, Word> } | null>(null)
  const [state, setState] = useState<PlacementState>(initPlacement)
  const [cur, setCur] = useState<{ skill: Skill; item: ExerciseItem } | null>(null)
  const [flash, setFlash] = useState<boolean | null>(null)
  const [result, setResult] = useState<PlacementResult | null>(null)
  const used = useRef(new Set<string>())
  const rng = useRef(mulberry32(Date.now()))

  const finish = async (st: PlacementState) => {
    const r = placementResult(st)
    setResult(r)
    await setKV('placement', { level: r.level, skills: r.skills, ts: Date.now() })
    setPhase('done')
  }

  const ask = (start: PlacementState, b: PlacementBank) => {
    let st = start
    let s = nextSkill(st)
    while (s) {
      const item = placementItem(s, PL_LEVELS[st[s].level]!, b, rng.current, used.current)
      if (item) {
        used.current.add(item.id)
        setState(st)
        setCur({ skill: s, item })
        return
      }
      st = recordAnswer(st, s, false) // no item available: count as a miss and move on
      s = nextSkill(st)
    }
    setState(st)
    void finish(st)
  }

  useEffect(() => {
    if (phase !== 'loading') return
    let alive = true
    void loadBank().then((d) => {
      if (!alive) return
      setData(d)
      setPhase('test')
      ask(initPlacement(), d.bank)
    })
    return () => {
      alive = false
    }
    // ask only reads refs and state setters
  }, [phase]) // oxlint-disable-line react-hooks/exhaustive-deps

  const submit = (r: Response) => {
    if (!cur || !data || flash !== null) return
    const ok = grade(cur.item, r, { syllables: SYLLABLES, words: data.words }).correct
    setFlash(ok)
    const next = recordAnswer(state, cur.skill, ok)
    setState(next)
    setTimeout(() => {
      setFlash(null)
      ask(next, data.bank)
    }, 650)
  }

  if (phase === 'intro')
    return (
      <Card lattice className="mx-auto max-w-lg space-y-3">
        <h1 className="font-kai text-3xl">Placement test</h1>
        <p>
          About {SKILLS.length * ITEMS_PER_SKILL} quick questions on words, characters, sentences and grammar, from HSK 1 to HSK 7–9. The test adapts:
          get one right and the next is harder. It takes about five minutes and doesn't affect your XP.
        </p>
        <p className="text-sm text-ink-soft">When you really don't know, pick anything and move on: an honest result gives you a better course.</p>
        <Button onClick={() => setPhase('loading')} className="w-full">
          Start
        </Button>
      </Card>
    )
  if (phase === 'loading' || (phase === 'test' && !cur)) return <p className="py-12 text-center text-ink-soft">Preparing questions…</p>
  if (phase === 'done' && result)
    return (
      <Card lattice className="mx-auto max-w-lg space-y-4">
        <h1 className="flex items-center gap-3 font-kai text-3xl">
          <Seal text="定" stamp /> Your level: {levelLabel(result.level)}
        </h1>
        <ul className="space-y-2">
          {SKILLS.map((s) => (
            <li key={s}>
              <div className="flex justify-between text-sm">
                <span>{SKILL_NAME[s]}</span>
                <span className="font-bold">{levelLabel(result.skills[s])}</span>
              </div>
              <Bar value={(PL_LEVELS.indexOf(result.skills[s]) + 1) / PL_LEVELS.length} label={SKILL_NAME[s]} />
            </li>
          ))}
        </ul>
        <p className="text-sm text-ink-soft">
          Units below your level are marked <b>test out</b> in the course: pass their checkpoint to skip them. New words come from your level up. You can
          retake the test any time from Settings.
        </p>
        <Link to="/course">
          <Button className="w-full">Go to the course</Button>
        </Link>
      </Card>
    )

  const answered = SKILLS.reduce((n, s) => n + state[s].history.length, 0)
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Bar value={answered / (SKILLS.length * ITEMS_PER_SKILL)} label="Placement test progress" />
      <p className="text-center text-sm text-ink-soft">{SKILL_NAME[cur!.skill]}</p>
      <div className={`rounded-2xl border-2 bg-paper-2 p-5 transition-colors ${flash === null ? 'border-line' : flash ? 'border-good' : 'border-bad'}`}>
        <ExerciseView key={cur!.item.id} item={cur!.item} verdict={null} onSubmit={submit} />
      </div>
      <p className="text-center">
        <Link to="/" className="text-sm text-ink-soft underline">
          Stop the test
        </Link>
      </p>
    </div>
  )
}
