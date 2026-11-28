// Listening: dictation, shadowing, the voice's speed, and dialogues heard with two voices before the transcript.
// Everything here needs a Mandarin voice except reading the dialogues.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { ExerciseItem, Sentence } from '../types/content.gen'
import { updateSettings, useSettings } from '../db/settings'
import { useMandarinVoices } from '../audio/tts'
import { recognitionSupported } from '../audio/speech'
import { learnerLevel } from '../lib/learner'
import { sentencesUpTo } from '../lib/sentences'
import { mulberry32, shuffle, type Rng } from '../lib/rng'
import { dictationItem } from '../engine/generators'
import { SessionRunner } from '../components/SessionRunner'
import { VoiceHelp } from '../components/VoiceHelp'
import { Card } from '../components/ui'
import { Library } from './Reader'

const MODES = [
  { id: 'dictation', title: 'Dictation', detail: 'Hear a sentence, type it in characters or pinyin; the mistakes are marked word by word.' },
  { id: 'shadow', title: 'Shadowing', detail: 'Hear a sentence, say it aloud straight after, then check yourself against the text.' },
]

/** Short sentences of the learner's bands: long enough to be a sentence, short enough to hold in mind. */
function listenable(pool: Sentence[], rng: Rng, n: number, max = 12): Sentence[] {
  return shuffle(rng, pool.filter((s) => {
    const len = [...s.zh].length
    return len >= 4 && len <= max
  })).slice(0, n)
}

export function shadowItem(s: Sentence): ExerciseItem {
  return {
    id: `ls:shadow:${s.id}`, type: 'self-graded', level: s.lv as ExerciseItem['level'], tags: ['listening', 'speaking'], source: 'generated',
    prompt: { audio: s.zh, en: s.en[0], instruction: 'Listen, say it aloud, then check' },
    model: `{{zh:${s.zh}|${s.py}}}`,
  }
}

export function ListeningPage() {
  const s = useSettings()
  const { voices, ready } = useMandarinVoices()
  const hasVoice = voices.length > 0
  return (
    <div className="space-y-4">
      <h1 className="font-kai text-3xl">Listening</h1>
      {ready && !hasVoice && <VoiceHelp />}
      {hasVoice && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => (
              <Link key={m.id} to={`/listen/${m.id}`} className="block">
                <Card className="h-full transition hover:border-red">
                  <h2 className="font-kai text-xl">{m.title}</h2>
                  <p className="text-sm text-ink-soft">
                    {m.detail}
                    {m.id === 'shadow' && s.speechCheck && recognitionSupported() ? ' Your browser can also check what you said.' : ''}
                  </p>
                </Card>
              </Link>
            ))}
            <Link to="/trainer/tones" className="block">
              <Card className="h-full transition hover:border-red">
                <h2 className="font-kai text-xl">Tones</h2>
                <p className="text-sm text-ink-soft">Hear syllables and pairs and pick their tones (the tone trainer).</p>
              </Card>
            </Link>
          </div>
          <Card className="flex flex-wrap items-center gap-3">
            <label htmlFor="rate" className="font-bold">
              Voice speed
            </label>
            <input
              id="rate"
              type="range"
              min={0.5}
              max={1.3}
              step={0.1}
              value={s.ttsRate}
              onChange={(e) => void updateSettings({ ttsRate: Number(e.target.value) })}
              className="min-w-0 flex-1 accent-[var(--color-red)]"
              aria-valuetext={`${s.ttsRate.toFixed(1)} times`}
            />
            <span className="w-12 text-right tabular-nums">{s.ttsRate.toFixed(1)}×</span>
            <p className="w-full text-sm text-ink-soft">Every voice in the app uses this speed; each player also has a slower button.</p>
          </Card>
        </>
      )}
      <h2 className="font-kai text-2xl">Dialogues</h2>
      <p className="text-sm text-ink-soft">Listen first with the transcript hidden, then answer the questions. The second speaker gets a second voice where your device has one, or a higher pitch.</p>
      <Library kinds={['dialogue']} listening />
    </div>
  )
}

export function ListenRun() {
  const { mode = 'dictation' } = useParams()
  const nav = useNavigate()
  const { voices, ready } = useMandarinVoices()
  const [round, setRound] = useState(0)
  const [items, setItems] = useState<ExerciseItem[] | null>(null)
  useEffect(() => {
    if (!ready) return
    let alive = true
    setItems(null)
    void (async () => {
      const lv = await learnerLevel()
      const pool = await sentencesUpTo(lv)
      const rng = mulberry32(Date.now())
      const picked = listenable(pool.filter((s) => s.lv === lv).length >= 40 ? pool.filter((s) => s.lv === lv) : pool, rng, 8)
      const out = mode === 'shadow' ? picked.map(shadowItem) : picked.map(dictationItem)
      if (alive) setItems(out)
    })()
    return () => {
      alive = false
    }
  }, [mode, round, ready])
  if (!items) return <p className="py-12 text-center text-ink-soft">Getting the audio ready…</p>
  if (!voices.length)
    return (
      <Card className="space-y-2 text-center">
        <p>These drills need a Mandarin voice on this device.</p>
        <VoiceHelp />
      </Card>
    )
  return <SessionRunner key={round} items={items} words={new Map()} kind={`listening-${mode}`} onDone={() => nav('/listening')} onAgain={() => setRound((r) => r + 1)} doneLabel="Listening" />
}
