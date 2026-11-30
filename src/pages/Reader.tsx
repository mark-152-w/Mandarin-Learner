// Graded reader: the library (original stories and dialogues, Tatoeba sentence sets by band), a story with tappable
// words, pinyin and gloss toggles and sentence-by-sentence listening, and the comprehension questions. Dialogues use
// the same view, with a second voice for the second speaker and (from the Listening page) the transcript hidden.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { ExerciseItem, Sentence, Story, Word } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { mandarinVoices, speak, stopSpeaking, useMandarinVoices } from '../audio/tts'
import { HSK_LEVELS, levelLabel, loadLevel, type HskLevel } from '../lib/lexicon'
import { useLiveQuery } from 'dexie-react-hooks'
import { getPlacement } from '../lib/learner'
import { loadStory, recordRead, sentenceSets, sentenceText, setId, STORY_INDEX, useReaderProgress, type StoryMeta, type Token } from '../lib/stories'
import { knownLexemes } from '../srs/deck'
import { mulberry32, shuffle } from '../lib/rng'
import { SessionRunner } from '../components/SessionRunner'
import { SentenceText } from '../components/ExampleList'
import { WordSheet, type Lookup } from '../components/WordSheet'
import { Zh } from '../components/Zh'
import { Md } from '../components/Md'
import { Button, Card, Icon } from '../components/ui'

const KIND_LABEL: Record<string, string> = { story: 'Stories', dialogue: 'Dialogues', literature: 'Literature' }
const storyPath = (s: { id: string; kind: string }, listening = false) => (s.kind === 'dialogue' && listening ? `/dialogue/${s.id}` : `/story/${s.id}`)

function StoryRow({ s, done, listening }: { s: StoryMeta; done: boolean; listening?: boolean }) {
  return (
    <li>
      <Link to={storyPath(s, listening)} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-paper">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${done ? 'bg-good text-paper' : 'bg-paper text-ink-soft'}`}>
          {done ? <Icon name="check" className="h-5 w-5" /> : <Icon name="book" className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <Zh py={s.title.py} className="block text-lg">
            {s.title.zh}
          </Zh>
          <span className="block text-sm text-ink-soft">
            {s.author ? `${s.title.en} · ${s.author}` : `${s.title.en} · ${s.sentences} sentences`}
          </span>
        </span>
      </Link>
    </li>
  )
}

/** Stories and dialogues by band (or only dialogues, for the Listening page). */
export function Library({ kinds, listening = false }: { kinds: Story['kind'][]; listening?: boolean }) {
  const progress = useReaderProgress()
  const placed = useLiveQuery(async () => (await getPlacement())?.level ?? 'L1', [], 'L1')
  const [kind, setKind] = useState<Story['kind'] | 'all'>(kinds.length > 1 ? 'all' : kinds[0]!)
  const list = STORY_INDEX.filter((s) => (kind === 'all' ? kinds.includes(s.kind) : s.kind === kind))
  const next = list.find((s) => !progress[s.id]?.read && HSK_LEVELS.indexOf(s.level as HskLevel) >= HSK_LEVELS.indexOf(placed as HskLevel)) ?? list.find((s) => !progress[s.id]?.read)
  return (
    <div className="space-y-4">
      {kinds.length > 1 && (
        <div className="flex gap-2" role="group" aria-label="Show">
          {(['all', ...kinds] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={k === kind} className={`min-h-11 rounded-full px-4 py-1.5 text-sm font-bold ${k === kind ? 'bg-red text-paper' : 'border border-line'}`}>
              {k === 'all' ? 'All' : KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}
      {next && (
        <Link to={storyPath(next, listening)} className="flex items-center gap-3 rounded-xl bg-red px-5 py-4 text-paper shadow-md">
          <Icon name="book" className="h-8 w-8" />
          <span>
            <span className="block text-sm opacity-90">Up next · {levelLabel(next.level)}</span>
            <span className="zh block text-xl font-bold">{next.title.zh}</span>
          </span>
        </Link>
      )}
      {HSK_LEVELS.filter((lv) => list.some((s) => s.level === lv)).map((lv) => (
        <Card key={lv}>
          <h2 className="font-kai text-2xl text-red">{levelLabel(lv)}</h2>
          <ul className="mt-2">
            {list
              .filter((s) => s.level === lv)
              .map((s) => (
                <StoryRow key={s.id} s={s} done={!!progress[s.id]?.read} listening={listening} />
              ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}

/** The sentence sets of one band: ten real sentences each, shortest first. */
function SentenceSets() {
  const progress = useReaderProgress()
  const [level, setLevel] = useState<HskLevel>('L1')
  const [count, setCount] = useState<number | null>(null)
  const [shown, setShown] = useState(12)
  useEffect(() => {
    let alive = true
    setCount(null)
    void sentenceSets(level).then((s) => alive && setCount(s.length))
    return () => {
      alive = false
    }
  }, [level])
  return (
    <Card className="space-y-3">
      <h2 className="font-kai text-2xl">Sentence sets</h2>
      <p className="text-sm text-ink-soft">Real sentences from Tatoeba, made only of HSK words of that band and below, ten to a set, shortest first.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Band">
        {HSK_LEVELS.slice(0, 6).map((l) => (
          <button key={l} type="button" onClick={() => (setLevel(l), setShown(12))} aria-pressed={l === level} className={`min-h-11 rounded-full px-4 py-1 text-sm ${l === level ? 'bg-red font-bold text-paper' : 'border border-line'}`}>
            {levelLabel(l)}
          </button>
        ))}
      </div>
      {count === null ? (
        <p className="text-ink-soft">Loading…</p>
      ) : (
        <>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {Array.from({ length: Math.min(count, shown) }, (_, i) => (
              <li key={i}>
                <Link
                  to={`/reader/set/${level}/${i + 1}`}
                  className={`flex h-11 items-center justify-center rounded-lg border-2 ${progress[setId(level, i + 1)]?.read ? 'border-good bg-good/10' : 'border-line hover:border-red'}`}
                  aria-label={`Set ${i + 1}${progress[setId(level, i + 1)]?.read ? ', read' : ''}`}
                >
                  {i + 1}
                </Link>
              </li>
            ))}
          </ul>
          {count > shown && (
            <Button variant="ghost" onClick={() => setShown((n) => n + 24)}>
              More sets ({count - shown} left)
            </Button>
          )}
        </>
      )}
    </Card>
  )
}

export function ReaderPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Reader</h1>
      <p className="text-sm text-ink-soft">
        Tap any word for its pinyin and meaning. Each story ends with a few questions. From HSK 5, the literature shelf has real texts: Tang poems, the
        <i>Analects</i>, Lu Xun, Zhu Ziqing, Xu Zhimo, all in the public domain, with the app’s own translations.
      </p>
      <Library kinds={['story', 'dialogue', 'literature']} />
      <SentenceSets />
    </div>
  )
}

/** A story's HSK words, loading only the bands its tokens name. HSK 7–9 (a 1.2 MB band) waits until a word of it is
 *  tapped: its tokens carry their gloss. */
async function loadWords(tokens: Token[]): Promise<Map<string, Word>> {
  const want = new Set(tokens.flatMap((t) => (t.w && t.lv !== 'L7' ? [t.w] : [])))
  const levels = [...new Set(tokens.flatMap((t) => (t.w && t.lv && t.lv !== 'L7' ? [t.lv] : [])))] as HskLevel[]
  const all = (await Promise.all(levels.map((l) => loadLevel(l)))).flat()
  return new Map(all.filter((w) => want.has(w.id)).map((w) => [w.id, w]))
}

function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => set(!on)} aria-pressed={on} className={`rounded-lg border px-3 py-1.5 ${on ? 'border-red bg-red/10 font-bold text-red' : 'border-line text-ink-soft'}`}>
      {label}
    </button>
  )
}

/** Speaker index → a voice (a second installed voice, or the same voice at another pitch). */
function voiceFor(who: number, fallback?: string) {
  const vs = mandarinVoices()
  if (who <= 0) return { voice: fallback }
  return vs.length > 1 ? { voice: vs[who % vs.length]!.voiceURI } : { voice: fallback, pitch: 1.3 }
}

/** One story or dialogue. `listening`: the transcript starts hidden. */
export function StoryView({ listening = false }: { listening?: boolean }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const s = useSettings()
  const { voices } = useMandarinVoices()
  const progress = useReaderProgress()
  const [story, setStory] = useState<Story | null>(null)
  const [missing, setMissing] = useState(false)
  const [words, setWords] = useState<Map<string, Word>>(new Map())
  const [known, setKnown] = useState<Set<string>>(new Set())
  const [pinyin, setPinyin] = useState<'auto' | 'on' | 'off'>('auto')
  const [glosses, setGlosses] = useState(true)
  const [english, setEnglish] = useState(false)
  const [transcript, setTranscript] = useState(!listening)
  const [popup, setPopup] = useState<Lookup | null>(null)
  const [playing, setPlaying] = useState<number | null>(null)
  const [rate, setRate] = useState(1)
  const stop = useRef(false)

  useEffect(() => {
    let alive = true
    void loadStory(id).then(async (st) => {
      if (!alive) return
      if (!st) return setMissing(true)
      setStory(st)
      const [w, k] = await Promise.all([loadWords(st.sentences.flatMap((x) => x.tokens)), knownLexemes()])
      if (alive) {
        setWords(w)
        setKnown(k)
      }
    })
    return () => {
      alive = false
      stop.current = true
      stopSpeaking()
    }
  }, [id])

  const speakers = useMemo(() => [...new Set(story?.sentences.map((x) => x.speaker).filter(Boolean) ?? [])] as string[], [story])

  const playFrom = (i: number) => {
    if (!story) return
    stop.current = false
    const go = (k: number) => {
      if (stop.current || k >= story.sentences.length) return setPlaying(null)
      setPlaying(k)
      const sent = story.sentences[k]!
      const v = voiceFor(sent.speaker ? speakers.indexOf(sent.speaker) : 0, s.ttsVoice)
      speak(sentenceText(sent.tokens), { rate: s.ttsRate * rate, ...v, onEnd: () => setTimeout(() => go(k + 1), 300) })
    }
    go(i)
  }
  const pause = () => {
    stop.current = true
    stopSpeaking()
    setPlaying(null)
  }

  if (missing) return <NoSuchStory />
  if (!story) return <p className="py-12 text-center text-ink-soft">Opening…</p>
  const hasVoice = voices.length > 0
  const done = progress[story.id]?.read
  const ruby = pinyin === 'on' ? 'always' : pinyin === 'off' ? 'never' : undefined
  const levelIdx = HSK_LEVELS.indexOf(story.level as HskLevel)
  /** The look-up sheet; an HSK 7–9 word's full entry loads on the first tap. */
  const openWord = (t: Token) => {
    const word = t.w ? words.get(t.w) : undefined
    setPopup({ t: t.t, py: t.py, word, gloss: t.g, name: t.name })
    if (t.w && !word && t.lv)
      void loadLevel(t.lv as HskLevel).then((ws) => {
        const w = ws.find((x) => x.id === t.w)
        if (!w) return
        setWords((m) => new Map(m).set(w.id, w))
        setPopup((p) => (p && p.t === t.t ? { ...p, word: w } : p))
      })
  }
  /** A gloss over a word the reader may not know: outside HSK, or above the story's band. */
  const glossFor = (t: Token) => {
    if (!glosses || t.name) return ''
    if (t.g && !t.w) return t.g
    const w = t.w ? words.get(t.w) : undefined
    const lv = t.lv ?? w?.level
    if (lv && HSK_LEVELS.indexOf(lv as HskLevel) > levelIdx) return t.g ?? w?.gloss ?? ''
    return ''
  }
  const paras: number[][] = []
  story.sentences.forEach((x, i) => {
    if (x.para || !paras.length) paras.push([])
    paras[paras.length - 1]!.push(i)
  })

  return (
    <div className="space-y-4 pb-40">
      <Card>
        <Link to={listening ? '/listening' : '/reader'} className="inline-flex min-h-11 min-w-11 items-center text-sm text-red underline">
          {listening ? 'Listening' : 'Reader'}
        </Link>
        <p className="mt-1 text-sm font-bold text-red">
          {levelLabel(story.level)} · {story.kind === 'dialogue' ? 'Dialogue' : story.kind === 'literature' ? 'Literature' : 'Story'}
        </p>
        <h1 className="font-kai text-3xl">
          <Zh py={story.title.py} ruby={ruby}>
            {story.title.zh}
          </Zh>
        </h1>
        <p className="text-ink-soft">{story.title.en}</p>
        {story.source && (
          <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
            <p>
              <span className="zh font-bold">{story.source.author.zh}</span> <span className="text-ink-soft">{story.source.author.en}</span>
            </p>
            <Md text={story.source.about} />
            <p className="text-xs text-ink-soft">
              First published: {story.source.published}. Text: {story.source.edition}, from{' '}
              <a href={story.source.url} className="underline" target="_blank" rel="noreferrer">
                Wikisource
              </a>
              , in the public domain; converted to simplified characters. Translation and notes: this app’s own.
            </p>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {hasVoice &&
            (playing === null ? (
              <Button onClick={() => playFrom(0)}>
                <Icon name="speaker" className="mr-1 inline h-4 w-4" /> Listen
              </Button>
            ) : (
              <Button onClick={pause}>Pause</Button>
            ))}
          {hasVoice && (
            <select value={rate} onChange={(e) => setRate(Number(e.target.value))} className="rounded-lg border border-line bg-paper px-2" aria-label="Speed">
              {[0.6, 0.8, 1, 1.2].map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
          )}
          {transcript && (
            <>
              <button
                type="button"
                onClick={() => setPinyin(pinyin === 'auto' ? 'on' : pinyin === 'on' ? 'off' : 'auto')}
                className="min-h-11 rounded-lg border border-line px-3 py-1.5"
                title={pinyin === 'auto' ? 'Pinyin as in Settings' : undefined}
              >
                Pinyin: {pinyin === 'auto' ? 'auto' : pinyin}
              </button>
              <Toggle on={glosses} set={setGlosses} label="Glosses" />
              <Toggle on={english} set={setEnglish} label="English" />
            </>
          )}
          {!transcript && (
            <Button variant="secondary" onClick={() => setTranscript(true)}>
              Show the transcript
            </Button>
          )}
        </div>
        {listening && !hasVoice && <p className="mt-2 text-sm text-ink-soft">No Mandarin voice is installed, so read the transcript instead. Settings explains how to add one.</p>}
      </Card>

      {transcript ? (
        <Card className="space-y-4">
          {paras.map((p, pi) => (
            <p key={pi} className="zh text-2xl leading-[2.4]" lang="zh-CN">
              {p.map((i) => {
                const sent = story.sentences[i]!
                return (
                  <span key={i} className={playing === i ? 'rounded bg-gold/25' : ''}>
                    {sent.speaker && <b className="mr-1 font-kai text-xl text-red">{sent.speaker}：</b>}
                    {sent.tokens.map((t, ti) => {
                      if (!t.py) return <span key={ti}>{t.t}</span>
                      const g = glossFor(t)
                      return (
                        <span key={ti} className="relative">
                          <button
                            type="button"
                            data-word={t.t}
                            onClick={() => openWord(t)}
                            className={`rounded hover:bg-red/10 ${popup?.t === t.t ? 'bg-red/15' : ''} ${g ? 'underline decoration-dotted decoration-1 underline-offset-8' : ''}`}
                          >
                            <Zh py={t.py} ruby={ruby} known={!!t.w && known.has(t.w)}>
                              {t.t}
                            </Zh>
                          </button>
                          {g && <sup className="font-serif text-xs text-ink-soft"> {g.split(/[,;(]/)[0]!.trim()}</sup>}
                        </span>
                      )
                    })}
                    {english && <span className="block font-serif text-base leading-normal text-ink-soft">{sent.en}</span>}
                    {hasVoice && playing === null && (
                      <button type="button" onClick={() => playFrom(i)} className="mx-1 align-middle text-ink-soft hover:text-red" aria-label="Play from here">
                        <Icon name="speaker" className="inline h-4 w-4" />
                      </button>
                    )}
                  </span>
                )
              })}
            </p>
          ))}
        </Card>
      ) : (
        <Card className="text-center text-ink-soft">Listen first, then answer the questions. The transcript is here when you need it.</Card>
      )}

      <div className="flex justify-center">
        <Button onClick={() => nav(listening ? `/dialogue/${story.id}/quiz` : `/story/${story.id}/quiz`)}>
          {done ? 'Answer the questions again' : `Answer ${story.questions.length} questions`}
        </Button>
      </div>
      {popup && <WordSheet l={popup} onClose={() => setPopup(null)} voice={hasVoice} />}
    </div>
  )
}

/** An old link or a mistyped address: say so rather than "Opening…" for ever. */
function NoSuchStory() {
  return (
    <Card className="mx-auto max-w-md space-y-3 text-center">
      <h1 className="font-kai text-2xl">No such story</h1>
      <p className="text-ink-soft">This link doesn't lead to a story in the library.</p>
      <Link to="/reader">
        <Button>Go to the library</Button>
      </Link>
    </Card>
  )
}

export function StoryQuiz({ listening = false }: { listening?: boolean }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [story, setStory] = useState<Story | null | undefined>(undefined)
  const [round, setRound] = useState(0)
  useEffect(() => {
    void loadStory(id).then(setStory)
  }, [id])
  if (story === null) return <NoSuchStory />
  if (!story) return <p className="py-12 text-center text-ink-soft">Opening…</p>
  return (
    <SessionRunner
      key={round}
      items={story.questions}
      words={new Map()}
      kind={story.kind === 'dialogue' ? 'dialogue' : 'story'}
      onFinish={(end) => recordRead(story.id, end.accuracy, Date.now(), story.kind)}
      onDone={() => nav(listening ? '/listening' : '/reader')}
      onAgain={() => setRound((r) => r + 1)}
      doneLabel={listening ? 'Listening' : 'Reader'}
    />
  )
}

/** Comprehension of a sentence set: five of its sentences, each against the set's other translations. */
function setQuizItems(set: Sentence[], level: string, n: number, seed: number): ExerciseItem[] {
  const rng = mulberry32(seed)
  return shuffle(rng, set)
    .slice(0, 5)
    .map((s) => {
      const others = shuffle(rng, set.filter((x) => x.id !== s.id).map((x) => x.en[0]!))
        .filter((e, i, a) => e !== s.en[0] && a.indexOf(e) === i)
        .slice(0, 3)
      const choices = shuffle(rng, [s.en[0]!, ...others])
      return {
        id: `set:${level}:${n}:${s.id}`, type: 'choice', level: level as ExerciseItem['level'], tags: ['reading'], source: 'generated',
        vocab: [...new Set(s.w.map((x) => x[2]))].slice(0, 6), prompt: { zh: s.zh, py: s.py, instruction: 'What does it mean?' }, choices, answerIndex: choices.indexOf(s.en[0]!),
      } satisfies ExerciseItem
    })
}

/** /reader/set/:level/:n: ten sentences to read (and hear), then five questions. */
export function SentenceSetView() {
  const { level = 'L1', n = '1' } = useParams()
  const nav = useNavigate()
  const st = useSettings()
  const { voices } = useMandarinVoices()
  const [set, setSet] = useState<Sentence[] | null>(null)
  const [shown, setShown] = useState<Set<number>>(new Set())
  const [quiz, setQuiz] = useState<{ items: ExerciseItem[]; round: number } | null>(null)
  useEffect(() => {
    let alive = true
    if (!(HSK_LEVELS as readonly string[]).includes(level)) return setSet([])
    void sentenceSets(level as HskLevel).then((s) => alive && setSet(s[Number(n) - 1] ?? []))
    return () => {
      alive = false
    }
  }, [level, n])
  if (!set) return <p className="py-12 text-center text-ink-soft">Opening…</p>
  if (!set.length) return <p>No such set.</p>
  if (quiz)
    return (
      <SessionRunner
        key={quiz.round}
        items={quiz.items}
        words={new Map()}
        kind="reader-set"
        onFinish={(end) => recordRead(setId(level, Number(n)), end.accuracy, Date.now(), 'set')}
        onDone={() => nav('/reader')}
        onAgain={() => setQuiz({ items: setQuizItems(set, level, Number(n), Date.now()), round: quiz.round + 1 })}
        doneLabel="Reader"
      />
    )
  const hasVoice = voices.length > 0
  return (
    <div className="space-y-4">
      <Card>
        <Link to="/reader" className="inline-flex min-h-11 min-w-11 items-center text-sm text-red underline">
          Reader
        </Link>
        <h1 className="font-kai text-3xl">
          {levelLabel(level)} · set {n}
        </h1>
        <p className="text-sm text-ink-soft">Tap a word for its page; tap the English button to check a sentence.</p>
      </Card>
      <ol className="space-y-3">
        {set.map((s, i) => (
          <li key={s.id}>
            <Card className="space-y-1">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 text-2xl leading-[2.2]">
                  <SentenceText s={s} />
                </p>
                {hasVoice && (
                  <button type="button" onClick={() => speak(s.zh, { rate: st.ttsRate, voice: st.ttsVoice })} className="mt-2 rounded-full p-2 text-red hover:bg-paper" aria-label={`Play sentence ${i + 1}`}>
                    <Icon name="speaker" className="h-5 w-5" />
                  </button>
                )}
              </div>
              {shown.has(i) ? (
                <p className="text-ink-soft">{s.en[0]}</p>
              ) : (
                <button type="button" className="text-sm text-red underline" onClick={() => setShown(new Set([...shown, i]))}>
                  English
                </button>
              )}
            </Card>
          </li>
        ))}
      </ol>
      <Button className="w-full" onClick={() => setQuiz({ items: setQuizItems(set, level, Number(n), Date.now()), round: 0 })}>
        Check yourself: 5 questions
      </Button>
      <p className="text-center text-xs text-ink-soft">
        Sentences from{' '}
        <Link to="/attributions" className="underline">
          Tatoeba
        </Link>{' '}
        (CC BY 2.0 FR).
      </p>
    </div>
  )
}
