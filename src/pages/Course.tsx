// The course: a hand-scroll of units (vertical on phones, horizontal on wide screens), each unit's lessons, and the
// lesson runner (read the article, then practise; the checkpoint passes the unit at 80%).
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Article, ExerciseItem, Unit, Word } from '../types/content.gen'
import { db } from '../db/db'
import { useMandarinVoices } from '../audio/tts'
import { lessonById, loadArticle, unitById, UNITS } from '../lib/content'
import { getProgress, markLesson, markUnit, nextLesson, PASS_MARK, type CourseProgress } from '../lib/course'
import { drillContext } from '../lib/drillContext'
import { levelLabel } from '../lib/lexicon'
import { itemsForDrills, interleave } from '../engine/drills'
import { ArticleView } from '../components/Article'
import { SessionRunner } from '../components/SessionRunner'
import { VoiceHelp } from '../components/VoiceHelp'
import { Zh } from '../components/Zh'
import { Button, Card, Icon, Seal } from '../components/ui'

const useProgress = (): CourseProgress => useLiveQuery(async () => ((await db.kv.get('course'))?.value as CourseProgress) ?? { lessons: {}, units: {} }, [], { lessons: {}, units: {} })

const unitLabel = (u: Unit) => (u.number === 0 && u.level === 'L1' ? 'Unit 0' : `${levelLabel(u.level)} · unit ${u.number}`)

export function CoursePage() {
  const p = useProgress()
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Course</h1>
      {/* 手卷: the units unroll like a hand scroll, the path drawn in ink between them */}
      <ol className="scroll-path flex flex-col gap-4 md:flex-row md:overflow-x-auto md:pb-4" aria-label="Units">
        {UNITS.map((u, i) => {
          const done = !!p.units[u.id]
          const lessonsDone = u.lessons.filter((l) => p.lessons[l.id]).length
          const current = !done && UNITS.slice(0, i).every((x) => p.units[x.id])
          return (
            <li key={u.id} className="md:w-72 md:shrink-0">
              <Link to={`/unit/${u.id}`} className="block">
                <Card lattice={current} className={`relative h-full transition hover:border-red ${done ? 'opacity-90' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-ink-soft">{unitLabel(u)}</p>
                      <h2 className="font-kai text-2xl">{u.title}</h2>
                      {u.zh && u.py && <Zh py={u.py} className="text-lg text-ink-soft">{u.zh}</Zh>}
                    </div>
                    {done ? <Seal text="成" size="md" label="Unit passed" /> : <span className="text-sm text-ink-soft">{lessonsDone}/{u.lessons.length}</span>}
                  </div>
                  {u.theme && <p className="mt-2 text-sm text-ink-soft">{u.theme}</p>}
                </Card>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function UnitPage() {
  const { id = '' } = useParams()
  const u = unitById(id)
  const p = useProgress()
  const { voices, ready } = useMandarinVoices()
  if (!u) return <p>Unknown unit.</p>
  const next = nextLesson(u, p)
  const passed = !!p.units[u.id]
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
      {u.checkpoint?.length ? (
        <Card className="flex items-center gap-3">
          <Seal text="考" size="md" faded={!passed} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Checkpoint</p>
            <p className="text-sm text-ink-soft">
              {Math.round(PASS_MARK * 100)}% passes the unit.{!next ? '' : ' Know it already? Take it now to test out.'}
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

/** /lesson/:id/read → the article; /lesson/:id/practice → its drills; /lesson/<unit id>/checkpoint → the unit test. */
export function LessonPage() {
  const { id = '', mode = 'read' } = useParams()
  const nav = useNavigate()
  const { ready } = useMandarinVoices()
  const found = lessonById(id)
  const unit = mode === 'checkpoint' ? unitById(id) : found?.unit
  const lesson = found?.lesson
  const [article, setArticle] = useState<Article | null | undefined>(undefined)
  const [built, setBuilt] = useState<{ items: ExerciseItem[]; words: Map<string, Word> } | null>(null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (mode !== 'read') return
    if (!lesson?.article) return setArticle(null)
    void loadArticle(lesson.article).then((a) => setArticle(a ?? null))
  }, [mode, lesson])

  useEffect(() => {
    if (mode === 'read' || !unit || !ready) return
    let alive = true
    void (async () => {
      const ctx = await drillContext(unit, lesson?.words ?? [])
      const drills = mode === 'checkpoint' ? (unit.checkpoint ?? []) : (lesson?.drills ?? [])
      const items = interleave(itemsForDrills(drills, ctx), ctx.rng)
      if (alive) setBuilt({ items, words: ctx.words })
    })()
    return () => {
      alive = false
    }
  }, [mode, unit, lesson, ready, round])

  if (!unit || (mode !== 'checkpoint' && !lesson)) return <p>Unknown lesson.</p>
  if (mode === 'read') {
    if (article === undefined) return <p className="py-12 text-center text-ink-soft">Loading…</p>
    return (
      <div className="space-y-4">
        {article ? <ArticleView a={article} /> : <h1 className="font-kai text-3xl">{lesson!.title}</h1>}
        <Link to={`/lesson/${id}/practice`} className="block">
          <Button className="w-full">Practise</Button>
        </Link>
      </div>
    )
  }
  if (!built) return <p className="py-12 text-center text-ink-soft">Preparing the lesson…</p>
  if (!built.items.length)
    return (
      <Card className="space-y-2 text-center">
        <p>These drills need a Mandarin voice on this device.</p>
        <VoiceHelp />
      </Card>
    )
  const checkpoint = mode === 'checkpoint'
  return (
    <SessionRunner
      key={round}
      items={built.items}
      words={built.words}
      kind={checkpoint ? 'checkpoint' : 'lesson'}
      onFinish={async (end) => {
        if (checkpoint) {
          if (end.accuracy >= PASS_MARK) await markUnit(unit, Date.now())
        } else await markLesson(lesson!.id, Date.now())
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

export { getProgress }
