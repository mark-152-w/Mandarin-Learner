// The games: the character arcade, speed match, the component puzzle (daily and free), and the unit bosses. Each
// shows only once its feature ships. The component puzzle runs as an ordinary session of tile items.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ExerciseItem } from '../types/content.gen'
import { db, getKV, setKV } from '../db/db'
import { FEATURES } from '../features'
import { loadChars } from '../lib/lexicon'
import { daySeed, puzzleItems } from '../engine/puzzle'
import { bumpStatsExternal } from '../rewards/service'
import { SessionRunner } from '../components/SessionRunner'
import { Card, Seal } from '../components/ui'

const GAMES = [
  { to: '/arcade', feature: 'arcade', seal: '快', title: 'Character arcade', detail: 'A meaning, four look-alikes, a draining clock. Waves get faster.' },
  { to: '/speed', feature: 'speed', seal: '配', title: 'Speed match', detail: 'Characters to meanings or to pinyin, as many as you can in a minute.' },
  { to: '/puzzle/daily', feature: 'crossword', seal: '拼', title: 'Daily component puzzle', detail: 'Eight characters to build from their parts: the same puzzle for everyone today.' },
  { to: '/puzzle/free', feature: 'crossword', seal: '字', title: 'Component puzzle', detail: 'A fresh set of eight, any time.' },
  { to: '/course', feature: 'bosses', seal: '战', title: 'Unit bosses', detail: 'Each unit has a boss: open a unit and challenge it once its lessons are done.' },
]

export function GamesHub() {
  const dailyDone = useLiveQuery(async () => ((await db.kv.get('puzzle:daily'))?.value as number | undefined) === daySeed(Date.now()), [])
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Games</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {GAMES.filter((g) => FEATURES.has(g.feature)).map((g) => (
          <Link key={g.to} to={g.to} className="block">
            <Card className="flex h-full items-center gap-4 transition hover:border-red">
              <Seal text={g.seal} size="md" faded={g.to === '/puzzle/daily' && dailyDone} />
              <div>
                <h2 className="font-kai text-xl">{g.title}</h2>
                <p className="text-sm text-ink-soft">
                  {g.detail}
                  {g.to === '/puzzle/daily' && dailyDone ? ' Done today.' : ''}
                </p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

/** /puzzle/daily or /puzzle/free. */
export function PuzzleRun() {
  const { mode = 'free' } = useParams()
  const nav = useNavigate()
  const [round, setRound] = useState(0)
  const [items, setItems] = useState<ExerciseItem[] | null>(null)
  useEffect(() => {
    let alive = true
    setItems(null)
    void loadChars().then((chars) => {
      const seed = mode === 'daily' ? daySeed(Date.now()) : Date.now() + round
      if (alive) setItems(puzzleItems(chars, seed))
    })
    return () => {
      alive = false
    }
  }, [mode, round])
  if (!items) return <p className="py-12 text-center text-ink-soft">Laying out the parts…</p>
  return (
    <SessionRunner
      key={round}
      items={items}
      words={new Map()}
      kind="crossword"
      onFinish={async (end) => {
        // a solved puzzle: most of it right
        if (end.accuracy >= 0.5) await bumpStatsExternal({ crosswords: 1, games: 1 })
        if (mode === 'daily' && (await getKV<number>('puzzle:daily', 0)) !== daySeed(Date.now())) await setKV('puzzle:daily', daySeed(Date.now()))
      }}
      onDone={() => nav('/games')}
      onAgain={mode === 'free' ? () => setRound((r) => r + 1) : undefined}
      doneLabel="Games"
    />
  )
}
