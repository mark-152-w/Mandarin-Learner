// Specialist trainers: the tone trainer (single syllables → the 20 pairs → sandhi in context → your weak tones, with
// its confusion matrix), and the data-driven ones in lib/trainers.ts (measure words, particles, characters). Each
// trainer's session kind is `trainer-<id>`.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { ExerciseItem, Unit, Word } from '../types/content.gen'
import { mandarinVoices, useMandarinVoices } from '../audio/tts'
import { useStats } from '../hooks/live'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { SYLLABLE_EXAMPLES, wordsUpTo } from '../lib/lexicon'
import { mulberry32 } from '../lib/rng'
import { drillContext } from '../lib/drillContext'
import { learnerLevel } from '../lib/learner'
import { trainerById, TRAINERS, type Trainer } from '../lib/trainers'
import { interleave, itemsForDrills } from '../engine/drills'
import { pairItems, pairsWithTones, sandhiItems, singleSyllableItems, weakTones } from '../engine/tones'
import { SessionRunner } from '../components/SessionRunner'
import { ToneContour, TONE_LABEL } from '../components/ToneContour'
import { VoiceHelp } from '../components/VoiceHelp'
import { Bar, Card, Seal } from '../components/ui'
import { FEATURES } from '../features'

const MODES = [
  { id: 'single', title: 'Single syllables', detail: 'Hear one syllable, pick its tone. The four tones apart, from the start.' },
  { id: 'pairs', title: 'Tone pairs', detail: 'All 20 two-syllable combinations, in real HSK words. Most words have two syllables.' },
  { id: 'sandhi', title: 'Tone changes', detail: 'How is 你好, 不要, 一起 said? The 3-3, 不 and 一 rules in context.' },
  { id: 'weak', title: 'Your weak tones', detail: 'Pairs built around the tones you mishear most.' },
]

export function TrainersHub() {
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Practice</h1>
      <Link to="/trainer/tones" className="block">
        <Card lattice className="flex items-center gap-4 transition hover:border-red">
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((t) => (
              <ToneContour key={t} tone={t} size={30} />
            ))}
          </div>
          <div>
            <h2 className="font-kai text-2xl">Tone trainer</h2>
            <p className="text-sm text-ink-soft">Hear and tell apart the four tones, the 20 pairs and the tone changes.</p>
          </div>
        </Card>
      </Link>
      {(FEATURES.has('arcade') || FEATURES.has('speed')) && (
        <Link to="/games" className="block">
          <Card className="flex items-center gap-4 transition hover:border-red">
            <Seal text="戏" size="md" />
            <div>
              <h2 className="font-kai text-2xl">Games</h2>
              <p className="text-sm text-ink-soft">The character arcade, speed match, the component puzzle and the unit guardians.</p>
            </div>
          </Card>
        </Link>
      )}
      {FEATURES.has('listening') && (
        <Link to="/listening" className="block">
          <Card className="flex items-center gap-4 transition hover:border-red">
            <Seal text="听" size="md" />
            <div>
              <h2 className="font-kai text-2xl">Listening</h2>
              <p className="text-sm text-ink-soft">Dictation, shadowing, and dialogues in two voices.</p>
            </div>
          </Card>
        </Link>
      )}
      {FEATURES.has('idioms') && (
        <Link to="/idioms" className="block">
          <Card className="flex items-center gap-4 transition hover:border-red">
            <Seal text="成语" size="md" />
            <div>
              <h2 className="font-kai text-2xl">Idioms</h2>
              <p className="text-sm text-ink-soft">成语 and sayings with the stories behind them, and a quiz on what they mean.</p>
            </div>
          </Card>
        </Link>
      )}
      {TRAINERS.map((t) => (
        <Link key={t.id} to={`/trainer/${t.id}`} className="block">
          <Card className="flex items-center gap-4 transition hover:border-red">
            <Seal text={t.seal} size="md" />
            <div>
              <h2 className="font-kai text-2xl">{t.title}</h2>
              <p className="text-sm text-ink-soft">{t.detail}</p>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  )
}

/** A trainer's modes. */
function GenericTrainerPage({ t }: { t: Trainer }) {
  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-3 font-kai text-3xl">
        <Seal text={t.seal} size="md" /> {t.title}
      </h1>
      <p className="text-ink-soft">{t.detail}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {t.modes.map((m) => (
          <Link key={m.id} to={`/trainer/${t.id}/${m.id}`} className="block">
            <Card className="h-full transition hover:border-red">
              <h2 className="font-kai text-xl">{m.title}</h2>
              <p className="text-sm text-ink-soft">{m.detail}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

/** Accuracy per tone and the most frequent mix-ups. */
function ToneMatrix() {
  const stats = useStats()
  const rows = useLiveQuery(() => db.mastery.where('kind').equals('tone').toArray(), [], [])
  const n = (e: number, g: number) => stats[`tconf_${e}_${g}`] ?? 0
  const any = rows.some((r) => r.attempts > 0)
  if (!any) return <p className="text-sm text-ink-soft">Your accuracy per tone and the tones you confuse appear here after a few rounds.</p>
  return (
    <div className="space-y-3">
      <ul className="space-y-1">
        {[1, 2, 3, 4, 5].map((t) => {
          const r = rows.find((x) => x.key === `tone:${t}`)
          return (
            <li key={t} className="flex items-center gap-2 text-sm">
              <ToneContour tone={t} size={22} />
              <span className="w-28">{TONE_LABEL[t]!.split(' (')[0]}</span>
              <Bar value={r ? r.correct / r.attempts : 0} className="flex-1" label={`Accuracy, ${TONE_LABEL[t]}`} />
              <span className="w-16 text-right tabular-nums">{r ? `${Math.round((100 * r.correct) / r.attempts)}%` : '—'}</span>
            </li>
          )
        })}
      </ul>
      <table className="w-full text-center text-sm">
        <caption className="mb-1 text-left text-ink-soft">Heard as… (rows: the real tone)</caption>
        <thead>
          <tr>
            <th scope="col" />
            {[1, 2, 3, 4].map((g) => (
              <th key={g} scope="col" className="font-normal">
                <ToneContour tone={g} size={20} className="mx-auto" />
                <span className="sr-only">heard as tone {g}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[1, 2, 3, 4].map((e) => (
            <tr key={e}>
              <th scope="row" className="font-normal">
                <ToneContour tone={e} size={20} />
                <span className="sr-only">tone {e}</span>
              </th>
              {[1, 2, 3, 4].map((g) => (
                <td key={g} className={`tabular-nums ${e === g ? 'text-ink-soft' : n(e, g) ? 'font-bold text-bad' : 'text-ink-soft'}`}>
                  {e === g ? '·' : n(e, g)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function TrainerPage() {
  const { id } = useParams()
  const { voices, ready } = useMandarinVoices()
  const other = trainerById(id ?? '')
  if (other) return <GenericTrainerPage t={other} />
  if (id !== 'tones') return <p>Unknown trainer.</p>
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Tone trainer</h1>
      <Card className="space-y-2">
        <p className="text-sm">
          Mandarin has four tones and a light neutral one. Each line shows the pitch from low to high: you'll see it on every tone button.
        </p>
        <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          {[1, 2, 3, 4, 5].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <ToneContour tone={t} size={28} /> {TONE_LABEL[t]}
            </li>
          ))}
        </ul>
      </Card>
      {ready && !voices.length && <VoiceHelp />}
      <div className="grid gap-3 sm:grid-cols-2">
        {MODES.map((m) => (
          <Link key={m.id} to={`/trainer/tones/${m.id}`} className="block">
            <Card className="h-full transition hover:border-red">
              <h2 className="font-kai text-xl">{m.title}</h2>
              <p className="text-sm text-ink-soft">{m.detail}</p>
            </Card>
          </Link>
        ))}
      </div>
      <Card>
        <h2 className="mb-2 font-kai text-2xl">Your tones</h2>
        <ToneMatrix />
      </Card>
    </div>
  )
}

export function TrainerRun() {
  const { id, mode = 'single' } = useParams()
  const nav = useNavigate()
  const { ready } = useMandarinVoices()
  const stats = useStats()
  // the weak tones are read once when a session is built, not on every stats change
  const statsRef = useRef(stats)
  statsRef.current = stats
  const [round, setRound] = useState(0)
  const [built, setBuilt] = useState<{ items: ExerciseItem[]; words: Map<string, Word> } | null>(null)
  useEffect(() => {
    if (!ready) return
    const t = trainerById(id ?? '')
    const m = t?.modes.find((x) => x.id === mode)
    if (t && m) {
      let alive = true
      void (async () => {
        const level = await learnerLevel()
        const pool = await wordsUpTo(level)
        const ctx = await drillContext({ level } as Unit, pool.filter((w) => w.level === level).map((w) => w.id))
        const items = interleave(itemsForDrills(m.drills, ctx), ctx.rng)
        if (alive) setBuilt({ items, words: ctx.words })
      })()
      return () => {
        alive = false
      }
    }
    if (id !== 'tones') return
    let alive = true
    void (async () => {
      const words = await wordsUpTo('L3')
      const rng = mulberry32(Date.now())
      const audio = mandarinVoices().length > 0
      const weak = weakTones(statsRef.current)
      const items =
        mode === 'pairs'
          ? pairItems(words, rng, 20, audio)
          : mode === 'sandhi'
            ? sandhiItems(words.filter((w) => w.level !== 'L3'), rng, 15)
            : mode === 'weak'
              ? [...singleSyllableItems(SYLLABLE_EXAMPLES, rng, 8, audio, weak.length ? weak : undefined), ...pairItems(words, rng, 12, audio, weak.length ? pairsWithTones(weak) : undefined)]
              : singleSyllableItems(SYLLABLE_EXAMPLES, rng, 20, audio)
      if (alive) setBuilt({ items, words: new Map(words.map((w) => [w.id, w])) })
    })()
    return () => {
      alive = false
    }
  }, [ready, id, mode, round])
  if (id !== 'tones' && !trainerById(id ?? '')?.modes.some((x) => x.id === mode)) return <p className="py-12 text-center text-ink-soft">Unknown practice.</p>
  if (!built) return <p className="py-12 text-center text-ink-soft">Tuning…</p>
  if (!built.items.length) return <p className="py-12 text-center text-ink-soft">Nothing to practise here yet.</p>
  return (
    <SessionRunner
      key={round}
      items={built.items}
      words={built.words}
      kind={`trainer-${id}`}
      onDone={() => nav(`/trainer/${id}`)}
      onAgain={() => setRound((r) => r + 1)}
      doneLabel={trainerById(id ?? '')?.title ?? 'Tone trainer'}
    />
  )
}
