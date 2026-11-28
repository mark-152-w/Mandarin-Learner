// The course: a hand-scroll of units (vertical on phones, horizontal on wide screens), each unit's lessons, and the
// lesson runner (read the article, then practise; the checkpoint passes the unit at 80%).
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Article, ExerciseItem, Sentence, Unit, Word } from '../types/content.gen'
import { db, setKV } from '../db/db'
import { useSettings } from '../db/settings'
import { FEATURES } from '../features'
import { useMandarinVoices } from '../audio/tts'
import { lessonById, loadArticle, unitById, UNITS } from '../lib/content'
import { canTestOut, getProgress, markLesson, markUnit, nextLesson, nextUnit, PASS_MARK, type CourseProgress } from '../lib/course'
import { getPlacement } from '../lib/learner'
import { drillContext } from '../lib/drillContext'
import { HSK_LEVELS, levelLabel, loadChars, wordsUpTo, type HanChar, type HskLevel } from '../lib/lexicon'
import { examplesFor, sentencesUpTo } from '../lib/sentences'
import { addWord, addWuPhrase, isCardWorthy } from '../srs/deck'
import { GENERATORS, itemsForDrills, interleave } from '../engine/drills'
import { ArticleView } from '../components/Article'
import { SessionRunner } from '../components/SessionRunner'
import { VoiceHelp } from '../components/VoiceHelp'
import { WordIntro } from '../components/WordIntro'
import { WuPhraseList } from '../components/Wu'
import { BossArt } from '../components/BossArt'
import { bossOf } from '../engine/boss'
import { useBossRecords } from '../lib/bosses'
import { bossOpen } from './Boss'
import { Zh } from '../components/Zh'
import { Button, Card, Icon, Seal } from '../components/ui'

const MANDARIN = UNITS.filter((u) => u.level.startsWith('L'))
const WU_UNITS = UNITS.filter((u) => u.level.startsWith('S'))

const useProgress = (): CourseProgress => useLiveQuery(async () => ((await db.kv.get('course'))?.value as CourseProgress) ?? { lessons: {}, units: {} }, [], { lessons: {}, units: {} })

const unitLabel = (u: Unit) => (u.number === 0 && u.level === 'L1' ? 'Unit 0' : u.number === 0 && u.level === 'S1' ? 'Shanghainese · S0' : `${levelLabel(u.level)} · unit ${u.number}`)

const usePlaced = () => useLiveQuery(async () => (await getPlacement())?.level, [])

export function CoursePage() {
  const p = useProgress()
  const placed = usePlaced()
  const settings = useSettings()
  const next = nextUnit(MANDARIN, p, placed)
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Course</h1>
      {placed === undefined || placed ? null : (
        <Card className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-sm">Know some Chinese already? A five-minute placement test finds your level, and you can test out of the units below it.</p>
          <Link to="/placement">
            <Button variant="secondary" className="whitespace-nowrap">
              Placement test
            </Button>
          </Link>
        </Card>
      )}
      <UnitScroll units={MANDARIN} next={next} p={p} placed={placed} label="Mandarin units" />
      {FEATURES.has('wu') && settings.wu && (
        <section className="space-y-3" aria-labelledby="wu-track">
          <h2 id="wu-track" className="font-kai text-3xl">
            上海闲话 <span className="text-ink-soft">· Shanghainese</span>
          </h2>
          <p className="text-sm text-ink-soft">A parallel track, taught relative to Mandarin: best after HSK 1–2. Turn it off in Settings.</p>
          <UnitScroll units={WU_UNITS} next={nextUnit(WU_UNITS, p)} p={p} label="Shanghainese units" />
        </section>
      )}
    </div>
  )
}

/** 手卷: the units unroll like a hand scroll, the path drawn in ink between them. */
function UnitScroll({ units, next, p, placed, label }: { units: Unit[]; next?: Unit; p: CourseProgress; placed?: string; label: string }) {
  return (
    <>
      <ol className="scroll-path flex flex-col gap-4 md:flex-row md:overflow-x-auto md:pb-4" aria-label={label}>
        {units.map((u) => {
          const done = !!p.units[u.id]
          const lessonsDone = u.lessons.filter((l) => p.lessons[l.id]).length
          const current = u === next
          const testOut = canTestOut(u, p, placed)
          return (
            <li key={u.id} className="md:w-72 md:shrink-0">
              <Link to={`/unit/${u.id}`} className="block">
                <Card lattice={current} className={`relative h-full transition hover:border-red ${done ? 'opacity-90' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-ink-soft">{unitLabel(u)}</p>
                      <h2 className="font-kai text-2xl">{u.title}</h2>
                      {u.zh && u.py && <Zh py={u.py} className="text-lg text-ink-soft">{u.zh}</Zh>}
                      {u.zh && u.wu && (
                        <span lang="wuu-Hans" className="zh text-lg text-ink-soft">
                          {u.zh}
                        </span>
                      )}
                    </div>
                    {done ? (
                      <Seal text="成" size="md" label="Unit passed" />
                    ) : testOut ? (
                      <span className="rounded-full border border-line px-2 py-0.5 text-xs">test out</span>
                    ) : (
                      <span className="text-sm text-ink-soft">{lessonsDone}/{u.lessons.length}</span>
                    )}
                  </div>
                  {u.theme && <p className="mt-2 text-sm text-ink-soft">{u.theme}</p>}
                </Card>
              </Link>
            </li>
          )
        })}
      </ol>
    </>
  )
}

export function UnitPage() {
  const { id = '' } = useParams()
  const u = unitById(id)
  const p = useProgress()
  const placed = usePlaced()
  const bosses = useBossRecords()
  const { voices, ready } = useMandarinVoices()
  if (!u) return <p>Unknown unit.</p>
  const next = nextLesson(u, p)
  const passed = !!p.units[u.id]
  const testOut = canTestOut(u, p, placed)
  return (
    <div className="space-y-4">
      <Card lattice className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-ink-soft">{unitLabel(u)}</p>
        <h1 className="font-kai text-3xl">{u.title}</h1>
        {u.summary && <p>{u.summary}</p>}
        {passed && (
          <p className="flex items-center gap-2 font-bold text-good">
            <Seal text="成" size="sm" /> Passed
          </p>
        )}
      </Card>
      {ready && !voices.length && <VoiceHelp />}
      <ol className="space-y-2">
        {u.lessons.map((l, i) => {
          const done = !!p.lessons[l.id]
          return (
            <li key={l.id}>
              <Card className={`flex items-center gap-3 ${l === next ? 'border-red' : ''}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${done ? 'bg-good text-paper' : 'bg-paper text-ink-soft'}`}>{done ? <Icon name="check" className="h-5 w-5" /> : i + 1}</span>
                <span className="min-w-0 flex-1 font-bold">{l.title}</span>
                <Link to={`/lesson/${l.id}/read`}>
                  <Button variant={l === next ? 'primary' : 'secondary'}>{done ? 'Again' : 'Start'}</Button>
                </Link>
              </Card>
            </li>
          )
        })}
      </ol>
      {FEATURES.has('bosses') && (
        <Card className="flex items-center gap-3">
          <BossArt art={bossOf(u, UNITS.indexOf(u)).art} className="h-14 w-14 shrink-0" defeated={!!bosses[u.id]?.wins} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">The guardian of the gate</p>
            <p className="text-sm text-ink-soft">
              {bosses[u.id]?.wins ? `Defeated ${bosses[u.id]!.wins}×.` : bossOpen(u, p) ? 'Open: a battle on this unit and your recent mistakes.' : 'Opens when the lessons are done.'}
            </p>
          </div>
          <Link to={`/boss/${u.id}`}>
            <Button variant="secondary">{bossOpen(u, p) ? 'Challenge' : 'See it'}</Button>
          </Link>
        </Card>
      )}
      {u.checkpoint?.length ? (
        <Card className="flex items-center gap-3">
          <Seal text="考" size="md" faded={!passed} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Checkpoint</p>
            <p className="text-sm text-ink-soft">
              {Math.round(PASS_MARK * 100)}% passes the unit.{!next ? '' : testOut ? ' This unit is below your level: take it now to test out.' : ' Know it already? Take it now to test out.'}
            </p>
          </div>
          <Link to={`/lesson/${u.id}/checkpoint`}>
            <Button variant={next ? 'secondary' : 'primary'}>Take it</Button>
          </Link>
        </Card>
      ) : null}
    </div>
  )
}

/** /lesson/:id/read → guess, learn the words and the article; /lesson/:id/{guess,practice}; /lesson/<unit>/checkpoint. */
export function LessonPage() {
  const { id = '', mode = 'read' } = useParams()
  const nav = useNavigate()
  const { voices, ready } = useMandarinVoices()
  const found = lessonById(id)
  const unit = mode === 'checkpoint' ? unitById(id) : found?.unit
  const lesson = found?.lesson
  const [article, setArticle] = useState<Article | null | undefined>(undefined)
  const [intro, setIntro] = useState<{ words: Word[]; chars: Map<string, HanChar>; examples: Map<string, Sentence> } | null>(null)
  const guessed = useLiveQuery(async () => (await db.kv.get(`guessed:${id}`))?.value === true || !!(await getProgress()).lessons[id], [id])
  const [built, setBuilt] = useState<{ items: ExerciseItem[]; words: Map<string, Word> } | null>(null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (mode !== 'read' || !lesson || !unit) return
    let alive = true
    void (async () => {
      const a = lesson.article ? ((await loadArticle(lesson.article)) ?? null) : null
      const lv = (HSK_LEVELS.includes(unit.level as HskLevel) ? unit.level : 'L1') as HskLevel
      const [words, chars, sentences] = await Promise.all([wordsUpTo(lv), loadChars(), sentencesUpTo(lv)])
      const byId = new Map(words.map((w) => [w.id, w]))
      const ws = (lesson.words ?? []).flatMap((x) => (byId.get(x) ? [byId.get(x)!] : []))
      if (!alive) return
      setArticle(a)
      setIntro({ words: ws, chars, examples: new Map(ws.flatMap((w) => examplesFor(w.id, sentences, 1).map((s) => [w.id, s] as const))) })
    })()
    return () => {
      alive = false
    }
  }, [mode, lesson, unit])

  useEffect(() => {
    if (mode === 'read' || !unit || !ready) return
    let alive = true
    void (async () => {
      const checkpoint = mode === 'checkpoint'
      const ctx = await drillContext(
        unit,
        checkpoint ? unit.lessons.flatMap((l) => l.words ?? []) : (lesson?.words ?? []),
        Date.now(),
        checkpoint ? unit.lessons.flatMap((l) => l.phrases ?? []) : (lesson?.phrases ?? []),
      )
      const items =
        mode === 'guess'
          ? GENERATORS.guess!(ctx, {}, GUESSES)
          : interleave(itemsForDrills(mode === 'checkpoint' ? (unit.checkpoint ?? []) : (lesson?.drills ?? []), ctx), ctx.rng)
      if (alive) setBuilt({ items, words: ctx.words })
    })()
    return () => {
      alive = false
    }
  }, [mode, unit, lesson, ready, round])

  if (!unit || (mode !== 'checkpoint' && !lesson)) return <p>Unknown lesson.</p>
  if (mode === 'read') {
    if (article === undefined || !intro || guessed === undefined) return <p className="py-12 text-center text-ink-soft">Loading…</p>
    const words = intro.words
    // a guess before the words are shown: wrong guesses cost nothing, and they make the meanings stick
    if (words.length && !guessed)
      return (
        <Card lattice className="space-y-3 text-center">
          <h1 className="font-kai text-3xl">{lesson!.title}</h1>
          <p>
            {words.length} new words. Before you see them, guess what a few of them mean from a sentence. Wrong guesses cost nothing, and guessing first
            helps the meaning stick.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to={`/lesson/${id}/guess`}>
              <Button>Guess first</Button>
            </Link>
            <Button variant="ghost" onClick={() => void setKV(`guessed:${id}`, true)}>
              Skip
            </Button>
          </div>
        </Card>
      )
    return (
      <div className="space-y-4">
        {article ? <ArticleView a={article} /> : <h1 className="font-kai text-3xl">{lesson!.title}</h1>}
        {lesson!.phrases?.length ? (
          <section className="space-y-2" aria-label="New phrases">
            <h2 className="font-kai text-2xl">New phrases</h2>
            <Card>
              <WuPhraseList ids={lesson!.phrases} />
            </Card>
          </section>
        ) : null}
        {words.length > 0 && (
          <section className="space-y-2" aria-label="New words">
            <h2 className="font-kai text-2xl">New words</h2>
            {words.map((w) => (
              <WordIntro key={w.id} w={w} chars={intro.chars} example={intro.examples.get(w.id)} voice={voices.length > 0} />
            ))}
          </section>
        )}
        <Link to={`/lesson/${id}/practice`} className="block">
          <Button className="w-full">Practise</Button>
        </Link>
      </div>
    )
  }
  if (!built) return <p className="py-12 text-center text-ink-soft">Preparing the lesson…</p>
  if (mode === 'guess' && !built.items.length) {
    void setKV(`guessed:${id}`, true).then(() => nav(`/lesson/${id}/read`, { replace: true }))
    return null
  }
  if (!built.items.length)
    return (
      <Card className="space-y-2 text-center">
        <p>These drills need a Mandarin voice on this device.</p>
        <VoiceHelp />
      </Card>
    )
  const checkpoint = mode === 'checkpoint'
  if (mode === 'guess')
    return (
      <SessionRunner
        key={round}
        items={built.items}
        words={built.words}
        kind="guess"
        onFinish={async () => {
          await setKV(`guessed:${id}`, true)
        }}
        onDone={async () => {
          await setKV(`guessed:${id}`, true)
          nav(`/lesson/${id}/read`)
        }}
        doneLabel="Learn the words"
      />
    )
  return (
    <SessionRunner
      key={round}
      items={built.items}
      words={built.words}
      kind={unit.level.startsWith('S') ? (checkpoint ? 'wu-checkpoint' : 'wu-lesson') : checkpoint ? 'checkpoint' : 'lesson'}
      onFinish={async (end) => {
        if (checkpoint) {
          if (end.accuracy >= PASS_MARK) await markUnit(unit, Date.now())
        } else {
          await markLesson(lesson!.id, Date.now())
          // the lesson taught these words: into the deck, with no guess for a first card
          const now = Date.now()
          for (const w of lesson!.words ?? []) {
            const word = built.words.get(w)
            if (word && isCardWorthy(word)) await addWord(w, now, voices.length > 0, true)
          }
          // Shanghainese phrases become wu cards
          for (const id of lesson!.phrases ?? []) await addWuPhrase(id, now)
        }
      }}
      summaryNote={(end) =>
        checkpoint ? (
          <Card className={`mx-auto mb-4 max-w-xl text-center ${end.accuracy >= PASS_MARK ? 'border-good' : ''}`}>
            {end.accuracy >= PASS_MARK ? (
              <p className="flex items-center justify-center gap-2 text-lg font-bold">
                <Seal text="成" stamp /> Unit passed
              </p>
            ) : (
              <p>
                {Math.round(end.accuracy * 100)}%: {Math.round(PASS_MARK * 100)}% passes. Go over the lessons and try again.
              </p>
            )}
          </Card>
        ) : null
      }
      onDone={() => nav(`/unit/${unit.id}`)}
      onAgain={() => setRound((r) => r + 1)}
      doneLabel="Back to the unit"
    />
  )
}

const GUESSES = 4

export { getProgress }
