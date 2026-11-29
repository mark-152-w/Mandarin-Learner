// Stroke order with hanzi-writer: an animation to watch, and a quiz to write from memory. Stroke data comes from
// public/strokes (hanzi-writer-data, Arphic PL): HSK 1–4 precached in core/, the rest cached on first use.
import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { prefersReducedMotion, useSettings } from '../db/settings'
import { extCharSet } from '../lib/offline'

/** Stroke data for a character: HSK 1–4 characters live in core/ (precached), the rest in ext/ (runtime cache). */
export async function fetchStrokes(c: string): Promise<unknown> {
  const base = import.meta.env.BASE_URL
  // the build lists the ext characters, so each one is asked for once, in the right place (offline, a wrong guess
  // would be a network failure rather than a 404, and would stop the search before it reached the cache)
  const ext = await extCharSet().catch(() => null)
  const dirs = ext ? [ext.has(c) ? 'ext' : 'core'] : ['core', 'ext']
  for (const dir of dirs) {
    try {
      const r = await fetch(`${base}strokes/${dir}/${c}.json`)
      if (r.ok) return r.json()
    } catch (e) {
      if (dir === dirs[dirs.length - 1]) throw e
    }
  }
  throw new Error(`no stroke data for ${c}`)
}

/** Why a character's strokes didn't load: offline with the extended set not downloaded yet, or a plain failure. */
function MissingStrokes({ size, char }: { size: number; char: string }) {
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  return (
    <div
      style={{ width: size, minHeight: size / 2 }}
      className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line p-2 text-center text-xs text-ink-soft"
      role="note"
    >
      <span className="zh text-2xl text-ink" lang="zh-CN">{char}</span>
      {offline ? 'Stroke order is not available offline yet. Settings → Download for offline saves it.' : "The stroke data didn't load."}
    </div>
  )
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || undefined

const colors = () => ({
  strokeColor: css('--ink'),
  radicalColor: css('--red'),
  outlineColor: css('--line'),
  drawingColor: css('--red'),
  highlightColor: css('--accent'),
})

/** Watch a character being written; tap to replay. */
export function StrokeAnimation({ char, size = 160, label }: { char: string; size?: number; label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const writer = useRef<ReturnType<typeof HanziWriter.create> | null>(null)
  const settings = useSettings()
  const reduce = prefersReducedMotion(settings)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    ref.current.innerHTML = ''
    setMissing(false)
    const w = HanziWriter.create(ref.current, char, {
      width: size, height: size, padding: 8, showOutline: true, showCharacter: reduce, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 180,
      charDataLoader: (c, done, fail) =>
        void fetchStrokes(c).then((d) => done(d as never)).catch((e) => (setMissing(true), fail(e))),
      onLoadCharDataError: () => {}, // shown as a note by the component (setMissing)
      ...colors(),
    })
    writer.current = w
    if (!reduce) void w.animateCharacter()
    return () => {
      writer.current = null
    }
  }, [char, size, reduce])
  return (
    <>
      <button
        type="button"
        onClick={() => void writer.current?.animateCharacter()}
        className={`rounded-lg border border-line bg-paper ${missing ? 'hidden' : ''}`}
        aria-label={label ?? `Stroke order of ${char}: replay`}
      >
        <div ref={ref} style={{ width: size, height: size }} className="mi-grid" />
      </button>
      {missing && <MissingStrokes size={size} char={char} />}
    </>
  )
}

export interface QuizResult {
  mistakes: number
  shown: boolean
}

/** Write a character stroke by stroke from memory. "Show me" animates it and counts as not knowing it. */
export function WriteQuiz({ char, onDone, disabled, size = 240 }: { char: string; onDone: (r: QuizResult) => void; disabled?: boolean; size?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const writer = useRef<ReturnType<typeof HanziWriter.create> | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const [mistakes, setMistakes] = useState(0)
  const [missing, setMissing] = useState(false)
  const shown = useRef(false)
  useEffect(() => {
    if (!ref.current) return
    ref.current.innerHTML = ''
    shown.current = false
    setMistakes(0)
    setMissing(false)
    const w = HanziWriter.create(ref.current, char, {
      width: size, height: size, padding: 12, showOutline: false, showCharacter: false, showHintAfterMisses: 3, highlightOnComplete: true,
      charDataLoader: (c, ok, fail) =>
        void fetchStrokes(c).then((d) => ok(d as never)).catch((e) => (setMissing(true), fail(e))),
      onLoadCharDataError: () => {}, // shown as a note by the component (setMissing)
      ...colors(),
    })
    writer.current = w
    void w.quiz({
      onMistake: (s) => setMistakes(s.totalMistakes),
      onComplete: (s) => done.current({ mistakes: s.totalMistakes, shown: shown.current }),
    })
    return () => {
      writer.current = null
    }
  }, [char, size])
  const show = () => {
    shown.current = true
    writer.current?.cancelQuiz()
    void writer.current?.showOutline()
    void writer.current?.animateCharacter({ onComplete: () => done.current({ mistakes, shown: true }) })
  }
  if (missing)
    return (
      <div className="flex flex-col items-center gap-3">
        <MissingStrokes size={size} char={char} />
        {!disabled && (
          <button type="button" onClick={() => done.current({ mistakes: 0, shown: true })} className="min-h-11 rounded-lg border border-line px-3 hover:border-red">
            Skip this one
          </button>
        )}
      </div>
    )
  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={ref} style={{ width: size, height: size, touchAction: 'none' }} className="mi-grid rounded-lg border-2 border-line bg-paper" aria-label={`Write the character here, stroke by stroke`} role="img" />
      <div className="flex items-center gap-3 text-sm text-ink-soft">
        <span>
          {mistakes} stroke mistake{mistakes === 1 ? '' : 's'}
        </span>
        {!disabled && (
          <button type="button" onClick={show} className="min-h-11 rounded-lg border border-line px-3 hover:border-red">
            Show me
          </button>
        )}
      </div>
    </div>
  )
}
