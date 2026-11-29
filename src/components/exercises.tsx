// Renderers for every exercise type. Each calls onSubmit once with a grader Response.
// Desktop shortcuts: Enter submits, 1–4 pick choices, Space plays audio (outside text fields).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExerciseItem } from '../types/content.gen'
import { useSettings } from '../db/settings'
import { choiceOptions, normalizeHanzi, type Response, type Verdict } from '../engine/grader'
import { speak } from '../audio/tts'
import { listenOnce, recognitionSupported } from '../audio/speech'
import { sound } from '../audio/sound'
import { isHan, numToMark, toneOf } from '../lib/pinyin'
import { seeded, shuffle } from '../lib/rng'
import { Md } from './Md'
import { WuAudio, WuContour, WuText } from './Wu'
import { Zh } from './Zh'
import { ToneContour, TONE_LABEL } from './ToneContour'
import { WriteQuiz } from './Strokes'
import { Button, Icon } from './ui'

export interface ViewProps {
  item: ExerciseItem
  /** Set once graded: the view shows the outcome and ignores input. */
  verdict: Verdict | null
  onSubmit: (r: Response) => void
  /** How many times this item was already shown in the session: a retry shuffles its options anew. */
  attempt?: number
}

const seedFor = (item: ExerciseItem, attempt = 0) => seeded(attempt ? `${item.id}#${attempt}` : item.id)
const inField = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
const HAN = /\p{Script=Han}/u

function useKeys(handler: (e: KeyboardEvent) => void, active: boolean) {
  const h = useRef(handler)
  h.current = handler
  useEffect(() => {
    if (!active) return
    const k = (e: KeyboardEvent) => h.current(e)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [active])
}

export function useSpeaker(text?: string, auto = false) {
  const s = useSettings()
  const play = (slow = false) => text && speak(text, { rate: slow ? s.ttsRate * 0.6 : s.ttsRate, voice: s.ttsVoice })
  useEffect(() => {
    if (auto && text) {
      const t = setTimeout(() => speak(text, { rate: s.ttsRate, voice: s.ttsVoice }), 250)
      return () => clearTimeout(t)
    }
  }, [text, auto, s.ttsRate, s.ttsVoice])
  return play
}

export function PlayButtons({ play }: { play: (slow?: boolean) => void }) {
  return (
    <div className="flex justify-center gap-3">
      <button type="button" onClick={() => play()} className="flex h-16 w-16 items-center justify-center rounded-full bg-red text-paper" aria-label="Play (Space)">
        <Icon name="speaker" className="h-8 w-8" />
      </button>
      <button type="button" onClick={() => play(true)} className="flex h-16 items-center rounded-full border border-line px-4 text-sm text-ink-soft" aria-label="Play slower">
        slower
      </button>
    </div>
  )
}

/** Instruction, the Chinese prompt (with ruby per the settings and the cloze gap), and its English. */
export function Prompt({ item }: { item: ExerciseItem }) {
  const p = item.prompt
  const big = p.zh && [...p.zh].filter(isHan).length <= 4
  const gap = p.zh?.includes('___')
  return (
    <div className="space-y-2 text-center">
      {p.instruction && <p className="text-sm font-bold uppercase tracking-wide text-ink-soft">{p.instruction}</p>}
      {p.zh &&
        (gap ? (
          <p className="zh text-3xl leading-relaxed">
            {p.zh.split('___').flatMap((s, i) => {
              const py = p.py?.split('___')[i]?.trim()
              const part = <Zh key={`p${i}`} py={py || undefined}>{s}</Zh>
              return i ? [<span key={`g${i}`} className="mx-1 inline-block min-w-10 border-b-2 border-red">&nbsp;</span>, part] : [part]
            })}
          </p>
        ) : (
          <p className={big ? 'font-kai text-6xl leading-tight' : 'text-3xl leading-relaxed'}>
            <Zh py={item.type === 'pinyin' || item.type === 'tone' ? undefined : p.py}>{p.zh}</Zh>
          </p>
        ))}
      {item.type === 'write' && p.py && <p className="text-2xl">{p.py}</p>}
      {p.wu && (
        <div className="space-y-1">
          <p className={[...p.wu].filter(isHan).length <= 4 ? 'text-5xl leading-snug' : 'text-3xl leading-relaxed'}>
            <WuText wu={p.wu} rom={p.wuRom} showRom={item.type !== 'wugniu'} />
          </p>
          {p.wuRom && item.type !== 'wugniu' && <WuContour rom={p.wuRom} />}
          <WuAudio id={p.wuAudio} />
        </div>
      )}
      {p.en && <p className="text-lg text-ink-soft">{p.en}</p>}
    </div>
  )
}

function ChoiceView({ item, verdict, onSubmit, audio, attempt }: ViewProps & { audio?: boolean }) {
  const options = useMemo(() => {
    const rng = seedFor(item, attempt)
    const o = choiceOptions(item, rng)
    return item.choices && attempt ? shuffle(rng, o) : o
  }, [item, attempt])
  const [picked, setPicked] = useState<string | null>(null)
  const play = useSpeaker(item.prompt.audio, audio)
  const choose = (o: string) => {
    if (verdict) return
    setPicked(o)
    onSubmit({ kind: 'choice', value: o })
  }
  useKeys((e) => {
    const n = Number(e.key)
    if (n >= 1 && n <= options.length && !inField(e)) choose(options[n - 1]!)
    if (e.key === ' ' && audio && !inField(e)) {
      e.preventDefault()
      play()
    }
  }, !verdict)
  const correct = verdict?.expected
  return (
    <div className="space-y-4">
      {audio ? <PlayButtons play={play} /> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o, i) => {
          const right = verdict && (o === correct || (HAN.test(o) && normalizeHanzi(o) === normalizeHanzi(correct ?? '')))
          const wrong = verdict && picked === o && !right
          return (
            <button
              key={o}
              type="button"
              onClick={() => choose(o)}
              disabled={!!verdict}
              className={`flex min-h-14 items-center gap-3 rounded-lg border-2 bg-paper px-4 py-2 text-left transition ${right ? 'border-good' : wrong ? 'anim-shake border-bad' : 'border-line hover:border-red'}`}
            >
              <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded border border-line text-xs text-ink-soft sm:flex">{i + 1}</span>
              {HAN.test(o) ? <Zh className="font-kai text-3xl">{o}</Zh> : <span className="text-lg">{o}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Live pinyin: "ni3 hao3" shows as nǐ hǎo while typing. */
export function markLive(text: string): string {
  return text.replace(/([a-zA-ZüÜvV:]+)([0-5])/g, (_, s: string, d: string) => numToMark(`${s}${d}`))
}

function PinyinView({ verdict, onSubmit }: ViewProps) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const submit = () => text.trim() && onSubmit({ kind: 'text', text })
  // a tone button appends its number to the syllable being typed
  const addTone = (t: number) => {
    setText((x) => x.replace(/\s*$/, '') + String(t) + ' ')
    ref.current?.focus()
  }
  const preview = markLive(text)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!verdict) submit()
      }}
      className="space-y-3"
    >
      <input
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        readOnly={!!verdict}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="e.g. ni3 hao3"
        aria-label="Your answer"
        className={`w-full rounded-lg border-2 bg-paper px-4 py-3 text-center text-2xl outline-none ${verdict ? (verdict.correct ? 'border-good' : 'border-bad') : 'border-line focus:border-red'}`}
      />
      <p className="min-h-7 text-center text-xl" aria-live="polite">
        {preview !== text && preview}
      </p>
      {!verdict && (
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Add a tone to the last syllable">
          {[1, 2, 3, 4, 5].map((t) => (
            <button key={t} type="button" onClick={() => addTone(t)} className="flex min-h-11 flex-col items-center justify-center rounded-lg border border-line bg-paper hover:border-red" aria-label={`Add ${TONE_LABEL[t]}`}>
              <ToneContour tone={t} size={22} />
              <span className="text-xs text-ink-soft">{t === 5 ? 'neutral' : t}</span>
            </button>
          ))}
        </div>
      )}
      {!verdict && (
        <Button type="submit" className="w-full" disabled={!text.trim()}>
          Check
        </Button>
      )}
    </form>
  )
}

function HanziTypedView({ item, verdict, onSubmit, audio }: ViewProps & { audio?: boolean }) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const play = useSpeaker(item.prompt.audio, audio)
  useEffect(() => ref.current?.focus(), [])
  useKeys((e) => {
    if (e.key === ' ' && audio && !inField(e)) {
      e.preventDefault()
      play()
    }
  }, !verdict)
  return (
    <div className="space-y-4">
      {audio ? <PlayButtons play={play} /> : null}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!verdict && text.trim()) onSubmit({ kind: 'text', text })
        }}
        className="space-y-2"
      >
        <input
          ref={ref}
          lang={item.type === 'wugniu' ? 'wuu-Latn' : 'zh-CN'}
          autoCapitalize="none"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={!!verdict}
          autoComplete="off"
          placeholder={item.type === 'dictation' ? 'characters (any keyboard) or pinyin' : item.type === 'wugniu' ? 'Wugniu, e.g. non hau' : 'type in Chinese'}
          aria-label="Your answer"
          className={`zh w-full rounded-lg border-2 bg-paper px-4 py-3 text-center text-2xl outline-none ${verdict ? (verdict.correct ? 'border-good' : 'border-bad') : 'border-line focus:border-red'}`}
        />
        {!verdict && (
          <Button type="submit" className="w-full" disabled={!text.trim()}>
            Check
          </Button>
        )}
      </form>
    </div>
  )
}

/** One row of tone buttons per syllable, with contours; the audio plays the word. */
function ToneView({ item, verdict, onSubmit }: ViewProps) {
  const syl = item.syllables ?? []
  const [picked, setPicked] = useState<(number | null)[]>(() => syl.map(() => null))
  const play = useSpeaker(item.prompt.audio, true)
  useKeys((e) => {
    if (e.key === ' ' && !inField(e)) {
      e.preventDefault()
      play()
    }
  }, !verdict)
  const set = (i: number, t: number) => {
    if (verdict) return
    const next = picked.map((x, j) => (j === i ? t : x))
    setPicked(next)
    sound.tap()
    if (next.every((x) => x !== null)) onSubmit({ kind: 'tones', tones: next as number[] })
  }
  return (
    <div className="space-y-4">
      {item.prompt.audio && <PlayButtons play={play} />}
      {syl.map((x, i) => {
        const res = verdict?.tones?.[i]
        return (
          <div key={i} className="space-y-1">
            <p className="text-center text-sm text-ink-soft">
              {syl.length > 1 && `Syllable ${i + 1}: `}
              {x.hz && <span className="zh text-lg text-ink">{x.hz}</span>} {x.s}
            </p>
            <div className="grid grid-cols-5 gap-2" role="group" aria-label={`Tone of syllable ${i + 1}`}>
              {[1, 2, 3, 4, 5].map((t) => {
                const chosen = picked[i] === t
                const right = verdict && (t === x.t || (res?.ok && chosen))
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={!!verdict}
                    onClick={() => set(i, t)}
                    aria-pressed={chosen}
                    aria-label={`${numToMark(`${x.s}${t}`)}, ${TONE_LABEL[t]}`}
                    className={`flex min-h-14 flex-col items-center justify-center rounded-lg border-2 bg-paper ${right ? 'border-good' : verdict && chosen ? 'anim-shake border-bad' : chosen ? 'border-red' : 'border-line hover:border-red'}`}
                  >
                    <ToneContour tone={t} size={30} />
                    <span className={`text-sm tone-${t}`}>{numToMark(`${x.s}${t}`)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function WriteView({ item, verdict, onSubmit }: ViewProps) {
  const ch = item.target?.char ?? ''
  const submitted = useRef(false)
  return (
    <WriteQuiz
      char={ch}
      disabled={!!verdict}
      onDone={(r) => {
        if (submitted.current || verdict) return
        submitted.current = true
        onSubmit({ kind: 'write', mistakes: r.mistakes, shown: r.shown })
      }}
    />
  )
}

function MatchView({ item, verdict, onSubmit, attempt }: ViewProps) {
  const pairs = useMemo(() => item.pairs ?? [], [item.pairs])
  const [left, right] = useMemo(() => {
    const rng = seedFor(item, attempt)
    return [shuffle(rng, pairs.map((p, i) => ({ text: p[0]!, i }))), shuffle(rng, pairs.map((p, i) => ({ text: p[1]!, i })))]
  }, [item, attempt, pairs])
  const [sel, setSel] = useState<number | null>(null)
  const [doneL, setDoneL] = useState<Set<number>>(new Set())
  const [doneR, setDoneR] = useState<Set<number>>(new Set())
  const [bad, setBad] = useState<number | null>(null)
  const mistakes = useRef(0)
  const pick = (r: number) => {
    if (sel === null || verdict) return
    const ok = pairs[r]![1] === pairs[sel]![1]
    if (ok) {
      sound.tap()
      const l = new Set(doneL).add(sel)
      setDoneL(l)
      setDoneR(new Set(doneR).add(r))
      setSel(null)
      if (l.size === pairs.length) onSubmit({ kind: 'match', mistakes: mistakes.current })
    } else {
      mistakes.current++
      setBad(r)
      setTimeout(() => setBad(null), 400)
    }
  }
  const cls = (done: boolean, active: boolean, shaking: boolean) =>
    `min-h-12 w-full rounded-lg border-2 px-3 py-2 transition ${done ? 'border-good opacity-40' : active ? 'border-red bg-paper' : shaking ? 'anim-shake border-bad' : 'border-line bg-paper hover:border-red'}`
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-2">
        {left.map((l) => (
          <button key={l.i} type="button" disabled={doneL.has(l.i)} onClick={() => setSel(l.i)} className={cls(doneL.has(l.i), sel === l.i, false)}>
            <Zh className="font-kai text-2xl">{l.text}</Zh>
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {right.map((r) => (
          <button key={r.i} type="button" disabled={doneR.has(r.i)} onClick={() => pick(r.i)} className={cls(doneR.has(r.i), false, bad === r.i)}>
            {r.text}
          </button>
        ))}
      </div>
    </div>
  )
}

function TilesView({ item, verdict, onSubmit, attempt }: ViewProps) {
  const bank = useMemo(() => shuffle(seedFor(item, attempt), (item.tiles ?? []).map((t, i) => ({ t, i }))), [item, attempt])
  const [chosen, setChosen] = useState<number[]>([])
  const submit = () => chosen.length && onSubmit({ kind: 'tiles', tiles: chosen.map((i) => item.tiles![i]!) })
  useKeys((e) => e.key === 'Enter' && submit(), !verdict)
  return (
    <div className="space-y-4">
      <div className={`flex min-h-16 flex-wrap gap-2 rounded-lg border-2 border-dashed p-2 ${verdict ? (verdict.correct ? 'border-good' : 'border-bad') : 'border-line'}`}>
        {chosen.map((i) => (
          <button key={i} type="button" disabled={!!verdict} onClick={() => setChosen(chosen.filter((x) => x !== i))} className="rounded-lg border border-red bg-paper px-3 py-2">
            <Zh className="text-xl">{item.tiles![i]!}</Zh>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {bank.map(({ t, i }) => (
          <button key={i} type="button" disabled={!!verdict || chosen.includes(i)} onClick={() => setChosen([...chosen, i])} className="rounded-lg border border-line bg-paper px-3 py-2 disabled:opacity-30">
            <Zh className="text-xl">{t}</Zh>
          </button>
        ))}
      </div>
      {!verdict && (
        <Button className="w-full" disabled={!chosen.length} onClick={submit}>
          Check
        </Button>
      )}
    </div>
  )
}

function FindErrorView({ item, verdict, onSubmit }: ViewProps) {
  const tokens = item.tokens ?? []
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {tokens.map((w, i) => (
        <button
          key={i}
          type="button"
          disabled={!!verdict}
          onClick={() => {
            setPicked(i)
            onSubmit({ kind: 'index', index: i })
          }}
          className={`rounded-lg border-2 bg-paper px-3 py-2 ${verdict && i === item.errorIndex ? 'border-bad' : verdict && i === picked ? 'border-line opacity-60' : 'border-line hover:border-red'}`}
        >
          <Zh className="text-2xl">{w}</Zh>
        </button>
      ))}
    </div>
  )
}

function SelfGradedView({ item, verdict, onSubmit }: ViewProps) {
  const settings = useSettings()
  const [shown, setShown] = useState(false)
  const [heard, setHeard] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const play = useSpeaker(item.prompt.audio, !!item.prompt.audio)
  // opt-in: the browser's recognition says what it heard (the learner still judges)
  const canCheck = settings.speechCheck && recognitionSupported() && !!item.prompt.audio
  const target = item.prompt.audio ? normalizeHanzi(item.prompt.audio) : ''
  return (
    <div className="space-y-3">
      {item.prompt.audio ? <PlayButtons play={play} /> : null}
      {canCheck && !verdict && (
        <Button
          variant="secondary"
          className="w-full"
          disabled={listening}
          onClick={() => {
            setListening(true)
            void listenOnce().then((t) => {
              setHeard(t)
              setListening(false)
              setShown(true)
            })
          }}
        >
          {listening ? 'Listening…' : 'Say it: the browser will check'}
        </Button>
      )}
      {heard !== null && (
        <p className={`text-center ${normalizeHanzi(heard) === target ? 'text-good' : 'text-ink-soft'}`} role="status">
          {heard ? `Heard: ${heard}` : 'Nothing was heard.'} {heard && normalizeHanzi(heard) === target ? '(a match)' : ''}
        </p>
      )}
      {!shown ? (
        <Button className="w-full" onClick={() => setShown(true)}>
          Show the model answer
        </Button>
      ) : (
        <>
          <div className="rounded-lg border border-line bg-paper p-3">
            <p className="text-sm text-ink-soft">Model answer</p>
            <Md text={item.model ?? ''} className="text-xl" />
          </div>
          {!verdict && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => onSubmit({ kind: 'self', ok: false })}>
                Not yet
              </Button>
              <Button onClick={() => onSubmit({ kind: 'self', ok: true })}>I got it</Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function ExerciseView(props: ViewProps) {
  const t = props.item.type
  const audioOnly = t === 'listen-choose' || t === 'dictation'
  return (
    <div className="space-y-6">
      {!audioOnly && <Prompt item={props.item} />}
      {audioOnly && props.item.prompt.instruction && <p className="text-center text-sm font-bold uppercase tracking-wide text-ink-soft">{props.item.prompt.instruction}</p>}
      {t === 'choice' || t === 'choice-reason' || t === 'hanzi-pick' || t === 'measure-word' ? <ChoiceView {...props} /> : null}
      {t === 'listen-choose' ? <ChoiceView {...props} audio /> : null}
      {t === 'pinyin' ? <PinyinView {...props} /> : null}
      {t === 'cloze' ? (props.item.distractors?.length ? <ChoiceView {...props} /> : <HanziTypedView {...props} />) : null}
      {t === 'wugniu' ? <HanziTypedView {...props} /> : null}
      {t === 'dictation' ? <HanziTypedView {...props} audio /> : null}
      {t === 'tone' ? <ToneView {...props} /> : null}
      {t === 'write' ? <WriteView {...props} /> : null}
      {t === 'match' ? <MatchView {...props} /> : null}
      {t === 'tiles' ? <TilesView {...props} /> : null}
      {t === 'find-error' ? <FindErrorView {...props} /> : null}
      {t === 'self-graded' ? <SelfGradedView {...props} /> : null}
    </div>
  )
}

/** A tone mark's contour, for explanations: "mǎ" → 3. */
export const toneOfSyllable = toneOf
