// A word's page: everything the data knows about it, plus the learner's own history with it.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Sentence, Word } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { useMandarinVoices, speak } from '../audio/tts'
import { HSK_LEVELS, levelLabel, loadChars, loadIndex, loadLevel, type HanChar, type IndexRow } from '../lib/lexicon'
import { loadSentences, examplesFor } from '../lib/sentences'
import { addWord, attemptsOf, wordState, type WordState } from '../srs/deck'
import { confusionsOf } from '../srs/confusion'
import { getHook, setHook, wordLapses } from '../srs/leech'
import { componentsOf } from '../engine/generators'
import { StrokeAnimation } from '../components/Strokes'
import { ExampleList } from '../components/ExampleList'
import { Py, Zh } from '../components/Zh'
import { Button, Card, Icon } from '../components/ui'
import { FEATURES } from '../features'

const ETYM: Record<string, string> = {
  pictographic: 'a picture of the thing',
  ideographic: 'its parts together suggest the meaning',
  pictophonetic: 'a meaning part plus a sound part (形声字)',
}

async function findWord(id: string): Promise<Word | undefined> {
  const idx = await loadIndex()
  const row = idx.find((r) => r[0] === id)
  if (!row) return undefined
  return (await loadLevel(row[3] as (typeof HSK_LEVELS)[number])).find((w) => w.id === id)
}

function CharCard({ c, chars, index }: { c: HanChar; chars: Map<string, HanChar>; index: Map<string, IndexRow> }) {
  const parts = componentsOf(c)
  const sem = c.etym?.semantic
  const pho = c.etym?.phonetic
  return (
    <Card className="space-y-2">
      <div className="flex items-start gap-4">
        <StrokeAnimation char={c.c} size={128} />
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <p>
            <span className="zh text-2xl">{c.c}</span> <span className="text-ink-soft">{c.pinyin.join(', ')}</span>
          </p>
          {c.def && <p>{c.def}</p>}
          <p className="text-ink-soft">
            {c.strokes} strokes · radical <span className="zh text-base text-ink">{c.radical}</span>
          </p>
          {c.etym && (
            <p>
              <span className="text-ink-soft">How it's built: </span>
              {ETYM[c.etym.type] ?? c.etym.type}
              {c.etym.hint ? `. ${c.etym.hint}` : ''}
            </p>
          )}
          {(sem || pho) && (
            <p>
              {sem && (
                <>
                  meaning part <span className="zh text-base">{sem}</span>
                  {chars.get(sem)?.def ? ` (${chars.get(sem)!.def.split(/[;,]/)[0]})` : ''}
                </>
              )}
              {sem && pho ? ' · ' : ''}
              {pho && (
                <>
                  sound part <span className="zh text-base">{pho}</span>
                  {chars.get(pho)?.pinyin.length ? ` (${chars.get(pho)!.pinyin.join(', ')})` : ''}
                </>
              )}
            </p>
          )}
          {!c.etym && parts.length > 0 && (
            <p>
              <span className="text-ink-soft">Parts: </span>
              {parts.map((p, i) => (
                <span key={i}>
                  {i ? ' + ' : ''}
                  <span className="zh text-base">{p}</span>
                  {chars.get(p)?.def ? ` (${chars.get(p)!.def.split(/[;,]/)[0]})` : ''}
                </span>
              ))}
            </p>
          )}
          {c.wu?.length ? (
            <p>
              <span className="text-ink-soft">Shanghainese: </span>
              {c.wu.map((r) => r.r).join(', ')} <span className="text-xs text-ink-soft">(Wiktionary; no recording yet)</span>
            </p>
          ) : null}
        </div>
      </div>
      {c.inWords.length > 1 && (
        <p className="text-sm">
          <span className="text-ink-soft">Also in: </span>
          {c.inWords.slice(0, 8).map((w, i) => (
            <span key={w}>
              {i ? ' · ' : ''}
              <Link to={`/word/${encodeURIComponent(w)}`} className="zh text-base underline decoration-dotted">
                {w}
              </Link>
              {index.get(w) ? <span className="text-ink-soft"> {index.get(w)![2]}</span> : null}
            </span>
          ))}
        </p>
      )}
    </Card>
  )
}

function HookEditor({ lex }: { lex: string }) {
  const [text, setText] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => void getHook(lex).then(setText), [lex])
  if (text === null) return null
  return (
    <div className="space-y-1">
      <label htmlFor="hook" className="text-sm font-bold">
        Your memory hook
      </label>
      <textarea id="hook" value={text} onChange={(e) => (setText(e.target.value), setSaved(false))} rows={2} className="w-full rounded-lg border border-line bg-paper px-3 py-2" />
      <Button variant="secondary" onClick={() => void setHook(lex, text).then(() => setSaved(true))}>
        {saved ? 'Saved' : 'Save'}
      </Button>
    </div>
  )
}

export default function WordPage() {
  const { id: raw = '' } = useParams()
  const id = decodeURIComponent(raw)
  const settings = useSettings()
  const { voices } = useMandarinVoices()
  const [w, setW] = useState<Word | null | undefined>(undefined)
  const [chars, setChars] = useState<Map<string, HanChar>>(new Map())
  const [index, setIndex] = useState<Map<string, IndexRow>>(new Map())
  const [examples, setExamples] = useState<Sentence[]>([])
  const [state, setState] = useState<WordState | null>(null)
  const [history, setHistory] = useState<{ n: number; ok: number }>({ n: 0, ok: 0 })
  const [mixups, setMixups] = useState<{ lex: string; n: number }[]>([])
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    void (async () => {
      const word = await findWord(id)
      if (!alive) return
      setW(word ?? null)
      if (!word) return
      const [cs, idx] = await Promise.all([loadChars(), loadIndex()])
      setChars(cs)
      setIndex(new Map(idx.map((r) => [r[0], r])))
      // a sentence with this word is at its band or above: look there, and one band further
      const i = HSK_LEVELS.indexOf(word.level as (typeof HSK_LEVELS)[number])
      const ss = (await Promise.all(HSK_LEVELS.slice(i, i + 2).map(loadSentences))).flat()
      if (alive) setExamples(examplesFor(word.id, ss, 5))
    })()
    return () => {
      alive = false
    }
  }, [id])
  useEffect(() => {
    void (async () => {
      setState(await wordState(id))
      const a = await attemptsOf(id)
      setHistory({ n: a.length, ok: a.filter((x) => x.correct).length })
      setMixups(await confusionsOf(id))
    })()
  }, [id, tick])

  if (w === undefined) return <p className="py-12 text-center text-ink-soft">Loading…</p>
  if (w === null)
    return (
      <Card className="text-center">
        <p>
          <span className="zh text-2xl">{id}</span> isn't in the HSK word list.
        </p>
        <Link to="/dictionary" className="text-red underline">
          Search the dictionary
        </Link>
      </Card>
    )

  const play = () => speak(w.hanzi, { rate: settings.ttsRate, voice: settings.ttsVoice })
  const lapses = state ? wordLapses(state.cards, w.id) : 0
  return (
    <div className="space-y-4">
      <Card lattice className="space-y-3">
        <div className="flex flex-wrap items-end gap-4">
          <h1 className="font-kai text-7xl leading-none">
            <Zh>{w.hanzi}</Zh>
          </h1>
          {settings.showTrad && w.trad && (
            <span className="zh text-3xl text-ink-soft" title="Traditional">
              {w.trad}
            </span>
          )}
          <span className="ml-auto rounded-full border border-line px-3 py-1 text-sm">{levelLabel(w.level)}</span>
        </div>
        <div className="flex items-center gap-3">
          <Py className="text-3xl">{w.pinyin}</Py>
          {voices.length > 0 && (
            <button type="button" onClick={play} className="text-red" aria-label="Play">
              <Icon name="speaker" className="h-7 w-7" />
            </button>
          )}
        </div>
        <ol className="list-decimal space-y-0.5 pl-5">
          {w.meanings.slice(0, 8).map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ol>
        {w.classifiers?.length ? (
          <p className="text-sm">
            <span className="text-ink-soft">Measure word{w.classifiers.length > 1 ? 's' : ''}: </span>
            {w.classifiers.map((c, i) => (
              <span key={c}>
                {i ? ', ' : ''}
                <Link to={`/word/${encodeURIComponent(c)}`} className="zh text-lg underline decoration-dotted">
                  {c}
                </Link>
              </span>
            ))}
          </p>
        ) : null}
        {w.readings?.length ? (
          <div className="rounded-lg border border-line p-3 text-sm">
            <p className="font-bold">Other readings</p>
            {w.readings.map((r) => (
              <p key={r.num}>
                <Py className="text-lg">{r.pinyin}</Py>: {r.meanings.slice(0, 4).join('; ')}
              </p>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {FEATURES.has('write') && (
            <Link to={`/write/${encodeURIComponent(w.id)}`}>
              <Button>Write it</Button>
            </Link>
          )}
          {FEATURES.has('vocab') && state && !state.cards.length && (
            <Button variant="secondary" onClick={() => void addWord(w.id, Date.now(), voices.length > 0).then(() => setTick((t) => t + 1))}>
              Add to my deck
            </Button>
          )}
          {state?.cards.length ? <span className="self-center text-sm text-ink-soft">{state.known ? 'Known ✓' : state.learning ? 'Learning' : 'In your deck'}</span> : null}
        </div>
      </Card>

      {w.chars.map((c) => chars.get(c) && <CharCard key={c} c={chars.get(c)!} chars={chars} index={index} />)}

      {examples.length > 0 && (
        <Card>
          <h2 className="mb-2 font-kai text-2xl">Examples</h2>
          <ExampleList sentences={examples} lex={w.id} />
        </Card>
      )}

      {(history.n > 0 || mixups.length > 0 || !!state?.cards.length) && (
        <Card className="space-y-2 text-sm">
          <h2 className="font-kai text-2xl">You and this word</h2>
          {history.n > 0 && (
            <p>
              Answered {history.n} time{history.n === 1 ? '' : 's'}, {Math.round((100 * history.ok) / history.n)}% right.
              {lapses ? ` Forgotten ${lapses} time${lapses === 1 ? '' : 's'} after learning it.` : ''}
            </p>
          )}
          {mixups.length > 0 && (
            <p>
              Often mixed up with{' '}
              {mixups.slice(0, 3).map((m, i) => (
                <span key={m.lex}>
                  {i ? ', ' : ''}
                  <Link to={`/word/${encodeURIComponent(m.lex)}`} className="zh text-base underline">
                    {m.lex}
                  </Link>{' '}
                  ({m.n}×)
                </span>
              ))}
              .
            </p>
          )}
          {state?.cards.length ? <HookEditor lex={w.id} /> : null}
        </Card>
      )}
    </div>
  )
}
