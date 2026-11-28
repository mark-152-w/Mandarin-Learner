// The character arcade: a meaning, four words in characters, a draining clock. Waves of eight get faster; three
// lives. Every answer (and every timeout) is graded and reported through the reward service.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ExerciseItem, Word } from '../types/content.gen'
import { db, getKV, setKV } from '../db/db'
import { sound } from '../audio/sound'
import { haptic } from '../audio/haptics'
import { choiceOptions, grade } from '../engine/grader'
import { hitPoints, LIVES, secondsFor, waveItems, WAVE } from '../engine/arcade'
import { learnerLevel } from '../lib/learner'
import { loadChars, SYLLABLES, wordsUpTo, type HanChar } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { RewardSession, bumpStatsExternal, type SessionEnd } from '../rewards/service'
import { SessionSummary } from '../components/SessionSummary'
import { Zh } from '../components/Zh'
import { Md } from '../components/Md'
import { Bar, Button, Card, Icon } from '../components/ui'

interface Data {
  pool: Word[]
  chars: Map<string, HanChar>
  words: Map<string, Word>
}

export default function Arcade() {
  const nav = useNavigate()
  const best = useLiveQuery(async () => (await db.kv.get('arcade:best'))?.value as number | undefined, [])
  const [data, setData] = useState<Data | null>(null)
  const [phase, setPhase] = useState<'intro' | 'play' | 'over'>('intro')
  const [items, setItems] = useState<ExerciseItem[]>([])
  const [k, setK] = useState(0)
  const [wave, setWave] = useState(1)
  const [lives, setLives] = useState(LIVES)
  const [score, setScore] = useState(0)
  const [left, setLeft] = useState(1)
  const [shown, setShown] = useState<{ picked: string | null; right: string } | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [end, setEnd] = useState<SessionEnd | null>(null)
  const rng = useRef(mulberry32(Date.now()))
  const used = useRef(new Set<string>())
  const session = useRef<RewardSession | null>(null)
  const pending = useRef<Promise<unknown>>(Promise.resolve())
  const startedAt = useRef(0)
  const run = useRef(0)
  const scoreRef = useRef(0)

  useEffect(() => {
    void (async () => {
      const lv = await learnerLevel()
      const [pool, chars] = await Promise.all([wordsUpTo(lv === 'L1' ? 'L2' : lv), loadChars()])
      setData({ pool, chars, words: new Map(pool.map((w) => [w.id, w])) })
    })()
  }, [])

  const item = items[k]
  const options = item ? choiceOptions(item, mulberry32([...item.id].reduce((n, c) => n + c.charCodeAt(0), 0))) : []
  const seconds = secondsFor(wave)

  const start = () => {
    if (!data) return
    used.current = new Set()
    setItems(waveItems(data.pool, data.chars, rng.current, used.current))
    session.current = new RewardSession('arcade', Date.now())
    run.current = 0
    scoreRef.current = 0
    setK(0)
    setWave(1)
    setLives(LIVES)
    setScore(0)
    setShown(null)
    setEnd(null)
    setBanner('Wave 1')
    setTimeout(() => setBanner(null), 900)
    startedAt.current = performance.now() + 900
    setPhase('play')
  }

  const answer = (value: string | null) => {
    if (!item || shown || !session.current) return
    const v = grade(item, { kind: 'choice', value: value ?? '' }, { syllables: SYLLABLES, words: data?.words })
    const ms = performance.now() - startedAt.current
    const s = session.current
    const input = { item, verdict: v, ms, golden: false, word: item.target ? data?.words.get(item.target.lex) : undefined, recall: null, now: Date.now() }
    pending.current = pending.current.then(() => s.answer(input))
    setShown({ picked: value, right: item.accept![0]! })
    let lost = false
    if (v.correct) {
      run.current++
      sound.correct(Math.min(run.current, 12))
      haptic.tick()
      const pts = hitPoints(left, run.current - 1)
      scoreRef.current += pts
      setScore(scoreRef.current)
    } else {
      run.current = 0
      sound.wrong()
      haptic.wrong()
      lost = lives - 1 <= 0
      setLives((l) => l - 1)
    }
    setTimeout(() => {
      setShown(null)
      if (lost) return setPhase('over')
      if (k + 1 < items.length) {
        setK(k + 1)
        startedAt.current = performance.now()
        return
      }
      // the next wave
      const nextWave = wave + 1
      const next = data ? waveItems(data.pool, data.chars, rng.current, used.current) : []
      if (next.length < WAVE / 2) return setPhase('over')
      setItems(next)
      setK(0)
      setWave(nextWave)
      setBanner(`Wave ${nextWave}`)
      setTimeout(() => setBanner(null), 900)
      startedAt.current = performance.now() + 900
    }, v.correct ? 450 : 1100)
  }

  // the clock for the current target
  useEffect(() => {
    if (phase !== 'play' || shown || banner) return
    const t = setInterval(() => {
      const f = Math.max(0, 1 - (performance.now() - startedAt.current) / (seconds * 1000))
      setLeft(f)
      if (f <= 0) {
        clearInterval(t)
        answer(null)
      }
    }, 80)
    return () => clearInterval(t)
    // answer reads the current state at the moment the clock runs out
  }, [phase, shown, banner, k, wave]) // oxlint-disable-line react-hooks/exhaustive-deps

  // game over: personal best, stats, summary
  useEffect(() => {
    if (phase !== 'over' || !session.current) return
    const s = session.current
    session.current = null
    void (async () => {
      const prev = await getKV<number>('arcade:best', 0)
      if (scoreRef.current > prev) await setKV('arcade:best', scoreRef.current)
      await pending.current
      await bumpStatsExternal({ arcadeRounds: 1, games: 1 }, { arcadeBest: scoreRef.current })
      const e = await s.finish(Date.now())
      if (e) setEnd(e)
      else setPhase('intro')
    })()
  }, [phase])

  if (end) return <SessionSummary end={end} onDone={() => nav('/games')} onAgain={start} doneLabel="Games" />
  if (phase !== 'play' || !item)
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Card lattice className="space-y-3">
          <h1 className="font-kai text-3xl">Character arcade</h1>
          <p>
            A meaning appears with four words in characters: tap the one that means it before the clock runs out. The wrong ones sound the same or look alike.
            Waves of {WAVE}, each faster; {LIVES} lives.
          </p>
          {phase === 'over' && <p className="text-ink-soft">Counting up…</p>}
          {!!best && <p className="text-sm text-red">Your best: {best} points</p>}
          <Button className="w-full" disabled={!data || phase === 'over'} onClick={start}>
            {data ? 'Start' : 'Loading…'}
          </Button>
        </Card>
      </div>
    )

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setPhase('over')} className="text-ink-soft hover:text-red" aria-label="End game">
          <Icon name="x" className="h-6 w-6" />
        </button>
        <span className="text-sm font-bold">Wave {wave}</span>
        <span className="flex-1" />
        <span aria-label={`${lives} lives`} className="text-xl text-red">
          {'♥'.repeat(Math.max(0, lives))}
          <span className="text-line">{'♥'.repeat(Math.max(0, LIVES - lives))}</span>
        </span>
        <span className="w-16 text-right font-bold tabular-nums">{score}</span>
      </div>
      <Bar value={shown ? 0 : left} color={left < 0.3 ? 'bg-bad' : undefined} label="Time for this one" />
      <Card className="min-h-28 text-center">
        {banner ? <p className="font-kai text-4xl text-red">{banner}</p> : <p className="text-2xl">{item.prompt.en}</p>}
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {options.map((o) => {
          const right = shown && o === shown.right
          const wrong = shown && o === shown.picked && o !== shown.right
          return (
            <button
              key={`${item.id}:${o}`}
              type="button"
              disabled={!!shown || !!banner}
              onClick={() => answer(o)}
              aria-label={o}
              className={`anim-pop min-h-24 rounded-xl border-2 font-kai text-4xl ${right ? 'border-good bg-good/15' : wrong ? 'anim-shake border-bad bg-bad/10' : 'border-line bg-paper hover:border-red'}`}
            >
              <Zh>{o}</Zh>
            </button>
          )
        })}
      </div>
      {shown && shown.picked !== shown.right && item.reason && <Md text={item.reason} className="text-center text-ink-soft" />}
    </div>
  )
}
