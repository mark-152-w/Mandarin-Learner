// /boss/:unit: the guardian of a unit's gate. Intro, then the battle as a session with a HUD (the boss's HP, your
// hearts); a right answer hits, three in a row hit twice as hard, a mistake costs a heart. A first victory earns a card.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ExerciseItem, Unit, Word } from '../types/content.gen'
import { db } from '../db/db'
import { useMandarinVoices } from '../audio/tts'
import { sound } from '../audio/sound'
import { haptic } from '../audio/haptics'
import { UNITS } from '../lib/content'
import { drillContext } from '../lib/drillContext'
import { levelLabel, loadChars, loadIndex, loadLevel, type HskLevel } from '../lib/lexicon'
import { useBossRecords, recordBossWin } from '../lib/bosses'
import { cardById } from '../lib/cards'
import type { CourseProgress } from '../lib/course'
import { bossHit, bossItems, bossOf, ERROR_WINDOW_MS, HEARTS, recentErrorWords, startBoss, type BossState } from '../engine/boss'
import { interleave, itemsForDrills } from '../engine/drills'
import { SessionRunner } from '../components/SessionRunner'
import { BossArt } from '../components/BossArt'
import { NewCard } from '../components/CardFace'
import { Bar, Button, Card, Seal } from '../components/ui'

const useProgress = (): CourseProgress => useLiveQuery(async () => ((await db.kv.get('course'))?.value as CourseProgress) ?? { lessons: {}, units: {} }, [], { lessons: {}, units: {} })

/** A boss is open once its unit's lessons are done (or the unit is passed). */
export const bossOpen = (u: Unit, p: CourseProgress) => !!p.units[u.id] || u.lessons.every((l) => p.lessons[l.id])

function BossHud({ art, state, hit, crit }: { art: string; state: BossState; hit: number; crit: boolean }) {
  return (
    <Card className="flex items-center gap-3">
      <div key={hit} className="shrink-0">
        <BossArt art={art} hit={hit > 0} defeated={state.hp === 0} className="h-24 w-24" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <Bar value={state.hp / state.maxHp} color="bg-bad" label="The boss's HP" />
        <p className="flex justify-between text-xs text-ink-soft">
          <span>
            HP {state.hp} / {state.maxHp}
            {crit && <b className="anim-pop ml-2 text-red">Critical hit!</b>}
          </span>
          <span aria-label={`${state.hearts} hearts`}>
            {Array.from({ length: HEARTS }, (_, i) => (
              <span key={i} className={i < state.hearts ? 'text-red' : 'text-line'}>
                ♥
              </span>
            ))}
          </span>
        </p>
      </div>
    </Card>
  )
}

/** The words a set of ids names, loading only the bands they're in. */
async function loadWords(ids: string[]): Promise<Map<string, Word>> {
  const idx = await loadIndex()
  const want = new Set(ids)
  const levels = [...new Set(idx.filter((r) => want.has(r[0])).map((r) => r[3]))] as HskLevel[]
  return new Map((await Promise.all(levels.map((l) => loadLevel(l)))).flat().filter((w) => want.has(w.id)).map((w) => [w.id, w]))
}

export default function BossPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { ready } = useMandarinVoices()
  const progress = useProgress()
  const records = useBossRecords()
  const [round, setRound] = useState(0)
  const [phase, setPhase] = useState<'intro' | 'fight'>('intro')
  const [data, setData] = useState<{ unit: Unit; art: string; hp: number; items: ExerciseItem[]; words: Map<string, Word> } | null>(null)
  const [state, setState] = useState<BossState | null>(null)
  const [hit, setHit] = useState(0)
  const [crit, setCrit] = useState(false)
  const [firstWin, setFirstWin] = useState<{ first: boolean; card: string | null }>({ first: false, card: null })
  const live = useRef<BossState | null>(null)

  useEffect(() => {
    if (!ready) return
    let alive = true
    setData(null)
    void (async () => {
      const index = UNITS.findIndex((u) => u.id === id)
      const unit = UNITS[index]
      if (!unit) return
      const { art, hp } = bossOf(unit, index)
      const ctx = await drillContext(unit, unit.lessons.flatMap((l) => l.words ?? []), Date.now(), unit.lessons.flatMap((l) => l.phrases ?? []))
      const now = Date.now()
      const errors = recentErrorWords(await db.attempts.where('ts').above(now - ERROR_WINDOW_MS).toArray(), now)
      const extra = await loadWords(errors.filter((e) => !ctx.words.has(e)))
      const words = new Map([...ctx.words, ...extra])
      const unitItems = interleave([...itemsForDrills(unit.checkpoint ?? [], ctx), ...itemsForDrills(unit.checkpoint ?? [], { ...ctx, rng: ctx.rng })], ctx.rng)
      const items = bossItems(unitItems, errors, words, await loadChars(), ctx.rng, hp)
      if (!alive) return
      setData({ unit, art, hp, items, words })
      live.current = startBoss(hp)
      setState(live.current)
      setHit(0)
      setCrit(false)
    })()
    return () => {
      alive = false
    }
  }, [id, round, ready])

  if (!UNITS.some((u) => u.id === id)) return <p className="py-12 text-center text-ink-soft">Unknown unit.</p>
  if (!data || !state) return <p className="py-12 text-center text-ink-soft">The guardian is getting ready…</p>
  const { unit, art, hp } = data
  const rec = records[unit.id]
  const open = bossOpen(unit, progress)

  if (phase === 'intro')
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Card lattice className="space-y-3 text-center">
          <p className="flex items-center justify-center gap-2 text-sm font-bold text-red">
            <Seal text="关" size="sm" /> {levelLabel(unit.level)} · unit {unit.number} · {unit.title}
          </p>
          <BossArt art={art} className="mx-auto h-48 w-48" />
          <h1 className="font-kai text-3xl">The guardian of the gate</h1>
          <p>
            {hp} HP. Every right answer hits; three in a row hit twice as hard. Each mistake costs one of your {HEARTS} hearts. The questions come from this
            unit, plus revenge on words you've recently got wrong anywhere in the app.
          </p>
          {rec?.wins ? <p className="text-sm font-bold text-good">Defeated {rec.wins}×</p> : null}
          {open ? (
            <Button className="w-full" onClick={() => setPhase('fight')}>
              Fight
            </Button>
          ) : (
            <p className="text-sm text-ink-soft">The gate opens when the unit's lessons are done.</p>
          )}
          <Link to={`/unit/${unit.id}`} className="flex min-h-11 items-center justify-center text-sm text-ink-soft underline">
            Back to the unit
          </Link>
        </Card>
      </div>
    )

  return (
    <SessionRunner
      key={round}
      items={data.items}
      words={data.words}
      kind="boss"
      hud={<BossHud art={art} state={state} hit={hit} crit={crit} />}
      onAnswered={(v, fx) => {
        const h = bossHit(live.current!, v.correct, fx.combo)
        live.current = h.state
        setState(h.state)
        setCrit(h.crit)
        if (v.correct) setHit((n) => n + 1)
        else haptic.wrong()
        if (h.outcome === 'won') sound.levelUp()
        return h.outcome !== null
      }}
      onFinish={async () => {
        const s = live.current!
        if (s.hp === 0) setFirstWin(await recordBossWin(unit, s.hearts, Date.now()))
      }}
      summaryNote={() => {
        const s = live.current!
        const won = s.hp === 0
        return (
          <Card className={`mx-auto mb-4 max-w-xl text-center ${won ? 'border-good' : 'border-bad'}`}>
            <BossArt art={art} defeated={won} className="mx-auto h-28 w-28" />
            <p className="flex items-center justify-center gap-2 font-kai text-2xl">{won ? <><Seal text="胜" stamp /> The gate is yours</> : s.hearts <= 0 ? 'The guardian held the gate' : 'The guardian got away'}</p>
            <p className="text-sm text-ink-soft">
              {won
                ? firstWin.first
                  ? 'A first victory over this guardian.'
                  : `With ${s.hearts} heart${s.hearts === 1 ? '' : 's'} to spare.`
                : `${s.hp} HP left. The XP and practice still count; try again after a review.`}
            </p>
            {firstWin.card && cardById(firstWin.card) && <NewCard id={firstWin.card} />}
          </Card>
        )
      }}
      onDone={() => nav(`/unit/${unit.id}`)}
      onAgain={() => {
        setPhase('intro')
        setRound((r) => r + 1)
      }}
      doneLabel="Back to the unit"
    />
  )
}
