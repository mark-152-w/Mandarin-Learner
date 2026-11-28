// Speed match: tap the characters, then their meaning or pinyin (or the other way round). One minute; wrong pairs
// cost time. Every attempt is graded and reported through the reward service.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Word } from '../types/content.gen'
import { db, getKV, setKV } from '../db/db'
import { sound } from '../audio/sound'
import { haptic } from '../audio/haptics'
import { grade } from '../engine/grader'
import { answerOf, deal, matchPoints, pairItem, PENALTY_SECONDS, refill, ROUND_SECONDS, speedWords, type Board, type SpeedMode } from '../engine/speed'
import { learnerLevel } from '../lib/learner'
import { SYLLABLES, wordsUpTo } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { RewardSession, bumpStatsExternal, type SessionEnd } from '../rewards/service'
import { SessionSummary } from '../components/SessionSummary'
import { Py, Zh } from '../components/Zh'
import { Bar, Button, Card, Icon } from '../components/ui'

interface Best {
  pairs: number
  score: number
}

export default function Speed() {
  const nav = useNavigate()
  const best = useLiveQuery(async () => (await db.kv.get('speed:best'))?.value as Best | undefined, [])
  const [pool, setPool] = useState<Word[] | null>(null)
  const [mode, setMode] = useState<SpeedMode>('meaning')
  const [phase, setPhase] = useState<'intro' | 'play' | 'over'>('intro')
  const [board, setBoard] = useState<Board | null>(null)
  const [sel, setSel] = useState<{ side: 'left' | 'right'; i: number } | null>(null)
  const [bad, setBad] = useState<{ left: number; right: number } | null>(null)
  const [left, setLeft] = useState(ROUND_SECONDS)
  const [pairs, setPairs] = useState(0)
  const [score, setScore] = useState(0)
  const [end, setEnd] = useState<SessionEnd | null>(null)
  const queue = useRef<Word[]>([])
  const rng = useRef(mulberry32(Date.now()))
  const session = useRef<RewardSession | null>(null)
  const deadline = useRef(0)
  const lastAt = useRef(0)
  const run = useRef(0)
  // answers are saved in order, and all of them before the session finishes
  const pending = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    void learnerLevel().then(async (lv) => setPool(await wordsUpTo(lv === 'L1' ? 'L2' : lv)))
  }, [])

  const start = () => {
    if (!pool) return
    queue.current = speedWords(pool, rng.current, mode)
    setBoard(deal(queue.current, rng.current))
    session.current = new RewardSession('speed', Date.now())
    deadline.current = performance.now() + ROUND_SECONDS * 1000
    lastAt.current = performance.now()
    run.current = 0
    setPairs(0)
    setScore(0)
    setSel(null)
    setEnd(null)
    setLeft(ROUND_SECONDS)
    setPhase('play')
  }

  // the clock
  useEffect(() => {
    if (phase !== 'play') return
    const t = setInterval(() => {
      const s = Math.max(0, (deadline.current - performance.now()) / 1000)
      setLeft(s)
      if (s <= 0) {
        clearInterval(t)
        setPhase('over')
      }
    }, 100)
    return () => clearInterval(t)
  }, [phase])

  // round over: personal best, stats, summary
  useEffect(() => {
    if (phase !== 'over' || !session.current) return
    const s = session.current
    session.current = null
    void (async () => {
      const prev = await getKV<Best | null>('speed:best', null)
      if (!prev || score > prev.score) await setKV('speed:best', { pairs, score })
      await pending.current
      await bumpStatsExternal({ speedRounds: 1, games: 1 }, { speedBest: pairs })
      const e = await s.finish(Date.now())
      if (e) setEnd(e)
      else setPhase('intro')
    })()
  }, [phase, pairs, score])

  const attempt = (li: number, ri: number) => {
    if (!board) return
    const w = board.left[li]
    const chosen = board.right[ri]
    if (!w || !chosen) return
    const item = pairItem(w, board, mode)
    const v = grade(item, { kind: 'choice', value: answerOf(chosen, mode) }, { syllables: SYLLABLES })
    const now = performance.now()
    const s = session.current
    const input = { item, verdict: v, ms: now - lastAt.current, golden: false, word: w, recall: null, now: Date.now() }
    pending.current = pending.current.then(() => s?.answer(input))
    lastAt.current = now
    setSel(null)
    if (v.correct) {
      run.current++
      sound.correct(Math.min(run.current, 12))
      haptic.tick()
      setPairs((p) => p + 1)
      setScore((x) => x + matchPoints(run.current - 1))
      setBoard(refill(board, li, ri, queue.current, rng.current))
    } else {
      run.current = 0
      sound.wrong()
      haptic.wrong()
      deadline.current -= PENALTY_SECONDS * 1000
      setBad({ left: li, right: ri })
      setTimeout(() => setBad(null), 450)
    }
  }

  const tap = (side: 'left' | 'right', i: number) => {
    if (!sel || sel.side === side) return setSel(sel?.side === side && sel.i === i ? null : { side, i })
    if (side === 'right') attempt(sel.i, i)
    else attempt(i, sel.i)
  }

  if (end) return <SessionSummary end={end} onDone={() => nav('/games')} onAgain={start} doneLabel="Games" />
  if (phase !== 'play' || !board)
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Card lattice className="space-y-3">
          <h1 className="font-kai text-3xl">Speed match</h1>
          <p>
            Tap the characters, then their {mode === 'pinyin' ? 'pinyin' : 'meaning'}. {ROUND_SECONDS} seconds; every match brings a new word, runs of matches score more,
            and a wrong pair costs {PENALTY_SECONDS} seconds. Words come from your level.
          </p>
          <div className="flex gap-2" role="group" aria-label="Match characters to">
            {(['meaning', 'pinyin'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${mode === m ? 'bg-red text-paper' : 'border border-line'}`}>
                {m === 'meaning' ? 'Characters ↔ meaning' : 'Characters ↔ pinyin'}
              </button>
            ))}
          </div>
          {phase === 'over' && <p className="text-ink-soft">Counting up…</p>}
          {best && (
            <p className="text-sm text-red">
              Your best: {best.score} points ({best.pairs} pairs)
            </p>
          )}
          <Button className="w-full" disabled={!pool || phase === 'over'} onClick={start}>
            {pool ? 'Start' : 'Loading words…'}
          </Button>
        </Card>
      </div>
    )

  const cell = (side: 'left' | 'right', i: number, w: Word | null) => {
    const active = sel?.side === side && sel.i === i
    const wrong = bad && bad[side] === i
    return (
      <button
        key={`${side}${i}:${w?.id ?? ''}`}
        type="button"
        disabled={!w}
        onClick={() => tap(side, i)}
        aria-label={w ? (side === 'left' ? w.hanzi : answerOf(w, mode)) : 'empty'}
        className={`anim-pop min-h-14 rounded-lg border-2 px-2 text-center ${side === 'left' ? 'font-kai text-2xl' : 'text-sm'} ${
          !w ? 'border-transparent' : wrong ? 'anim-shake border-bad bg-bad/10' : active ? 'border-red bg-red/10' : 'border-line bg-paper hover:border-red'
        }`}
      >
        {w && (side === 'left' ? <Zh>{w.hanzi}</Zh> : mode === 'pinyin' ? <Py>{w.pinyin}</Py> : answerOf(w, mode))}
      </button>
    )
  }

  return (
    <div className="mx-auto max-w-lg space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setPhase('over')} className="text-ink-soft hover:text-red" aria-label="End round">
          <Icon name="x" className="h-6 w-6" />
        </button>
        <Bar value={left / ROUND_SECONDS} className="flex-1" color={left < 10 ? 'bg-bad' : undefined} label="Time left" />
        <span className="w-10 text-right font-bold tabular-nums">{Math.ceil(left)}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span>
          <b className="text-red">{score}</b> points
        </span>
        <span className="text-ink-soft">{pairs} pairs</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-2">{board.left.map((w, i) => cell('left', i, w))}</div>
        <div className="grid gap-2">{board.right.map((w, i) => cell('right', i, w))}</div>
      </div>
    </div>
  )
}
