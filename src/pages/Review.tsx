import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ExerciseItem, Word } from '../types/content.gen'
import { loadSettings, useSettings } from '../db/settings'
import { mandarinVoices, useMandarinVoices } from '../audio/tts'
import { loadChars, wordsUpTo, HSK_LEVELS } from '../lib/lexicon'
import { learnerLevel } from '../lib/learner'
import { loadWuPhrases } from '../lib/wu'
import { mulberry32 } from '../lib/rng'
import { examplesFor, sentencesUpTo } from '../lib/sentences'
import { cardToItem, dueCards, introduceNewWords, recordReview, type DeckItem } from '../srs/deck'
import { retrievability } from '../srs/fsrs'
import { db } from '../db/db'
import { SessionRunner } from '../components/SessionRunner'
import { LeechRescue, type Rescue } from '../components/LeechRescue'
import { confusionsOf } from '../srs/confusion'
import { getHook, leechesToRescue } from '../srs/leech'
import { refitMemory } from '../srs/memory'
import { Button, Card } from '../components/ui'

const MAX_ITEMS = 40

interface Built {
  items: DeckItem[]
  words: Map<string, Word>
  recall: Map<string, number>
  nextDue: number | null
  rescue: Rescue[]
}

export default function Review() {
  const nav = useNavigate()
  const settings = useSettings()
  const { ready } = useMandarinVoices()
  const [round, setRound] = useState(0)
  const [built, setBuilt] = useState<Built | null>(null)

  useEffect(() => {
    if (!ready) return
    let alive = true
    setBuilt(null)
    ;(async () => {
      const now = Date.now()
      const level = await learnerLevel()
      const pool = await wordsUpTo(level)
      const hasVoice = mandarinVoices().length > 0
      await introduceNewWords(pool, (await loadSettings()).newCardsPerDay, now, hasVoice)
      const wuOn = (await loadSettings()).wu
      // Shanghainese cards only while the track is on
      const cards = (await dueCards(now, MAX_ITEMS)).filter((c) => c.kind !== 'wu' || wuOn)
      const wu = cards.some((c) => c.kind === 'wu') ? new Map((await loadWuPhrases()).map((p) => [p.id, p] as const)) : undefined
      // words in the deck can come from any band (a word added from its page): load every band they need
      const deckLevels = new Set(cards.filter((c) => c.kind !== 'wu').map((c) => c.lex))
      const all = deckLevels.size && [...deckLevels].some((id) => !pool.some((w) => w.id === id)) ? await wordsUpTo(HSK_LEVELS[HSK_LEVELS.length - 1]!) : pool
      const words = new Map(all.map((w) => [w.id, w] as const))
      const [chars, sentences] = await Promise.all([loadChars(), sentencesUpTo(level === 'L7' ? 'L7' : HSK_LEVELS[Math.min(HSK_LEVELS.indexOf(level) + 1, 6)]!)])
      const rng = mulberry32(now)
      const items = cards.map((c) => cardToItem(c, words, chars, sentences, rng, hasVoice, wu)).filter((x): x is DeckItem => !!x)
      const recall = new Map(cards.map((c) => [`srs:${c.id}`, retrievability(c, now)]))
      // from now on in the due index (not from the oldest overdue card)
      const next = await db.srs.where('due').above(now).filter((c) => !c.suspended).first()
      const rescue: Rescue[] = []
      for (const { lex, lapses } of await leechesToRescue(cards)) {
        const w = words.get(lex)
        if (!w) continue
        const partners = (await confusionsOf(lex)).slice(0, 2).flatMap((c) => (words.get(c.lex) ? [words.get(c.lex)!] : []))
        rescue.push({ w, lapses, hook: await getHook(lex), example: examplesFor(lex, sentences, 1)[0], partners, chars: w.chars.flatMap((c) => (chars.get(c) ? [chars.get(c)!] : [])) })
      }
      if (alive) setBuilt({ items, words, recall, nextDue: next?.due ?? null, rescue })
    })()
    return () => {
      alive = false
    }
  }, [ready, round])

  if (!built) return <p className="py-12 text-center text-ink-soft">Gathering your cards…</p>
  if (!built.items.length) {
    const when = built.nextDue ? new Date(built.nextDue) : null
    return (
      <Card className="mx-auto max-w-md space-y-3 text-center" lattice>
        <h1 className="font-kai text-3xl">All caught up</h1>
        <p className="text-ink-soft">
          No cards are due{when ? `. The next one comes back ${when.toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}. You've
          also had today's {settings.newCardsPerDay} new words; change the daily number in Settings.
        </p>
        <div className="flex justify-center gap-2">
          <Link to="/trainer/tones">
            <Button>Practise tones</Button>
          </Link>
          <Link to="/">
            <Button variant="secondary">Home</Button>
          </Link>
        </div>
      </Card>
    )
  }
  if (built.rescue.length) return <LeechRescue rescues={built.rescue} onDone={() => setBuilt({ ...built, rescue: [] })} />
  return (
    <SessionRunner
      key={round}
      items={built.items as ExerciseItem[]}
      words={built.words}
      kind="review"
      relearn="until-correct"
      recallFor={(it) => built.recall.get(it.id) ?? null}
      onGraded={async (it, v, ms) => {
        const card = (it as DeckItem).card
        if (card) await recordReview(card, v, ms, Date.now())
      }}
      onFinish={() => void refitMemory(Date.now())}
      onDone={() => nav('/')}
      onAgain={() => setRound((r) => r + 1)}
    />
  )
}
